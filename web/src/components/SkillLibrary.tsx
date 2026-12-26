import React, { useEffect, useMemo, useState } from 'react';
import { Check, ExternalLink, Plus, Search } from 'lucide-react';
import { errorText } from '../lib/format';
import {
  bodyToSave,
  loadLibrary,
  pageOf,
  readSkill,
  searchLibrary,
  standing,
  type LibrarySkill,
  type SkillLibrary as Library,
} from '../lib/skillLibrary';
import { useWeave } from '../state/store';
import { t } from '../i18n';
import { Dialog, useConfirm } from './ui';

const PAGE = 24;
/** A collection up to this size can be added in one go. */
const ALL_AT_ONCE = 60;

/** Skills others wrote, to search, read and add. Nothing is added before its text can be read. */
export const SkillLibrary: React.FC<{ onAdded: () => void }> = ({ onAdded }) => {
  const { skills, cmd, pushToast } = useWeave();
  const [library, setLibrary] = useState<Library | null>(null);
  const [failed, setFailed] = useState('');
  const [tries, setTries] = useState(0);
  const [query, setQuery] = useState('');
  const [source, setSource] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<LibrarySkill | null>(null);
  const [text, setText] = useState('');
  const [textError, setTextError] = useState('');
  const [adding, setAdding] = useState('');
  const { confirm, node } = useConfirm();

  useEffect(() => {
    let gone = false;
    setFailed('');
    loadLibrary().then(
      (got) => !gone && setLibrary(got),
      (err) => !gone && setFailed(errorText(err)),
    );
    return () => {
      gone = true;
    };
  }, [tries]);

  useEffect(() => {
    if (!open || !library) return;
    let gone = false;
    setText('');
    setTextError('');
    readSkill(open, library.sources[open.source]).then(
      (got) => !gone && setText(got),
      (err) => !gone && setTextError(errorText(err)),
    );
    return () => {
      gone = true;
    };
  }, [open, library]);

  const found = useMemo(
    () => (library ? searchLibrary(library.skills, query, source === '' ? null : Number(source)) : []),
    [library, query, source],
  );

  if (!library) {
    return failed ? (
      <div className="alert-box" role="alert">
        <span>{t('Could not load the library: {error}', { error: failed })}</span>
        <button type="button" className="btn btn-sm" onClick={() => setTries((n) => n + 1)}>
          {t('Try again')}
        </button>
      </div>
    ) : (
      <p className="field-hint" role="status">
        {t('Loading the library...')}
      </p>
    );
  }

  const picked = source === '' ? null : library.sources[Number(source)];
  const missing =
    picked && !query.trim() && found.length <= ALL_AT_ONCE ? found.filter((s) => standing(s, picked, skills) === 'new') : [];

  const addAll = async () => {
    if (!picked) return;
    const yes = await confirm({
      title: t('Add {count} skills?', { count: missing.length }),
      body: t('All skills of {name} that you do not have yet are added. Skills of yours with the same name stay as they are.', { name: picked.name }),
      action: t('Add all'),
    });
    if (!yes) return;
    let done = 0;
    const failed: string[] = [];
    for (const skill of missing) {
      setAdding(t('{done} of {count}', { done: done + 1, count: missing.length }));
      try {
        const body = await readSkill(skill, picked);
        await cmd('skill.put', { name: skill.name, description: skill.description, body: bodyToSave(body, skill, picked) });
        done += 1;
      } catch (err) {
        failed.push(`${skill.name}: ${errorText(err)}`);
      }
    }
    setAdding('');
    onAdded();
    if (done) pushToast(t('Skills added'), t('{done} of {count}', { done, count: missing.length }), 'ok');
    if (failed.length) pushToast(t('Could not add {count} skills', { count: failed.length }), failed.slice(0, 3).join('. '), 'bad');
  };

  const add = async (skill: LibrarySkill) => {
    const from = library.sources[skill.source];
    const was = standing(skill, from, skills);
    if (was === 'other') {
      const yes = await confirm({
        title: t('Replace your skill {name}?', { name: skill.name }),
        body: t('You already have another skill with this name. Its text is replaced.'),
        action: t('Replace skill'),
      });
      if (!yes) return;
    }
    setAdding(skill.name);
    try {
      const body = open === skill && text ? text : await readSkill(skill, from);
      await cmd('skill.put', { name: skill.name, description: skill.description, body: bodyToSave(body, skill, from) });
      setOpen(null);
      onAdded();
      pushToast(t('Skill added'), t('All your agents can use {name} now.', { name: skill.name }), 'ok');
    } catch (err) {
      pushToast(t('Could not add the skill'), errorText(err), 'bad');
    } finally {
      setAdding('');
    }
  };

  const addButton = (skill: LibrarySkill, primary = false) =>
    standing(skill, library.sources[skill.source], skills) === 'added' ? (
      <span className="badge badge-ok">
        <Check size={12} />
        {t('Added')}
      </span>
    ) : (
      <button
        type="button"
        className={`btn btn-sm ${primary ? 'btn-primary' : ''}`}
        disabled={Boolean(adding) || (primary && !text)}
        aria-label={t('Add skill {name}', { name: skill.name })}
        onClick={() => add(skill)}
      >
        <Plus size={13} />
        <span>{adding === skill.name ? t('Adding...') : t('Add')}</span>
      </button>
    );

  return (
    <>
      <div className="library-bar">
        <div className="search-wrap">
          <Search size={14} />
          <input
            type="search"
            className="search-input"
            aria-label={t('Search skills')}
            placeholder={t('Search skills, such as pdf or review')}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShown(PAGE);
            }}
          />
        </div>
        <select
          className="select"
          aria-label={t('Collection')}
          value={source}
          onChange={(e) => {
            setSource(e.target.value);
            setShown(PAGE);
          }}
        >
          <option value="">{t('All collections')}</option>
          {library.sources.map((s, n) => (
            <option key={s.name} value={n}>
              {s.name}
            </option>
          ))}
        </select>
        {missing.length > 1 && (
          <button type="button" className="btn" disabled={Boolean(adding)} onClick={addAll}>
            <Plus size={14} />
            <span>{adding ? t('Adding...') : t('Add all {count}', { count: missing.length })}</span>
          </button>
        )}
      </div>
      <p className="field-hint" style={{ margin: 0 }} role="status">
        {found.length === 1 ? t('1 skill') : t('{count} skills', { count: found.length })}
        {'. '}
        {t('Others wrote these. Read a skill before you add it, because your agents follow what it says.')}
      </p>

      {found.length === 0 && (
        <div className="empty-state">
          <strong>{t('No skill matches your search')}</strong>
        </div>
      )}
      <div className="grid-2">
        {found.slice(0, shown).map((skill) => (
          <div key={`${skill.source}/${skill.path ?? skill.name}`} className="panel-card library-card">
            <div>
              <strong className="mono">{skill.name}</strong>
              <div className="field-hint">{library.sources[skill.source].name}</div>
            </div>
            <p className="library-about">{skill.description}</p>
            <div className="library-actions">
              <button type="button" className="btn btn-sm" aria-label={t('Read skill {name}', { name: skill.name })} onClick={() => setOpen(skill)}>
                {t('Read')}
              </button>
              {addButton(skill)}
            </div>
          </div>
        ))}
      </div>
      {found.length > shown && (
        <div>
          <button type="button" className="btn btn-sm" onClick={() => setShown((n) => n + PAGE)}>
            {t('Show more')}
          </button>
        </div>
      )}

      {open && (
        <Dialog title={open.name} onClose={() => setOpen(null)} busy={Boolean(adding)} width={720}>
          <p className="library-lead" tabIndex={0}>{open.description}</p>
          {open.extra ? (
            <p className="field-hint" style={{ margin: 0 }}>
              {t('This skill has more files on GitHub. Only its text is added, with the address where an agent finds the rest.')}
            </p>
          ) : null}
          {textError ? (
            <div className="alert-box" role="alert">
              {t('Could not read this skill: {error}', { error: textError })}
            </div>
          ) : (
            <pre className="action-card-code library-text" tabIndex={0}>
              {text || t('Loading the text...')}
            </pre>
          )}
          <div className="library-actions">
            {pageOf(open, library.sources[open.source]) ? (
              <a className="btn btn-sm" href={pageOf(open, library.sources[open.source])} target="_blank" rel="noopener noreferrer">
                <ExternalLink size={13} />
                <span>{t('View on GitHub')}</span>
              </a>
            ) : (
              <span className="field-hint">{library.sources[open.source].name}</span>
            )}
            {addButton(open, true)}
          </div>
        </Dialog>
      )}
      {node}
    </>
  );
};
