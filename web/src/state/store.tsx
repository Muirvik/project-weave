import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AcpProgram,
  ActiveRun,
  ActivityEntry,
  Agent,
  ApprovalRequest,
  BrowserFrame,
  BrowserState,
  Conversation,
  DeviceItem,
  GroupFolder,
  InviteItem,
  LinkAsk,
  McpServerItem,
  MemoryItem,
  Message,
  MessageBlock,
  RoutineItem,
  SecretItem,
  SkillItem,
  ToolCallState,
  UploadedFile,
  UserItem,
  WelcomeFrame,
} from '../types/protocol';
import { logoutDevice } from '../lib/api';
import { createDemoDataset } from '../lib/demo';
import { applyDeltaText, randomId } from '../lib/format';
import { WeaveSocket, type WsConnectionStatus, type WsFrame } from '../lib/ws';

export type NavSection =
  | 'chat'
  | 'secrets'
  | 'routines'
  | 'memory'
  | 'brains'
  | 'people'
  | 'activity';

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
}

interface WeaveContextValue {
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
  welcome: WelcomeFrame | null;
  isOwner: boolean;
  sandboxesAvailable: boolean;

  section: NavSection;
  setSection: (s: NavSection) => void;

  agents: Agent[];
  groups: GroupFolder[];
  conversations: Conversation[];
  activeConversationId: string | null;
  setActiveConversationId: (id: string | null) => void;
  messagesByConv: Record<string, Message[]>;
  runs: Record<string, ActiveRun>;
  tools: Record<string, ToolCallState>;
  approvals: Record<string, ApprovalRequest>;
  browserStates: Record<string, BrowserState>;
  browserFrames: Record<string, BrowserFrame>;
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

  toasts: ToastNotice[];
  pushToast: (title: string, body?: string, tone?: 'info' | 'ok' | 'bad') => void;
  dismissToast: (id: string) => void;

  cmd: <T = unknown>(name: string, args?: Record<string, unknown>) => Promise<T>;
  sendMessage: (
    conversationId: string,
    text: string,
    opts?: {
      files?: UploadedFile[];
      reply?: { message: string; quote?: string };
      answer?: Record<string, unknown>;
      form?: Record<string, unknown>;
    }
  ) => Promise<void>;
  cancelRun: (runId: string) => void;
  approveCall: (
    callId: string,
    allow: boolean,
    opts?: { always?: boolean; once?: boolean; every?: boolean }
  ) => void;
  loadConversationMessages: (conversationId: string, beforeId?: string) => Promise<boolean>;

  refreshSecrets: () => Promise<void>;
  refreshRoutines: () => Promise<void>;
  refreshMemories: () => Promise<void>;
  refreshSkills: () => Promise<void>;
  refreshBrains: () => Promise<void>;
  refreshMcp: () => Promise<void>;
  refreshPeople: () => Promise<void>;
  refreshDevices: () => Promise<void>;
  refreshActivity: () => Promise<void>;
}

const SESSION_KEY = 'weave.session.v1';
const THEME_KEY = 'weave.theme.v1';

const WeaveContext = createContext<WeaveContextValue | null>(null);

function loadStoredSession(): SessionCreds | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SessionCreds;
    if (parsed?.token) return parsed;
  } catch {
    // ignore
  }
  return null;
}

export const WeaveProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'light' ? 'light' : 'dark';
  });

  const [session, setSessionState] = useState<SessionCreds | null>(() => loadStoredSession());
  const [demoMode, setDemoMode] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('demo') === '1';
  });
  const [worstCase, setWorstCaseState] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('stress') === '1';
  });

  const [wsStatus, setWsStatus] = useState<WsConnectionStatus>('disconnected');
  const [wsDetail, setWsDetail] = useState('');
  const [welcome, setWelcome] = useState<WelcomeFrame | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [sandboxesAvailable, setSandboxesAvailable] = useState(false);

  const [section, setSection] = useState<NavSection>('chat');
  const [agents, setAgents] = useState<Agent[]>([]);
  const [groups, setGroups] = useState<GroupFolder[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messagesByConv, setMessagesByConv] = useState<Record<string, Message[]>>({});
  const [runs, setRuns] = useState<Record<string, ActiveRun>>({});
  const [tools, setTools] = useState<Record<string, ToolCallState>>({});
  const [approvals, setApprovals] = useState<Record<string, ApprovalRequest>>({});
  const [browserStates, setBrowserStates] = useState<Record<string, BrowserState>>({});
  const [browserFrames, setBrowserFrames] = useState<Record<string, BrowserFrame>>({});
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
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const socketRef = useRef<WeaveSocket | null>(null);
  const seqRef = useRef<number>(0);
  const frontConvRef = useRef<string>('');
  const frameUrlsRef = useRef<Record<string, string>>({});

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#110F12' : '#FAF7F2');
  }, [theme]);

  useEffect(() => {
    frontConvRef.current = activeConversationId || '';
    if (socketRef.current && wsStatus === 'connected') {
      socketRef.current.sendRaw({
        t: 'device',
        active: !document.hidden,
        front: activeConversationId || '',
      });
    }
  }, [activeConversationId, wsStatus]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const pushToast = useCallback((title: string, body?: string, tone: 'info' | 'ok' | 'bad' = 'info') => {
    const id = randomId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, title, body, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const hydrateDemo = useCallback((stress: boolean) => {
    const d = createDemoDataset(stress);
    setWelcome({
      t: 'welcome',
      version: 2,
      loom: 'weave-0.1.0-preview',
      user: 'u_1',
      username: 'maurice',
      device: 'd_1',
      seq: 42,
      has_password: true,
    });
    setIsOwner(true);
    setSandboxesAvailable(true);
    setWsStatus('connected');
    setWsDetail('Local Preview');
    setAgents(d.agents);
    setGroups(d.groups);
    setConversations(d.conversations);
    setMessagesByConv(d.messages);
    setTools(d.tools);
    setApprovals(d.approvals);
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
    setRuns({});
    setActiveConversationId((cur) => (cur && d.conversations.some((c) => c.id === cur) ? cur : d.conversations[0]?.id || null));
  }, []);

  useEffect(() => {
    if (demoMode) {
      hydrateDemo(worstCase);
    }
  }, [demoMode, worstCase, hydrateDemo]);

  const startDemo = useCallback(() => {
    setDemoMode(true);
  }, []);

  const exitDemo = useCallback(() => {
    setDemoMode(false);
    setWsStatus('disconnected');
    setWelcome(null);
    setAgents([]);
    setConversations([]);
    setMessagesByConv({});
    setActiveConversationId(null);
  }, []);

  const setWorstCase = useCallback((on: boolean) => {
    setWorstCaseState(on);
  }, []);

  const setSession = useCallback((s: SessionCreds) => {
    setDemoMode(false);
    localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    setSessionState(s);
  }, []);

  const signOut = useCallback(async () => {
    if (demoMode) {
      exitDemo();
      return;
    }
    const cur = session;
    socketRef.current?.stop();
    socketRef.current = null;
    localStorage.removeItem(SESSION_KEY);
    setSessionState(null);
    setWelcome(null);
    setAgents([]);
    setConversations([]);
    setMessagesByConv({});
    setActiveConversationId(null);
    seqRef.current = 0;
    if (cur) {
      await logoutDevice(cur.baseUrl, cur.token);
    }
  }, [demoMode, exitDemo, session]);

  const upsertMessage = useCallback((convId: string, msg: Message) => {
    setMessagesByConv((prev) => {
      const list = prev[convId] || [];
      const idx = list.findIndex((m) => m.id === msg.id);
      if (idx >= 0) {
        const next = [...list];
        next[idx] = msg;
        return { ...prev, [convId]: next };
      }
      return { ...prev, [convId]: [...list, msg].sort((a, b) => a.at - b.at) };
    });
  }, []);

  const cmd = useCallback(
    async <T = unknown,>(name: string, args: Record<string, unknown> = {}): Promise<T> => {
      if (demoMode) {
        if (name === 'agent.create') {
          const newAgent: Agent = {
            id: randomId('a'),
            name: String(args.name || 'New Agent'),
            acp_agent: String(args.acp_agent || 'antigravity-acp'),
            instructions: String(args.instructions || ''),
            color: String(args.color || 'apricot'),
            permission: String(args.permission || 'ask'),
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
          return { agent: newAgent } as T;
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
            id: randomId('mem'),
            agent: String(args.agent || ''),
            shared: !args.agent,
            text: String(args.text || ''),
            site: typeof args.site === 'string' ? args.site : '',
            at: Date.now(),
          };
          setMemories((prev) => [m, ...prev]);
          return { id: m.id } as T;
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
              name: String(args.name ?? existing?.name ?? 'Routine'),
              agent: String(args.agent ?? existing?.agent ?? agents[0]?.id ?? 'a_1'),
              prompt: String(args.prompt ?? existing?.prompt ?? ''),
              when: existing?.when || 'Scheduled (preview)',
              tz: String(args.tz ?? existing?.tz ?? 'Europe/Dublin'),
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
        return {} as T;
      }
      if (!socketRef.current) throw new Error('Not connected to server.');
      return socketRef.current.cmd<T>(name, args);
    },
    [demoMode, agents]
  );

  const refreshSecrets = useCallback(async () => {
    if (demoMode) return;
    const res = await cmd<{ secrets?: SecretItem[] }>('secret.list');
    setSecrets(res?.secrets || []);
  }, [cmd, demoMode]);

  const refreshRoutines = useCallback(async () => {
    if (demoMode) return;
    const res = await cmd<{ routines?: RoutineItem[] }>('routine.list');
    setRoutines(res?.routines || []);
  }, [cmd, demoMode]);

  const refreshMemories = useCallback(async () => {
    if (demoMode) return;
    const res = await cmd<{ memories?: MemoryItem[] }>('memory.list', { limit: 200 });
    setMemories(res?.memories || []);
  }, [cmd, demoMode]);

  const refreshSkills = useCallback(async () => {
    if (demoMode) return;
    const res = await cmd<{ skills?: SkillItem[] }>('skill.list', { bodies: true });
    setSkills(res?.skills || []);
  }, [cmd, demoMode]);

  const refreshBrains = useCallback(async () => {
    if (demoMode) return;
    const res = await cmd<{ programs?: AcpProgram[]; owner?: boolean; sandboxes?: boolean }>('acp.list');
    setPrograms(res?.programs || []);
    if (typeof res?.owner === 'boolean') setIsOwner(res.owner);
    if (typeof res?.sandboxes === 'boolean') setSandboxesAvailable(res.sandboxes);
  }, [cmd, demoMode]);

  const refreshMcp = useCallback(async () => {
    if (demoMode) return;
    const res = await cmd<{ servers?: McpServerItem[] }>('mcp.list');
    setMcpServers(res?.servers || []);
  }, [cmd, demoMode]);

  const refreshPeople = useCallback(async () => {
    if (demoMode) return;
    try {
      const [uRes, iRes] = await Promise.all([
        cmd<{ users?: UserItem[] }>('user.list'),
        cmd<{ invites?: InviteItem[] }>('invite.list'),
      ]);
      setUsers(uRes?.users || []);
      setInvites(iRes?.invites || []);
    } catch {
      // Members do not have owner/admin access to user.list
    }
  }, [cmd, demoMode]);

  const refreshDevices = useCallback(async () => {
    if (demoMode) return;
    const res = await cmd<{ devices?: DeviceItem[] }>('device.list');
    setDevices(res?.devices || []);
  }, [cmd, demoMode]);

  const refreshActivity = useCallback(async () => {
    if (demoMode) return;
    const res = await cmd<{ activity?: ActivityEntry[] }>('activity.list', { limit: 150 });
    setActivity(res?.activity || []);
  }, [cmd, demoMode]);

  const loadConversationMessages = useCallback(
    async (conversationId: string, beforeId?: string): Promise<boolean> => {
      if (demoMode) return false;
      const args: Record<string, unknown> = { conversation: conversationId, limit: 50 };
      if (beforeId) args.before = beforeId;
      const res = await cmd<{ messages?: Message[]; more?: boolean }>('messages.list', args);
      const fetched = res?.messages || [];
      if (fetched.length > 0) {
        setMessagesByConv((prev) => {
          const existing = prev[conversationId] || [];
          const map = new Map<string, Message>();
          for (const m of [...fetched, ...existing]) map.set(m.id, m);
          const merged = Array.from(map.values()).sort((a, b) => a.at - b.at);
          return { ...prev, [conversationId]: merged };
        });
      }
      return Boolean(res?.more);
    },
    [cmd, demoMode]
  );

  const handleFrame = useCallback(
    (frame: WsFrame) => {
      const t = frame.t;

      if (t === 'welcome') {
        const w = frame as unknown as WelcomeFrame;
        setWelcome(w);
        if (w.reset) {
          setAgents([]);
          setConversations([]);
          setMessagesByConv({});
          setRuns({});
          setTools({});
          setApprovals({});
        }
        return;
      }

      if (t === 'snapshot') {
        if (typeof frame.seq === 'number') seqRef.current = frame.seq;
        const snapAgents = (frame.agents as Agent[]) || [];
        const snapConvs = (frame.conversations as Conversation[]) || [];
        const snapMsgs = (frame.messages as Message[]) || [];
        setAgents(snapAgents);
        setConversations(snapConvs);
        const grouped: Record<string, Message[]> = {};
        for (const m of snapMsgs) {
          if (!grouped[m.conversation]) grouped[m.conversation] = [];
          grouped[m.conversation].push(m);
        }
        for (const key of Object.keys(grouped)) {
          grouped[key].sort((a, b) => a.at - b.at);
        }
        setMessagesByConv(grouped);
        setActiveConversationId((cur) => {
          if (cur && snapConvs.some((c) => c.id === cur)) return cur;
          return snapConvs[0]?.id || null;
        });
        return;
      }

      if (t === 'synced') {
        if (typeof frame.seq === 'number') seqRef.current = frame.seq;
        const liveRuns = (frame.runs as ActiveRun[]) || [];
        const nextRuns: Record<string, ActiveRun> = {};
        for (const r of liveRuns) nextRuns[r.run] = r;
        setRuns(nextRuns);
        if (Array.isArray(frame.groups)) {
          setGroups(frame.groups as GroupFolder[]);
        }
        // Fetch initial brain/owner metadata
        socketRef.current
          ?.cmd<{ programs?: AcpProgram[]; owner?: boolean; sandboxes?: boolean }>('acp.list')
          .then((res) => {
            setPrograms(res?.programs || []);
            if (typeof res?.owner === 'boolean') setIsOwner(res.owner);
            if (typeof res?.sandboxes === 'boolean') setSandboxesAvailable(res.sandboxes);
          })
          .catch(() => {});
        return;
      }

      if (t === 'event') {
        if (typeof frame.seq === 'number') seqRef.current = frame.seq;
        const kind = String(frame.kind || '');

        if (kind === 'agent.created' || kind === 'agent.updated') {
          const ag = frame.agent as Agent;
          if (ag?.id) {
            setAgents((prev) => {
              const idx = prev.findIndex((a) => a.id === ag.id);
              if (idx >= 0) {
                const next = [...prev];
                next[idx] = { ...next[idx], ...ag };
                return next;
              }
              return [...prev, ag];
            });
          }
        } else if (kind === 'agent.deleted') {
          const id = String(frame.agent || '');
          setAgents((prev) => prev.filter((a) => a.id !== id));
        } else if (kind === 'conversation.created') {
          const conv = frame.conversation as Conversation;
          if (conv?.id) {
            setConversations((prev) => {
              if (prev.some((c) => c.id === conv.id)) return prev;
              return [conv, ...prev];
            });
            setActiveConversationId((cur) => cur || conv.id);
          }
        } else if (kind === 'conversation.updated') {
          const patch = frame.conversation as Conversation;
          if (patch?.id) {
            setConversations((prev) =>
              prev.map((c) => (c.id === patch.id ? { ...c, ...patch } : c))
            );
          }
        } else if (kind === 'conversation.deleted') {
          const id = String(frame.conversation || '');
          setConversations((prev) => prev.filter((c) => c.id !== id));
          setActiveConversationId((cur) => (cur === id ? null : cur));
        } else if (kind === 'message.created' || kind === 'message.updated') {
          const convId = String(frame.conversation || '');
          const msg = frame.message as Message;
          if (convId && msg?.id) {
            upsertMessage(convId, msg);
          }
        } else if (kind === 'message.deleted') {
          const convId = String(frame.conversation || '');
          const msgId = String(frame.message || '');
          setMessagesByConv((prev) => ({
            ...prev,
            [convId]: (prev[convId] || []).filter((m) => m.id !== msgId),
          }));
        } else if (kind === 'run.started') {
          const run: ActiveRun = {
            run: String(frame.run),
            conversation: String(frame.conversation),
            agent: String(frame.agent),
            message: String(frame.message),
            answering: typeof frame.answering === 'string' ? frame.answering : undefined,
            routine: typeof frame.routine === 'string' ? frame.routine : undefined,
            quiet: Boolean(frame.quiet),
            worker: typeof frame.worker === 'string' ? frame.worker : undefined,
          };
          setRuns((prev) => ({ ...prev, [run.run]: run }));
          if (!run.routine && !run.quiet && !run.worker) {
            upsertMessage(run.conversation, {
              id: run.message,
              conversation: run.conversation,
              role: 'agent',
              agent: run.agent,
              run: run.run,
              at: Number(frame.at || Date.now()),
              status: 'streaming',
              blocks: [],
            });
          }
        } else if (kind === 'run.finished') {
          const runId = String(frame.run);
          setRuns((prev) => {
            const next = { ...prev };
            delete next[runId];
            return next;
          });
        } else if (kind === 'tool.started') {
          const callId = String(frame.call);
          const runId = String(frame.run);
          const blockIdx = typeof frame.block === 'number' ? frame.block : -1;
          setTools((prev) => ({
            ...prev,
            [callId]: {
              call: callId,
              run: runId,
              tool: String(frame.tool || 'other'),
              title: String(frame.title || ''),
              name: String(frame.name || ''),
              doing: String(frame.doing || frame.title || 'Running tool'),
              did: String(frame.did || frame.title || 'Tool completed'),
              icon: String(frame.icon || 'tool'),
              input: frame.input,
              status: 'running',
            },
          }));
          if (blockIdx >= 0) {
            setRuns((curRuns) => {
              const run = curRuns[runId];
              if (run) {
                setMessagesByConv((prevMsgs) => {
                  const list = prevMsgs[run.conversation] || [];
                  const idx = list.findIndex((m) => m.id === run.message);
                  if (idx < 0) return prevMsgs;
                  const target = list[idx];
                  const blocks = [...target.blocks];
                  while (blocks.length <= blockIdx) {
                    blocks.push({ kind: 'text', text: '' });
                  }
                  blocks[blockIdx] = { kind: 'tool', call: callId };
                  const nextList = [...list];
                  nextList[idx] = { ...target, blocks };
                  return { ...prevMsgs, [run.conversation]: nextList };
                });
              }
              return curRuns;
            });
          }
        } else if (kind === 'tool.updated') {
          const callId = String(frame.call);
          setTools((prev) => {
            const existing = prev[callId];
            if (!existing) return prev;
            return {
              ...prev,
              [callId]: {
                ...existing,
                title: typeof frame.title === 'string' ? frame.title : existing.title,
                doing: typeof frame.doing === 'string' ? frame.doing : existing.doing,
                did: typeof frame.did === 'string' ? frame.did : existing.did,
                output: frame.output !== undefined ? frame.output : existing.output,
              },
            };
          });
        } else if (kind === 'tool.finished') {
          const callId = String(frame.call);
          setTools((prev) => {
            const existing = prev[callId];
            if (!existing) return prev;
            return {
              ...prev,
              [callId]: {
                ...existing,
                status: (frame.status as ToolCallState['status']) || 'done',
                title: typeof frame.title === 'string' ? frame.title : existing.title,
                did: typeof frame.did === 'string' ? frame.did : existing.did,
                output: frame.output !== undefined ? frame.output : existing.output,
              },
            };
          });
        } else if (kind === 'approval.needed') {
          const req: ApprovalRequest = {
            run: String(frame.run || ''),
            call: String(frame.call || ''),
            tool: typeof frame.tool === 'string' ? frame.tool : undefined,
            title: String(frame.title || 'Approval required'),
            detail: frame.detail,
            can_always: Boolean(frame.can_always),
            risky: Boolean(frame.risky),
            yes: typeof frame.yes === 'string' ? frame.yes : undefined,
            no: typeof frame.no === 'string' ? frame.no : undefined,
            secret: frame.secret as ApprovalRequest['secret'],
          };
          setApprovals((prev) => ({ ...prev, [req.call]: req }));
          pushToast('Approval required', req.title, 'info');
        } else if (kind === 'approval.answered') {
          const callId = String(frame.call || '');
          setApprovals((prev) => {
            const existing = prev[callId];
            if (!existing) return prev;
            return {
              ...prev,
              [callId]: { ...existing, answered: true, allowed: Boolean(frame.allow) },
            };
          });
        } else if (kind === 'group.updated') {
          const g = frame.group as GroupFolder;
          if (g?.id) {
            setGroups((prev) => {
              const idx = prev.findIndex((x) => x.id === g.id);
              if (idx >= 0) {
                const next = [...prev];
                next[idx] = g;
                return next;
              }
              return [...prev, g];
            });
          }
        } else if (kind === 'group.deleted') {
          const id = String(frame.group || '');
          setGroups((prev) => prev.filter((g) => g.id !== id));
        } else if (kind === 'routine.updated') {
          const rt = frame.routine as RoutineItem;
          if (rt?.id) {
            setRoutines((prev) => [...prev.filter((r) => r.id !== rt.id), rt]);
          }
        } else if (kind === 'routine.deleted') {
          const id = String(frame.routine || '');
          setRoutines((prev) => prev.filter((r) => r.id !== id));
        } else if (kind === 'link.asked') {
          const ask = frame.ask as LinkAsk;
          if (ask?.id) {
            setLinkAsks((prev) => [...prev.filter((x) => x.id !== ask.id), ask]);
            pushToast('Device sign-in request', `Approve "${ask.name}" with code ${ask.check}`, 'info');
          }
        } else if (kind === 'link.answered') {
          const askId = String(frame.ask || '');
          setLinkAsks((prev) => prev.filter((x) => x.id !== askId));
        } else if (kind === 'notify') {
          pushToast(String(frame.title || 'Weave'), String(frame.body || ''), 'info');
        }
        return;
      }

      if (t === 'delta') {
        const msgId = String(frame.message || '');
        const runId = String(frame.run || '');
        const blockIdx = Number(frame.block ?? 0);
        const blockKind = (frame.kind as MessageBlock['kind']) || 'text';
        const pos = Number(frame.pos ?? 0);
        const chunk = String(frame.text || '');

        setRuns((curRuns) => {
          const run = curRuns[runId];
          if (!run) return curRuns;
          setMessagesByConv((prev) => {
            const list = prev[run.conversation] || [];
            const idx = list.findIndex((m) => m.id === msgId);
            if (idx < 0) {
              const blocks: MessageBlock[] = [];
              while (blocks.length < blockIdx) blocks.push({ kind: 'text', text: '' });
              blocks.push({ kind: blockKind, text: chunk });
              return {
                ...prev,
                [run.conversation]: [
                  ...list,
                  {
                    id: msgId,
                    conversation: run.conversation,
                    role: 'agent',
                    agent: run.agent,
                    run: runId,
                    at: Date.now(),
                    status: 'streaming',
                    blocks,
                  },
                ],
              };
            }
            const target = list[idx];
            const blocks = [...target.blocks];
            while (blocks.length <= blockIdx) {
              blocks.push({ kind: blockKind, text: '' });
            }
            const curBlock = blocks[blockIdx];
            blocks[blockIdx] = {
              ...curBlock,
              kind: blockKind,
              text: applyDeltaText(curBlock.text || '', pos, chunk),
            };
            const nextList = [...list];
            nextList[idx] = { ...target, blocks };
            return { ...prev, [run.conversation]: nextList };
          });
          return curRuns;
        });
        return;
      }

      if (t === 'plan' || t === 'card') {
        const msgId = String(frame.message || '');
        const runId = String(frame.run || '');
        const blockIdx = Number(frame.block ?? 0);
        setRuns((curRuns) => {
          const run = curRuns[runId];
          if (!run) return curRuns;
          setMessagesByConv((prev) => {
            const list = prev[run.conversation] || [];
            const idx = list.findIndex((m) => m.id === msgId);
            if (idx < 0) return prev;
            const target = list[idx];
            const blocks = [...target.blocks];
            while (blocks.length <= blockIdx) blocks.push({ kind: 'text', text: '' });
            blocks[blockIdx] =
              t === 'plan'
                ? { kind: 'plan', entries: (frame.entries as MessageBlock['entries']) || [] }
                : { kind: 'card', card: frame.card as Record<string, unknown> };
            const nextList = [...list];
            nextList[idx] = { ...target, blocks };
            return { ...prev, [run.conversation]: nextList };
          });
          return curRuns;
        });
        return;
      }

      if (t === 'browser.state') {
        const st = frame as unknown as BrowserState;
        if (st.agent) {
          setBrowserStates((prev) => ({ ...prev, [st.agent]: st }));
        }
        return;
      }

      if (t === 'browser.frame' && typeof frame.data === 'string') {
        const agentId = String(frame.agent || '');
        if (agentId) {
          const url = `data:image/jpeg;base64,${frame.data}`;
          setBrowserFrames((prev) => ({
            ...prev,
            [agentId]: {
              agent: agentId,
              width: Number(frame.width || 1280),
              height: Number(frame.height || 720),
              url,
            },
          }));
        }
        return;
      }

      if (t === 'error') {
        pushToast('Server error', String(frame.message || frame.code || 'Request failed'), 'bad');
      }
    },
    [pushToast, upsertMessage]
  );

  const handleBinaryFrame = useCallback((head: WsFrame, bytes: Uint8Array) => {
    if (head.t === 'browser.frame' || head.t === 'computer.frame') {
      const agentId = String(head.agent || '');
      if (!agentId) return;
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const blob = new Blob([copy], { type: 'image/jpeg' });
      const url = URL.createObjectURL(blob);
      const prevUrl = frameUrlsRef.current[agentId];
      if (prevUrl) URL.revokeObjectURL(prevUrl);
      frameUrlsRef.current[agentId] = url;
      setBrowserFrames((prev) => ({
        ...prev,
        [agentId]: {
          agent: agentId,
          width: Number(head.width || 1280),
          height: Number(head.height || 720),
          url,
        },
      }));
    }
  }, []);

  useEffect(() => {
    if (demoMode || !session) return;
    seqRef.current = 0;
    const sock = new WeaveSocket(session.baseUrl, session.token, {
      onStatus: (status, detail) => {
        setWsStatus(status);
        setWsDetail(detail || '');
        if (status === 'unauthorized') {
          pushToast('Session expired', detail || 'Please sign in again.', 'bad');
          localStorage.removeItem(SESSION_KEY);
          setSessionState(null);
        }
      },
      onFrame: handleFrame,
      onBinaryFrame: handleBinaryFrame,
      getAfterSeq: () => seqRef.current,
      getFrontConversation: () => frontConvRef.current,
    });
    socketRef.current = sock;
    sock.start();

    const onVisibility = () => {
      sock.sendRaw({ t: 'device', active: !document.hidden, front: frontConvRef.current });
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      sock.stop();
      if (socketRef.current === sock) socketRef.current = null;
    };
  }, [demoMode, session, handleFrame, handleBinaryFrame, pushToast]);

  const sendMessage = useCallback(
    async (
      conversationId: string,
      text: string,
      opts?: {
        files?: UploadedFile[];
        reply?: { message: string; quote?: string };
        answer?: Record<string, unknown>;
        form?: Record<string, unknown>;
      }
    ) => {
      if (demoMode) {
        const conv = conversations.find((c) => c.id === conversationId);
        const now = Date.now();
        const userMsg: Message = {
          id: randomId('msg'),
          conversation: conversationId,
          role: 'person',
          from: 'd_1',
          at: now,
          blocks: [
            ...(text ? [{ kind: 'text' as const, text }] : []),
            ...(opts?.files || []).map((f) => ({
              kind: 'file' as const,
              file: f.file,
              name: f.name,
              mime: f.mime,
              size: f.size,
              width: f.width,
              height: f.height,
            })),
          ],
        };
        upsertMessage(conversationId, userMsg);

        const replyId = randomId('msg');
        const runId = randomId('run');
        const agentId = conv?.agent || conv?.room?.default || agents[0]?.id || 'a_1';
        setRuns((prev) => ({
          ...prev,
          [runId]: { run: runId, conversation: conversationId, agent: agentId, message: replyId },
        }));
        window.setTimeout(() => {
          upsertMessage(conversationId, {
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
                text: `Demo Preview response for: "${text.slice(0, 120)}". Connect to a running Weave server to run real ACP agents, tools, and sealed secrets.`,
              },
            ],
          });
          setRuns((prev) => {
            const next = { ...prev };
            delete next[runId];
            return next;
          });
        }, 450);
        return;
      }

      if (!socketRef.current) throw new Error('Not connected to server.');
      const frame: WsFrame = {
        t: 'send',
        cid: randomId('m'),
        conversation: conversationId,
        text,
      };
      if (opts?.files && opts.files.length > 0) {
        frame.files = opts.files.map((f) => f.file);
      }
      if (opts?.reply) frame.reply = opts.reply;
      if (opts?.answer) frame.answer = opts.answer;
      if (opts?.form) frame.form = opts.form;
      socketRef.current.sendRaw(frame);
    },
    [demoMode, conversations, agents, upsertMessage]
  );

  const cancelRun = useCallback(
    (runId: string) => {
      if (demoMode) {
        setRuns((prev) => {
          const next = { ...prev };
          delete next[runId];
          return next;
        });
        return;
      }
      socketRef.current?.sendRaw({ t: 'cancel', run: runId });
    },
    [demoMode]
  );

  const approveCall = useCallback(
    (
      callId: string,
      allow: boolean,
      opts?: { always?: boolean; once?: boolean; every?: boolean }
    ) => {
      if (demoMode) {
        setApprovals((prev) => {
          const cur = prev[callId];
          if (!cur) return prev;
          return { ...prev, [callId]: { ...cur, answered: true, allowed: allow } };
        });
        pushToast(allow ? 'Approved' : 'Denied', 'Updated in local preview.', allow ? 'ok' : 'info');
        return;
      }
      const frame: WsFrame = {
        t: 'approve',
        call: callId,
        allow,
        always: Boolean(opts?.always),
      };
      if (opts?.once) frame.once = true;
      if (opts?.every) frame.every = true;
      socketRef.current?.sendRaw(frame);
    },
    [demoMode, pushToast]
  );

  const value = useMemo<WeaveContextValue>(
    () => ({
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
      welcome,
      isOwner,
      sandboxesAvailable,
      section,
      setSection,
      agents,
      groups,
      conversations,
      activeConversationId,
      setActiveConversationId,
      messagesByConv,
      runs,
      tools,
      approvals,
      browserStates,
      browserFrames,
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
      toasts,
      pushToast,
      dismissToast,
      cmd,
      sendMessage,
      cancelRun,
      approveCall,
      loadConversationMessages,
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
      welcome,
      isOwner,
      sandboxesAvailable,
      section,
      agents,
      groups,
      conversations,
      activeConversationId,
      messagesByConv,
      runs,
      tools,
      approvals,
      browserStates,
      browserFrames,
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
      toasts,
      pushToast,
      dismissToast,
      cmd,
      sendMessage,
      cancelRun,
      approveCall,
      loadConversationMessages,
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
