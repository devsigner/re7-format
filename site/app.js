import { LIMITS, isZip, tooLargeReport } from '../src/archive.js';
import { groupIssues, messageOf } from '../src/messages.js';
import { PAGE_FR, REPORT } from './texts.js';

const LANGUAGE_KEY = 're7-format.language';
const SAMPLE = 'recipe-share.re7';
const SHOWN_PER_CODE = 10;

const byId = (id) => document.getElementById(id);

const element = (tag, { className, text } = {}, ...children) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  node.append(...children);
  return node;
};

// --- Language ---------------------------------------------------------------

const translated = [...document.querySelectorAll('[data-text]')];
const english = new Map(translated.map((node) => [node, [...node.childNodes]]));
const englishTitle = document.title;

/** « a `b` c » → text and <code> nodes. */
const nodesOf = (text) => text.split('`').map((part, n) => (n % 2 ? element('code', { text: part }) : part));

// Storage may be forbidden by the browser: the choice is then kept for this visit only
const savedLanguage = () => {
  try {
    return localStorage.getItem(LANGUAGE_KEY);
  } catch {
    return null;
  }
};
const saveLanguage = (value) => {
  try {
    localStorage.setItem(LANGUAGE_KEY, value);
  } catch {
    // Nothing to do: see savedLanguage
  }
};

const preferredLanguage = () => {
  const known = navigator.languages.map((tag) => tag.slice(0, 2).toLowerCase()).find((tag) => tag in REPORT);
  return known ?? 'en';
};

let language = savedLanguage() in REPORT ? savedLanguage() : preferredLanguage();
let lastResult = null;

const applyLanguage = () => {
  document.documentElement.lang = language;
  document.title = language === 'fr' ? PAGE_FR.title : englishTitle;
  for (const node of translated) {
    node.replaceChildren(...(language === 'fr' ? nodesOf(PAGE_FR[node.dataset.text]) : english.get(node)));
  }
  for (const button of document.querySelectorAll('[data-language]')) {
    button.setAttribute('aria-pressed', String(button.dataset.language === language));
  }
  showResult();
};

// --- Report -----------------------------------------------------------------

const issueList = (group) => {
  const list = element('ul');
  for (const issue of group.issues.slice(0, SHOWN_PER_CODE)) {
    const item = element('li', {}, element('span', { text: messageOf(issue, language) }));
    if (issue.location) item.append(element('code', { className: 'location', text: issue.location }));
    list.append(item);
  }
  const hidden = group.issues.length - SHOWN_PER_CODE;
  if (hidden > 0) list.append(element('li', { className: 'more', text: `… ${REPORT[language].more(hidden)}` }));
  return list;
};

const issueSection = (severity, title, hint, issues) => {
  const groups = groupIssues(issues.filter((issue) => issue.severity === severity));
  if (groups.length === 0) return [];
  const section = element('section', { className: `issues ${severity}` }, element('h3', { text: title }));
  if (hint) section.append(element('p', { text: hint }));
  section.append(...groups.map(issueList));
  return [section];
};

const summaryList = (summary) => {
  const { fields, values, remote } = REPORT[language];
  const list = element('dl', { className: 'summary' });
  for (const [key, label] of Object.entries(fields)) {
    const value = summary[key];
    const shown = key === 'container' || key === 'kind' ? values[value] ?? value ?? '?' : value;
    const text = key === 'images' && summary.remoteImages > 0 ? `${shown} + ${remote(summary.remoteImages)}` : String(shown);
    list.append(element('div', {}, element('dt', { text: label }), element('dd', { text })));
  }
  return list;
};

const statusText = ({ name, state, report }) => {
  const texts = REPORT[language];
  if (state === 'checking') return texts.checking(name);
  if (state === 'failed') return texts.failed;
  const errors = report.issues.filter(({ severity }) => severity === 'error').length;
  if (errors > 0) return texts.invalid(name, errors);
  return report.issues.length > 0 ? texts.validWithWarnings(name, report.issues.length) : texts.valid(name);
};

const showResult = () => {
  if (!lastResult) return;
  const { report } = lastResult;
  const texts = REPORT[language];
  const outcome = report ? (report.valid ? 'valid' : 'invalid') : lastResult.state;
  byId('status').textContent = statusText(lastResult);
  byId('status').dataset.outcome = outcome;
  byId('report').replaceChildren(
    ...(report
      ? [
          ...(report.summary ? [summaryList(report.summary)] : []),
          ...(report.truncated ? [element('p', { text: texts.truncated })] : []),
          ...issueSection('error', texts.errors, '', report.issues),
          ...issueSection('warning', texts.warnings, report.valid ? texts.warningsHint : '', report.issues),
        ]
      : []),
  );
};

const show = (result) => {
  lastResult = result;
  showResult();
};

// --- Validation -------------------------------------------------------------

let worker = null;
let requests = 0;

/** Checks a Blob. A new file stops the check in progress. */
const check = async (name, file) => {
  requests += 1;
  worker?.terminate();
  const current = new Worker('worker.js');
  worker = current;
  show({ name, state: 'checking' });
  const finish = (result) => {
    current.terminate();
    if (worker === current) show({ name, ...result });
  };
  // Before any wait: a worker that cannot be loaded says so only once
  current.addEventListener('message', ({ data }) => finish(data.failed ? { state: 'failed' } : { report: data.report }));
  current.addEventListener('error', () => finish({ state: 'failed' }));
  try {
    // The size is checked before the file is read in memory
    const start = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    const limit = isZip(start) ? LIMITS.archiveBytes : LIMITS.jsonVariantBytes;
    if (file.size > limit) return finish({ report: tooLargeReport(limit) });
  } catch {
    return finish({ state: 'failed' });
  }
  current.postMessage(file);
};

const checkSample = async () => {
  requests += 1;
  const request = requests;
  try {
    const response = await fetch(SAMPLE);
    if (!response.ok) throw new Error(response.statusText);
    const sample = await response.blob();
    // A file chosen during the download comes first
    if (request === requests) await check(SAMPLE, sample);
  } catch {
    if (request === requests) show({ name: SAMPLE, state: 'failed' });
  }
};

const isSupported = () => {
  try {
    return Boolean(new DecompressionStream('deflate-raw'));
  } catch {
    return false;
  }
};

const setUpForm = () => {
  const drop = byId('drop');
  const input = byId('file');
  input.addEventListener('change', () => {
    const [file] = input.files;
    if (file) check(file.name, file);
    // So that choosing the same file again, once corrected, checks it again
    input.value = '';
  });
  // The whole page accepts the file: missing the zone would make the browser open it
  document.addEventListener('dragover', (event) => {
    event.preventDefault();
    drop.classList.add('over');
  });
  document.addEventListener('dragleave', (event) => {
    if (!event.relatedTarget) drop.classList.remove('over');
  });
  document.addEventListener('drop', (event) => {
    event.preventDefault();
    drop.classList.remove('over');
    const [file] = event.dataTransfer.files;
    if (file) check(file.name, file);
  });
  byId('form').addEventListener('submit', (event) => event.preventDefault());
  byId('sample').addEventListener('click', checkSample);
};

for (const button of document.querySelectorAll('[data-language]')) {
  button.addEventListener('click', () => {
    language = button.dataset.language;
    saveLanguage(language);
    applyLanguage();
  });
}
document.querySelector('.languages').hidden = false;
applyLanguage();
if (isSupported()) {
  setUpForm();
  byId('form').hidden = false;
} else byId('unsupported').hidden = false;
