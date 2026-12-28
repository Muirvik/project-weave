import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AcpProgram,
  ActiveRun,
  ActivityEntry,
  Agent,
  AccountPool,
  CatalogConnect,
  CustomEmoji,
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
  ProposalItem,
  PublicShare,
  RoutineItem,
  SavedApp,
  SecretItem,
  SkillItem,
  ToolCallState,
  UploadedFile,
  UserItem,
  VoiceSettingsData,
  VoiceWire,
  WelcomeFrame,
} from '../types/protocol';
import { fetchAuthBlobUrl, fetchServerInfo, logoutDevice, uploadFile } from '../lib/api';
import { publishVoiceSay, voiceFromServer } from '../lib/voice';
import {
  clearWatchedViews,
  getWatchedViews,
  getWeft,
  publishWeftFrame,
  publishWeftInvalid,
  subscribeWatchedViews,
} from '../lib/weft';
import { createDemoDataset, demoBrainConfig, demoOptions, demoPickerFor, type DemoMove } from '../lib/demo';
import { clearDrafts, draftPrint, getDraft, patchDraft } from '../lib/drafts';
import { freeName, kindOfFile, putTokens, remember, sentText, tokenOf } from '../lib/inlineFiles';
import { browserTimeZone, errorText, randomId } from '../lib/format';
import { takeReturn } from '../lib/mcpSignIn';
import { waitingEntry } from '../lib/spools';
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
import { chatPrefs, soundPrefs } from '../lib/prefs';
import { playSound } from '../lib/sounds';
import { forgetEmoji, setCustomEmoji, withEmoji } from '../lib/emoji';
import { locale, serverText, t, useLang, type Lang } from '../i18n';

export type NavSection = 'chat' | 'apps' | 'secrets' | 'routines' | 'memory' | 'brains' | 'people' | 'activity' | 'spools' | 'settings';

export type SettingsTab = 'general' | 'chat' | 'emoji' | 'sounds' | 'access' | 'voice' | 'shares' | 'import';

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
  live?: boolean;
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
  /** True once the server has said everything it knows, so "nothing here" can be believed. */
  loaded: boolean;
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
  /** The agent whose chat should open on the computer, ready to be shown a task. */
  teachFor: string;
  teach: (agent: string) => void;
  settingsTab: SettingsTab;
  setSettingsTab: (tab: SettingsTab) => void;
  openSettings: (agent: string, tab?: SettingsTab) => void;
  memoryTab: 'memory' | 'apps' | 'skills' | 'library' | 'proposals';
  setMemoryTab: (tab: 'memory' | 'apps' | 'skills' | 'library' | 'proposals') => void;
  openMemory: (tab: 'memory' | 'apps' | 'skills' | 'library' | 'proposals') => void;
  brainsTab: 'brains' | 'mcp';
  setBrainsTab: (tab: 'brains' | 'mcp') => void;
  openBrains: (tab: 'brains' | 'mcp') => void;
  activeAppId: string | null;
  openApp: (id: string | null) => void;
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
  apps: SavedApp[];
  routines: RoutineItem[];
  memories: MemoryItem[];
  skills: SkillItem[];
  proposals: ProposalItem[];
  programs: AcpProgram[];
  mcpServers: McpServerItem[];
  users: UserItem[];
  invites: InviteItem[];
  devices: DeviceItem[];
  activity: ActivityEntry[];
  activityMore: boolean;
  voiceSettings: VoiceSettingsData | null;

  toasts: ToastNotice[];
  pushToast: (title: string, body?: string, tone?: 'info' | 'ok' | 'bad') => void;
  dismissToast: (id: string) => void;

  cmd: <T = unknown>(name: string, args?: Record<string, unknown>) => Promise<T>;
  /** Runs a command and shows its error. Gives back whether it worked. */
  act: (name: string, args: Record<string, unknown>, failed: string) => Promise<boolean>;
  sendMessage: (conversationId: string, text: string, opts?: SendOptions) => Promise<void>;
  sendDraft: (conversationId: string) => Promise<boolean>;
  uploadToDraft: (conversationId: string, files: File[], at?: number) => Promise<void>;
  cancelRun: (runId: string) => Promise<void>;
  approveCall: (
    callId: string,
    allow: boolean,
    opts?: { always?: boolean; once?: boolean; every?: boolean }
  ) => Promise<boolean>;
  loadConversationMessages: (conversationId: string, beforeId?: string) => Promise<boolean>;

  refreshDefaults: () => Promise<void>;
  refreshApps: () => Promise<void>;
  refreshSecrets: () => Promise<void>;
  refreshRoutines: () => Promise<void>;
  refreshMemories: () => Promise<void>;
  refreshSkills: () => Promise<void>;
  refreshProposals: () => Promise<void>;
  refreshBrains: () => Promise<void>;
  refreshMcp: () => Promise<void>;
  refreshPeople: () => Promise<void>;
  refreshDevices: () => Promise<void>;
  refreshActivity: (before?: string) => Promise<void>;
  refreshVoice: () => Promise<void>;
  /** The last step of a service that is being connected from Spools. */
  connecting: CatalogConnect | null;
  /** Goes up when the server says something in the shop or the connected apps changed. */
  spoolsNews: number;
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
  suggest: true,
  new_topic: 'fresh',
  report_bugs: true,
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
  'mcp.add_answer': 5 * 60_000,
  'spool.connect': 5 * 60_000,
  'spool.app': 60_000,
  'activity.export': 2 * 60_000,
  'browser.watch': 90_000,
  'import.scan': 2 * 60_000,
  'import.run': 5 * 60_000,
  'catalog.connect': 5 * 60_000,
  'catalog.list': 60_000,
  'catalog.search': 60_000,
  'catalog.app': 60_000,
  'shop.search': 60_000,
  'shop.package': 60_000,
  'shop.install': 3 * 60_000,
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
  const [teachFor, teach] = useState('');
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general');
  const [memoryTab, setMemoryTab] = useState<'memory' | 'apps' | 'skills' | 'library' | 'proposals'>('memory');
  const [brainsTab, setBrainsTab] = useState<'brains' | 'mcp'>('brains');
  const [activeAppId, setActiveAppId] = useState<string | null>(null);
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
  const [apps, setApps] = useState<SavedApp[]>([]);
  const demoSharesRef = useRef<PublicShare[]>([
    {
      id: 'sh_demo_1',
      file: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      name: 'server-report.html',
      mime: 'text/html',
      created_at: Date.now() - 3600000,
      expires_at: Date.now() + 6 * 86400000,
      revoked_at: 0,
    },
  ]);
  const [routines, setRoutines] = useState<RoutineItem[]>([]);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [proposals, setProposals] = useState<ProposalItem[]>([]);
  const [programs, setPrograms] = useState<AcpProgram[]>([]);
  const [mcpServers, setMcpServers] = useState<McpServerItem[]>([]);
  const [users, setUsers] = useState<UserItem[]>([]);
  const [invites, setInvites] = useState<InviteItem[]>([]);
  const [devices, setDevices] = useState<DeviceItem[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [activityMore, setActivityMore] = useState(false);
  const [connecting, setConnecting] = useState<CatalogConnect | null>(null);
  const [spoolsNews, setSpoolsNews] = useState(0);
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettingsData | null>(null);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const socketRef = useRef<WeaveSocket | null>(null);
  const seqRef = useRef<number>(0);
  const chatRef = useRef<ChatState>(EMPTY_CHAT);
  /** False while old events are replayed, so they don't pop up as news. */
  const syncedRef = useRef(false);
  const [loaded, setLoaded] = useState(false);
  /** Goes up with every reset, so late answers never land in another account. */
  const epochRef = useRef(0);

  const demoNotes = useRef(new Map<string, { id: string; text: string }[]>());
  const demoRef = useRef(demoMode);
  demoRef.current = demoMode;
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const agentsRef = useRef(agents);
  agentsRef.current = agents;
  const appsRef = useRef(apps);
  appsRef.current = apps;
  const proposalsRef = useRef(proposals);
  proposalsRef.current = proposals;
  const skillsRef = useRef(skills);
  skillsRef.current = skills;
  const memoriesRef = useRef(memories);
  memoriesRef.current = memories;
  const routinesRef = useRef(routines);
  routinesRef.current = routines;
  const voiceSettingsRef = useRef(voiceSettings);
  voiceSettingsRef.current = voiceSettings;
  const mcpRef = useRef(mcpServers);
  mcpRef.current = mcpServers;
  const conversationsRef = useRef(conversations);
  conversationsRef.current = conversations;
  const frontRef = useRef(activeConversationId || '');
  frontRef.current = activeConversationId || '';
  const sectionRef = useRef(section);
  sectionRef.current = section;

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
    clearWatchedViews();
    setWsStatus('disconnected');
    setLoaded(false);
    setWsDetail('');
    setMoved(null);
    setWelcome(null);
    setIsOwner(false);
    setCanManagePeople(false);
    setSandboxesAvailable(false);
    setSection('chat');
    setSettingsAgent('');
    setSettingsTab('general');
    setMemoryTab('memory');
    setActiveAppId(null);
    setPoolSwitches({});
    setAgents([]);
    setDefaults(FIRST_DEFAULTS);
    setGroups([]);
    setConversations([]);
    setActiveConversationId(null);
    setBrowserStates({});
    setLinkAsks([]);
    setSecrets([]);
    setApps([]);
    setRoutines([]);
    setMemories([]);
    setSkills([]);
    setProposals([]);
    setPrograms([]);
    setMcpServers([]);
    setUsers([]);
    setInvites([]);
    setDevices([]);
    setActivity([]);
    setActivityMore(false);
    setVoiceSettings(null);
    forgetEmoji();
    setConnecting(null);
    setToasts([]);
  }, [commitChat]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-loom-theme', theme);
    writeStorage(THEME_KEY, theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0B0B0C' : '#FFFFFF');
  }, [theme]);

  useEffect(() => {
    if (wsStatus !== 'connected') return;
    socketRef.current?.sendRaw({ t: 'device', active: !document.hidden, front: activeConversationId || '' });
  }, [activeConversationId, wsStatus]);

  useEffect(() => {
    if (wsStatus === 'connected') socketRef.current?.sendRaw({ t: 'device', locale: locale() });
  }, [lang, wsStatus]);

  const soundChoice = soundPrefs.use();
  useEffect(() => {
    const { views: _views, ...sounds } = soundChoice;
    if (wsStatus === 'connected') socketRef.current?.sendRaw({ t: 'device', sounds });
  }, [soundChoice, wsStatus]);

  const openSettings = useCallback((agent: string, tab: SettingsTab = 'general') => {
    setSettingsAgent(agent);
    setSettingsTab(tab);
    setSection('settings');
  }, []);

  const openMemory = useCallback((tab: 'memory' | 'apps' | 'skills' | 'library' | 'proposals') => {
    setMemoryTab(tab);
    setSection('memory');
  }, []);

  const openBrains = useCallback((tab: 'brains' | 'mcp') => {
    setBrainsTab(tab);
    setSection('brains');
  }, []);

  const openApp = useCallback((id: string | null) => {
    setActiveAppId(id);
    if (id) setSection('apps');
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
      setApps(d.apps);
      setRoutines(d.routines);
      setMemories(d.memories);
      setSkills(d.skills);
      setProposals(d.proposals);
      setPrograms(d.programs);
      setMcpServers(d.mcpServers);
      void import('../lib/demoSpools').then((sample) => {
        if (!demoRef.current) return;
        setCustomEmoji(sample.demoEmoji());
        setVoiceSettings((prev) => ({ ...(prev || {}), engines: sample.demoVoice() }));
      });
      setUsers(d.users);
      setInvites(d.invites);
      setDevices(d.devices);
      setActivity(d.activity);
      setBrowserStates({ a_2: { agent: 'a_2', open: true, person: false, asked: t('Sign in to the news site. After that I read along again.') } });
      setVoiceSettings({
        dictation: { engine: '', language: 'nl' },
        speech: { engine: '', voice: '', speed: 1, read_aloud: 'live' },
        live: { barge_in: true, pause: 0.8, captions: true },
        keys: [],
      });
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
            by: 'd_1',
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
              ? prev.map((x) => (x.id === m.id ? { ...m, agent: x.agent, shared: x.shared } : x))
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
              schedule: (args.schedule as RoutineItem['schedule']) ?? existing?.schedule ?? { daily: ['08:00'] },
              gate: (args.gate as RoutineItem['gate']) ?? existing?.gate,
              upcoming: args.schedule ? undefined : existing?.upcoming,
              hook: existing?.hook,
              last: existing?.last,
              next: existing?.next,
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
        if (name === 'room.notes') {
          const key = String(args.conversation);
          const notes = demoNotes.current.get(key) || [];
          const next = args.remove ? notes.filter(n => n.id !== args.id) : args.text
            ? [...notes.filter(n => n.id !== args.id), { id: String(args.id || Date.now()), text: String(args.text) }]
            : notes;
          demoNotes.current.set(key, next);
          return { notes: next } as T;
        }
        if (name === 'room.update') {
          const { conversation, ...patch } = args;
          setConversations((prev) =>
            prev.map((c) =>
              c.id === conversation && c.room ? { ...c, title: String(patch.name ?? c.title), room: { ...c.room, ...patch } } : c
            )
          );
          return {} as T;
        }
        if (name === 'conversation.delete') {
          setConversations((prev) => prev.filter((c) => c.id !== args.conversation));
          setActiveConversationId((cur) => (cur === args.conversation ? null : cur));
          return {} as T;
        }
        if (name === 'agent.pin') {
          setAgents((prev) => prev.map((a) => (a.id === args.agent ? { ...a, pinned: args.pinned ? Date.now() : undefined } : a)));
          return {} as T;
        }
        if (name === 'agent.mute' || name === 'agent.hide') {
          const key = name === 'agent.mute' ? 'muted' : 'hidden';
          setAgents((prev) => prev.map((a) => (a.id === args.agent ? { ...a, [key]: args[key] ? Date.now() : undefined } : a)));
          return {} as T;
        }
        if (name === 'conversation.read') {
          setConversations((prev) => prev.map((c) => (c.id === args.conversation ? { ...c, read: Number(args.at) } : c)));
          return {} as T;
        }
        if (name === 'messages.search') {
          const query = String(args.query || '').toLowerCase();
          const results = Object.values(chatRef.current.messagesByConv).flat().flatMap((message) => {
            const text = message.blocks.map((b) => b.text || '').join(' ');
            const at = query ? text.toLowerCase().indexOf(query) : -1;
            if (at < 0) return [];
            const end = at + query.length;
            return [{ message, snippet: `${text.slice(Math.max(0, at - 40), at)}\u0002${text.slice(at, end)}\u0003${text.slice(end, end + 60)}` }];
          });
          return { results } as T;
        }
        if (name === 'routine.secret') return { id: args.id, secret: 'example-secret-not-real' } as T;
        if (name === 'routine.runs') return { runs: [] } as T;
        if (name === 'routine.next') return { next: [1, 2, 3].map((day) => Date.now() + day * 86_400_000) } as T;
        if (name === 'files.recent') return { files: [] } as T;
        if (name === 'agent.summary') return {
          memories: memoriesRef.current.filter(m => m.shared || !m.agent || m.agent === args.agent).length,
          skills: skillsRef.current.length,
          files: 0,
        } as T;
        if (name === 'message.react') {
          for (const [conv, list] of Object.entries(chatRef.current.messagesByConv)) {
            const found = list.find((m) => m.id === args.message);
            if (!found) continue;
            const rest = (found.reactions || []).filter((r) => r.by !== 'you' || r.emoji !== args.emoji);
            commitChat(
              putMessage(chatRef.current, conv, {
                ...found,
                reactions: args.on === false ? rest : [...rest, { emoji: String(args.emoji), by: 'you', at: Date.now() }],
              })
            );
          }
          return {} as T;
        }
        if (name === 'agent.delete') {
          setAgents((prev) => prev.filter((a) => a.id !== args.agent));
          setConversations((prev) => prev.filter((c) => c.room || c.agent !== args.agent));
          return {} as T;
        }
        if (name === 'room.create' || name === 'conversation.create') {
          const conv: Conversation = {
            id: randomId('c'),
            agent: name === 'conversation.create' ? String(args.agent || '') : '',
            title: String((name === 'room.create' ? args.name : args.title) || 'New conversation'),
            at: Date.now(),
            ...(name === 'room.create'
              ? { room: { name: String(args.name), title: typeof args.title === 'string' ? args.title : undefined, instructions: typeof args.instructions === 'string' ? args.instructions : undefined, icon: typeof args.icon === 'string' ? args.icon : undefined, at_once: Number(args.at_once || 6), members: args.members as string[], color: args.color as string, default: args.default as string, group: typeof args.group === 'string' ? args.group : undefined } }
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
        if (name === 'conversation.clear') {
          const id = String(args.conversation || '');
          const runs = Object.fromEntries(Object.entries(chatRef.current.runs).filter(([, run]) => run.conversation !== id));
          commitChat({
            ...chatRef.current,
            messagesByConv: { ...chatRef.current.messagesByConv, [id]: [] },
            moreByConv: Object.fromEntries(Object.entries(chatRef.current.moreByConv).filter(([key]) => key !== id)),
            runs,
            tools: Object.fromEntries(Object.entries(chatRef.current.tools).filter(([, call]) => chatRef.current.runs[call.run]?.conversation !== id)),
            approvals: Object.fromEntries(Object.entries(chatRef.current.approvals).filter(([, approval]) => chatRef.current.runs[approval.run]?.conversation !== id)),
          });
          return {} as T;
        }
        if (name === 'group.create') {
          const group = { id: randomId('g'), name: String(args.name || t('New folder')), collapsed: false, at: Date.now() };
          setGroups((prev) => [...prev, group]);
          return { group } as T;
        }
        if (name === 'group.delete') {
          const id = String(args.group || '');
          setGroups((prev) => prev.filter((folder) => folder.id !== id));
          setAgents((prev) => prev.map((agent) => agent.group === id ? { ...agent, group: undefined } : agent));
          setConversations((prev) => prev.map((conversation) => conversation.room?.group === id ? { ...conversation, room: { ...conversation.room, group: undefined } } : conversation));
          return {} as T;
        }
        if (name === 'group.update' || name === 'conversation.fresh' || name === 'conversation.compact' || name === 'routine.run') return {} as T;
        if (name === 'view.watch') return { watching: Array.isArray(args.views) ? args.views.length : 0 } as T;
        if (name === 'view.keep' || name === 'view.event' || name === 'view.action' || name === 'view.allow') {
          if (name === 'view.event' && args.handler === 'inc') {
            for (const [conv, list] of Object.entries(chatRef.current.messagesByConv)) {
              const found = list.find((m) => m.id === args.message);
              if (!found) continue;
              const blocks = found.blocks.map((b) => {
                if (b.kind !== 'view' || !b.view || b.view.id !== args.view) return b;
                const count = Number((b.view.state as { count?: number } | undefined)?.count || 0) + 1;
                const tree = JSON.parse(JSON.stringify(b.view.tree || {}));
                const walk = (node: Record<string, unknown>) => {
                  if (node.id === 'counter_val') node.runs = [{ text: String(count) }];
                  if (Array.isArray(node.c)) node.c.forEach((child) => child && typeof child === 'object' && walk(child as Record<string, unknown>));
                };
                walk(tree);
                return { ...b, view: { ...b.view, rev: (b.view.rev || 1) + 1, state: { ...(b.view.state || {}), count }, tree } };
              });
              commitChat(putMessage(chatRef.current, conv, { ...found, blocks }));
            }
          }
          return { ok: true, allowed: Boolean(args.allow) } as T;
        }
        if (name === 'view.filter') {
          for (const list of Object.values(chatRef.current.messagesByConv)) {
            const found = list.find((m) => m.id === args.message);
            const block = found?.blocks.find((b) => b.kind === 'view' && b.view?.id === args.view);
            if (block?.view?.tree) return { tree: block.view.tree } as T;
          }
          return {} as T;
        }
        if (name === 'app.list') return { apps: appsRef.current } as T;
        if (name === 'app.open') {
          const found = appsRef.current.find((a) => a.id === args.app || a.name === args.app);
          if (!found || !found.view) throw new WeaveError('not_found', t('App not found.'));
          return { app: found, view: found.view } as T;
        }
        if (name === 'app.close') return {} as T;
        if (name === 'app.save') {
          const id = randomId('app');
          const appName = String(args.name || t('Saved app'));
          let savedView: SavedApp['view'];
          for (const [conv, list] of Object.entries(chatRef.current.messagesByConv)) {
            const found = list.find((m) => m.id === args.message);
            if (!found) continue;
            const blocks = found.blocks.map((b) => {
              if (b.kind !== 'view' || !b.view || b.view.id !== args.view) return b;
              savedView = { ...b.view, app: { id, name: appName } };
              return { ...b, view: savedView };
            });
            commitChat(putMessage(chatRef.current, conv, { ...found, blocks }));
          }
          const created: SavedApp = { id, name: appName, title: savedView?.title || appName, agent: agentsRef.current[0]?.id, at: Date.now(), logic: savedView?.logic, view: savedView };
          setApps((prev) => [...prev, created]);
          return { app: created } as T;
        }
        if (name === 'app.remove') {
          setApps((prev) => prev.filter((a) => a.id !== args.app && a.name !== args.app));
          return { removed: true } as T;
        }
        if (name.startsWith('live.')) return {} as T;
        if (name === 'proposal.list') return { proposals: proposalsRef.current } as T;
        if (name === 'proposal.keep' || name === 'proposal.drop' || name === 'proposal.undo') {
          const id = String(args.id || '');
          const nextStatus: ProposalItem['status'] =
            name === 'proposal.keep' ? 'kept' : name === 'proposal.drop' ? 'dropped' : 'undone';
          const current = proposalsRef.current.find((p) => p.id === id);
          const updated: ProposalItem | undefined = current
            ? {
                ...current,
                status: nextStatus,
                decided: Date.now(),
                by: 'd_1',
                ...(current.kind === 'skill' && args.skill
                  ? { skill: { ...current.skill, ...(args.skill as ProposalItem['skill']) } as ProposalItem['skill'] }
                  : {}),
                ...(current.kind === 'note' && args.note
                  ? { note: { ...current.note, ...(args.note as ProposalItem['note']) } as ProposalItem['note'] }
                  : {}),
                ...(current.kind === 'fix' && args.fix
                  ? { fix: { ...current.fix, ...(args.fix as ProposalItem['fix']) } as ProposalItem['fix'] }
                  : {}),
              }
            : undefined;
          if (updated) {
            setProposals((prev) => prev.map((p) => (p.id === id ? updated : p)));
            let nextChat = chatRef.current;
            for (const [convId, list] of Object.entries(nextChat.messagesByConv)) {
              for (const msg of list) {
                if (!msg.learned?.some((x) => x.id === id)) continue;
                nextChat = putMessage(nextChat, convId, {
                  ...msg,
                  learned: msg.learned.map((x) => (x.id === id ? updated : x)),
                });
              }
            }
            commitChat(nextChat);
          }
          return { proposal: updated } as T;
        }
        if (name === 'proposal.later') {
          const ids = new Set(Array.isArray(args.ids) ? (args.ids as string[]) : []);
          const changed: ProposalItem[] = [];
          setProposals((prev) =>
            prev.map((p) => {
              if (!ids.has(p.id) || p.status !== 'waiting') return p;
              const next = { ...p, later: true };
              changed.push(next);
              return next;
            })
          );
          for (const [convId, list] of Object.entries(chatRef.current.messagesByConv)) {
            for (const msg of list) {
              if (!msg.learned?.some((x) => ids.has(x.id))) continue;
              commitChat(
                putMessage(chatRef.current, convId, {
                  ...msg,
                  learned: msg.learned.map((x) => (ids.has(x.id) ? { ...x, later: true } : x)),
                })
              );
            }
          }
          return { proposals: changed } as T;
        }
        if (name === 'proposal.ask') return { task: { id: randomId('t') } } as T;
        if (name === 'browser.record') {
          const ag = String(args.agent || agentsRef.current[0]?.id || 'a_1');
          const on = Boolean(args.on);
          setBrowserStates((prev) => ({
            ...prev,
            [ag]: { agent: ag, open: true, person: true, recording: on, steps: on ? (prev[ag]?.steps || 0) + 1 : 0 },
          }));
          return {} as T;
        }
        if (name === 'import.scan') {
          const obPath = typeof args.openbot === 'string' && args.openbot.trim() ? args.openbot.trim() : '/sample/openbot-demo';
          const gbPath = typeof args.grokbot === 'string' && args.grokbot.trim() ? args.grokbot.trim() : '';
          return {
            sources: [
              {
                from: 'openbot',
                name: 'OpenBot',
                found: true,
                where: obPath,
                counts: { agents: 2, conversations: 3, messages: 18, memories: 4, routines: 1, skills: 2 },
                text: '2 agents, 18 messages, 4 memories, 1 routine, 2 skills',
                provider: {
                  program: 'claude',
                  endpoint: 'https://api.example.invalid/anthropic',
                  token: true,
                  text: "OpenBot's Claude uses https://api.example.invalid/anthropic with a token.",
                },
              },
              {
                from: 'grokbot',
                name: 'Grok Bot',
                found: Boolean(gbPath),
                ...(gbPath
                  ? {
                      where: gbPath,
                      counts: { agents: 1, conversations: 1, messages: 5 },
                      text: '1 agent, 5 messages',
                    }
                  : { why: 'No Grok Bot folder found at the default path in this preview.' }),
              },
            ],
          } as T;
        }
        if (name === 'memory.list') {
          const ag = typeof args.agent === 'string' ? args.agent : '';
          const list = ag ? memoriesRef.current.filter((m) => m.shared || !m.agent || m.agent === ag) : memoriesRef.current;
          return { memories: list } as T;
        }
        if (name === 'routine.list') {
          return { routines: routinesRef.current } as T;
        }
        if (name === 'agent.copy_chats') {
          const from = String(args.from || '');
          const to = String(args.to || '');
          const own = conversationsRef.current.filter((c) => c.agent === from && !c.room && !c.side && !c.routine);
          let copiedMsgs = 0;
          const addedConvs: Conversation[] = [];
          let nextChat = chatRef.current;
          let main: string | undefined;
          for (const c of own) {
            const newCid = randomId('c');
            addedConvs.push({ ...c, id: newCid, agent: to });
            if (c.main) main = newCid;
            for (const m of nextChat.messagesByConv[c.id] || []) {
              if (m.deleted) continue;
              nextChat = putMessage(nextChat, newCid, {
                ...m,
                id: randomId('msg'),
                conversation: newCid,
                ...(m.role === 'agent' ? { agent: to } : {}),
              });
              copiedMsgs += 1;
            }
          }
          if (addedConvs.length) {
            setConversations((prev) => [...addedConvs, ...prev]);
            commitChat(nextChat);
          }
          return { conversations: addedConvs.length, messages: copiedMsgs, main } as T;
        }
        if (name === 'voice.get') return { voice: voiceSettingsRef.current } as T;
        if (name === 'voice.put') {
          setVoiceSettings((prev) => ({
            ...(prev || {}),
            ...(args.dictation ? { dictation: { ...(prev?.dictation || {}), ...(args.dictation as Record<string, unknown>) } } : {}),
            ...(args.speech ? { speech: { ...(prev?.speech || {}), ...(args.speech as Record<string, unknown>) } } : {}),
            ...(args.live ? { live: { ...(prev?.live || {}), ...(args.live as Record<string, unknown>) } } : {}),
          }));
          return { voice: voiceSettingsRef.current } as T;
        }
        if (name === 'voice.key') {
          const svc = String(args.service || '');
          const key = String(args.key || '').trim();
          setVoiceSettings((prev) => {
            const curKeys = new Set(prev?.keys || []);
            if (key) curKeys.add(svc);
            else curKeys.delete(svc);
            return { ...(prev || {}), keys: [...curKeys] };
          });
          return { voice: voiceSettingsRef.current } as T;
        }
        if (name === 'share.list') {
          return { shares: [...demoSharesRef.current] } as T;
        }
        if (name === 'share.create') {
          const days = typeof args.days === 'number' ? args.days : 7;
          const now = Date.now();
          const token = `demo${randomId('tok').replace(/[^a-z0-9]/gi, '')}0123456789abcdef0123456789abcdef`.slice(0, 48);
          const share: PublicShare = {
            id: randomId('sh'),
            file: String(args.file || ''),
            name: String(args.name || 'file'),
            mime: String(args.name || '').endsWith('.html') ? 'text/html' : 'application/octet-stream',
            created_at: now,
            expires_at: days === 0 ? 0 : now + days * 86400000,
            revoked_at: 0,
          };
          demoSharesRef.current = [share, ...demoSharesRef.current];
          return { share, token, path: `/s/${token}` } as T;
        }
        if (name === 'share.revoke') {
          const id = String(args.id || '');
          const now = Date.now();
          let updated: PublicShare | null = null;
          demoSharesRef.current = demoSharesRef.current.map((s) => {
            if (s.id !== id) return s;
            updated = { ...s, revoked_at: s.revoked_at || now };
            return updated;
          });
          if (!updated) throw new WeaveError('not_found', 'There is no such shared link.');
          return { share: updated } as T;
        }
        if (name === 'import.run') {
          const from = String(args.from || 'openbot');
          const carried = Boolean(args.carry_provider);
          return {
            from,
            where: String(args.path || `/sample/${from}-demo`),
            text: from === 'openbot' ? '2 agents, 18 messages, 4 memories, 1 routine, 2 skills' : '1 agent, 5 messages',
            came: from === 'openbot' ? { agents: 2, conversations: 3, messages: 18, memories: 4, routines: 1, skills: 2 } : { agents: 1, conversations: 1, messages: 5 },
            already: { skills: 1 },
            not: ['Secrets and MCP environment variables were left behind on purpose.'],
            ...(carried
              ? {
                  provider: {
                    carried: true,
                    program: 'claude-acp',
                    endpoint: 'https://api.example.invalid/anthropic',
                  },
                }
              : {}),
          } as T;
        }
        const { demoCards, DEMO_CARDS_CHAT } = await import('../lib/demoCards');
        const epoch = epochRef.current;
        const later = (ms: number, work: () => void) => (ms ? void window.setTimeout(() => epoch === epochRef.current && work(), ms) : work());
        const answered = demoCards(name, args, {
          change: (message, card, patch, ms = 0) => later(ms, () => {
            const chat = Object.values(chatRef.current.messagesByConv).flat().find((m) => m.id === message);
            // Taken back in the meantime: then it isn't sent after all.
            if (!chat || (patch.state === 'sent' && !chat.blocks.some((b) => b.card?.id === card && b.card.state === 'sending'))) return;
            commitChat(putMessage(chatRef.current, chat.conversation, { ...chat, blocks: chat.blocks.map((b) => (b.card?.id === card ? { ...b, card: { ...b.card, ...patch } } : b)) }));
          }),
          say: (text, ms) => later(ms, () => commitChat(putMessage(chatRef.current, DEMO_CARDS_CHAT, {
            id: randomId('msg'), conversation: DEMO_CARDS_CHAT, role: 'agent', agent: 'a_2', at: Date.now(), status: 'done', blocks: [{ kind: 'text', text }],
          }))),
          setBrowser: (agent, patch) => setBrowserStates((prev) => ({ ...prev, [agent]: { ...prev[agent], agent, ...patch } })),
        });
        if (answered !== undefined) return answered as T;
        const { demoSpools } = await import('../lib/demoSpools');
        const sample = demoSpools(name, args, { servers: mcpRef.current, setServers: setMcpServers, onConnect: setConnecting });
        if (sample !== undefined) return sample as T;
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

  // Keep server-side view timers and live data active only for views currently visible on screen.
  useEffect(() => {
    if (demoMode || wsStatus !== 'connected') return;
    let timer: number | undefined;
    let lastSent = '';
    const flush = () => {
      const views = getWatchedViews();
      const sig = views.map((v) => `${v.message}:${v.view}`).sort().join('|');
      if (sig === lastSent) return;
      lastSent = sig;
      cmd('view.watch', { views }).catch(() => undefined);
    };
    const schedule = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = window.setTimeout(flush, 50);
    };
    flush();
    const unsub = subscribeWatchedViews(schedule);
    return () => {
      unsub();
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [demoMode, wsStatus, cmd]);

  const refreshDefaults = useCallback(async () => {
    if (demoRef.current) return;
    const res = await cmd<{ defaults?: Defaults }>('defaults.get');
    if (res?.defaults) setDefaults({ ...FIRST_DEFAULTS, ...res.defaults });
  }, [cmd]);

  const refreshApps = useCallback(async () => {
    if (demoRef.current) return;
    const res = await cmd<{ apps?: SavedApp[] }>('app.list', { views: true });
    setApps(res?.apps || []);
  }, [cmd]);

  const refreshSecrets = useCallback(async () => {
    if (demoRef.current) return;
    const res = await cmd<{ secrets?: SecretItem[] }>('secret.list');
    setSecrets(res?.secrets || []);
  }, [cmd]);

  const refreshRoutines = useCallback(async () => {
    if (demoRef.current) return;
    const res = await cmd<{ routines?: RoutineItem[] }>('routine.list', { secrets: false });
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

  const refreshProposals = useCallback(async () => {
    if (demoRef.current) return;
    const res = await cmd<{ proposals?: ProposalItem[] }>('proposal.list', { status: 'all' });
    setProposals(res?.proposals || []);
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

  const refreshVoice = useCallback(async () => {
    if (demoRef.current) return;
    const res = await cmd<{ voice?: VoiceWire }>('voice.get');
    if (res?.voice) setVoiceSettings(voiceFromServer(res.voice));
  }, [cmd]);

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

      const finished = chatRef.current.runs[String(frame.run || '')];
      const result = applyChatFrame(chatRef.current, frame);
      commitChat(result.state);
      if (result.gap) socketRef.current?.resync();

      if (type === 'synced') {
        syncedRef.current = true;
        setLoaded(true);
        if (Array.isArray(frame.groups)) setGroups(frame.groups as GroupFolder[]);
        const quiet = (what: string) => (err: unknown) => console.warn(`Weave: ${what} could not be read.`, err);
        refreshBrains().catch(quiet('the brains'));
        refreshPeople().catch(quiet('the people here'));
        refreshDefaults().catch(quiet('the settings'));
        refreshProposals().catch(quiet('the proposals'));
        refreshVoice().catch(quiet('voice settings'));
        cmd<{ emoji?: CustomEmoji[] }>('emoji.list')
          .then((res) => setCustomEmoji(res?.emoji || []))
          .catch(quiet('the emoji'));
        const back = takeReturn();
        if (back) {
          if (back.chat && conversationsRef.current.some((c) => c.id === back.chat)) setActiveConversationId(back.chat);
          else if (waitingEntry()) setSection('spools');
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
        const about = (conversation: string) => {
          const chat = conversationsRef.current.find((c) => c.id === conversation);
          const agent = chat && agentsRef.current.find((a) => a.id === chat.agent);
          return { inFront: conversation !== '' && conversation === frontRef.current && !document.hidden, muted: Boolean(agent?.muted) };
        };
        if (kind === 'run.finished' && news && finished && frame.status !== 'cancelled') {
          const room = conversationsRef.current.find((c) => c.id === finished.conversation)?.room;
          playSound(room ? 'other' : 'reply', about(finished.conversation));
        }

        if (kind === 'agent.created' || kind === 'agent.updated') {
          const ag = frame.agent as Agent;
          if (ag?.id) {
            // The whole agent comes each time: a field left out follows the default again.
            setAgents((prev) => (prev.some((a) => a.id === ag.id) ? prev.map((a) => (a.id === ag.id ? ag : a)) : [...prev, ag]));
          }
        } else if (kind === 'agent.deleted') {
          const id = String(frame.agent || '');
          setAgents((prev) => prev.filter((a) => a.id !== id));
          // Its chats go with it, the open one too. Groups it was in stay.
          const gone = new Set(conversationsRef.current.filter((c) => !c.room && c.agent === id).map((c) => c.id));
          setConversations((prev) => prev.filter((c) => c.room || c.agent !== id));
          setActiveConversationId((cur) => (cur && gone.has(cur) ? null : cur));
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
          if (news) {
            pushToast(t('Approval required'), serverText(String(frame.title || '')), 'info');
            playSound('waiting', about(String(frame.conversation || chatRef.current.runs[String(frame.run || '')]?.conversation || '')));
          }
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
        } else if (kind === 'app.removed') {
          const id = String(frame.app || '');
          setApps((prev) => prev.filter((a) => a.id !== id));
        } else if (kind === 'app.changed') {
          const id = String(frame.app || '');
          setApps((prev) =>
            prev.map((a) => {
              if (a.id !== id) return a;
              if (frame.view && typeof frame.view === 'object') {
                return { ...a, view: frame.view as SavedApp['view'] };
              }
              return a.view
                ? {
                    ...a,
                    view: {
                      ...a.view,
                      ...(frame.rev !== undefined ? { rev: Number(frame.rev) } : {}),
                      ...(frame.tree ? { tree: frame.tree as Record<string, unknown> } : {}),
                    },
                  }
                : a;
            })
          );
        } else if (kind === 'proposal.created' || kind === 'proposal.updated') {
          const p = frame.proposal as ProposalItem | undefined;
          if (p?.id) {
            setProposals((prev) => (prev.some((x) => x.id === p.id) ? prev.map((x) => (x.id === p.id ? p : x)) : [p, ...prev]));
            if (kind === 'proposal.created' && p.status === 'waiting' && news) {
              pushToast(t('New proposal'), p.skill?.name || p.fix?.name || p.note?.text || t('Review under Proposals'), 'info');
            }
          }
        } else if (kind === 'emoji.changed') {
          setCustomEmoji((frame.emoji as CustomEmoji[]) || []);
        } else if (kind === 'shop.changed') {
          setSpoolsNews((n) => n + 1);
        } else if (kind === 'voice.updated') {
          if (frame.voice && typeof frame.voice === 'object') {
            setVoiceSettings(voiceFromServer(frame.voice as VoiceWire));
          }
        } else if (kind === 'notify' && news) {
          const what = String(frame.about || '');
          // A question in the chat on screen has its own card there. A second notice would cover the message box.
          const shown = what === 'waiting' && sectionRef.current === 'chat' && about(String(frame.conversation || '')).inFront;
          if (!shown) pushToast(serverText(String(frame.title || 'Weave')), serverText(String(frame.body || '')), 'info');
          playSound(
            what === 'routine.posted' ? 'routine' : what === 'routine.failed' ? 'failed' : what === 'waiting' ? 'waiting' : 'reply',
            about(String(frame.conversation || ''))
          );
        }
        return;
      }

      if (type === 'view.frame') {
        publishWeftFrame(frame as unknown as Parameters<typeof publishWeftFrame>[0]);
        return;
      }

      if (type === 'view.invalid') {
        publishWeftInvalid(frame as unknown as Parameters<typeof publishWeftInvalid>[0]);
        return;
      }

      if (type === 'view.open') {
        const url = safeHttpUrl(typeof frame.url === 'string' ? frame.url : '');
        if (url) window.open(url, '_blank', 'noopener,noreferrer');
        else pushToast(t('Blocked unsafe link'), t('Only http and https links can be opened.'), 'bad');
        return;
      }

      if (type === 'view.copy') {
        const api = getWeft();
        const cur = sessionRef.current;
        const doCopy = async () => {
          if (typeof frame.file === 'string' && cur && !demoRef.current && api) {
            const blobUrl = await fetchAuthBlobUrl(cur.baseUrl, cur.token, frame.file);
            try {
              const ok = await api.copy(frame, () => blobUrl);
              pushToast(ok ? t('Copied') : t('Could not copy'), undefined, ok ? 'ok' : 'bad');
            } finally {
              URL.revokeObjectURL(blobUrl);
            }
            return;
          }
          if (api) {
            const ok = await api.copy(frame);
            pushToast(ok ? t('Copied') : t('Could not copy'), undefined, ok ? 'ok' : 'bad');
          } else if (typeof frame.text === 'string' && navigator.clipboard) {
            await navigator.clipboard.writeText(frame.text);
            pushToast(t('Copied'), undefined, 'ok');
          }
        };
        doCopy().catch(() => pushToast(t('Could not copy'), undefined, 'bad'));
        return;
      }

      if (type === 'view.sound') {
        if (soundPrefs.get().views) getWeft()?.sound(frame);
        return;
      }

      if (type === 'say' && typeof frame.text === 'string') {
        publishVoiceSay({
          conversation: typeof frame.conversation === 'string' ? frame.conversation : undefined,
          agent: typeof frame.agent === 'string' ? frame.agent : undefined,
          run: typeof frame.run === 'string' ? frame.run : undefined,
          text: frame.text,
        });
        return;
      }

      if (type === 'connect' && frame.connect && typeof frame.connect === 'object') {
        const step = frame.connect as CatalogConnect;
        setConnecting(step);
        if (step.step === 'agents' || step.step === 'done') {
          setSpoolsNews((n) => n + 1);
          refreshMcp().catch((err) => console.warn('Weave: the connected apps could not be read.', err));
        }
        return;
      }

      if (type === 'apps') {
        setSpoolsNews((n) => n + 1);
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
    [amendSession, commitChat, dropSession, pushToast, refreshBrains, refreshDefaults, refreshMcp, refreshPeople, refreshProposals, refreshVoice]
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
        let chat = chatRef.current;
        const picked = opts?.answer || opts?.form;
        const source = chat.messagesByConv[conversationId]?.find(m => m.id === picked?.message);
        if (source) chat = putMessage(chat, conversationId, {
          ...source, blocks: source.blocks.map(b => b.card && b.card.id === picked?.card
            ? { ...b, card: { ...b.card, ...(opts?.form ? { answers: opts.form.answers } : { chosen: text }), answered: Date.now() } } : b),
        });
        const withMine = putMessage(chat, conversationId, {
          ...(source ? { answer: { message: source.id, how: opts?.form ? 'form' : 'picked' } } : {}),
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
        ...(opts?.live ? { live: true } : {}),
      });
    },
    [commitChat]
  );

  /** Sends a chat's draft. When that fails, the words, files and reply come back to that same chat. */
  const sendDraft = useCallback(
    async (conversationId: string): Promise<boolean> => {
      const draft = getDraft(conversationId);
      const text = withEmoji(sentText(draft.text, draft.files).trim(), undefined, undefined, chatPrefs.get().tone);
      if (draft.uploading > 0 || (!text && draft.files.length === 0)) return false;
      const epoch = epochRef.current;
      const print = draftPrint(draft);
      const cid = draft.retry?.print === print ? draft.retry.cid : randomId('m');
      patchDraft(conversationId, { text: '', files: [], reply: null, error: '', retry: undefined });
      try {
        await sendMessage(conversationId, text, { cid, files: draft.files, reply: draft.reply || undefined });
        playSound('sent');
        for (const f of draft.files) if (f.preview) window.setTimeout(() => URL.revokeObjectURL(f.preview || ''), 60_000);
        return true;
      } catch (err) {
        if (epoch !== epochRef.current) return false;
        patchDraft(conversationId, (now) => ({
          text: now.text.trim() ? `${draft.text}\n\n${now.text}` : draft.text,
          files: [...draft.files, ...now.files.filter((f) => !draft.files.some((x) => (x.token ?? x.file) === (f.token ?? f.file)))],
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
  const uploadToDraft = useCallback(async (conversationId: string, files: File[], at?: number) => {
    const epoch = epochRef.current;
    const cur = sessionRef.current;
    // Each file has its place in the words at once, and is uploaded after that.
    const waiting: { file: File; token: string }[] = [];
    patchDraft(conversationId, (d) => {
      const all = [...d.files];
      for (const given of files) {
        const name = freeName(given.name || 'file', given.size, all);
        const mime = given.type || 'application/octet-stream';
        const file = name === given.name ? given : new File([given], name, { type: given.type });
        const preview = kindOfFile(mime) === 'image' && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(given) : undefined;
        const token = tokenOf(name, given.size);
        all.push({ file: '', name, mime, size: given.size, token, preview });
        waiting.push({ file, token });
      }
      const { text } = putTokens(d.text, at ?? d.text.length, waiting.map((w) => w.token));
      return { text, files: all, uploading: d.uploading + files.length, error: '' };
    });
    for (const { file, token } of waiting) {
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
        text: done ? d.text : d.text.replace(`${token} `, '').replace(token, ''),
        files: done
          ? d.files.map((f) => {
              if (f.token !== token) return f;
              const ready = { ...f, ...done };
              remember(ready);
              return ready;
            })
          : d.files.filter((f) => f.token !== token),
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
      loaded: demoMode || loaded,
      wsDetail,
      moved,
      welcome,
      isOwner,
      canManagePeople,
      sandboxesAvailable,
      section,
      setSection,
      settingsAgent,
      teachFor,
      teach,
      settingsTab,
      setSettingsTab,
      openSettings,
      memoryTab,
      setMemoryTab,
      openMemory,
      brainsTab,
      setBrainsTab,
      openBrains,
      activeAppId,
      openApp,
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
      apps,
      routines,
      memories,
      skills,
      proposals,
      programs,
      mcpServers,
      users,
      invites,
      devices,
      activity,
      activityMore,
      voiceSettings,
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
      refreshApps,
      refreshSecrets,
      refreshRoutines,
      refreshMemories,
      refreshSkills,
      refreshProposals,
      refreshBrains,
      refreshMcp,
      refreshPeople,
      refreshDevices,
      refreshActivity,
      refreshVoice,
      connecting,
      spoolsNews,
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
      loaded,
      wsDetail,
      moved,
      welcome,
      isOwner,
      canManagePeople,
      sandboxesAvailable,
      section,
      settingsAgent,
      teachFor,
      teach,
      settingsTab,
      openSettings,
      memoryTab,
      setMemoryTab,
      openMemory,
      brainsTab,
      setBrainsTab,
      openBrains,
      activeAppId,
      openApp,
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
      apps,
      routines,
      memories,
      skills,
      proposals,
      programs,
      mcpServers,
      users,
      invites,
      devices,
      activity,
      activityMore,
      voiceSettings,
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
      refreshApps,
      refreshSecrets,
      refreshRoutines,
      refreshMemories,
      refreshSkills,
      refreshProposals,
      refreshBrains,
      refreshMcp,
      refreshPeople,
      refreshDevices,
      refreshActivity,
      refreshVoice,
      connecting,
      spoolsNews,
    ]
  );

  return <WeaveContext.Provider value={value}>{children}</WeaveContext.Provider>;
};

export function useWeave(): WeaveContextValue {
  const ctx = useContext(WeaveContext);
  if (!ctx) throw new Error('useWeave must be used inside WeaveProvider');
  return ctx;
}
