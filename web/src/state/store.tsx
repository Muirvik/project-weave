import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AcpProgram,
  ActiveRun,
  ActivityEntry,
  Agent,
  AccountPool,
  ApprovalRequest,
  BrowserState,
  Conversation,
  Defaults,
  DeviceItem,
  GroupFolder,
  InviteItem,
  LinkAsk,
  McpServerItem,
  MemoryItem,
  Message,
  ProgramUsage,
  MovedNotice,
  RoutineItem,
  SecretItem,
  SkillItem,
  ToolCallState,
  UploadedFile,
  UserItem,
  WelcomeFrame,
} from '../types/protocol';
import { fetchServerInfo, logoutDevice, uploadFile } from '../lib/api';
import { createDemoDataset, demoBrainConfig, demoOptions, demoPickerFor, type DemoMove } from '../lib/demo';
import { clearDrafts, draftPrint, getDraft, patchDraft } from '../lib/drafts';
import { browserTimeZone, errorText, randomId } from '../lib/format';
import { takeReturn } from '../lib/mcpSignIn';
import { clearFrame, clearFrames, setFrame } from '../lib/frames';
import { followMoved, readMoved } from '../lib/moved';
import { safeHttpUrl } from '../lib/url';
import { WeaveError, WeaveSocket, type WsConnectionStatus, type WsFrame } from '../lib/ws';
import {
  answerApproval,
  applyChatFrame,
  EMPTY_CHAT,
  mergePage,
  putMessage,
  snapshotChat,
  type ChatState,
} from './chat';
import { serverText, t, useLang, type Lang } from '../i18n';

export type NavSection = 'chat' | 'secrets' | 'routines' | 'memory' | 'brains' | 'people' | 'activity' | 'settings';

export interface ToastNotice {
  id: string;
  title: string;
  body?: string;
  tone?: 'info' | 'ok' | 'bad';
}

export interface SessionCreds {
  baseUrl: string;
  token: string;
  user: string;
  device: string;
  username?: string;
  /** The server's public key, kept from the first connection. */
  key?: string;
}

export interface MovedState {
  address: string | null;
  reason: string;
}

export interface SendOptions {
  cid?: string;
  files?: UploadedFile[];
  reply?: { message: string; quote?: string };
  answer?: Record<string, unknown>;
  form?: Record<string, unknown>;
}

interface WeaveContextValue {
  /** Here so every view is drawn again in the language somebody picks. */
  lang: Lang;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  session: SessionCreds | null;
  demoMode: boolean;
  worstCase: boolean;
  setWorstCase: (on: boolean) => void;
  startDemo: () => void;
  exitDemo: () => void;
  setSession: (s: SessionCreds) => void;
  signOut: () => Promise<void>;
  wsStatus: WsConnectionStatus;
  wsDetail: string;
  moved: MovedState | null;
  welcome: WelcomeFrame | null;
  isOwner: boolean;
  /** The owner and admins manage people and invites. */
  canManagePeople: boolean;
  sandboxesAvailable: boolean;

  section: NavSection;
  setSection: (s: NavSection) => void;
  /** Whose settings the settings page shows. Empty is every agent. */
  settingsAgent: string;
  openSettings: (agent: string) => void;
  memoryTab: 'memory' | 'apps' | 'skills' | 'library';
  setMemoryTab: (tab: 'memory' | 'apps' | 'skills' | 'library') => void;
  openMemory: (tab: 'memory' | 'apps' | 'skills' | 'library') => void;
  poolSwitches: Record<string, { from: string; to: string }>;

  agents: Agent[];
  defaults: Defaults;
  groups: GroupFolder[];
  conversations: Conversation[];
  activeConversationId: string | null;
  setActiveConversationId: (id: string | null) => void;
  messagesByConv: Record<string, Message[]>;
  moreByConv: Record<string, boolean>;
  runs: Record<string, ActiveRun>;
  tools: Record<string, ToolCallState>;
  approvals: Record<string, ApprovalRequest>;
  browserStates: Record<string, BrowserState>;
  linkAsks: LinkAsk[];

  secrets: SecretItem[];
  routines: RoutineItem[];
  memories: MemoryItem[];
  skills: SkillItem[];
  programs: AcpProgram[];
  mcpServers: McpServerItem[];
  users: UserItem[];
  invites: InviteItem[];
  devices: DeviceItem[];
  activity: ActivityEntry[];
  activityMore: boolean;

  toasts: ToastNotice[];
  pushToast: (title: string, body?: string, tone?: 'info' | 'ok' | 'bad') => void;
  dismissToast: (id: string) => void;

  cmd: <T = unknown>(name: string, args?: Record<string, unknown>) => Promise<T>;
  /** Runs a command and shows its error. Gives back whether it worked. */
  act: (name: string, args: Record<string, unknown>, failed: string) => Promise<boolean>;
  sendMessage: (conversationId: string, text: string, opts?: SendOptions) => Promise<void>;
  sendDraft: (conversationId: string) => Promise<boolean>;
  uploadToDraft: (conversationId: string, files: File[]) => Promise<void>;
  cancelRun: (runId: string) => Promise<void>;
  approveCall: (
    callId: string,
    allow: boolean,
    opts?: { always?: boolean; once?: boolean; every?: boolean }
  ) => Promise<boolean>;
  loadConversationMessages: (conversationId: string, beforeId?: string) => Promise<boolean>;

  refreshDefaults: () => Promise<void>;
  refreshSecrets: () => Promise<void>;
  refreshRoutines: () => Promise<void>;
  refreshMemories: () => Promise<void>;
  refreshSkills: () => Promise<void>;
  refreshBrains: () => Promise<void>;
  refreshMcp: () => Promise<void>;
  refreshPeople: () => Promise<void>;
  refreshDevices: () => Promise<void>;
  refreshActivity: (before?: string) => Promise<void>;
}

export const SESSION_KEY = 'weave.session.v1';
const THEME_KEY = 'weave.theme.v1';
const ACTIVITY_PAGE = 100;

/** What a new account starts with, until the server says. */
const FIRST_DEFAULTS: Defaults = {
  memory: true,
  memory_review: true,
  auto_title: true,
  auto_threads: true,
  archive_days: 30,
  skills_off: [],
};

/** Commands that download, start programs or ask other servers take longer than a normal answer. */
const SLOW_COMMANDS: Record<string, number> = {
  'acp.install': 15 * 60_000,
  'acp.update': 15 * 60_000,
  'acp.registry': 2 * 60_000,
  'acp.check': 3 * 60_000,
  'mcp.test': 3 * 60_000,
  'mcp.sign_in': 60_000,
  'mcp.signed_in': 3 * 60_000,
  'activity.export': 2 * 60_000,
  'browser.watch': 90_000,
};

const WeaveContext = createContext<WeaveContextValue | null>(null);

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage can be off or full. The session then lasts until the tab closes.
  }
}

function loadStoredSession(): SessionCreds | null {
  const raw = readStorage(SESSION_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SessionCreds;
    if (typeof parsed?.token === 'string' && parsed.token && typeof parsed.baseUrl === 'string') return parsed;
  } catch {
    // A broken entry means signing in again.
  }
  return null;
}

function urlFlag(name: string): boolean {
  return new URLSearchParams(window.location.search).get(name) === '1';
}

export const WeaveProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const lang = useLang();
  const [theme, setTheme] = useState<'dark' | 'light'>(() => (readStorage(THEME_KEY) === 'light' ? 'light' : 'dark'));

  const [session, setSessionState] = useState<SessionCreds | null>(() => loadStoredSession());
  const [demoMode, setDemoMode] = useState<boolean>(() => urlFlag('demo'));
  const [worstCase, setWorstCase] = useState<boolean>(() => import.meta.env.DEV && urlFlag('stress'));

  const [wsStatus, setWsStatus] = useState<WsConnectionStatus>('disconnected');
  const [wsDetail, setWsDetail] = useState('');
  const [moved, setMoved] = useState<MovedState | null>(null);
  const [welcome, setWelcome] = useState<WelcomeFrame | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [canManagePeople, setCanManagePeople] = useState(false);
  const [sandboxesAvailable, setSandboxesAvailable] = useState(false);

  const [section, setSection] = useState<NavSection>('chat');
  const [settingsAgent, setSettingsAgent] = useState('');
  const [memoryTab, setMemoryTab] = useState<'memory' | 'apps' | 'skills' | 'library'>('memory');
  const [poolSwitches, setPoolSwitches] = useState<Record<string, { from: string; to: string }>>({});
  const [agents, setAgents] = useState<Agent[]>([]);
  const [defaults, setDefaults] = useState<Defaults>(FIRST_DEFAULTS);
  const [groups, setGroups] = useState<GroupFolder[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [chat, setChat] = useState<ChatState>(EMPTY_CHAT);
  const [browserStates, setBrowserStates] = useState<Record<string, BrowserState>>({});
  const [linkAsks, setLinkAsks] = useState<LinkAsk[]>([]);

  const [secrets, setSecrets] = useState<SecretItem[]>([]);
  const [routines, setRoutines] = useState<RoutineItem[]>([]);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [programs, setPrograms] = useState<AcpProgram[]>([]);
  const [mcpServers, setMcpServers] = useState<McpServerItem[]>([]);
  const [users, setUsers] = useState<UserItem[]>([]);
  const [invites, setInvites] = useState<InviteItem[]>([]);
  const [devices, setDevices] = useState<DeviceItem[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [activityMore, setActivityMore] = useState(false);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const socketRef = useRef<WeaveSocket | null>(null);
  const seqRef = useRef<number>(0);
  const chatRef = useRef<ChatState>(EMPTY_CHAT);
  /** False while old events are replayed, so they don't pop up as news. */
  const syncedRef = useRef(false);
  /** Goes up with every reset, so late answers never land in another account. */
  const epochRef = useRef(0);

  const demoRef = useRef(demoMode);
  demoRef.current = demoMode;
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const agentsRef = useRef(agents);
  agentsRef.current = agents;
  const conversationsRef = useRef(conversations);
  conversationsRef.current = conversations;
  const frontRef = useRef(activeConversationId || '');
  frontRef.current = activeConversationId || '';

  const commitChat = useCallback((next: ChatState) => {
    if (next === chatRef.current) return;
    chatRef.current = next;
    setChat(next);
  }, []);

  /** Clears everything that belongs to one account. Theme is the only thing that stays. */
  const resetWorkspaceState = useCallback(() => {
    epochRef.current += 1;
    seqRef.current = 0;
    syncedRef.current = false;
    commitChat(EMPTY_CHAT);
    clearDrafts();
    clearFrames();
    setWsStatus('disconnected');
    setWsDetail('');
    setMoved(null);
    setWelcome(null);
    setIsOwner(false);
    setCanManagePeople(false);
    setSandboxesAvailable(false);
    setSection('chat');
    setSettingsAgent('');
    setMemoryTab('memory');
    setPoolSwitches({});
    setAgents([]);
    setDefaults(FIRST_DEFAULTS);
    setGroups([]);
    setConversations([]);
    setActiveConversationId(null);
    setBrowserStates({});
    setLinkAsks([]);
    setSecrets([]);
    setRoutines([]);
    setMemories([]);
    setSkills([]);
    setPrograms([]);
    setMcpServers([]);
    setUsers([]);
    setInvites([]);
    setDevices([]);
    setActivity([]);
    setActivityMore(false);
    setToasts([]);
  }, [commitChat]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    writeStorage(THEME_KEY, theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0B0B0C' : '#FFFFFF');
  }, [theme]);

  useEffect(() => {
    if (wsStatus !== 'connected') return;
    socketRef.current?.sendRaw({ t: 'device', active: !document.hidden, front: activeConversationId || '' });
  }, [activeConversationId, wsStatus]);

  const openSettings = useCallback((agent: string) => {
    setSettingsAgent(agent);
    setSection('settings');
  }, []);

  const openMemory = useCallback((tab: 'memory' | 'apps' | 'skills' | 'library') => {
    setMemoryTab(tab);
    setSection('memory');
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const pushToast = useCallback(
    (title: string, body?: string, tone: 'info' | 'ok' | 'bad' = 'info') => {
      const id = randomId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, title, body, tone }]);
      // An error stays long enough to read and act on.
      window.setTimeout(() => dismissToast(id), tone === 'bad' ? 10_000 : 5_200);
    },
    [dismissToast]
  );

  const hydrateDemo = useCallback(
    (stress: boolean) => {
      const d = createDemoDataset(stress);
      setWelcome({
        t: 'welcome',
        version: 2,
        loom: 'weave-0.1.0-preview',
        user: 'u_1',
        username: 'preview',
        device: 'd_1',
        seq: 42,
        has_password: true,
      });
      setIsOwner(true);
      setCanManagePeople(true);
      setSandboxesAvailable(true);
      setWsStatus('connected');
      setWsDetail(t('Local Preview'));
      setAgents(d.agents);
      setGroups(d.groups);
      setConversations(d.conversations);
      setDefaults({ ...FIRST_DEFAULTS, config: demoBrainConfig });
      commitChat({ ...EMPTY_CHAT, messagesByConv: d.messages, runs: d.runs, tools: d.tools, approvals: d.approvals });
      setSecrets(d.secrets);
      setRoutines(d.routines);
      setMemories(d.memories);
      setSkills(d.skills);
      setPrograms(d.programs);
      setMcpServers(d.mcpServers);
      setUsers(d.users);
      setInvites(d.invites);
      setDevices(d.devices);
      setActivity(d.activity);
      setActiveConversationId((cur) =>
        cur && d.conversations.some((c) => c.id === cur) ? cur : d.conversations[0]?.id || null
      );
    },
    [commitChat]
  );

  useEffect(() => {
    if (demoMode) hydrateDemo(worstCase);
    // The sample data is written in the chosen language too.
  }, [demoMode, worstCase, hydrateDemo, lang]);

  const startDemo = useCallback(() => {
    resetWorkspaceState();
    setDemoMode(true);
  }, [resetWorkspaceState]);

  const exitDemo = useCallback(() => {
    resetWorkspaceState();
    setDemoMode(false);
    if (urlFlag('demo')) window.history.replaceState(null, '', window.location.pathname);
  }, [resetWorkspaceState]);

  const setSession = useCallback(
    (s: SessionCreds) => {
      resetWorkspaceState();
      setDemoMode(false);
      writeStorage(SESSION_KEY, JSON.stringify(s));
      setSessionState(s);
    },
    [resetWorkspaceState]
  );

  /** Changes the address or key of the same sign-in, keeping what is on screen. */
  const amendSession = useCallback((patch: Partial<SessionCreds>) => {
    const cur = sessionRef.current;
    if (!cur) return;
    const next = { ...cur, ...patch };
    sessionRef.current = next;
    writeStorage(SESSION_KEY, JSON.stringify(next));
    setSessionState(next);
  }, []);

  const dropSession = useCallback(() => {
    socketRef.current?.stop();
    socketRef.current = null;
    writeStorage(SESSION_KEY, null);
    sessionRef.current = null;
    setSessionState(null);
    resetWorkspaceState();
  }, [resetWorkspaceState]);

  const signOut = useCallback(async () => {
    if (demoRef.current) {
      exitDemo();
      return;
    }
    const cur = sessionRef.current;
    dropSession();
    if (cur) await logoutDevice(cur.baseUrl, cur.token);
  }, [dropSession, exitDemo]);

  const demoMoves = useRef<Record<string, DemoMove>>({});
  const cmd = useCallback(
    async <T = unknown,>(name: string, args: Record<string, unknown> = {}): Promise<T> => {
      if (demoRef.current) {
        if (name === 'acp.picker') return demoPickerFor(demoMoves.current[String(args.conversation || '')], String(args.agent || '')) as T;
        if (name === 'acp.models') return { options: demoOptions(String(args.program || ''), String(args.model || '')) } as T;
        if (name === 'acp.account_pool') {
          const program = String(args.name || '');
          const enabled = Boolean(args.on ?? args.enabled);
          setPrograms((prev) => prev.map((item) => {
            if (item.name !== program || !item.accountPool) return item;
            const accountPool = { ...item.accountPool, enabled };
            return { ...item, accountPool, usage: accountPool };
          }));
          return {} as T;
        }
        if (name === 'acp.login') {
          const program = String(args.name || '');
          const profile = String(args.profile || '');
          setPrograms((prev) => prev.map((item) => {
            if (item.name !== program) return item;
            const account = item.accountPool?.accounts.find((row) => row.profile === profile);
            return { ...item, login: { ...item.login, profile, account: account?.account || item.login?.account }, accountPool: item.accountPool ? { ...item.accountPool, current: profile } : item.accountPool, usage: item.usage ? { ...item.usage, current: profile } : item.usage };
          }));
          return {} as T;
        }
        if (name === 'conversation.move') {
          const id = String(args.conversation || '');
          demoMoves.current[id] = { program: String(args.program || ''), config: (args.config || {}) as Record<string, string> };
          setConversations((prev) => prev.map((conversation) => conversation.id === id ? { ...conversation, program: String(args.program || conversation.program || ''), config: (args.config || {}) as Record<string, string> } : conversation));
          return {} as T;
        }
        if (name === 'agent.create') {
          const newAgent: Agent = {
            id: randomId('a'),
            name: String(args.name || t('New Agent')),
            acp_agent: String(args.acp_agent || 'demo-brain'),
            instructions: String(args.instructions || ''),
            color: String(args.color || 'apricot'),
            shape: typeof args.shape === 'string' ? args.shape : undefined,
            config: (args.config || {}) as Record<string, string>,
            permission: typeof args.permission === 'string' ? args.permission : undefined,
            isolated: Boolean(args.isolated),
            private: Boolean(args.private),
          };
          const newConv: Conversation = {
            id: randomId('c'),
            agent: newAgent.id,
            title: newAgent.name,
            main: true,
            at: Date.now(),
          };
          setAgents((prev) => [...prev, newAgent]);
          setConversations((prev) => [newConv, ...prev]);
          setActiveConversationId(newConv.id);
          return { agent: newAgent, conversation: newConv.id } as T;
        }
        if (name === 'secret.put') {
          const item: SecretItem = {
            name: String(args.name || 'SECRET'),
            kind: (args.kind as SecretItem['kind']) || 'key',
            username: typeof args.username === 'string' ? args.username : '',
            note: typeof args.note === 'string' ? args.note : '',
            sites: Array.isArray(args.sites) ? (args.sites as string[]) : [],
            uses: [],
            set: true,
            at: Date.now(),
          };
          setSecrets((prev) => [...prev.filter((s) => s.name !== item.name), item]);
          return { name: item.name } as T;
        }
        if (name === 'secret.delete') {
          setSecrets((prev) => prev.filter((s) => s.name !== args.name));
          return {} as T;
        }
        if (name === 'secret.reveal') {
          return { name: String(args.name), value: 'demo-sealed-value-never-sent-to-llm' } as T;
        }
        if (name === 'memory.put') {
          const m: MemoryItem = {
            id: typeof args.id === 'number' ? args.id : Date.now(),
            agent: String(args.agent || ''),
            shared: !args.agent,
            text: String(args.text || ''),
            site: typeof args.site === 'string' ? args.site : '',
            essential: Boolean(args.essential),
            at: Date.now(),
          };
          setMemories((prev) =>
            prev.some((x) => x.id === m.id)
              ? prev.map((x) => (x.id === m.id ? { ...m, agent: x.agent, shared: x.shared, at: x.at } : x))
              : [m, ...prev]
          );
          return { id: m.id, essential: m.essential, full: false } as T;
        }
        if (name === 'defaults.put') {
          setDefaults((prev) => {
            const next = { ...prev, ...(args as Partial<Defaults>) };
            if (args.config && typeof args.config === 'object') {
              const config = { ...(prev.config || {}) };
              for (const [program, values] of Object.entries(args.config as Record<string, Record<string, string> | null>)) {
                if (values === null) delete config[program];
                else config[program] = { ...(config[program] || {}), ...values };
              }
              next.config = config;
            }
            return next;
          });
          return {} as T;
        }
        if (name === 'conversation.rename' || name === 'conversation.archive') {
          const patch =
            name === 'conversation.rename'
              ? { title: String(args.title) }
              : { archived: args.archived === false ? null : Date.now() };
          setConversations((prev) => prev.map((c) => (c.id === args.conversation ? { ...c, ...patch } : c)));
          return {} as T;
        }
        if (name === 'mcp.put') {
          const server = { ...args, status: 'untested', agents: agentsRef.current.map((a) => a.id) } as McpServerItem;
          setMcpServers((prev) => [...prev.filter((m) => m.name !== server.name), server]);
          return { server } as T;
        }
        if (name === 'mcp.agents') {
          const ids = args.everyone ? agentsRef.current.filter((a) => !a.private).map((a) => a.id) : (args.agents as string[]);
          setMcpServers((prev) => prev.map((m) => (m.name === args.name ? { ...m, agents: ids } : m)));
          return {} as T;
        }
        if (name === 'memory.delete') {
          setMemories((prev) => prev.filter((m) => m.id !== args.id));
          return {} as T;
        }
        if (name === 'skill.put') {
          const sk: SkillItem = {
            name: String(args.name),
            description: String(args.description || ''),
            body: String(args.body || ''),
            at: Date.now(),
          };
          setSkills((prev) => [...prev.filter((s) => s.name !== sk.name), sk]);
          return { skill: sk } as T;
        }
        if (name === 'skill.delete') {
          setSkills((prev) => prev.filter((s) => s.name !== args.name));
          return {} as T;
        }
        if (name === 'routine.put') {
          const id = typeof args.id === 'string' ? args.id : randomId('rt');
          setRoutines((prev) => {
            const existing = prev.find((r) => r.id === id);
            const next: RoutineItem = {
              id,
              name: String(args.name ?? existing?.name ?? t('Routine')),
              agent: String(args.agent ?? existing?.agent ?? agentsRef.current[0]?.id ?? 'a_1'),
              prompt: String(args.prompt ?? existing?.prompt ?? ''),
              when: existing?.when || t('Scheduled (preview)'),
              tz: String(args.tz ?? existing?.tz ?? browserTimeZone()),
              on: typeof args.on === 'boolean' ? args.on : existing?.on ?? true,
              notify: typeof args.notify === 'boolean' ? args.notify : true,
            };
            return [...prev.filter((r) => r.id !== id), next];
          });
          return {} as T;
        }
        if (name === 'routine.delete') {
          setRoutines((prev) => prev.filter((r) => r.id !== args.id));
          return {} as T;
        }
        if (name === 'invite.create') {
          const code = `WEAVE-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
          const inv: InviteItem = {
            invite: randomId('inv'),
            role: (args.role as 'member' | 'admin') || 'member',
            uses: Number(args.uses || 1),
            expires: Date.now() + Number(args.days || 7) * 86400000,
            at: Date.now(),
          };
          setInvites((prev) => [inv, ...prev]);
          return { ...inv, code } as T;
        }
        if (name === 'agent.update') {
          setAgents((prev) =>
            prev.map((a) => {
              if (a.id !== args.agent) return a;
              const next = { ...a } as Record<string, unknown>;
              for (const [key, value] of Object.entries(args)) {
                if (key === 'agent') continue;
                if (value === null) delete next[key];
                else next[key] = value;
              }
              return next as unknown as Agent;
            })
          );
          return {} as T;
        }
        if (name === 'room.create' || name === 'conversation.create') {
          const conv: Conversation = {
            id: randomId('c'),
            agent: name === 'conversation.create' ? String(args.agent || '') : '',
            title: typeof args.title === 'string' ? args.title : String(args.name || 'New conversation'),
            at: Date.now(),
            ...(name === 'room.create'
              ? { room: { name: String(args.name), members: args.members as string[], default: args.default as string } }
              : {}),
          };
          setConversations((prev) => [conv, ...prev]);
          return { conversation: conv.id } as T;
        }
        if (name === 'message.delete') {
          commitChat({
            ...chatRef.current,
            messagesByConv: Object.fromEntries(
              Object.entries(chatRef.current.messagesByConv).map(([id, list]) => [
                id,
                list.map((m) =>
                  m.id === args.message ? { ...m, blocks: [], deleted: { at: Date.now(), by: 'd_1' } } : m
                ),
              ])
            ),
          });
          return {} as T;
        }
        if (name === 'message.pin') {
          for (const [conv, list] of Object.entries(chatRef.current.messagesByConv)) {
            const found = list.find((m) => m.id === args.message);
            if (found) {
              commitChat(
                putMessage(chatRef.current, conv, {
                  ...found,
                  pinned: args.pinned === false ? undefined : { at: Date.now(), by: 'd_1' },
                })
              );
            }
          }
          return {} as T;
        }
        if (name === 'invite.delete') {
          setInvites((prev) => prev.filter((i) => i.invite !== args.invite));
          return {} as T;
        }
        if (name === 'device.revoke') {
          setDevices((prev) => prev.filter((d) => d.id !== args.device));
          return {} as T;
        }
        if (name === 'user.remove') {
          setUsers((prev) => prev.filter((u) => u.user !== args.user));
          return {} as T;
        }
        if (name === 'mcp.delete') {
          setMcpServers((prev) => prev.filter((m) => m.name !== args.name));
          return {} as T;
        }
        if (name === 'acp.remove') {
          setPrograms((prev) => prev.filter((m) => m.name !== args.name));
          return {} as T;
        }
        if (name === 'group.update' || name === 'conversation.fresh' || name === 'routine.run') return {} as T;
        throw new WeaveError('preview', t('This needs a real server. The preview only shows sample data.'));
      }
      if (!socketRef.current) throw new WeaveError('offline', t('Not connected to the server.'));
      return socketRef.current.cmd<T>(name, args, SLOW_COMMANDS[name]);
    },
    [commitChat]
  );

  const act = useCallback(
    async (name: string, args: Record<string, unknown>, failed: string): Promise<boolean> => {
      try {
        await cmd(name, args);
        return true;
      } catch (err) {
        pushToast(failed, errorText(err), 'bad');
        return false;
      }
    },
    [cmd, pushToast]
  );

  const refreshDefaults = useCallback(async () => {
    if (demoRef.current) return;
    const res = await cmd<{ defaults?: Defaults }>('defaults.get');
    if (res?.defaults) setDefaults({ ...FIRST_DEFAULTS, ...res.defaults });
  }, [cmd]);

  const refreshSecrets = useCallback(async () => {
    if (demoRef.current) return;
    const res = await cmd<{ secrets?: SecretItem[] }>('secret.list');
    setSecrets(res?.secrets || []);
  }, [cmd]);

  const refreshRoutines = useCallback(async () => {
    if (demoRef.current) return;
    const res = await cmd<{ routines?: RoutineItem[] }>('routine.list');
    setRoutines(res?.routines || []);
  }, [cmd]);

  const refreshMemories = useCallback(async () => {
    if (demoRef.current) return;
    const res = await cmd<{ memories?: MemoryItem[] }>('memory.list', { limit: 500 });
    setMemories(res?.memories || []);
  }, [cmd]);

  const refreshSkills = useCallback(async () => {
    if (demoRef.current) return;
    const res = await cmd<{ skills?: SkillItem[] }>('skill.list', { bodies: true });
    setSkills(res?.skills || []);
  }, [cmd]);

  const refreshBrains = useCallback(async () => {
    if (demoRef.current) return;
    const res = await cmd<{ programs?: AcpProgram[]; owner?: boolean; sandboxes?: boolean }>('acp.list');
    setPrograms(res?.programs || []);
    if (typeof res?.owner === 'boolean') setIsOwner(res.owner);
    if (typeof res?.sandboxes === 'boolean') setSandboxesAvailable(res.sandboxes);
  }, [cmd]);

  const refreshMcp = useCallback(async () => {
    if (demoRef.current) return;
    const res = await cmd<{ servers?: McpServerItem[] }>('mcp.list');
    setMcpServers(res?.servers || []);
  }, [cmd]);

  const refreshPeople = useCallback(async () => {
    if (demoRef.current) return;
    try {
      const [uRes, iRes] = await Promise.all([
        cmd<{ users?: UserItem[] }>('user.list'),
        cmd<{ invites?: InviteItem[] }>('invite.list'),
      ]);
      setUsers(uRes?.users || []);
      setInvites(iRes?.invites || []);
      // The server only answers these to the owner and admins.
      setCanManagePeople(true);
    } catch (err) {
      const code = err instanceof WeaveError ? err.code : '';
      if (code !== 'not_allowed' && code !== 'not_here') throw err;
      setCanManagePeople(false);
      setUsers([]);
      setInvites([]);
    }
  }, [cmd]);

  const refreshDevices = useCallback(async () => {
    if (demoRef.current) return;
    const res = await cmd<{ devices?: DeviceItem[] }>('device.list');
    setDevices(res?.devices || []);
  }, [cmd]);

  const refreshActivity = useCallback(
    async (before?: string) => {
      if (demoRef.current) return;
      const res = await cmd<{ activity?: ActivityEntry[] }>('activity.list', {
        limit: ACTIVITY_PAGE,
        ...(before ? { before } : {}),
      });
      const page = res?.activity || [];
      setActivityMore(page.length === ACTIVITY_PAGE);
      setActivity((prev) => {
        if (!before) return page;
        const seen = new Set(prev.map((a) => a.id));
        return [...prev, ...page.filter((a) => !seen.has(a.id))];
      });
    },
    [cmd]
  );

  const loadConversationMessages = useCallback(
    async (conversationId: string, beforeId?: string): Promise<boolean> => {
      if (demoRef.current) return false;
      const res = await cmd<{ messages?: Message[]; more?: boolean }>('messages.list', {
        conversation: conversationId,
        limit: 50,
        ...(beforeId ? { before: beforeId } : {}),
      });
      const more = Boolean(res?.more);
      commitChat(mergePage(chatRef.current, conversationId, res?.messages || [], more));
      return more;
    },
    [cmd, commitChat]
  );

  const handleFrame = useCallback(
    (frame: WsFrame) => {
      const type = frame.t;

      if (type === 'welcome') {
        const w = frame as unknown as WelcomeFrame;
        const cur = sessionRef.current;
        if (w.key && cur?.key && cur.key !== w.key) {
          dropSession();
          pushToast(
            t('This is not the server you signed in to'),
            t('Its key changed. Sign in again only if you or your admin set it up anew.'),
            'bad'
          );
          return;
        }
        if (cur && ((w.key && !cur.key) || (w.username && cur.username !== w.username))) {
          amendSession({ key: cur.key || w.key, username: w.username || cur.username });
        }
        setWelcome(w);
        syncedRef.current = false;
        if (w.reset) {
          setAgents([]);
          setConversations([]);
          commitChat(EMPTY_CHAT);
        }
        return;
      }

      if (type === 'snapshot') {
        if (typeof frame.seq === 'number') seqRef.current = frame.seq;
        const snapConvs = (frame.conversations as Conversation[]) || [];
        setAgents((frame.agents as Agent[]) || []);
        setConversations(snapConvs);
        commitChat(snapshotChat((frame.messages as Message[]) || [], snapConvs, (frame.partial as string[]) || []));
        setActiveConversationId((cur) =>
          cur && snapConvs.some((c) => c.id === cur) ? cur : snapConvs[0]?.id || null
        );
        return;
      }

      if (typeof frame.seq === 'number' && (type === 'event' || type === 'synced')) seqRef.current = frame.seq;

      const result = applyChatFrame(chatRef.current, frame);
      commitChat(result.state);
      if (result.gap) socketRef.current?.resync();

      if (type === 'synced') {
        syncedRef.current = true;
        if (Array.isArray(frame.groups)) setGroups(frame.groups as GroupFolder[]);
        const quiet = (what: string) => (err: unknown) => console.warn(`Weave: ${what} could not be read.`, err);
        refreshBrains().catch(quiet('the brains'));
        refreshPeople().catch(quiet('the people here'));
        refreshDefaults().catch(quiet('the settings'));
        const back = takeReturn();
        if (back) {
          cmd('mcp.signed_in', { query: back.query })
            .then(() => pushToast(t('Signed in'), back.name, 'ok'))
            .catch((err) => pushToast(t('Could not sign in'), errorText(err), 'bad'))
            .finally(() => refreshMcp().catch(quiet('the MCP servers')));
        }
        return;
      }

      if (type === 'event') {
        const kind = String(frame.kind || '');
        const news = syncedRef.current;

        if (kind === 'agent.created' || kind === 'agent.updated') {
          const ag = frame.agent as Agent;
          if (ag?.id) {
            // The whole agent comes each time: a field left out follows the default again.
            setAgents((prev) => (prev.some((a) => a.id === ag.id) ? prev.map((a) => (a.id === ag.id ? ag : a)) : [...prev, ag]));
          }
        } else if (kind === 'agent.deleted') {
          const id = String(frame.agent || '');
          setAgents((prev) => prev.filter((a) => a.id !== id));
          clearFrame(id);
        } else if (kind === 'defaults.updated') {
          if (frame.defaults) setDefaults({ ...FIRST_DEFAULTS, ...(frame.defaults as Defaults) });
        } else if (kind === 'conversation.created') {
          const conv = frame.conversation as Conversation;
          if (conv?.id) {
            setConversations((prev) => (prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev]));
            setActiveConversationId((cur) => cur || conv.id);
          }
        } else if (kind === 'conversation.updated') {
          const patch = frame.conversation as Conversation;
          if (patch?.id) {
            setConversations((prev) => prev.map((c) => (c.id === patch.id ? { ...c, ...patch } : c)));
          }
        } else if (kind === 'conversation.deleted') {
          const id = String(frame.conversation || '');
          setConversations((prev) => prev.filter((c) => c.id !== id));
          setActiveConversationId((cur) => (cur === id ? null : cur));
          patchDraft(id, { text: '', files: [], reply: null, error: '', uploading: 0, retry: undefined });
        } else if (kind === 'approval.needed') {
          if (news) pushToast(t('Approval required'), serverText(String(frame.title || '')), 'info');
        } else if (kind === 'group.updated') {
          const g = frame.group as GroupFolder;
          if (g?.id) {
            setGroups((prev) => (prev.some((x) => x.id === g.id) ? prev.map((x) => (x.id === g.id ? g : x)) : [...prev, g]));
          }
        } else if (kind === 'group.deleted') {
          setGroups((prev) => prev.filter((g) => g.id !== frame.group));
        } else if (kind === 'routine.updated') {
          const rt = frame.routine as RoutineItem;
          if (rt?.id) {
            setRoutines((prev) => (prev.some((r) => r.id === rt.id) ? prev.map((r) => (r.id === rt.id ? rt : r)) : [...prev, rt]));
          }
        } else if (kind === 'routine.deleted') {
          setRoutines((prev) => prev.filter((r) => r.id !== frame.routine));
        } else if (kind === 'limits.updated') {
          const program = String(frame.program || '');
          setPrograms((prev) => prev.map((item) => {
            if (item.name !== program) return item;
            const usage = (frame.usage || item.usage) as ProgramUsage;
            return { ...item, usage, accountPool: frame.usage && item.accountPool ? { ...item.accountPool, ...(frame.usage as Partial<AccountPool>) } : item.accountPool, limits: frame.limits ?? item.limits };
          }));
        } else if (kind === 'account_pool.updated') {
          const program = String(frame.program || '');
          const accountPool = frame.accountPool as AccountPool | undefined;
          setPrograms((prev) => prev.map((item) => item.name === program && accountPool ? { ...item, accountPool, usage: accountPool } : item));
          if (frame.reason === 'limit') {
            setPoolSwitches((prev) => ({ ...prev, [program]: { from: String(frame.from || ''), to: String(frame.to || '') } }));
          } else {
            setPoolSwitches((prev) => {
              const next = { ...prev };
              delete next[program];
              return next;
            });
          }
        } else if (kind === 'login.updated') {
          const login = frame.login as AcpProgram['login'];
          setPrograms((prev) => prev.map((p) => (p.name === frame.program ? { ...p, login } : p)));
        } else if (kind === 'link.asked') {
          const ask = frame.ask as LinkAsk;
          if (ask?.id && (!ask.expires || ask.expires > Date.now())) {
            setLinkAsks((prev) => [...prev.filter((x) => x.id !== ask.id), ask]);
            if (news) pushToast(t('Device sign-in request'), t('Approve "{name}" with code {check}', { name: ask.name, check: ask.check }), 'info');
          }
        } else if (kind === 'link.answered') {
          setLinkAsks((prev) => prev.filter((x) => x.id !== frame.ask));
        } else if (kind === 'notify' && news) {
          pushToast(serverText(String(frame.title || 'Weave')), serverText(String(frame.body || '')), 'info');
        }
        return;
      }

      if (type === 'acp.changed') {
        refreshBrains().catch((err) => console.warn('Weave: the brains could not be read.', err));
        return;
      }

      if (type === 'browser.state') {
        const st = frame as unknown as BrowserState;
        if (st.agent) {
          setBrowserStates((prev) => ({ ...prev, [st.agent]: st }));
          if (!st.open) clearFrame(st.agent);
        }
        return;
      }

      if (type === 'browser.frame' && typeof frame.data === 'string' && frame.agent) {
        setFrame({
          agent: String(frame.agent),
          width: Number(frame.width || 1280),
          height: Number(frame.height || 720),
          url: `data:image/jpeg;base64,${frame.data}`,
        });
        return;
      }

      if (type === 'error') {
        pushToast(t('The server refused something'), serverText(String(frame.message || frame.code || '')) || t('Request failed'), 'bad');
      }
    },
    [amendSession, commitChat, dropSession, pushToast, refreshBrains, refreshDefaults, refreshPeople]
  );

  const handleBinaryFrame = useCallback((head: WsFrame, bytes: Uint8Array) => {
    if (head.t !== 'browser.frame' || !head.agent) return;
    setFrame({
      agent: String(head.agent),
      width: Number(head.width || 1280),
      height: Number(head.height || 720),
      url: URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' })),
    });
  }, []);

  const handleMoved = useCallback(
    async (notice: MovedNotice | null) => {
      const cur = sessionRef.current;
      const epoch = epochRef.current;
      if (!cur) return;
      let found = notice;
      try {
        found = found || readMoved((await fetchServerInfo(cur.baseUrl)).moved);
        if (!found) throw new Error(t('The server closed, but did not say where it moved to.'));
        const next = await followMoved(found, cur.baseUrl, cur.key);
        if (epoch !== epochRef.current) return;
        amendSession(next);
        setMoved(null);
        pushToast(t('Server moved'), t('Connected to {baseUrl}.', { baseUrl: next.baseUrl }), 'ok');
      } catch (err) {
        if (epoch !== epochRef.current) return;
        setMoved({ address: safeHttpUrl(found?.address), reason: errorText(err) });
      }
    },
    [amendSession, pushToast]
  );

  const baseUrl = session?.baseUrl;
  const token = session?.token;
  useEffect(() => {
    if (demoMode || baseUrl === undefined || !token) return;
    const sock = new WeaveSocket(baseUrl, token, {
      onStatus: (status, detail) => {
        if (socketRef.current !== sock) return;
        if (status !== 'connected') syncedRef.current = false;
        if (status === 'unauthorized') {
          dropSession();
          pushToast(t('Signed out'), detail, 'bad');
          return;
        }
        setWsStatus(status);
        setWsDetail(detail || '');
      },
      onFrame: handleFrame,
      onBinaryFrame: handleBinaryFrame,
      onMoved: (notice) => void handleMoved(notice),
      getAfterSeq: () => seqRef.current,
      getFrontConversation: () => frontRef.current,
    });
    socketRef.current = sock;
    sock.start();

    const onVisibility = () => {
      sock.sendRaw({ t: 'device', active: !document.hidden, front: frontRef.current });
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (socketRef.current === sock) socketRef.current = null;
      sock.stop();
    };
  }, [demoMode, baseUrl, token, handleFrame, handleBinaryFrame, handleMoved, dropSession, pushToast]);

  const sendMessage = useCallback(
    async (conversationId: string, text: string, opts?: SendOptions) => {
      if (demoRef.current) {
        const conv = conversationsRef.current.find((c) => c.id === conversationId);
        const epoch = epochRef.current;
        const replyId = randomId('msg');
        const runId = randomId('run');
        const agentId = conv?.agent || conv?.room?.default || agentsRef.current[0]?.id || 'a_1';
        const withMine = putMessage(chatRef.current, conversationId, {
          id: randomId('msg'),
          conversation: conversationId,
          role: 'person',
          from: 'd_1',
          at: Date.now(),
          blocks: [
            ...(text ? [{ kind: 'text' as const, text }] : []),
            ...(opts?.files || []).map((f) => ({ kind: 'file' as const, ...f })),
          ],
        });
        commitChat({
          ...withMine,
          runs: {
            ...withMine.runs,
            [runId]: { run: runId, conversation: conversationId, agent: agentId, message: replyId },
          },
        });
        window.setTimeout(() => {
          if (epoch !== epochRef.current || !chatRef.current.runs[runId]) return;
          const runs = { ...chatRef.current.runs };
          delete runs[runId];
          commitChat({
            ...putMessage(chatRef.current, conversationId, {
              id: replyId,
              conversation: conversationId,
              role: 'agent',
              agent: agentId,
              run: runId,
              at: Date.now(),
              status: 'done',
              blocks: [
                {
                  kind: 'text',
                  text: t('This is a sample reply. Connect to your own Weave server to talk to real agents.'),
                },
              ],
            }),
            runs,
          });
        }, 450);
        return;
      }

      if (!socketRef.current) throw new WeaveError('offline', t('Not connected to the server.'));
      await socketRef.current.send({
        t: 'send',
        cid: opts?.cid || randomId('m'),
        conversation: conversationId,
        text,
        ...(opts?.files?.length ? { files: opts.files.map((f) => f.file) } : {}),
        ...(opts?.reply ? { reply: opts.reply } : {}),
        ...(opts?.answer ? { answer: opts.answer } : {}),
        ...(opts?.form ? { form: opts.form } : {}),
      });
    },
    [commitChat]
  );

  /** Sends a chat's draft. When that fails, the words, files and reply come back to that same chat. */
  const sendDraft = useCallback(
    async (conversationId: string): Promise<boolean> => {
      const draft = getDraft(conversationId);
      const text = draft.text.trim();
      if (draft.uploading > 0 || (!text && draft.files.length === 0)) return false;
      const epoch = epochRef.current;
      const print = draftPrint(draft);
      const cid = draft.retry?.print === print ? draft.retry.cid : randomId('m');
      patchDraft(conversationId, { text: '', files: [], reply: null, error: '', retry: undefined });
      try {
        await sendMessage(conversationId, text, { cid, files: draft.files, reply: draft.reply || undefined });
        return true;
      } catch (err) {
        if (epoch !== epochRef.current) return false;
        patchDraft(conversationId, (now) => ({
          text: now.text.trim() ? `${draft.text}\n\n${now.text}` : draft.text,
          files: [...draft.files, ...now.files.filter((f) => !draft.files.some((x) => x.file === f.file))],
          reply: now.reply || draft.reply,
          error: t('Not sent. {reason}', { reason: errorText(err) }),
          retry: { cid, print },
        }));
        return false;
      }
    },
    [sendMessage]
  );

  /** Uploads into the chat that was open when it began, whatever chat is open once it ends. */
  const uploadToDraft = useCallback(async (conversationId: string, files: File[]) => {
    const epoch = epochRef.current;
    const cur = sessionRef.current;
    patchDraft(conversationId, (d) => ({ uploading: d.uploading + files.length, error: '' }));
    for (const file of files) {
      let done: UploadedFile | null = null;
      let failed = '';
      try {
        if (demoRef.current) {
          done = { file: randomId('f'), name: file.name, mime: file.type || 'application/octet-stream', size: file.size };
        } else if (cur) {
          done = await uploadFile(cur.baseUrl, cur.token, file);
        } else {
          failed = t('Sign in first.');
        }
      } catch (err) {
        failed = errorText(err);
      }
      if (epoch !== epochRef.current) return;
      patchDraft(conversationId, (d) => ({
        uploading: Math.max(0, d.uploading - 1),
        files: done ? [...d.files, done] : d.files,
        error: failed ? [d.error, failed].filter(Boolean).join(' ') : d.error,
      }));
    }
  }, []);

  const cancelRun = useCallback(
    async (runId: string) => {
      if (demoRef.current) {
        const runs = { ...chatRef.current.runs };
        delete runs[runId];
        commitChat({ ...chatRef.current, runs });
        return;
      }
      try {
        if (!socketRef.current) throw new WeaveError('offline', t('Not connected to the server.'));
        await socketRef.current.sendExpectingNoError({ t: 'cancel', run: runId }, runId);
      } catch (err) {
        pushToast(t('Could not stop the reply'), errorText(err), 'bad');
      }
    },
    [commitChat, pushToast]
  );

  const approveCall = useCallback(
    async (callId: string, allow: boolean, opts?: { always?: boolean; once?: boolean; every?: boolean }) => {
      if (demoRef.current) {
        commitChat(answerApproval(chatRef.current, callId, allow));
        return true;
      }
      try {
        if (!socketRef.current) throw new WeaveError('offline', t('Not connected to the server.'));
        await socketRef.current.sendExpectingNoError(
          {
            t: 'approve',
            call: callId,
            allow,
            always: Boolean(opts?.always),
            ...(opts?.once ? { once: true } : {}),
            ...(opts?.every ? { every: true } : {}),
          },
          callId
        );
        return true;
      } catch (err) {
        pushToast(t('Your answer did not arrive'), errorText(err), 'bad');
        return false;
      }
    },
    [commitChat, pushToast]
  );

  const value = useMemo<WeaveContextValue>(
    () => ({
      lang,
      theme,
      toggleTheme,
      session,
      demoMode,
      worstCase,
      setWorstCase,
      startDemo,
      exitDemo,
      setSession,
      signOut,
      wsStatus,
      wsDetail,
      moved,
      welcome,
      isOwner,
      canManagePeople,
      sandboxesAvailable,
      section,
      setSection,
      settingsAgent,
      openSettings,
      memoryTab,
      setMemoryTab,
      openMemory,
      poolSwitches,
      agents,
      defaults,
      groups,
      conversations,
      activeConversationId,
      setActiveConversationId,
      messagesByConv: chat.messagesByConv,
      moreByConv: chat.moreByConv,
      runs: chat.runs,
      tools: chat.tools,
      approvals: chat.approvals,
      browserStates,
      linkAsks,
      secrets,
      routines,
      memories,
      skills,
      programs,
      mcpServers,
      users,
      invites,
      devices,
      activity,
      activityMore,
      toasts,
      pushToast,
      dismissToast,
      cmd,
      act,
      sendMessage,
      sendDraft,
      uploadToDraft,
      cancelRun,
      approveCall,
      loadConversationMessages,
      refreshDefaults,
      refreshSecrets,
      refreshRoutines,
      refreshMemories,
      refreshSkills,
      refreshBrains,
      refreshMcp,
      refreshPeople,
      refreshDevices,
      refreshActivity,
    }),
    [
      lang,
      theme,
      toggleTheme,
      session,
      demoMode,
      worstCase,
      startDemo,
      exitDemo,
      setSession,
      signOut,
      wsStatus,
      wsDetail,
      moved,
      welcome,
      isOwner,
      canManagePeople,
      sandboxesAvailable,
      section,
      settingsAgent,
      openSettings,
      memoryTab,
      setMemoryTab,
      openMemory,
      poolSwitches,
      agents,
      defaults,
      groups,
      conversations,
      activeConversationId,
      chat,
      browserStates,
      linkAsks,
      secrets,
      routines,
      memories,
      skills,
      programs,
      mcpServers,
      users,
      invites,
      devices,
      activity,
      activityMore,
      toasts,
      pushToast,
      dismissToast,
      cmd,
      act,
      sendMessage,
      sendDraft,
      uploadToDraft,
      cancelRun,
      approveCall,
      loadConversationMessages,
      refreshDefaults,
      refreshSecrets,
      refreshRoutines,
      refreshMemories,
      refreshSkills,
      refreshBrains,
      refreshMcp,
      refreshPeople,
      refreshDevices,
      refreshActivity,
    ]
  );

  return <WeaveContext.Provider value={value}>{children}</WeaveContext.Provider>;
};

export function useWeave(): WeaveContextValue {
  const ctx = useContext(WeaveContext);
  if (!ctx) throw new Error('useWeave must be used inside WeaveProvider');
  return ctx;
}
