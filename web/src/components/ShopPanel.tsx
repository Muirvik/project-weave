import React, { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, ExternalLink, Search } from 'lucide-react';
import { errorText } from '../lib/format';
import { useWeave } from '../state/store';
import type { ShopExample, ShopPackage } from '../types/protocol';
import { Dialog, LoadNote, useConfirm, useLoad } from './ui';
import { SetAction, SetGroup } from './SettingRows';
import { WeftViewBlock } from './WeftViewBlock';
import { msg, serverText, t } from '../i18n';

const Example: React.FC<{ example?: ShopExample | null }> = ({ example }) =>
  example?.view ? (
    // A picture of what it draws: nothing in it can be pressed.
    <div className="shop-example" inert>
      <WeftViewBlock view={example.view} reply={false} />
    </div>
  ) : (
    <div className="shop-example empty">{example ? t('This example could not be drawn.') : t('No examples')}</div>
  );

const Author: React.FC<{ item: ShopPackage }> = ({ item }) => (
  <>
    {item.author}
    {item.verified && <BadgeCheck size={12} role="img" aria-label={t('Verified maker')} />}
  </>
);

const PackageDialog: React.FC<{ item: ShopPackage; onClose: () => void; onChanged: () => void }> = ({ item, onClose, onChanged }) => {
  const { cmd, pushToast } = useWeave();
  const { confirm, node } = useConfirm();
  const [full, setFull] = useState<ShopPackage>(item);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState('');
  const load = useLoad(
    useCallback(async () => {
      const res = await cmd<ShopPackage>('shop.package', { name: item.name });
      if (res?.name) setFull(res);
    }, [cmd, item.name])
  );

  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await work();
      onChanged();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  const install = () =>
    act(async () => {
      const res = await cmd<ShopPackage>('shop.install', { name: item.name });
      setFull((prev) => ({ ...prev, installed: res?.version || prev.version }));
      pushToast(t('Installed'), t('Every agent of yours can use {name} now.', { name: item.name }), 'ok');
    });
  const remove = async () => {
    const yes = await confirm({
      title: t('Remove {name}?', { name: item.name }),
      body: t('Your agents can no longer draw with it. You can install it again later.'),
      action: t('Remove'),
    });
    if (!yes) return;
    await act(async () => {
      await cmd('shop.remove', { name: item.name });
      setFull((prev) => ({ ...prev, installed: '' }));
    });
  };
  const report = (e: React.FormEvent) => {
    e.preventDefault();
    void act(async () => {
      await cmd('shop.report', { name: item.name, ...(full.version ? { version: full.version } : {}), reason: reason.trim() });
      setReporting(false);
      setReason('');
      pushToast(t('Report sent'), item.name, 'ok');
    });
  };

  const examples = full.examples?.length ? full.examples : full.preview ? [full.preview] : [];
  return (
    <Dialog title={full.name} onClose={onClose} width={560} dirty={Boolean(reason)}>
      <div className="modal-form spool-dialog">
        <p>{full.description}</p>
        <span className="field-hint shop-by">
          <Author item={full} />
          {full.version && <span>{t('Version {version}', { version: full.version })}</span>}
          <span>{t('For every agent of yours')}</span>
        </span>
        {examples.slice(0, 4).map((example, index) => <Example key={example.name || index} example={example} />)}
        <LoadNote load={load} empty={!examples.length} what={msg('this package')} />
        {(full.can_do || []).length > 0 && (
          <div>
            <h3 className="panel-title">{t('What it can do')}</h3>
            <ul className="shop-can">{full.can_do!.map((line) => <li key={line}>{serverText(line)}</li>)}</ul>
          </div>
        )}
        <span className="field-hint shop-by">
          {full.license && <span>{t('License {license}', { license: full.license })}</span>}
          <a href={`https://loom.rip/shop/${encodeURIComponent(full.name)}`} target="_blank" rel="noopener noreferrer">
            {t('View in the shop')} <ExternalLink size={11} aria-hidden="true" />
          </a>
          {!reporting && <button type="button" className="link-btn" onClick={() => setReporting(true)}>{t('Report')}</button>}
        </span>
        {reporting && (
          <form className="field" onSubmit={report}>
            <label className="field-label" htmlFor="shop-reason">{t('What is wrong with it')}</label>
            <textarea id="shop-reason" className="textarea" value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} />
            <span className="field-hint">{t('This goes to the makers of the Loom shop.')}</span>
            <div className="modal-foot">
              <button type="button" className="btn btn-sm" onClick={() => { setReporting(false); setReason(''); }}>{t('Cancel')}</button>
              <button type="submit" className="btn btn-sm" disabled={busy || !reason.trim()}>{t('Send report')}</button>
            </div>
          </form>
        )}
        {error && <div className="alert-box" role="alert">{error}</div>}
        <div className="modal-foot">
          {full.installed ? (
            <button type="button" className="btn btn-danger" disabled={busy} onClick={() => void remove()}>{t('Remove')}</button>
          ) : (
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void install()}>{busy ? t('Installing...') : t('Install')}</button>
          )}
        </div>
      </div>
      {node}
    </Dialog>
  );
};

const InstalledPackages: React.FC = () => {
  const { cmd, spoolsNews } = useWeave();
  const [list, setList] = useState<ShopPackage[]>([]);
  const [open, setOpen] = useState<ShopPackage | null>(null);
  const load = useLoad(
    useCallback(async () => {
      void spoolsNews;
      const res = await cmd<{ packages?: ShopPackage[] }>('shop.installed');
      setList(res?.packages || []);
    }, [cmd, spoolsNews])
  );
  if (!list.length && !load.error) return null;
  return (
    <>
      <LoadNote load={load} empty={!list.length} what={msg('the shop')} />
      {list.length > 0 && (
        <SetGroup title={t('From the shop')}>
          {list.map((p) => <SetAction key={p.name} label={p.name} about={p.description} value={p.version} onClick={() => setOpen({ ...p, installed: p.version })} />)}
        </SetGroup>
      )}
      {open && <PackageDialog item={open} onClose={() => setOpen(null)} onChanged={load.reload} />}
    </>
  );
};

/** The shop: ready-made parts that agents draw with. */
export const ShopPanel: React.FC<{ installedOnly?: boolean }> = ({ installedOnly }) => (installedOnly ? <InstalledPackages /> : <Shop />);

const Shop: React.FC = () => {
  const { cmd } = useWeave();
  const [typed, setTyped] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [newest, setNewest] = useState(false);
  const [list, setList] = useState<ShopPackage[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [moreBusy, setMoreBusy] = useState(false);
  const [moreError, setMoreError] = useState('');
  const [open, setOpen] = useState<ShopPackage | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(typed.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [typed]);

  const search = useCallback(
    (offset?: number) =>
      cmd<{ packages?: ShopPackage[]; categories?: (string | { name: string })[]; next?: number }>('shop.search', {
        ...(query ? { query } : {}),
        ...(category ? { category } : {}),
        ...(newest ? { sort: 'new' } : {}),
        ...(offset ? { offset } : {}),
      }),
    [category, cmd, newest, query]
  );
  // Only the last question counts: an answer that comes late may not replace it.
  const turn = React.useRef(0);
  const load = useLoad(
    useCallback(async () => {
      const mine = ++turn.current;
      const res = await search();
      if (mine !== turn.current) return;
      setList(res?.packages || []);
      setNext(res?.next || null);
      if (res?.categories?.length) setCategories(res.categories.map((c) => (typeof c === 'string' ? c : c.name)));
    }, [search])
  );
  const more = async () => {
    const mine = turn.current;
    setMoreBusy(true);
    setMoreError('');
    try {
      const res = await search(next || 0);
      if (mine !== turn.current) return;
      setList((prev) => [...prev, ...(res?.packages || []).filter((p) => !prev.some((x) => x.name === p.name))]);
      setNext(res?.next || null);
    } catch (err) {
      setMoreError(errorText(err));
    } finally {
      setMoreBusy(false);
    }
  };

  return (
    <>
      <div className="shop-bar">
        <div className="search-wrap">
          <Search size={15} aria-hidden="true" />
          <input type="search" className="input" value={typed} placeholder={t('Search the shop')} aria-label={t('Search the shop')} onChange={(e) => setTyped(e.target.value)} />
        </div>
        <select className="select" aria-label={t('Order')} value={newest ? 'new' : 'popular'} onChange={(e) => setNewest(e.target.value === 'new')}>
          <option value="popular">{t('Popular')}</option>
          <option value="new">{t('New')}</option>
        </select>
        <select className="select" aria-label={t('Category')} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">{t('All')}</option>
          {categories.map((c) => <option key={c} value={c}>{serverText(c)}</option>)}
        </select>
      </div>
      <LoadNote load={load} empty={!list.length} what={msg('the shop')} />
      {!list.length && !load.loading && !load.error && <p className="field-hint">{t('Nothing found')}</p>}
      <div className="shop-grid" aria-busy={load.loading}>
        {list.map((p) => (
          <article key={p.name} className="shop-card">
            <Example example={p.preview || p.examples?.[0]} />
            <button type="button" className="shop-open" onClick={() => setOpen(p)}>
              <strong>{p.name}</strong>
              <small><Author item={p} />{p.installed && <span>{t('Installed')}</span>}</small>
            </button>
          </article>
        ))}
      </div>
      {moreError && <div className="alert-box" role="alert">{moreError}</div>}
      {next !== null && <div><button type="button" className="btn btn-sm" disabled={moreBusy} onClick={() => void more()}>{moreBusy ? t('Loading...') : t('Show more')}</button></div>}
      {open && <PackageDialog item={open} onClose={() => setOpen(null)} onChanged={load.reload} />}
    </>
  );
};
