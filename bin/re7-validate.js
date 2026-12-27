#!/usr/bin/env node
import { readFile, stat } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { LIMITS, tooLargeReport } from '../src/archive.js';
import { groupIssues, messageOf } from '../src/messages.js';
import { validate } from '../src/node.js';

const USAGE = `Usage: re7-validate <file…> [--json] [--strict]

Checks .re7 archives, or their JSON variant, against the .re7 specification.

  --json     print the full report as JSON
  --strict   treat warnings as errors
  --help     show this help

Exit code: 0 valid, 1 invalid, 2 wrong usage or unreadable file.`;

const EXIT = { valid: 0, invalid: 1, failure: 2 };
const SHOWN_PER_CODE = 5;
const MAX_LINE_LENGTH = 400;

// Names and values come from a file that may be hostile: a control character could erase or forge a line of the report
const printable = (line) => {
  const safe = line.replace(/\p{C}/gu, (char) => `\\u{${char.codePointAt(0).toString(16)}}`);
  return safe.length > MAX_LINE_LENGTH ? `${safe.slice(0, MAX_LINE_LENGTH)}…` : safe;
};
const print = (line) => console.log(printable(line));

const printReport = (file, { ok, summary, truncated, issues }) => {
  print(`${ok ? '✔' : '✘'} ${file}: ${ok ? 'valid' : 'invalid'}`);
  if (summary) {
    const { container, kind, version, recipes, ingredients, images } = summary;
    print(`  ${container}, ${kind}, version ${version}: ${recipes} recipe(s), ${ingredients} ingredient(s), ${images} image(s)`);
  }
  for (const { severity, code, issues: same } of groupIssues(issues)) {
    for (const issue of same.slice(0, SHOWN_PER_CODE)) {
      print(`  ${severity} [${code}] ${issue.location && `${issue.location}: `}${messageOf(issue)}`);
    }
    if (same.length > SHOWN_PER_CODE) print(`  ${severity} [${code}] … and ${same.length - SHOWN_PER_CODE} more`);
  }
  if (truncated) print('  Too many problems: some are not counted.');
};

const check = async (file) => {
  const { size } = await stat(file);
  // Reported without filling the memory with a file that no limit allows
  if (size > LIMITS.archiveBytes) return tooLargeReport(LIMITS.archiveBytes);
  return validate(new Uint8Array(await readFile(file)));
};

const main = async () => {
  let options;
  try {
    options = parseArgs({
      allowPositionals: true,
      options: { json: { type: 'boolean' }, strict: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } },
    });
  } catch (error) {
    console.error(`${error.message}\n\n${USAGE}`);
    return EXIT.failure;
  }
  const { values, positionals: files } = options;
  if (values.help) {
    console.log(USAGE);
    return EXIT.valid;
  }
  if (files.length === 0) {
    console.error(USAGE);
    return EXIT.failure;
  }

  const reports = [];
  let exit = EXIT.valid;
  for (const file of files) {
    let report;
    try {
      report = await check(file);
    } catch (error) {
      console.error(printable(`✘ ${file}: cannot be read (${error.message})`));
      exit = EXIT.failure;
      continue;
    }
    const ok = report.valid && !(values.strict && report.issues.length > 0);
    if (!ok) exit = Math.max(exit, EXIT.invalid);
    if (values.json) {
      reports.push({ file, ...report, valid: ok, issues: report.issues.map((issue) => ({ ...issue, message: messageOf(issue) })) });
    } else printReport(file, { ...report, ok });
  }
  if (values.json) {
    // Still JSON: only the way of writing these characters changes
    const escapeUnits = (char) => char.split('').map((unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, '0')}`).join('');
    console.log(JSON.stringify(reports, null, 2).replace(/(?!\n)\p{C}/gu, escapeUnits));
  }
  return exit;
};

process.exitCode = await main();
