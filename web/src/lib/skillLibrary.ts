import type { SkillItem } from '../types/protocol';

/** One collection: on GitHub at the commit its skills were listed from, or `local`, a folder of this app. */
export interface LibrarySource {
  name: string;
  repo?: string;
  root?: string;
  commit?: string;
  local?: string;
}

export interface LibrarySkill {
  name: string;
  description: string;
  source: number;
  /** Its folder below the collection's root, when that isn't its name. */
  path?: string;
  /** How many other files the skill has beside its text. */
  extra?: number;
}

export interface SkillLibrary {
  sources: LibrarySource[];
  skills: LibrarySkill[];
}

const PLACES = 'https://github.com';

async function read(url: string): Promise<Response> {
  const res = await fetch(url, { credentials: url.startsWith('/') ? 'same-origin' : 'omit' });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`.trim());
  return res;
}

let kept: Promise<SkillLibrary> | null = null;

/** The list that ships with the app (scripts/skill-library.mjs). A failed try is made again. */
export function loadLibrary(): Promise<SkillLibrary> {
  kept ??= read('/skill-library.json')
    .then((res) => res.json() as Promise<SkillLibrary>)
    .catch((err) => {
      kept = null;
      throw err;
    });
  return kept;
}

const folderOf = (skill: LibrarySkill, from: LibrarySource) => [from.root, skill.path ?? skill.name].filter(Boolean).join('/');

/** Its page on GitHub, or nothing for one that ships with this app. */
export const pageOf = (skill: LibrarySkill, from: LibrarySource) =>
  from.local ? '' : `${PLACES}/${from.repo}/tree/${from.commit}/${folderOf(skill, from)}`;

/** The text of a SKILL.md without its front matter, whose name and description are kept apart. */
export const withoutFrontMatter = (md: string) =>
  md
    .replace(/\r\n/g, '\n')
    .replace(/^\uFEFF?---\n[\s\S]*?\n---[^\n]*(\n|$)/, '')
    .trim();

/** Reads a skill's text: from this app, or from GitHub at the listed commit. */
export async function readSkill(skill: LibrarySkill, from: LibrarySource): Promise<string> {
  const res = await read(
    from.local
      ? `/${from.local}/${skill.name}/SKILL.md`
      : `https://raw.githubusercontent.com/${from.repo}/${from.commit}/${folderOf(skill, from)}/SKILL.md`
  );
  return withoutFrontMatter(await res.text());
}

/**
 * What is saved: the text, and where it came from. A skill here is only its text, so an agent
 * that needs one of its other files is told where they are.
 */
export function bodyToSave(text: string, skill: LibrarySkill, from: LibrarySource): string {
  const page = pageOf(skill, from) || `/${from.local}/${skill.name}`;
  const files = skill.extra ? ` The other files this skill mentions are not here. Get them from that address when you need them.` : '';
  return `${text}\n\n---\n\nSource: ${page}${files}`;
}

/** Whether `mine` came from this place in the library, at any commit, or is another skill of the same name. */
export function standing(skill: LibrarySkill, from: LibrarySource, mine: SkillItem[]): 'new' | 'added' | 'other' {
  const same = mine.find((s) => s.name === skill.name);
  if (!same) return 'new';
  const body = same.body ?? '';
  const line = body.slice(body.lastIndexOf('\nSource: ') + 1).split(/\s/)[1] ?? '';
  const ours = from.local
    ? line === `/${from.local}/${skill.name}`
    : line.startsWith(`${PLACES}/${from.repo}/tree/`) && line.endsWith(`/${folderOf(skill, from)}`);
  return ours ? 'added' : 'other';
}

/** The skills that have every word of `query`, those with it in their name first. */
export function searchLibrary(skills: LibrarySkill[], query: string, source: number | null): LibrarySkill[] {
  const words = query.toLowerCase().split(/[\s-]+/).filter(Boolean);
  const inName: LibrarySkill[] = [];
  const elsewhere: LibrarySkill[] = [];
  for (const skill of skills) {
    if (source !== null && skill.source !== source) continue;
    const name = skill.name.toLowerCase();
    const all = `${name} ${skill.description.toLowerCase()}`;
    if (!words.every((word) => all.includes(word))) continue;
    (words.every((word) => name.includes(word)) ? inName : elsewhere).push(skill);
  }
  return [...inName, ...elsewhere];
}
