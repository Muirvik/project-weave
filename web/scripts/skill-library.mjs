// Writes public/skill-library.json, the list behind Memory & Skills > Library.
//
// The list holds names, descriptions and addresses only. The text of a skill is
// read from GitHub when someone opens it, at the exact commit named here, so what
// was listed is what is added.
//
//   mkdir /tmp/skills && cd /tmp/skills
//   git clone --depth 1 https://github.com/<repo> <id>    (for each of SOURCES)
//   node scripts/skill-library.mjs /tmp/skills
//
// The skills in public/skills ship with the app itself. A skill there is one text, with
// its other files written into it.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MIT = 'MIT';
const APACHE = 'Apache-2.0';
// `license` is what the whole repository is under; `skip` leaves out copies and drafts.
const SOURCES = [
  { name: 'OpenBot agents', local: 'skills/openbot', license: MIT },
  { id: 'anthropics', name: 'Anthropic', repo: 'anthropics/skills', root: 'skills' },
  { id: 'openai', name: 'OpenAI', repo: 'openai/skills', root: 'skills/.curated' },
  { id: 'google', name: 'Google Gemini', repo: 'google-gemini/gemini-skills', root: 'skills', license: APACHE },
  { id: 'microsoft', name: 'Microsoft', repo: 'microsoft/skills', root: '.github', license: MIT },
  { id: 'github', name: 'Awesome Copilot', repo: 'github/awesome-copilot', root: 'skills', license: MIT },
  { id: 'vercel-labs', name: 'Vercel', repo: 'vercel-labs/agent-skills', root: 'skills', license: MIT },
  { id: 'cloudflare', name: 'Cloudflare', repo: 'cloudflare/skills', root: 'skills', license: APACHE },
  { id: 'supabase', name: 'Supabase', repo: 'supabase/agent-skills', root: 'skills', license: MIT },
  { id: 'stripe', name: 'Stripe', repo: 'stripe/ai', root: 'skills', license: MIT },
  { id: 'sentry', name: 'Sentry', repo: 'getsentry/skills', root: 'skills', license: APACHE },
  { id: 'expo', name: 'Expo', repo: 'expo/skills', root: 'plugins', license: MIT },
  { id: 'huggingface', name: 'Hugging Face', repo: 'huggingface/skills', root: 'skills', license: APACHE },
  { id: 'firecrawl', name: 'Firecrawl', repo: 'firecrawl/skills', root: 'skills', license: 'ISC' },
  { id: 'trailofbits', name: 'Trail of Bits (security)', repo: 'trailofbits/skills', root: 'plugins', license: 'CC-BY-SA-4.0' },
  { id: 'obra', name: 'Superpowers', repo: 'obra/superpowers', root: 'skills', license: MIT },
  { id: 'pocock', name: 'Matt Pocock', repo: 'mattpocock/skills', root: 'skills', license: MIT, skip: /^(in-progress|deprecated)\// },
  { id: 'obsidian', name: 'Obsidian', repo: 'obsidianmd/obsidian-skills', root: 'plugins/obsidian/skills', license: MIT },
  { id: 'marketing', name: 'Marketing Skills', repo: 'coreyhaines31/marketingskills', root: 'skills', license: MIT },
  { id: 'kdense', name: 'Scientific Agent Skills', repo: 'K-Dense-AI/scientific-agent-skills', root: 'skills', license: MIT },
  { id: 'wshobson', name: 'wshobson agents', repo: 'wshobson/agents', root: 'plugins', license: MIT },
  { id: 'alireza', name: 'Claude Skills', repo: 'alirezarezvani/claude-skills', root: '', license: MIT, skip: /^\.|(^|\/)(templates?|assets|examples?)\// },
  { id: 'hermes', name: 'Hermes Agent', repo: 'NousResearch/hermes-agent', root: '', license: MIT, only: /^(skills|optional-skills)\// },
  { id: 'openclaw', name: 'OpenClaw', repo: 'openclaw/openclaw', root: '', license: MIT, only: /^(skills|extensions)\// },
  { id: 'mnemosyne', name: 'Mnemosyne', repo: 'mnemosyne-oss/mnemosyne', root: 'integrations/zero/skills', license: MIT },
  { id: 'mem0', name: 'Mem0', repo: 'mem0ai/mem0', root: 'skills', license: APACHE },
  { id: 'hindsight', name: 'Hindsight', repo: 'vectorize-io/hindsight', root: 'skills', license: MIT },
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

const OPEN = /\b(MIT|Apache|ISC|BSD|CC-BY)\b/i;

/** Only skills under an open licence are listed. */
function open(dir, files, front, source) {
  const own = files.find((f) => /^licen[cs]e/i.test(f));
  const text = own ? readFileSync(join(dir, own), 'utf8') : '';
  if (text) return /Apache License|MIT License|ISC License|Permission is hereby granted, free of charge/i.test(text);
  // A `license` that names none, such as "See LICENSE", is the repository's.
  const said = field(front, 'license');
  if (said && !/licen[cs]e|terms/i.test(said)) return OPEN.test(said);
  if (said && !source.license) return OPEN.test(said);
  if (/proprietary|all rights reserved/i.test(said)) return false;
  return Boolean(source.license);
}

function* filesIn(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) yield* filesIn(join(dir, e.name));
    else yield join(dir, e.name);
  }
}

/** Every folder with a SKILL.md under `dir`, as paths from it. */
function* skillsIn(dir, at = '') {
  if (existsSync(join(dir, at, 'SKILL.md'))) {
    yield at;
    return;
  }
  for (const e of readdirSync(join(dir, at), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (e.isDirectory() && e.name !== '.git' && e.name !== 'node_modules') yield* skillsIn(dir, at ? `${at}/${e.name}` : e.name);
  }
}

const here = fileURLToPath(new URL('../public/', import.meta.url));
const skills = [];
const left = [];
const sources = SOURCES.map((source, s) => {
  const base = source.local ? join(here, source.local) : join(folder, source.id, source.root);
  const had = new Set();
  for (const path of skillsIn(base)) {
    if (source.skip?.test(`${path}/`) || (source.only && !source.only.test(path))) continue;
    const name = path.split('/').at(-1);
    const dir = join(base, path);
    const file = join(dir, 'SKILL.md');
    const md = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
    const front = /^\uFEFF?---\n([\s\S]*?)\n---/.exec(md)?.[1] ?? '';
    const about = field(front, 'description').replace(/\s+/g, ' ').trim();
    const files = readdirSync(dir);
    // The same skill for another program, or by the same name, is listed once.
    if (had.has(name)) continue;
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name) || name.length > 64 || !about || !open(dir, files, front, source)) {
      left.push(`${source.id ?? source.name}/${path}`);
      continue;
    }
    had.add(name);
    const extra = [...filesIn(dir)].filter((f) => f !== file && !/\/licen[cs]e[^/]*$/i.test(f)).length;
    // The start of a long description: the whole one is read with the skill's text.
    const description = about.length > 280 ? `${about.slice(0, 277).replace(/\s+\S*$/, '')}...` : about;
    skills.push({ name, description, source: s, ...(path === name ? {} : { path }), ...(extra ? { extra } : {}) });
  }
  if (source.local) return { name: source.name, local: source.local };
  return { name: source.name, repo: source.repo, root: source.root, commit: commitOf(join(folder, source.id)) };
});

writeFileSync(
  join(here, 'skill-library.json'),
  `{"sources":${JSON.stringify(sources)},\n"skills":[\n${skills.map((s) => JSON.stringify(s)).join(',\n')}\n]}\n`,
);
console.log(`${skills.length} skills listed, ${left.length} left out: ${left.join(', ')}`);
SOURCES.forEach((s, n) => console.log(`${String(skills.filter((k) => k.source === n).length).padStart(5)} ${s.name}`));
