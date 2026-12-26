// Writes public/skill-library.json, the list behind Memory & Skills > Library.
//
// The list holds names, descriptions and addresses only. The text of a skill is
// read from GitHub when someone opens it, at the exact commit named here, so what
// was listed is what is added.
//
//   mkdir /tmp/skills && cd /tmp/skills
//   git clone --depth 1 https://github.com/anthropics/skills anthropics
//   git clone --depth 1 https://github.com/openai/skills openai
//   git clone --depth 1 https://github.com/vercel-labs/agent-skills vercel-labs
//   git clone --depth 1 https://github.com/obra/superpowers obra
//   git clone --depth 1 https://github.com/github/awesome-copilot github
//   node scripts/skill-library.mjs /tmp/skills
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCES = [
  { id: 'anthropics', name: 'Anthropic', repo: 'anthropics/skills', root: 'skills' },
  { id: 'openai', name: 'OpenAI', repo: 'openai/skills', root: 'skills/.curated' },
  { id: 'vercel-labs', name: 'Vercel', repo: 'vercel-labs/agent-skills', root: 'skills', license: 'MIT' },
  { id: 'obra', name: 'Superpowers', repo: 'obra/superpowers', root: 'skills', license: 'MIT' },
  { id: 'github', name: 'Awesome Copilot', repo: 'github/awesome-copilot', root: 'skills', license: 'MIT' },
];

const folder = process.argv[2];
if (!folder) throw new Error('Give the folder with the cloned collections.');

function commitOf(dir) {
  const head = readFileSync(join(dir, '.git/HEAD'), 'utf8').trim();
  if (!head.startsWith('ref: ')) return head;
  const ref = head.slice(5);
  const loose = join(dir, '.git', ref);
  if (existsSync(loose)) return readFileSync(loose, 'utf8').trim();
  const line = readFileSync(join(dir, '.git/packed-refs'), 'utf8').split('\n').find((l) => l.endsWith(` ${ref}`));
  return line.split(' ')[0];
}

/** One text field from a SKILL.md's front matter, on one line. */
function field(front, key) {
  const lines = front.split('\n');
  const at = lines.findIndex((l) => l.startsWith(`${key}:`));
  if (at < 0) return '';
  const first = lines[at].slice(key.length + 1).trim();
  const more = [];
  for (const l of lines.slice(at + 1)) {
    if (l.trim() && !/^\s/.test(l)) break;
    more.push(l.trim());
  }
  const block = /^[>|][+-]?\d*$/.test(first);
  const text = (block ? more : [first, ...more]).filter(Boolean).join(' ').trim();
  if (text.startsWith('"') && text.endsWith('"')) return JSON.parse(text);
  if (text.startsWith("'") && text.endsWith("'")) return text.slice(1, -1).replaceAll("''", "'");
  return text;
}

/** Only skills under an open licence are listed. */
function open(dir, files, front, source) {
  const own = files.find((f) => /^licen[cs]e/i.test(f));
  const text = own ? readFileSync(join(dir, own), 'utf8') : '';
  if (text) return /Apache License|MIT License|Permission is hereby granted, free of charge/i.test(text);
  const said = field(front, 'license');
  if (said) return /\b(MIT|Apache)\b/i.test(said);
  return Boolean(source.license);
}

function* filesIn(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) yield* filesIn(join(dir, e.name));
    else yield join(dir, e.name);
  }
}

const skills = [];
const left = [];
const sources = SOURCES.map((source, s) => {
  const base = join(folder, source.id);
  for (const name of readdirSync(join(base, source.root)).sort()) {
    const dir = join(base, source.root, name);
    const file = join(dir, 'SKILL.md');
    if (!existsSync(file)) continue;
    const md = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
    const front = /^---\n([\s\S]*?)\n---/.exec(md)?.[1] ?? '';
    const description = field(front, 'description').replace(/\s+/g, ' ').trim();
    const files = readdirSync(dir);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name) || name.length > 64 || !description || !open(dir, files, front, source)) {
      left.push(`${source.id}/${name}`);
      continue;
    }
    const extra = [...filesIn(dir)].filter((f) => f !== file && !/\/licen[cs]e[^/]*$/i.test(f)).length;
    skills.push({ name, description, source: s, ...(extra ? { extra } : {}) });
  }
  return { name: source.name, repo: source.repo, root: source.root, commit: commitOf(base) };
});

const out = fileURLToPath(new URL('../public/skill-library.json', import.meta.url));
writeFileSync(out, `{"sources":${JSON.stringify(sources)},\n"skills":[\n${skills.map((s) => JSON.stringify(s)).join(',\n')}\n]}\n`);
console.log(`${skills.length} skills listed, ${left.length} left out: ${left.join(', ')}`);
