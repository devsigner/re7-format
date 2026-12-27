import { readFileSync, readdirSync } from 'node:fs';
import { crc32, deflateRawSync } from 'node:zlib';

export const ROOT = new URL('../', import.meta.url);
export const readText = (path) => readFileSync(new URL(path, ROOT), 'utf8');

/** Files of an example, by name in the archive: parsed JSON, or bytes for an image. */
export const loadExample = (name) => {
  const folder = `examples/${name}/`;
  const files = Object.fromEntries(
    readdirSync(new URL(folder, ROOT)).filter((file) => file.endsWith('.json')).map((file) => [file, JSON.parse(readText(folder + file))]),
  );
  for (const image of readdirSync(new URL(`${folder}images/`, ROOT))) {
    files[`images/${image}`] = readFileSync(new URL(`${folder}images/${image}`, ROOT));
  }
  return files;
};

const toBytes = (content) =>
  content instanceof Uint8Array ? content : Buffer.from(typeof content === 'string' ? content : JSON.stringify(content));

/**
 * Minimal zip writer, able to write wrong archives.
 * Each entry: [name, content, { method, flags, crc, size, offset, streamed }].
 */
export const makeZip = (entries, { date = 0x5b9b, count, prefix = '', lastExtra = 0 } = {}) => {
  const body = [Buffer.from(prefix)];
  const directory = [];
  let offset = body[0].length;
  for (const [name, content, options = {}] of entries) {
    const data = toBytes(content);
    const { method = 8, flags = 0x800, streamed = false } = options;
    const stored = method === 8 ? deflateRawSync(data) : data;
    const nameBytes = Buffer.from(name);
    const crc = options.crc ?? crc32(data);
    const size = options.size ?? data.length;
    const fields = (hasSizes) => {
      const buffer = Buffer.alloc(26);
      buffer.writeUInt16LE(20, 0);
      buffer.writeUInt16LE(streamed ? flags | 8 : flags, 2);
      buffer.writeUInt16LE(method, 4);
      buffer.writeUInt16LE(date, 8);
      if (hasSizes) {
        buffer.writeUInt32LE(crc, 10);
        buffer.writeUInt32LE(stored.length, 14);
        buffer.writeUInt32LE(size, 18);
      }
      buffer.writeUInt16LE(nameBytes.length, 22);
      return buffer;
    };
    const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), fields(!streamed), nameBytes, stored]);
    // Data descriptor: sizes written after the data
    const descriptor = Buffer.alloc(streamed ? 16 : 0);
    if (streamed) {
      descriptor.writeUInt32LE(0x08074b50, 0);
      descriptor.writeUInt32LE(crc, 4);
      descriptor.writeUInt32LE(stored.length, 8);
      descriptor.writeUInt32LE(size, 12);
    }
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(options.offset ?? offset, 10);
    directory.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), fields(true), tail, nameBytes);
    body.push(local, descriptor);
    offset += local.length + descriptor.length;
  }
  // Announces an extra field that is not there, in the last entry
  directory.at(-2)?.writeUInt16LE(lastExtra, 0);
  const index = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(count ?? entries.length, 8);
  end.writeUInt16LE(count ?? entries.length, 10);
  end.writeUInt32LE(index.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...body, index, end]));
};

export const zipOf = (files, options) => makeZip(Object.entries(files), options);
export const jsonOf = (value) => new Uint8Array(toBytes(value));
