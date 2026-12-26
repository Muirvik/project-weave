import { describe, expect, it } from 'vitest';
import library from '../../public/skill-library.json';
import { bodyToSave, pageOf, searchLibrary, standing, withoutFrontMatter } from './skillLibrary';

const from = { name: 'Acme', repo: 'acme/skills', root: 'skills', commit: 'a'.repeat(40) };
const pdf = { name: 'pdf', description: 'Fill in forms', source: 0, extra: 2 };

describe('the skill library', () => {
  it('lists only skills the server can save, each at a fixed commit', () => {
    expect(library.skills.length).toBeGreaterThan(2000);
    for (const s of library.skills) {
      expect(s.name).toMatch(/^[a-z0-9][a-z0-9-]{0,63}$/);
      expect(s.description.trim()).not.toBe('');
      expect(library.sources[s.source]).toBeDefined();
    }
    for (const s of library.sources) {
      if ('local' in s) expect(s.local).toMatch(/^skills\/[a-z]+$/);
      else expect(s.commit).toMatch(/^[0-9a-f]{40}$/);
    }
  });

  it('takes the front matter off a text, and only that', () => {
    expect(withoutFrontMatter('---\nname: x\ndescription: y\n---\n\n# Do\n\n---\n\nEnd\n')).toBe('# Do\n\n---\n\nEnd');
    expect(withoutFrontMatter('---\r\nname: x\r\n---\r\n# Do')).toBe('# Do');
    expect(withoutFrontMatter('# Do\n\n---\nx\n---')).toBe('# Do\n\n---\nx\n---');
  });

  it('knows a skill it added from another of the same name', () => {
    const body = bodyToSave('# Do\n\nSource: elsewhere', pdf, from);
    expect(standing(pdf, from, [])).toBe('new');
    expect(standing(pdf, from, [{ name: 'pdf', description: '', body }])).toBe('added');
    expect(standing(pdf, { ...from, commit: 'b'.repeat(40) }, [{ name: 'pdf', description: '', body }])).toBe('added');
    expect(standing(pdf, { ...from, repo: 'other/skills' }, [{ name: 'pdf', description: '', body }])).toBe('other');
    expect(standing(pdf, from, [{ name: 'pdf', description: '', body: 'my own' }])).toBe('other');
  });

  it('knows where a skill in a deeper folder, or in this app, is', () => {
    const deep = { ...pdf, path: 'plugins/office/pdf' };
    const root = { ...from, root: '' };
    expect(pageOf(deep, root)).toBe(`https://github.com/acme/skills/tree/${from.commit}/plugins/office/pdf`);
    const added = [{ name: 'pdf', description: '', body: bodyToSave('# Do', deep, root) }];
    expect(standing(deep, root, added)).toBe('added');
    expect(standing({ ...deep, path: 'plugins/other/pdf' }, root, added)).toBe('other');

    const here = { name: 'Ours', local: 'skills/ours' };
    expect(pageOf(pdf, here)).toBe('');
    const ours = [{ name: 'pdf', description: '', body: bodyToSave('# Do', { ...pdf, extra: undefined }, here) }];
    expect(ours[0].body).toBe('# Do\n\n---\n\nSource: /skills/ours/pdf');
    expect(standing(pdf, here, ours)).toBe('added');
    expect(standing(pdf, from, ours)).toBe('other');
  });

  it('finds every word, names first', () => {
    const list = [
      { name: 'report', description: 'Uses pdf forms', source: 0 },
      { ...pdf, source: 1 },
    ];
    expect(searchLibrary(list, 'PDF forms', null).map((s) => s.name)).toEqual(['report', 'pdf']);
    expect(searchLibrary(list, 'pdf', null).map((s) => s.name)).toEqual(['pdf', 'report']);
    expect(searchLibrary(list, '', 1).map((s) => s.name)).toEqual(['pdf']);
    expect(searchLibrary(list, 'nothing', null)).toEqual([]);
  });
});
