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

export interface AgentVoice { name: string; lang: string; rate: number }

export interface Agent {
  browser_voice?: AgentVoice;
  id: string;
  /** When it was made, in milliseconds. */
  at?: number;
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
  /** Whether it may use the browser and the computer. */
  computer?: boolean;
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
  /** Agents may offer the next message. */
  suggest?: boolean;
  /** What happens when a long chat turns to another subject. */
  new_topic?: 'fresh' | 'ask' | 'keep';
  /** Agents may offer to report a bug in Weave itself. */
  report_bugs?: boolean;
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
  title?: string;
  instructions?: string;
  icon?: string;
  at_once?: number;
  respond?: 'auto' | 'mentions' | 'all' | 'lead';
  room_memory?: boolean;
  room_browser?: boolean;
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

export interface WeftPicture {
  file: string;
  width?: number;
  height?: number;
  page_width?: number;
}

export interface WeftAsk {
  data?: string;
  host: string;
  every?: number;
  often?: string;
  fetch?: boolean;
}

export interface WeftLive {
  id: string;
  state: 'live' | 'paused' | 'ended' | string;
  kind?: string;
  every?: number;
  until?: number;
  reply?: boolean;
  count?: number;
  turns?: number;
  placement?: string;
  runs?: string;
  ends?: string;
  updated?: number;
  failed?: number;
  failures?: number;
  error?: string;
  ended?: number;
  why?: string;
  summary?: string;
  updating?: boolean;
}

export interface WeftAppChip {
  id: string;
  name: string;
  icon?: string;
  icon_ops?: unknown;
  agent?: string;
  gone?: boolean;
}

export interface WeftView {
  id: string;
  v?: number;
  title?: string;
  width?: 'fill' | 'fit' | number;
  tree?: Record<string, unknown>;
  actions?: Record<string, unknown>;
  logic?: boolean;
  rev?: number;
  scheme?: 'light' | 'dark';
  picture?: WeftPicture;
  picture_dark?: WeftPicture;
  state?: Record<string, unknown>;
  data?: Record<string, unknown>;
  bind?: Record<string, unknown>;
  stopped?: string;
  asks?: WeftAsk[];
  data_errors?: Record<string, string>;
  reminders?: { id: string; at: number; every?: string; text: string }[];
  sounds?: unknown;
  seqs?: unknown;
  keyframes?: Record<string, unknown>;
  live?: WeftLive;
  app?: WeftAppChip;
  answered?: Record<string, unknown>;
}

export interface SavedApp {
  id: string;
  name: string;
  icon?: string;
  icon_ops?: unknown;
  title?: string;
  agent?: string;
  at?: number;
  logic?: boolean;
  view?: WeftView;
}

export interface MessageBlock {
  kind: 'text' | 'thought' | 'tool' | 'plan' | 'file' | 'card' | 'view' | 'app' | 'mark' | 'update' | 'notice';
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
  view?: WeftView;
  app?: WeftAppChip;
  fit?: string;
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
  learned?: ProposalItem[];
}

export interface ProposalStep {
  kind: 'page' | 'click' | 'type' | 'key' | 'scroll' | string;
  title?: string;
  url?: string;
  on?: string;
  into?: string;
  text?: string;
  secret?: boolean;
  key?: string;
  direction?: string;
}

export interface ProposalDiffLine {
  op: '+' | '-' | ' ' | '…' | string;
  text: string;
}

export interface ProposalItem {
  id: string;
  agent: string;
  kind: 'skill' | 'note' | 'fix';
  status: 'waiting' | 'kept' | 'dropped' | 'undone';
  why?: string;
  at?: number;
  message?: string;
  later?: boolean;
  decided?: number;
  by?: string;
  recording?: string;
  steps?: ProposalStep[];
  skill?: { name: string; description: string; body?: string };
  note?: { text: string; site?: string; shared?: boolean; memory?: number };
  fix?: {
    name: string;
    body: string;
    description?: string;
    failed?: { step?: string; why?: string };
    lines?: ProposalDiffLine[];
  };
}

export interface ImportCounts {
  agents?: number;
  conversations?: number;
  messages?: number;
  files?: number;
  pins?: number;
  memories?: number;
  routines?: number;
  skills?: number;
  mcp?: number;
  tables?: number;
  rows?: number;
  folders?: number;
}

export interface ImportProviderInfo {
  program: string;
  endpoint?: string;
  token?: boolean;
  text?: string;
}

export interface ImportSourceScan {
  from: 'openbot' | 'grokbot' | string;
  name: string;
  found: boolean;
  where?: string;
  counts?: ImportCounts;
  text?: string;
  provider?: ImportProviderInfo | null;
  why?: string;
}

export interface ImportRunResult {
  from: string;
  where?: string;
  text?: string;
  came?: ImportCounts;
  already?: ImportCounts;
  not?: string[];
  provider?: {
    carried: boolean;
    program?: string;
    endpoint?: string;
    why?: string;
  };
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
  upcoming?: number[];
  next?: number;
  /** Its webhook's address is /hooks/<hook>. The secret comes from routine.secret. */
  hook?: string;
  webhook?: boolean;
  /** Agents it needs that were deleted. */
  missing?: string[];
  script_only?: boolean;
  gate?: Record<string, unknown> | null;
  gate_may?: Record<string, unknown> | null;
  event?: Record<string, unknown> | null;
  flow?: Record<string, unknown>[] | null;
  model?: string;
  effort?: string;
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
  /** Its mark in the ACP Registry: a small SVG in currentColor. */
  icon_svg?: string;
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
  providers?: { id: string; name: string; connected?: boolean; kept?: boolean; refused?: boolean }[];
  /** It has a sign-in, yet its last check got no answer. */
  failing?: boolean;
  /** The address of Qwen's Token Plan, as set here. */
  planUrl?: string;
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
  /** The entry of the catalog it came from. */
  catalog?: string;
  icon_svg?: string;
  mark?: string;
  badge?: string;
}

/** One of the person's own emoji. */
export interface CustomEmoji {
  id: string;
  name: string;
  file?: string;
  animated?: boolean;
  at?: number;
}

export interface CatalogField {
  name: string;
  label: string;
  placeholder?: string;
  default?: string;
  description?: string;
  choices?: string[];
}

export interface CatalogSecret {
  name: string;
  label: string;
  placeholder?: string;
  have?: boolean;
  description?: string;
  optional?: boolean;
}

export interface CatalogApp {
  toolkit: string;
  name: string;
  status?: string;
  link?: string;
  why?: string;
}

/** An app or service agents can use, from Weave's own list or the public registry. */
export interface CatalogEntry {
  id: string;
  name: string;
  category?: string;
  description?: string;
  maker?: string;
  website?: string;
  icon_svg?: string;
  mark?: string;
  badge?: string;
  runs?: 'remote' | 'instance' | string;
  url?: string;
  command?: string;
  fields?: CatalogField[];
  secrets?: CatalogSecret[];
  sign_in?: 'oauth' | 'secret' | 'none' | 'unknown' | string;
  note?: string;
  tools?: { name: string; kind?: 'read' | 'change' | string }[];
  tools_checked?: boolean | string;
  /** The names it is connected as. */
  servers?: string[];
  connected?: boolean;
  several?: boolean;
  own?: { url?: string; fields?: CatalogField[]; secrets?: CatalogSecret[]; sign_in?: string; note?: string } | null;
  apps?: CatalogApp[];
  community?: boolean;
  registry?: string;
  version?: string;
  unsupported?: string;
}

export type ConnectStep = 'adding' | 'sign_in' | 'agents' | 'failed' | 'done';

export interface CatalogConnect {
  entry: string;
  server: string;
  step: ConnectStep;
  said?: string;
  tools?: string[];
}

/** Something from the Loom shop: views and skills other people made. */
export interface ShopPackage {
  name: string;
  author?: string;
  verified?: boolean;
  version?: string;
  description?: string;
  license?: string;
  categories?: string[];
  can_do?: string[];
  components?: string[];
  installs?: number;
  preview?: ShopExample | null;
  examples?: ShopExample[];
  /** The version that is installed, empty for none. */
  installed?: string;
}

export interface ShopExample {
  name?: string;
  source?: string;
  view?: WeftView | null;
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

/** What `voice.get` and `voice.updated` give, as far as the web app uses it (protocol.md, "Voice"). */
export interface VoiceWire {
  settings?: {
    dictation?: { engine?: string; language?: string; models?: Record<string, string> };
    speech?: { engine?: string; models?: Record<string, string>; voice?: string; voice_name?: string; speed?: number; read_aloud?: string };
    /** `pause` is in seconds. */
    live?: { barge_in?: boolean; pause?: number; captions?: boolean };
  };
  /** Whether the person has a key for each service, never a key. */
  keys?: Record<string, boolean>;
  engines?: { dictation?: VoiceEngine[]; speech?: VoiceEngine[] };
}

/** A service, or a model on a computer, that can listen or speak. */
export interface VoiceEngine {
  id: string;
  name: string;
  line?: string;
  /** Whether it runs on the computer of the person instead of at a service. */
  icon?: 'cloud' | 'laptop' | string;
  icon_svg?: string;
  mark?: string;
  key?: string;
  have?: boolean;
  models?: { id: string; name: string; line?: string }[];
  picked?: string;
}

/** The voice settings as the app keeps them: `voiceFromServer` makes them from a `VoiceWire`. */
export interface VoiceSettingsData {
  dictation?: {
    engine?: string;
    language?: string;
  };
  speech?: {
    engine?: string;
    voice?: string;
    voice_name?: string;
    speed?: number;
    read_aloud?: 'never' | 'live' | 'always' | string;
  };
  live?: {
    barge_in?: boolean;
    pause?: number;
    captions?: boolean;
  };
  /** The services the person has a key for. */
  keys?: string[];
  engines?: { dictation: VoiceEngine[]; speech: VoiceEngine[] };
}

/** A server agents may reach over SSH, by the name they call it. */
export interface SshServer {
  name: string;
  host: string;
  user: string;
  port: number;
}

/** What the owner lets all agents do (access.get, access.put). */
export interface AgentAccess {
  sudo: boolean;
  ssh: boolean;
  /** The public half of Weave's own key, empty until SSH is first on. */
  key: string;
  servers: SshServer[];
  sandboxes: boolean;
  /** Whether Weave runs in its own container, where the sudo setting is its to keep. */
  guarded: boolean;
  installed: string[];
}

export interface PublicShare {
  id: string;
  file: string;
  name: string;
  mime: string;
  created_at: number;
  expires_at: number;
  revoked_at: number;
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
