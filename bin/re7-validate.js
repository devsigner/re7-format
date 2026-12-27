#!/usr/bin/env node
import { readFile, stat } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { LIMITS } from '../src/archive.js';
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
const print = (line) => {
  const safe = line.replace(/\p{C}/gu, (char) => `\\u{${char.codePointAt(0).toString(16)}}`);
  console.log(safe.length > MAX_LINE_LENGTH ? `${safe.slice(0, MAX_LINE_LENGTH)}…` : safe);
};

const printReport = (file, { ok, summary, issues }) => {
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
};

const check = async (file) => {
  const { size } = await stat(file);
  if (size > LIMITS.archiveBytes) {
    // Reported without filling the memory with a file that no limit allows
    const issue = { severity: 'error', code: 'archive-too-large', location: '', params: { limit: LIMITS.archiveBytes } };
    return { valid: false, summary: null, issues: [issue] };
  }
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
      console.error(`✘ ${file}: cannot be read (${error.message})`);
      exit = EXIT.failure;
      continue;
    }
    const ok = report.valid && !(values.strict && report.issues.length > 0);
    if (!ok) exit = Math.max(exit, EXIT.invalid);
    if (values.json) {
      reports.push({ file, ...report, valid: ok, issues: report.issues.map((issue) => ({ ...issue, message: messageOf(issue) })) });
    } else printReport(file, { ...report, ok });
  }
  if (values.json) console.log(JSON.stringify(reports, null, 2));
  return exit;
};

process.exitCode = await main();
