export type ThreadColorName =
  | 'periwinkle'
  | 'mint'
  | 'apricot'
  | 'pink'
  | 'sky'
  | 'gold'
  | 'lavender'
  | 'grey'
  | 'coral'
  | 'moss'
  | 'teal'
  | 'plum';

export interface ServerInfo {
  instance: string;
  key: string;
  protocol: number[];
  version: string;
  setup: boolean;
  moved: MovedNotice | null;
}

/** Signed by the instance: `loom moved <instance> to <address> at <at>`. */
export interface MovedNotice {
  instance: string;
  address: string;
  at: number;
  signature: string;
}

export interface AuthResponse {
  user: string;
  device: string;
  token: string;
  owner?: boolean;
}

export interface LinkWaitResponse {
  waiting?: string | boolean;
  check?: string;
  expires?: number;
  ask_on?: { name: string; kind: string; online: boolean }[];
  user?: string;
  device?: string;
  token?: string;
}

export interface UploadedFile {
  file: string;
  name: string;
  mime: string;
  size: number;
  width?: number;
  height?: number;
}

export interface AgentOptionChoice {
  value: string;
  name: string;
  description?: string;
}

export interface AgentOption {
  id: string;
  name: string;
  category?: string;
  value?: string;
  options?: AgentOptionChoice[];
}

export interface Agent {
  id: string;
  name: string;
  acp_agent?: string;
  backup?: string;
  instructions?: string;
  folder?: string;
  mcp?: string[];
  permission?: string;
  busy?: string;
  color?: string;
  shape?: string;
  code_mode?: boolean;
  isolated?: boolean;
  private?: boolean;
  network?: string[] | null;
  group?: string;
  pinned?: number;
  muted?: number;
  hidden?: number;
  order?: number;
  revision?: number;
  config?: Record<string, string>;
  drawing?: number[][];
  picture?: string;
  options?: AgentOption[];
  for?: string;
  /** These six follow the person's defaults when the agent has none of its own. */
  memory?: boolean;
  memory_review?: boolean;
  auto_title?: boolean;
  auto_threads?: boolean;
  archive_days?: number;
  skills_off?: string[];
}

/** What every agent follows until it has its own (`defaults.get`). */
export interface Defaults {
  memory: boolean;
  memory_review: boolean;
  auto_title: boolean;
  auto_threads: boolean;
  /** Days without a message until a thread is archived. 0 is never. */
  archive_days: number;
  skills_off: string[];
  brain?: string | null;
  backup?: string | null;
  config?: Record<string, Record<string, string>>;
}

export interface GroupFolder {
  id: string;
  name: string;
  collapsed?: boolean;
  at?: number;
  order?: number;
}

export interface RoomInfo {
  name: string;
  members: string[];
  color?: string;
  default?: string;
  group?: string;
  order?: number;
}

export interface ConversationContext {
  used?: number;
  size?: number;
  compacted?: number;
  compacts?: boolean;
}

export interface Conversation {
  id: string;
  agent: string;
  title?: string;
  at?: number;
  main?: boolean;
  branch_of?: string;
  branch_at?: string;
  routine?: string;
  side?: boolean;
  program?: string;
  room?: RoomInfo;
  context?: ConversationContext;
  model_now?: string | null;
  config?: Record<string, string>;
  read?: number;
  /** When this thread went to the archive, in ms. */
  archived?: number | null;
  partial?: boolean;
  suggestion?: string;
}

export interface MessageBlock {
  kind: 'text' | 'thought' | 'tool' | 'plan' | 'file' | 'card' | 'mark' | 'update' | 'notice';
  text?: string;
  call?: string;
  parent?: string;
  entries?: { content: string; status: string }[];
  file?: string;
  name?: string;
  mime?: string;
  size?: number;
  width?: number;
  height?: number;
  card?: Record<string, unknown>;
  mark?: string;
  /** For a `thread` mark: the thread a subject went on in, and its title. */
  conversation?: string;
  title?: string;
  before?: number;
  after?: number;
  why?: string;
}

export interface Message {
  id: string;
  conversation: string;
  role: 'person' | 'agent' | 'loom';
  agent?: string;
  from?: string;
  run?: string;
  at: number;
  status?: 'streaming' | 'done' | 'cancelled' | 'failed' | 'limit';
  error?: string;
  blocks: MessageBlock[];
  routine?: string;
  routine_name?: string;
  pinned?: { at: number; by: string };
  deleted?: { at: number; by: string };
  reply?: {
    message: string;
    role: string;
    agent?: string;
    from?: string;
    text?: string;
    part?: boolean;
    deleted?: boolean;
  };
  sources?: { url: string; title?: string; site?: string }[];
  reactions?: { emoji: string; by: string; at: number }[];
  answer?: { message: string; card?: string; view?: string; how: string };
}

export interface ActiveRun {
  run: string;
  conversation: string;
  agent: string;
  message: string;
  answering?: string;
  routine?: string;
  quiet?: boolean;
  worker?: string;
  step_ms?: number;
}

export interface ToolCallState {
  call: string;
  run: string;
  tool?: string;
  title?: string;
  name?: string;
  doing?: string;
  did?: string;
  icon?: string;
  input?: unknown;
  output?: unknown;
  error?: string;
  status: 'running' | 'done' | 'failed' | 'denied' | 'cancelled';
}

export interface ApprovalRequest {
  run: string;
  call: string;
  tool?: string;
  title: string;
  detail?: unknown;
  can_always?: boolean;
  risky?: boolean;
  yes?: string;
  no?: string;
  secret?: {
    name: string;
    kind: string;
    how: string;
    place?: string;
    as?: string;
    call?: string;
  };
  /** Set for a call to one of the person's devices, which only that device can approve. */
  device?: string;
  request?: string;
  answered?: boolean;
  allowed?: boolean;
}

export interface BrowserState {
  agent: string;
  open: boolean;
  person: boolean;
  asked?: string;
  secret?: string;
  recording?: boolean;
  steps?: number;
}

export interface BrowserFrame {
  agent: string;
  width: number;
  height: number;
  url: string;
}

export interface SecretUse {
  agent: string;
  agent_name?: string;
  how: string;
  place: string;
  as: string;
  words?: string;
}

export interface SecretItem {
  name: string;
  kind: 'password' | 'key' | 'card' | 'note';
  username?: string;
  note?: string;
  sites: string[];
  uses: SecretUse[];
  in?: string[];
  used?: number;
  at?: number;
  set?: boolean;
}

export interface RoutineItem {
  id: string;
  name: string;
  agent: string;
  prompt?: string;
  schedule?: Record<string, unknown> | null;
  when?: string;
  tz?: string;
  on: boolean;
  notify?: boolean;
  catch_up?: boolean;
  next?: number;
  hook?: string;
  secret?: string;
  script_only?: boolean;
  gate?: Record<string, unknown> | null;
  failures?: number;
  last?: {
    at: number;
    status: string;
    error?: string;
    run?: string;
  } | null;
}

export interface MemoryItem {
  id: number;
  agent: string;
  shared?: boolean;
  text: string;
  by?: string;
  at: number;
  site?: string;
  /** In the agent's context at every start. The rest it searches for. */
  essential?: boolean;
}

export interface SkillItem {
  name: string;
  description: string;
  body?: string;
  at?: number;
}

export interface UsageWindow {
  id: string;
  label: string;
  state?: 'available' | 'exhausted' | 'unknown' | string;
  minutes?: number;
  used?: number;
  resets?: number;
  window?: string;
  remaining?: number;
  unit?: string;
}

export interface AccountUsage {
  profile: string;
  measuredAt: number;
  unknown: boolean;
  windows: UsageWindow[];
}

export interface PoolAccount {
  profile: string;
  account: string;
  state: 'ready' | 'over' | 'signed_out' | 'unknown' | string;
  until: number;
  retryAt?: number;
  usage: AccountUsage;
}

export interface AccountPool {
  program: string;
  enabled: boolean;
  /** Whether this kind of program can hold several accounts here. */
  supported?: boolean;
  current: string;
  accounts: PoolAccount[];
  unknown: boolean;
}

export interface ProgramUsage {
  program?: string;
  enabled?: boolean;
  supported?: boolean;
  current?: string;
  accounts: PoolAccount[];
  unknown: boolean;
}

export interface PickerProgram {
  name: string;
  title?: string;
  options?: AgentOption[];
  defaults?: Record<string, string>;
  default_label?: string;
  config?: Record<string, string | null>;
}

export interface PickerResponse {
  current: string;
  chat: string;
  preview: boolean;
  programs: PickerProgram[];
}

export interface AcpProgram {
  name: string;
  title?: string;
  command?: string[];
  source?: string;
  version?: string;
  latest?: string;
  settings?: string[];
  members?: string[];
  share?: { tokens: number; per: string; left?: number; members?: string[] };
  /** Only the owner gets this. */
  login?: BrainLogin;
  accountPool?: AccountPool;
  usage?: ProgramUsage;
  limits?: unknown;
}

export interface BrainLogin {
  state?: 'signed_in' | 'signed_out' | 'api_key' | 'choose' | 'unknown';
  account?: string;
  /** The folder of the account it runs on. */
  profile?: string;
  picked?: boolean;
  profiles?: { dir: string; account?: string; default?: boolean }[];
  kind?: string;
  /** Whether this kind of program takes one key. */
  api_key?: boolean;
  /** For a program of many providers, each with a key of its own. `kept`: the key is stored here. */
  providers?: { id: string; name: string; connected?: boolean; kept?: boolean }[];
  /** Qwen's non-secret provider settings, shown beside its API key. */
  baseUrl?: string;
  model?: string;
  /** A sign-in or check under way, or why the last one failed. */
  signing?: { url?: string; message?: string; checking?: boolean; check_only?: boolean; error?: string };
}

export interface RegistryAgent {
  id: string;
  name: string;
  version: string;
  description?: string;
  website?: string;
  how?: string | null;
  needs?: string;
  installed?: string;
}

export interface McpServerItem {
  name: string;
  command?: string;
  args?: string[];
  url?: string;
  status?: string;
  sign_in?: string;
  signed_in_as?: string;
  why?: string;
  tools?: string[];
  /** The agents that have it. */
  agents?: string[];
}

export interface UserItem {
  user: string;
  username: string;
  role: 'owner' | 'admin' | 'member';
  at: number;
  computers?: number;
  computers_awake?: number;
}

export interface InviteItem {
  invite: string;
  role: 'member' | 'admin';
  uses: number;
  expires: number;
  by?: string;
  at: number;
}

export interface DeviceItem {
  id: string;
  name: string;
  kind: string;
  at: number;
  seen?: number;
  online?: boolean;
  app?: string;
}

export interface LinkAsk {
  id: string;
  name: string;
  kind: string;
  check: string;
  expires: number;
}

export interface ActivityEntry {
  id: string;
  agent?: string;
  kind: string;
  text: string;
  by?: string;
  at: number;
  status?: string;
  why?: string;
}

export interface WelcomeFrame {
  t: 'welcome';
  version: number;
  loom: string;
  user: string;
  username: string;
  device: string;
  seq: number;
  reset?: boolean;
  key?: string;
  instance?: string;
  has_password?: boolean;
}
