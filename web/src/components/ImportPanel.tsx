import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Download, FolderSearch, Info, RefreshCw } from 'lucide-react';
import type { ImportCounts, ImportRunResult, ImportSourceScan } from '../types/protocol';
import { errorText } from '../lib/format';
import { useWeave } from '../state/store';
import { useConfirm } from './ui';
import { serverText, t } from '../i18n';

function countEntries(counts?: ImportCounts): { label: string; value: number }[] {
  if (!counts) return [];
  const items: [keyof ImportCounts, string][] = [
    ['agents', t('Agents')],
    ['conversations', t('Conversations')],
    ['messages', t('Messages')],
    ['memories', t('Memories')],
    ['routines', t('Routines')],
    ['skills', t('Skills')],
    ['mcp', t('MCP servers')],
    ['tables', t('Tables')],
    ['rows', t('Table rows')],
    ['files', t('Files')],
    ['folders', t('Folders')],
  ];
  return items
    .map(([key, label]) => ({ label, value: Number(counts[key] || 0) }))
    .filter((entry) => entry.value > 0);
}

/** Owner-only import flow for OpenBot and Grok Bot (`import.scan` and `import.run`). */
export const ImportPanel: React.FC = () => {
  const { isOwner, cmd, pushToast } = useWeave();
  const { confirm, node: confirmNode } = useConfirm();

  const [openbotPath, setOpenbotPath] = useState('');
  const [grokbotPath, setGrokbotPath] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const [sources, setSources] = useState<ImportSourceScan[]>([]);
  const [carryProvider, setCarryProvider] = useState(false);
  const [runningFrom, setRunningFrom] = useState('');
  const [results, setResults] = useState<Record<string, ImportRunResult>>({});

  const runScan = useCallback(
    async (customOpenbot?: string, customGrokbot?: string) => {
      setScanning(true);
      setScanError('');
      try {
        const ob = (customOpenbot ?? openbotPath).trim();
        const gb = (customGrokbot ?? grokbotPath).trim();
        const res = await cmd<{ sources?: ImportSourceScan[] }>('import.scan', {
          ...(ob ? { openbot: ob } : {}),
          ...(gb ? { grokbot: gb } : {}),
        });
        setSources(res?.sources || []);
        // Never leave carry_provider ticked across scans.
        setCarryProvider(false);
      } catch (err) {
        setScanError(errorText(err, t('Could not scan for importable data.')));
      } finally {
        setScanning(false);
      }
    },
    [cmd, openbotPath, grokbotPath]
  );

  useEffect(() => {
    if (!isOwner) return;
    void runScan('', '');
    // Initial scan on mount with default locations.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOwner]);

  if (!isOwner) {
    return (
      <div className="panel-card">
        <strong style={{ fontSize: 'var(--text-md)' }}>{t('Owner access required')}</strong>
        <p className="field-hint" style={{ margin: 0 }}>
          {t('Only the server owner can import data from OpenBot or Grok Bot.')}
        </p>
      </div>
    );
  }

  const handleImport = async (source: ImportSourceScan) => {
    const customPath = (source.from === 'openbot' ? openbotPath : grokbotPath).trim();
    const withProvider = source.from === 'openbot' && Boolean(source.provider) && carryProvider;
    const yes = await confirm({
      title: t('Import from {name}?', { name: source.name }),
      body: withProvider
        ? t('Weave will import {summary} without modifying the original folder, and also copy OpenBot\'s Claude provider settings into Claude Agent.', {
            summary: source.text || t('the found items'),
          })
        : t('Weave will import {summary} read-only without changing the original folder. Existing items with the same name stay untouched.', {
            summary: source.text || t('the found items'),
          }),
      action: t('Start import'),
    });
    if (!yes) return;

    setRunningFrom(source.from);
    try {
      const res = await cmd<ImportRunResult>('import.run', {
        from: source.from,
        ...(customPath ? { path: customPath } : {}),
        ...(withProvider ? { carry_provider: true } : {}),
      });
      if (res) {
        setResults((prev) => ({ ...prev, [source.from]: res }));
      }
      pushToast(t('Import finished'), res?.text ? serverText(res.text) : source.name, 'ok');
    } catch (err) {
      pushToast(t('Import failed'), errorText(err), 'bad');
    } finally {
      setRunningFrom('');
    }
  };

  return (
    <div className="import-stack">
      <div className="alert-box info">
        <Info size={16} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>{t('Running Weave in Docker?')}</strong>
          <p className="field-hint" style={{ margin: '4px 0 0' }}>
            {t('Inside Docker, Weave cannot see your OpenBot or Grok Bot folders on the host computer by default. Mount or copy a read-only copy of that data folder into the Weave container first, then enter its server path below. Secrets and vault passwords are never imported.')}
          </p>
        </div>
      </div>

      <form
        className="panel-card"
        onSubmit={(e) => {
          e.preventDefault();
          void runScan();
        }}
      >
        <div className="import-head">
          <div>
            <h2 className="panel-title">{t('Scan for OpenBot and Grok Bot')}</h2>
            <p className="field-hint" style={{ margin: 0 }}>
              {t('Leave a path empty to check the default location on this server, or enter a mounted folder path.')}
            </p>
          </div>
          <button type="submit" className="btn btn-sm btn-primary" disabled={scanning}>
            {scanning ? <RefreshCw size={13} className="spin" aria-hidden="true" /> : <FolderSearch size={13} aria-hidden="true" />}
            <span>{scanning ? t('Scanning...') : t('Scan')}</span>
          </button>
        </div>

        <div className="grid-2">
          <div className="field">
            <label className="field-label" htmlFor="import-openbot-path">
              {t('OpenBot folder on server (optional)')}
            </label>
            <input
              id="import-openbot-path"
              className="input mono"
              value={openbotPath}
              onChange={(e) => setOpenbotPath(e.target.value)}
              placeholder="/data/import/openbot"
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="import-grokbot-path">
              {t('Grok Bot folder on server (optional)')}
            </label>
            <input
              id="import-grokbot-path"
              className="input mono"
              value={grokbotPath}
              onChange={(e) => setGrokbotPath(e.target.value)}
              placeholder="/data/import/grokbot"
            />
          </div>
        </div>

        {scanError && (
          <div className="alert-box" role="alert">
            {scanError}
          </div>
        )}
      </form>

      <div className="import-sources">
        {sources.map((src) => {
          const entries = countEntries(src.counts);
          const report = results[src.from];
          const busy = runningFrom === src.from;
          return (
            <section key={src.from} className="panel-card" data-import-source={src.from}>
              <div className="import-head">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <h3 className="panel-title" style={{ margin: 0 }}>{src.name}</h3>
                    <span className={`badge ${src.found ? 'badge-ok' : ''}`}>
                      {src.found ? t('Found') : t('Not found')}
                    </span>
                  </div>
                  {src.where && <span className="field-hint mono">{src.where}</span>}
                </div>
                {src.found && (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    disabled={Boolean(runningFrom)}
                    onClick={() => void handleImport(src)}
                  >
                    <Download size={13} aria-hidden="true" />
                    <span>{busy ? t('Importing...') : t('Import')}</span>
                  </button>
                )}
              </div>

              {!src.found ? (
                <p className="field-hint" style={{ margin: 0 }}>
                  {src.why ? serverText(src.why) : t('No data folder was found at this path.')}
                </p>
              ) : (
                <>
                  {src.text && <p style={{ margin: 0, fontSize: 'var(--text-md)' }}>{serverText(src.text)}</p>}
                  {entries.length > 0 && (
                    <div className="import-counts">
                      {entries.map((e) => (
                        <span key={e.label} className="badge tabular">
                          {e.label}: {e.value}
                        </span>
                      ))}
                    </div>
                  )}

                  {src.from === 'openbot' && src.provider && (
                    <div className="import-provider-box">
                      <p className="field-hint" style={{ margin: 0 }}>
                        {src.provider.text || t('OpenBot has a custom Claude provider configured.')}
                      </p>
                      <label className="check-row">
                        <input
                          type="checkbox"
                          checked={carryProvider}
                          onChange={(e) => setCarryProvider(e.target.checked)}
                        />
                        <span>{t('Also carry over OpenBot\'s Claude provider and key to Claude Agent (off by default)')}</span>
                      </label>
                    </div>
                  )}
                </>
              )}

              {report && (
                <div className="import-report" role="status">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <CheckCircle2 size={15} style={{ color: 'var(--ok)' }} aria-hidden="true" />
                    <strong>{t('Server import report')}</strong>
                  </div>
                  {report.text && <p style={{ margin: 0, fontSize: 'var(--text-sm)' }}>{serverText(report.text)}</p>}
                  {countEntries(report.came).length > 0 && (
                    <div className="import-counts">
                      <span className="field-hint">{t('Imported now:')}</span>
                      {countEntries(report.came).map((e) => (
                        <span key={e.label} className="badge badge-ok tabular">
                          {e.label}: {e.value}
                        </span>
                      ))}
                    </div>
                  )}
                  {countEntries(report.already).length > 0 && (
                    <div className="import-counts">
                      <span className="field-hint">{t('Already present:')}</span>
                      {countEntries(report.already).map((e) => (
                        <span key={e.label} className="badge tabular">
                          {e.label}: {e.value}
                        </span>
                      ))}
                    </div>
                  )}
                  {report.provider && (
                    <p className="field-hint" style={{ margin: 0 }}>
                      {report.provider.carried
                        ? t('Provider carried over to {program} ({endpoint}).', {
                            program: report.provider.program || 'claude',
                            endpoint: report.provider.endpoint || t('default endpoint'),
                          })
                        : serverText(report.provider.why) || t('Provider was not carried over.')}
                    </p>
                  )}
                  {report.not && report.not.length > 0 && (
                    <div className="import-notes">
                      <strong style={{ fontSize: 'var(--text-sm)' }}>{t('Skipped or adjusted')}</strong>
                      <ul>
                        {report.not.map((line, i) => (
                          <li key={i}>{serverText(line)}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>
      {confirmNode}
    </div>
  );
};
