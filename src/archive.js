// Zip reader for .re7 archives. It has no dependency and runs unchanged in Node and in browsers.
// A received file is not trusted: every offset is checked, and data is inflated under a strict bound.

const MB = 1024 * 1024;

export const LIMITS = {
  archiveBytes: 100 * MB,
  jsonBytes: 20 * MB,
  imageBytes: 5 * MB,
  totalBytes: 300 * MB,
  images: 5000,
  jsonVariantBytes: 30 * MB,
};

export const JSON_FILES = ['manifest.json', 'ingredients.json', 'recipes.json', 'userData.json'];
// Whatever the case, like Re7: « Images/a.jpg » is read, so it is checked too. The schema of `image` is stricter.
export const IMAGE_PATH = /^images\/[A-Za-z0-9._-]+\.(jpe?g|png|webp)$/i;

const LOCAL_HEADER = 0x04034b50;
const CENTRAL_HEADER = 0x02014b50;
const END_OF_DIRECTORY = 0x06054b50;
const END_SIZE = 22;
const MAX_COMMENT = 0xffff;
const ZIP64_COUNT = 0xffff;
const ZIP64_VALUE = 0xffffffff;
const STORED = 0;
const DEFLATED = 8;

export class ArchiveError extends Error {
  constructor(code, params = {}) {
    super(code);
    this.code = code;
    this.params = params;
  }
}

/** Report on a file refused from its size alone, without reading it. */
export const tooLargeReport = (limit) => ({
  valid: false,
  summary: null,
  truncated: false,
  issues: [{ severity: 'error', code: 'archive-too-large', location: '', params: { limit } }],
});

export const isKnownMethod = ({ method }) => method === STORED || method === DEFLATED;

export const isZip = (bytes) =>
  bytes.length > 3 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let value = n;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  return value;
});

const updateCrc = (crc, chunk) => {
  let value = crc;
  for (const byte of chunk) value = CRC_TABLE[(value ^ byte) & 0xff] ^ (value >>> 8);
  return value;
};

const viewOf = (bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

const findEndOfDirectory = (view) => {
  const last = view.byteLength - END_SIZE;
  for (let at = last; at >= Math.max(0, last - MAX_COMMENT); at -= 1) {
    if (view.getUint32(at, true) === END_OF_DIRECTORY) return at;
  }
  throw new ArchiveError('zip-damaged');
};

const decodeName = (bytes, isUtf8) => new TextDecoder(isUtf8 ? 'utf-8' : 'latin1').decode(bytes);

/** Lists the entries of the central directory, without inflating anything. */
export const listEntries = (bytes) => {
  const view = viewOf(bytes);
  const end = findEndOfDirectory(view);
  const count = view.getUint16(end + 10, true);
  const size = view.getUint32(end + 12, true);
  const start = view.getUint32(end + 16, true);
  if (count === ZIP64_COUNT || size === ZIP64_VALUE || start === ZIP64_VALUE) throw new ArchiveError('zip64');
  if (view.getUint16(end + 4, true) !== 0 || view.getUint16(end + 8, true) !== count) throw new ArchiveError('zip-multipart');

  const entries = [];
  let at = start;
  for (let n = 0; n < count; n += 1) {
    if (at + 46 > end || view.getUint32(at, true) !== CENTRAL_HEADER) throw new ArchiveError('zip-damaged');
    const flags = view.getUint16(at + 8, true);
    const nameEnd = at + 46 + view.getUint16(at + 28, true);
    if (nameEnd > end) throw new ArchiveError('zip-damaged');
    const entry = {
      name: decodeName(bytes.subarray(at + 46, nameEnd), (flags & 0x800) !== 0),
      encrypted: (flags & 1) !== 0,
      method: view.getUint16(at + 10, true),
      crc: view.getUint32(at + 16, true),
      compressedSize: view.getUint32(at + 20, true),
      size: view.getUint32(at + 24, true),
      offset: view.getUint32(at + 42, true),
    };
    if ([entry.compressedSize, entry.size, entry.offset].includes(ZIP64_VALUE)) throw new ArchiveError('zip64');
    entries.push(entry);
    at = nameEnd + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    if (at > end) throw new ArchiveError('zip-damaged');
  }
  return entries;
};

// Sizes come from the central directory: a streaming writer leaves them empty in the local header.
const entryData = (bytes, entry) => {
  const view = viewOf(bytes);
  if (entry.offset + 30 > bytes.length || view.getUint32(entry.offset, true) !== LOCAL_HEADER) {
    throw new ArchiveError('file-damaged');
  }
  const start = entry.offset + 30 + view.getUint16(entry.offset + 26, true) + view.getUint16(entry.offset + 28, true);
  if (start + entry.compressedSize > bytes.length) throw new ArchiveError('file-damaged');
  return bytes.subarray(start, start + entry.compressedSize);
};

const inflate = async (data, size) => {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const output = new Uint8Array(size);
  let length = 0;
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (length + value.length > size) {
      // Stops a zip bomb: the entry holds more than it declares
      await reader.cancel();
      throw new ArchiveError('file-damaged');
    }
    output.set(value, length);
    length += value.length;
  }
  if (length !== size) throw new ArchiveError('file-damaged');
  return output;
};

/** Inflates one entry, whose declared size the caller has already checked against the limits. */
export const readEntry = async (bytes, entry) => {
  if (entry.encrypted) throw new ArchiveError('file-encrypted');
  if (entry.method !== STORED && entry.method !== DEFLATED) throw new ArchiveError('file-compression', { method: entry.method });
  const data = entryData(bytes, entry);
  let content;
  if (entry.method === STORED) {
    if (entry.size !== entry.compressedSize) throw new ArchiveError('file-damaged');
    content = data;
  } else {
    try {
      content = await inflate(data, entry.size);
    } catch (error) {
      if (error instanceof ArchiveError) throw error;
      throw new ArchiveError('file-damaged');
    }
  }
  if ((updateCrc(0xffffffff, content) ^ 0xffffffff) >>> 0 !== entry.crc) throw new ArchiveError('file-crc');
  return content;
};
