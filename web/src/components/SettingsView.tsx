import React, { useState } from 'react';
import { Menu } from 'lucide-react';
import { errorText } from '../lib/format';
import { useWeave } from '../state/store';
import type { Agent, Defaults } from '../types/protocol';
import { LoadNote, TabPanel, Tabs, useLoad } from './ui';
import { AgentAccessPanel } from './AgentAccessPanel';
import { BrainDefaults } from './BrainDefaults';
import { AgentSettingsPanel } from './AgentSettingsPanel';
import { ChatSettings } from './ChatSettings';
import { EmojiSettings } from './EmojiSettings';
import { SoundSettings } from './SoundSettings';
import { ImportPanel } from './ImportPanel';
import { SharedLinksPanel } from './SharedLinksPanel';
import { VoiceSettings } from './VoiceSettings';
import { msg, t } from '../i18n';

type SwitchName = 'memory' | 'memory_review' | 'auto_title' | 'auto_threads';

const MEMORY: { id: SwitchName; label: string; about: string }[] = [
  {
    id: 'memory',
    label: msg('Memory'),
    about: msg('Agents keep notes. Essential notes are there at every start, and they search the rest when needed.'),
  },
  {
    id: 'memory_review',
    label: msg('Look back for lessons'),
    about: msg('When a chat pauses, the agent checks in the background if something is worth remembering.'),
  },
];

const THREADS: { id: SwitchName; label: string; about: string }[] = [
  {
    id: 'auto_threads',
    label: msg('New subject, new thread'),
    about: msg('Start about something else in the main chat and the agent opens a thread for it, with a link.'),
  },
  {
    id: 'auto_title',
    label: msg('Automatic titles'),
    about: msg('A thread gets a short title from its first message. A title of your own stays.'),
  },
];

const DAYS = [0, 7, 14, 30, 90, 180, 365];

const daysText = (days: number) => (days === 0 ? t('Never') : t('After {days} days', { days }));

const Row: React.FC<{ id: string; label: string; about?: string; mono?: boolean; children: React.ReactNode }> = ({
  id,
  label,
  about,
  mono,
  children,
}) => (
  <div className="setting-row">
    <div>
      <label htmlFor={id}>
        <strong className={mono ? 'mono' : undefined}>{label}</strong>
      </label>
      {about && <div className="field-hint">{about}</div>}
    </div>
    {children}
  </div>
);

/** What agents do by themselves, for every agent at once or for one of them. */
export const SettingsView: React.FC<{ onOpenMenu: () => void }> = ({ onOpenMenu }) => {
  const {
    agents,
    defaults,
    skills,
    mcpServers,
    isOwner,
    settingsAgent,
    settingsTab,
    setSettingsTab,
    openSettings,
    setSection,
    refreshDefaults,
    refreshSkills,
    refreshMcp,
    cmd,
    pushToast,
  } = useWeave();
  const [saving, setSaving] = useState('');
  const defaultsLoad = useLoad(refreshDefaults);
  const skillLoad = useLoad(refreshSkills);
  const mcpLoad = useLoad(refreshMcp);

  const agent = agents.find((a) => a.id === settingsAgent) || null;
  const open = agents.filter((a) => !a.private);

  const save = async (what: string, name: string, args: Record<string, unknown>, after?: () => void) => {
    setSaving(what);
    try {
      await cmd(name, args);
      after?.();
    } catch (err) {
      pushToast(t('Could not save the setting'), errorText(err), 'bad');
    } finally {
      setSaving('');
    }
  };
  const put = (key: keyof Defaults, value: unknown) => save(key, 'defaults.put', { [key]: value }, defaultsLoad.reload);

  const switchRow = ({ id, label, about }: (typeof MEMORY)[number]) => (
    <Row key={id} id={`set-${id}`} label={t(label)} about={t(about)}>
      <input id={`set-${id}`} type="checkbox" role="switch" disabled={saving === id} checked={defaults[id]} onChange={(e) => put(id, e.target.checked)} />
    </Row>
  );

  const days = [...new Set([...DAYS, defaults.archive_days])].sort((a, b) => a - b);
  const off = new Set(defaults.skills_off);
  const setSkill = (name: string, on: boolean) => {
    const next = new Set(off);
    if (on) next.delete(name);
    else next.add(name);
    return put('skills_off', [...next].sort());
  };
  const hasServer = (a: Agent, server: (typeof mcpServers)[number]) => Boolean(server.agents?.includes(a.id));

  const tab = !isOwner && (settingsTab === 'import' || settingsTab === 'access') ? 'general' : settingsTab;

  return (
    <div className="main-stage">
      <header className="topbar">
        <div className="topbar-left">
          <button type="button" className="btn-icon mobile-menu-btn" onClick={onOpenMenu} aria-label={t('Open navigation')}>
            <Menu size={18} />
          </button>
          <div className="topbar-title-wrap">
            <h1 className="topbar-title">{t('Settings')}</h1>
            <span className="topbar-sub">{t('Memory, threads, skills and tools, for all agents or for one')}</span>
          </div>
        </div>
      </header>

      <div className="page-scroll">
        <div className="page-inner">
          <Tabs
            name="settings"
            label={t('Settings sections')}
            className="filter-pills"
            tabClassName="pill-btn"
            value={tab}
            onChange={(next) => setSettingsTab(next as typeof settingsTab)}
            tabs={[
              { id: 'general', label: t('General') },
              { id: 'chat', label: t('Chat') },
              { id: 'emoji', label: t('Emoji') },
              { id: 'sounds', label: t('Sounds') },
              ...(isOwner ? [{ id: 'access', label: t('Agent access') }] : []),
              { id: 'voice', label: t('Voice') },
              { id: 'shares', label: t('Shared links') },
              ...(isOwner ? [{ id: 'import', label: t('Import') }] : []),
            ]}
          />

          <TabPanel name="settings" value={tab} className="tab-panel">
          {tab === 'chat' ? (
            <ChatSettings
              defaults={defaults}
              onDefault={async (key, value) => {
                await cmd('defaults.put', { [key]: value });
                await refreshDefaults();
              }}
            />
          ) : tab === 'emoji' ? (
            <EmojiSettings />
          ) : tab === 'sounds' ? (
            <SoundSettings />
          ) : tab === 'import' ? (
            <ImportPanel />
          ) : tab === 'access' ? (
            <AgentAccessPanel />
          ) : tab === 'voice' ? (
            <VoiceSettings />
          ) : tab === 'shares' ? (
            <SharedLinksPanel />
          ) : (
            <>
          <div className="field">
            <label className="field-label" htmlFor="set-agent">
              {t('Settings for')}
            </label>
            <select id="set-agent" className="select" value={agent?.id || ''} onChange={(e) => openSettings(e.target.value)}>
              <option value="">{t('All agents')}</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <span className="field-hint">
              {agent
                ? t('Only for {name}. What you do not change here follows the settings for all agents.', { name: agent.name })
                : t('Every agent follows these, except where you gave one a setting of its own.')}
            </span>
          </div>

          {agent ? <AgentSettingsPanel key={agent.id} agent={agent} /> : (<>
          <LoadNote load={defaultsLoad} empty={false} what={msg('the settings')} />

          <BrainDefaults />

          <section className="panel-card">
            <h2 className="panel-title">{t('Memory')}</h2>
            <div>{MEMORY.map(switchRow)}</div>
          </section>

          <section className="panel-card">
            <h2 className="panel-title">{t('Threads and titles')}</h2>
            <div>
              {THREADS.map(switchRow)}
              <Row
                id="set-archive"
                label={t('Archive quiet threads')}
                about={t('A thread without new messages goes to the archive. Nothing is deleted, and a new message brings it back.')}
              >
                <select
                  id="set-archive"
                  className="select"
                  disabled={saving === 'archive_days'}
                  value={defaults.archive_days}
                  onChange={(e) => put('archive_days', Number(e.target.value))}
                >
                  {days.map((d) => (
                    <option key={d} value={d}>
                      {daysText(d)}
                    </option>
                  ))}
                </select>
              </Row>
            </div>
          </section>

          <section className="panel-card">
            <h2 className="panel-title">{t('Tools and memory apps')}</h2>
            <p className="field-hint" style={{ margin: 0 }}>
              {t('On gives a tool to every agent, also new ones. Secluded agents only get what you give them yourself.')}
            </p>
            <LoadNote load={mcpLoad} empty={mcpServers.length === 0} what={msg('MCP servers')} />
            <div className="setting-list">
              {mcpServers.map((s) => {
                const having = open.filter((a) => hasServer(a, s)).length;
                const on = open.length > 0 && having === open.length;
                return (
                  <Row
                    key={s.name}
                    id={`set-mcp-${s.name}`}
                    label={s.name}
                    mono
                    about={t('{count} of {all} agents have it', { count: having, all: open.length })}
                  >
                    <input
                      id={`set-mcp-${s.name}`}
                      type="checkbox"
                      role="switch"
                      disabled={saving === s.name}
                      checked={on}
                      onChange={(e) => save(s.name, 'mcp.agents', { name: s.name, agents: [], everyone: e.target.checked }, mcpLoad.reload)}
                    />
                  </Row>
                );
              })}
            </div>
            {mcpServers.length === 0 && !mcpLoad.loading && !mcpLoad.error && (
              <div>
                <p className="field-hint">{t('Nothing connected yet.')}</p>
                <button type="button" className="btn btn-sm" onClick={() => setSection('memory')}>
                  {t('See the memory apps')}
                </button>
              </div>
            )}
          </section>

          <section className="panel-card">
            <h2 className="panel-title">{t('Skills')}</h2>
            <p className="field-hint" style={{ margin: 0 }}>
              {t('Skills that are off stay saved, but agents do not see them.')}
            </p>
            <LoadNote load={skillLoad} empty={skills.length === 0} what={msg('skills')} />
            <div className="setting-list" tabIndex={skills.length > 6 ? 0 : undefined}>
              {skills.map((s) => (
                <Row key={s.name} id={`set-skill-${s.name}`} label={s.name} mono about={s.description}>
                  <input
                    id={`set-skill-${s.name}`}
                    type="checkbox"
                    role="switch"
                    disabled={saving === 'skills_off'}
                    checked={!off.has(s.name)}
                    onChange={(e) => setSkill(s.name, e.target.checked)}
                  />
                </Row>
              ))}
            </div>
            {skills.length === 0 && !skillLoad.loading && !skillLoad.error && (
              <div>
                <p className="field-hint">{t('No skills yet')}</p>
                <button type="button" className="btn btn-sm" onClick={() => setSection('memory')}>
                  {t('Open the skill library')}
                </button>
              </div>
            )}
          </section>
            </>)}
            </>
          )}
          </TabPanel>
        </div>
      </div>
    </div>
  );
};
