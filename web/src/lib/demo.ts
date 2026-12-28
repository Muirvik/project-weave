import { browserTimeZone } from './format';
import { DEMO_CARDS_CHAT, demoCardMessages } from './demoCards';
import type {
  AcpProgram,
  AccountPool,
  ActivityEntry,
  Agent,
  ApprovalRequest,
  Conversation,
  DeviceItem,
  GroupFolder,
  InviteItem,
  McpServerItem,
  MemoryItem,
  Message,
  PickerResponse,
  ProposalItem,
  RoutineItem,
  SavedApp,
  SecretItem,
  SkillItem,
  ToolCallState,
  ProgramUsage,
  UsageWindow,
  UserItem,
  WeftView,
} from '../types/protocol';
import { t } from '../i18n';
import { PLAN_ADDRESS } from './pool';

export interface DemoDataset {
  agents: Agent[];
  groups: GroupFolder[];
  conversations: Conversation[];
  messages: Record<string, Message[]>;
  runs: Record<string, import('../types/protocol').ActiveRun>;
  tools: Record<string, ToolCallState>;
  approvals: Record<string, ApprovalRequest>;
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
}

export const demoBrainConfig = {
  'antigravity-acp': { model: 'gemini-neon', effort: 'medium', mode: 'default' },
  'claude-acp': { model: 'claude-sonnet-4-6', effort: 'high', mode: 'default' },
  'codex-acp': { model: 'gpt-5.3-codex', effort: 'medium', mode: 'default' },
  'qwen-code': { model: 'qwen3-coder', mode: 'default' },
  'qwen-token-plan': { model: 'qwen3.8-max', mode: 'default' },
  opencode: { model: 'local', effort: 'medium', mode: 'build' },
};

const effortOption = (values: string[], current = 'medium') => ({
  id: 'effort',
  name: 'Thinking effort',
  category: 'thought_level',
  value: current,
  options: values.map((value) => ({ value, name: value === 'xhigh' ? 'Extra' : value.charAt(0).toUpperCase() + value.slice(1) })),
});

const modelOption = (models: { value: string; name: string; description?: string }[], current: string) => ({
  id: 'model',
  name: 'Model',
  category: 'model',
  value: current,
  options: models,
});

const modeOption = (values: string[], current = 'default') => ({
  id: 'mode',
  name: 'Work mode',
  category: 'mode',
  value: current,
  options: values.map((value) => ({ value, name: value === 'accept-edits' ? 'Allow edits' : value === 'default' ? 'Default' : value === 'plan' ? 'Plan' : value === 'build' ? 'Build' : value })),
});

export function demoOptions(program: string, model = '') {
  if (program === 'claude-acp') {
    return [
      modelOption([
        { value: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6' },
        { value: 'claude-opus-4-6', name: 'Claude Opus 4.6' },
      ], model || 'claude-sonnet-4-6'),
      effortOption(['low', 'medium', 'high'], 'high'),
      modeOption(['default', 'accept-edits', 'plan']),
    ];
  }
  if (program === 'codex-acp') {
    return [
      modelOption([
        { value: 'gpt-5.3-codex', name: 'GPT-5.3 Codex' },
        { value: 'gpt-5.3-mini', name: 'GPT-5.3 Mini' },
      ], model || 'gpt-5.3-codex'),
      effortOption(['low', 'medium', 'high']),
      modeOption(['default', 'accept-edits', 'plan']),
    ];
  }
  if (program === 'qwen-token-plan') {
    return [modelOption([
      { value: 'qwen4-max', name: 'Qwen4 Max' },
      { value: 'qwen3.8-max', name: 'Qwen3.8 Max' },
      { value: 'qwen3.8-flash', name: 'Qwen3.8 Flash' },
      { value: 'qwen3.7-plus', name: 'Qwen3.7 Plus' },
      { value: 'glm-5.4', name: 'GLM 5.4' },
      { value: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro' },
    ], model || 'qwen3.8-max')];
  }
  if (program === 'qwen-code') {
    return [modelOption([{ value: 'qwen3-coder', name: 'Qwen3 Coder' }], model || 'qwen3-coder')];
  }
  if (program === 'opencode') {
    return [
      modelOption([{ value: 'local', name: 'Local model' }], model || 'local'),
      effortOption(['minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'default']),
      modeOption(['build', 'plan'], 'build'),
    ];
  }
  return [
    modelOption([
      { value: 'gemini-neon', name: 'Gemini Neon', description: 'Fast everyday model' },
      { value: 'gemini-carbon', name: 'Gemini Carbon', description: 'Deep reasoning' },
      { value: 'gemini-flash-lite', name: 'Gemini Flash Lite' },
    ], model || 'gemini-neon'),
    ...(model === 'gemini-flash-lite' ? [] : [effortOption(['low', 'medium', 'high', 'xhigh'])]),
    modeOption(['default', 'accept-edits', 'plan']),
  ];
}

export const demoPicker: PickerResponse = {
  current: 'antigravity-acp',
  chat: 'antigravity-acp',
  preview: true,
  programs: [
    { name: 'antigravity-acp', title: 'Google Antigravity', options: demoOptions('antigravity-acp'), defaults: demoBrainConfig['antigravity-acp'], config: {} },
    { name: 'claude-acp', title: 'Claude Agent', options: demoOptions('claude-acp'), defaults: demoBrainConfig['claude-acp'], config: {} },
    { name: 'codex-acp', title: 'Codex', options: demoOptions('codex-acp'), defaults: demoBrainConfig['codex-acp'], config: {} },
    { name: 'qwen-code', title: 'Qwen Code', options: demoOptions('qwen-code'), defaults: demoBrainConfig['qwen-code'], config: {} },
    { name: 'qwen-token-plan', title: 'Qwen Token Plan', options: demoOptions('qwen-token-plan'), defaults: demoBrainConfig['qwen-token-plan'], config: {} },
    { name: 'opencode', title: 'OpenCode', options: demoOptions('opencode'), defaults: demoBrainConfig.opencode, config: {} },
  ],
};

export interface DemoMove {
  program: string;
  config: Record<string, string>;
}

/** The demo keeps what was chosen for a chat, as the server does. */
export function demoPickerFor(move: DemoMove | undefined, agent: string): PickerResponse {
  const home = createDemoDataset().agents.find((row) => row.id === agent)?.acp_agent || demoPicker.current;
  const current = demoPicker.programs.some((row) => row.name === (move?.program || home)) ? move?.program || home : demoPicker.current;
  const programs = demoPicker.programs.map((row) => (row.name === current ? { ...row, config: move?.config || {} } : row));
  return { ...demoPicker, current, chat: current, programs: programs.sort((a, b) => Number(b.name === current) - Number(a.name === current)) };
}

function demoAccount(profile: string, account: string, state: string, shortUsed: number | undefined, weekUsed: number | undefined, now: number, until = 0, retryAt = 0) {
  const windows = [
    shortUsed === undefined ? undefined : { id: 'session', label: '5 hours', minutes: 300, used: shortUsed, resets: until || now + 3600000, state: shortUsed === 100 ? 'exhausted' : 'available' },
    weekUsed === undefined ? undefined : { id: 'week', label: 'Week', minutes: 10080, used: weekUsed, resets: now + 7 * 86400000, state: weekUsed === 100 ? 'exhausted' : 'available' },
  ].filter(Boolean) as UsageWindow[];
  return {
    profile,
    account,
    state,
    until,
    retryAt,
    usage: { profile, measuredAt: now, unknown: windows.every((window) => window.used === undefined), windows },
  };
}

function demoUsage(now: number): Record<string, AccountPool> {
  const codexAccounts = [
    demoAccount('/tmp/weave-demo/codex-work', 'werk@example.com', 'over', 100, 24, now, now + 2520000),
    demoAccount('/tmp/weave-demo/codex-private', 'prive@example.com', 'ready', 86, 44, now),
    demoAccount('/tmp/weave-demo/codex-lab', 'lab@example.com', 'ready', 12, 9, now),
  ];
  const claudeAccounts = [
    demoAccount('/tmp/weave-demo/claude-work', 'werk@example.com', 'ready', 66, 22, now),
    demoAccount('/tmp/weave-demo/claude-private', 'prive@example.com', 'ready', 0, 8, now),
  ];
  const expired = demoAccount('/tmp/weave-demo/anti', 'anti@example.com', 'over', 100, 21, now, now - 1000);
  expired.usage.windows[0].resets = now - 1000;
  expired.usage.windows[1].resets = now - 1000;
  const unknown = demoAccount('/tmp/weave-demo/qwen', 'key@example.com', 'unknown', undefined, undefined, now);
  const plan = demoAccount('/tmp/weave-demo/plan', 'API key', 'unknown', undefined, undefined, now);
  const signedOut = demoAccount('', 'Not signed in', 'signed_out', undefined, undefined, now);
  return {
    'codex-acp': { program: 'codex-acp', enabled: true, supported: true, current: '/tmp/weave-demo/codex-private', accounts: codexAccounts, unknown: false },
    'claude-acp': { program: 'claude-acp', enabled: false, supported: true, current: '/tmp/weave-demo/claude-work', accounts: claudeAccounts, unknown: false },
    'antigravity-acp': { program: 'antigravity-acp', enabled: false, supported: false, current: '/tmp/weave-demo/anti', accounts: [expired], unknown: true },
    'copilot': { program: 'copilot', enabled: false, supported: false, current: '/tmp/weave-demo/copilot', accounts: [demoAccount('/tmp/weave-demo/copilot', 'copilot@example.com', 'ready', 32, undefined, now)], unknown: false },
    'qwen-code': { program: 'qwen-code', enabled: false, supported: false, current: '/tmp/weave-demo/qwen', accounts: [unknown], unknown: true },
    'qwen-token-plan': { program: 'qwen-token-plan', enabled: false, supported: false, current: '/tmp/weave-demo/plan', accounts: [plan], unknown: true },
    opencode: { program: 'opencode', enabled: false, supported: false, current: '', accounts: [signedOut], unknown: true },
  };
}

function demoPrograms(now: number): AcpProgram[] {
  const pools = demoUsage(now);
  return [
    { name: 'antigravity-acp', title: 'Google Antigravity', source: 'antigravity-acp', version: '1.6.2', latest: '1.6.2', settings: [], login: { state: 'signed_in', account: 'anti@example.com', profile: '/tmp/weave-demo/anti' }, accountPool: pools['antigravity-acp'], usage: pools['antigravity-acp'] },
    { name: 'claude-acp', title: 'Claude Agent', source: 'claude-acp', version: '0.120.1', latest: '0.120.1', settings: [], login: { state: 'signed_in', account: 'werk@example.com', profile: '/tmp/weave-demo/claude-work', profiles: [{ dir: '/tmp/weave-demo/claude-work', account: 'werk@example.com' }, { dir: '/tmp/weave-demo/claude-private', account: 'prive@example.com' }] }, accountPool: pools['claude-acp'], usage: pools['claude-acp'] },
    { name: 'codex-acp', title: 'Codex', source: 'codex-acp', version: '2.18.0', latest: '2.18.0', settings: [], login: { state: 'signed_in', account: 'prive@example.com', profile: '/tmp/weave-demo/codex-private', profiles: [{ dir: '/tmp/weave-demo/codex-work', account: 'werk@example.com' }, { dir: '/tmp/weave-demo/codex-private', account: 'prive@example.com' }, { dir: '/tmp/weave-demo/codex-lab', account: 'lab@example.com' }] }, accountPool: pools['codex-acp'], usage: pools['codex-acp'] },
    { name: 'copilot', title: 'GitHub Copilot', source: 'copilot', version: '1.0.129', latest: '1.0.129', settings: [], login: { state: 'signed_in', account: 'copilot@example.com' }, accountPool: pools.copilot, usage: pools.copilot },
    { name: 'qwen-code', title: 'Qwen Code', source: 'qwen-code', version: '0.32.0', latest: '0.32.0', settings: [], login: { state: 'api_key', api_key: true, account: 'key@example.com' }, accountPool: pools['qwen-code'], usage: pools['qwen-code'] },
    { name: 'qwen-token-plan', title: 'Qwen Token Plan', source: 'qwen-code', version: '0.32.0', latest: '0.32.0', settings: [], login: { state: 'api_key', api_key: true, kind: 'qwen-plan', profile: '/tmp/weave-demo/plan', planUrl: PLAN_ADDRESS, providers: [{ id: 'qwen-token-plan', name: 'Qwen Token Plan', connected: true, kept: true }] }, accountPool: pools['qwen-token-plan'], usage: pools['qwen-token-plan'] },
    { name: 'opencode', title: 'OpenCode', source: 'opencode', version: '2.6.7', latest: '2.6.7', settings: ['OPENAI_BASE_URL'], login: { state: 'signed_out' }, accountPool: pools.opencode, usage: pools.opencode, share: { tokens: 500000, per: 'day', left: 482000 } },
  ];
}

export function createDemoDataset(worstCase = false): DemoDataset {
  const now = Date.now();

  const agents: Agent[] = worstCase
    ? [
        {
          id: 'a_1',
          name: 'Aleksandra Wisniewska-Kowalczyk (Team Infrastructure Coordinator)',
          acp_agent: 'antigravity-acp',
          color: 'apricot',
          permission: 'ask',
          instructions: t('Check the servers, look at the live state first, never show secrets.'),
          pinned: now - 500000,
          group: 'g_1',
          isolated: false,
        },
        {
          id: 'a_2',
          name: 'Jo',
          acp_agent: 'opencode',
          color: 'mint',
          permission: 'auto',
          instructions: t('Short helper on a local model.'),
          isolated: true,
        },
        {
          id: 'a_3',
          name: 'Beveiligingsanalist-En-Netwerkmonitoringsassistent',
          acp_agent: 'claude-acp',
          color: 'sky',
          permission: 'ask',
          instructions: t('Check SSH, firewall rules and reverse proxy logs.'),
          group: 'g_1',
          private: true,
        },
      ]
    : [
        {
          id: 'a_1',
          name: 'Robin',
          acp_agent: 'antigravity-acp',
          color: 'apricot',
          shape: 'Pip',
          config: { effort: 'high' },
          permission: 'ask',
          instructions: t('Personal assistant for research and daily work.'),
          pinned: now - 500000,
          isolated: false,
        },
        {
          id: 'a_2',
          name: t('Reviewer'),
          acp_agent: 'claude-acp',
          color: 'periwinkle',
          shape: 'Sprout',
          config: { effort: 'medium', mode: 'plan' },
          permission: 'auto',
          instructions: t('Reviews code and explains what to change.'),
          group: 'g_1',
        },
        {
          id: 'a_3',
          name: t('Local Runner'),
          acp_agent: 'opencode',
          color: 'mint',
          shape: 'Rook',
          permission: 'ask',
          instructions: t('Runs small jobs on a local model.'),
          group: 'g_1',
          isolated: true,
        },
        {
          id: 'a_4',
          name: 'Magnum',
          acp_agent: 'claude-acp',
          color: 'lavender',
          shape: 'picture',
          picture: 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#23293A"/><circle cx="32" cy="25" r="11" fill="#E8C7A8"/></svg>'),
          permission: 'auto',
          instructions: t('Reviews the deployment and keeps backups.'),
        },
        {
          id: 'a_5',
          name: 'Server-Wacht',
          acp_agent: 'qwen-code',
          color: 'coral',
          shape: 'drawn',
          drawing: [[-0.7, 0.4], [-0.4, -0.5], [0.2, -0.4], [0.6, 0.3], [0, 0.6], [-0.7, 0.4]],
          permission: 'ask',
          instructions: t('Watches the local server.'),
        },
      ];

  const groups: GroupFolder[] = [
    { id: 'g_1', name: worstCase ? 'Operations, Infrastructure & Long-Running Background Services' : t('Projects'), collapsed: false, at: now - 86400000 },
    { id: 'g_empty', name: t('Empty folder'), collapsed: false, at: now - 1000 },
  ];

  const conversations: Conversation[] = [
    {
      id: 'c_1',
      agent: 'a_1',
      title: worstCase ? 'Verificatie van Docker-netwerken, TLS-certificaten en geheugenlimieten op de hoofdserver' : t('Server check'),
      main: true,
      at: now - 3600000,
      context: { used: worstCase ? 184290 : 28400, size: 200000, compacts: true },
    },
    {
      id: 'c_2',
      agent: 'a_2',
      title: t('Web app review'),
      main: true,
      at: now - 7200000,
      context: { used: 14200, size: 200000, compacts: true },
    },
    {
      id: 'c_4',
      agent: 'a_1',
      title: worstCase ? 'Vergelijking van back-upstrategieen voor de databaseservers in Amsterdam' : t('Backup plan'),
      at: now - 5400000,
    },
    { id: 'c_6', agent: 'a_2', title: t('Morning mail'), at: now - 480000 },
    {
      id: 'c_5',
      agent: 'a_1',
      title: t('Router replaced'),
      at: now - 86400000 * 40,
      archived: now - 86400000 * 10,
    },
    {
      id: 'c_3',
      agent: '',
      title: t('Project team'),
      at: now - 1800000,
      room: {
        name: worstCase ? 'Cross-Server-Coordinatiekanaal-Productie-Staging-Backup' : t('Project team'),
        members: ['a_1', 'a_2'],
        color: 'gold',
        default: 'a_1',
      },
    },
  ];

  const sampleView: WeftView = {
    id: 'v_demo_checks',
    v: 2,
    title: t('Server quick actions'),
    rev: 1,
    logic: true,
    state: { count: 1 },
    tree: {
      id: 'root',
      t: 'box',
      s: { dir: 'col', gap: [10, 10] },
      c: [
        {
          id: 'row1',
          t: 'box',
          s: { dir: 'row', align: 'center', justify: 'between', gap: [8, 8] },
          c: [
            { id: 'lbl', t: 'text', runs: [{ text: t('Checks run today'), bold: true }] },
            { id: 'counter_val', t: 'text', runs: [{ text: '1', bold: true }], s: { fg: '@accent' } },
          ],
        },
        {
          id: 'row2',
          t: 'box',
          s: { dir: 'row', wrap: true, gap: [8, 8] },
          c: [
            {
              id: 'btn_inc',
              t: 'box',
              press: { handler: 'inc' },
              s: { p: [6, 12, 6, 12], r: [8, 8, 8, 8], bg: '@raised-2', bw: [1, 1, 1, 1], bc: '@line-strong' },
              c: [{ id: 'btn_inc_t', t: 'text', runs: [{ text: t('Run check again') }] }],
            },
            {
              id: 'btn_copy',
              t: 'box',
              press: { action: 'copy', value: 'Weave server: 13.4 GiB free RAM' },
              s: { p: [6, 12, 6, 12], r: [8, 8, 8, 8], bg: '@raised-2', bw: [1, 1, 1, 1], bc: '@line-strong' },
              c: [{ id: 'btn_copy_t', t: 'text', runs: [{ text: t('Copy summary') }] }],
            },
          ],
        },
      ],
    },
  };

  const apps: SavedApp[] = [
    {
      id: 'app_1',
      name: t('Server monitor'),
      title: t('Server quick actions'),
      agent: 'a_1',
      at: now - 3600000,
      logic: true,
      view: { ...sampleView, id: 'v_app_monitor', app: { id: 'app_1', name: t('Server monitor') } },
    },
  ];

  const proposals: ProposalItem[] = [
    {
      id: 'prop_1',
      agent: 'a_1',
      kind: 'skill',
      status: 'waiting',
      why: t('Written from your browser recording.'),
      at: now - 150000,
      recording: 'rec_1',
      steps: [
        { kind: 'page', title: 'Server Dashboard', url: 'https://status.example.com' },
        { kind: 'type', into: 'Password', secret: true },
        { kind: 'click', on: 'button "Check backups"' },
      ],
      skill: {
        name: 'check-backups-portal',
        description: t('Checks the nightly backup status in the dashboard.'),
        body: t('# Check backups\n\n1. Open the status dashboard.\n2. Open the Backups section.\n3. Report any failed run.'),
      },
    },
    {
      id: 'prop_2',
      agent: 'a_1',
      kind: 'fix',
      status: 'waiting',
      why: t('The old command flag changed after an update.'),
      at: now - 140000,
      message: 'msg_2',
      fix: {
        name: 'server-check',
        description: t('Checks memory, disk space and services without changing anything.'),
        body: t('# Server check\n\n1. Read memory and disk use.\n2. Check systemd timers.\n3. Report only what is wrong.'),
        failed: { step: 'Look at each service', why: 'Timed out on legacy unit check' },
        lines: [
          { op: ' ', text: '1. Read memory and disk use.' },
          { op: '-', text: '2. Look at each service.' },
          { op: '+', text: '2. Check systemd timers.' },
          { op: ' ', text: '3. Report only what is wrong.' },
        ],
      },
    },
    {
      id: 'prop_3',
      agent: 'a_1',
      kind: 'note',
      status: 'kept',
      by: 'auto',
      why: t('Mentioned in your server check conversation.'),
      at: now - 180000,
      message: 'msg_2',
      note: {
        text: t('Always verify backup space before updating containers.'),
        shared: true,
        memory: 99,
      },
    },
  ];

  const messages: Record<string, Message[]> = {
    c_1: [
      {
        id: 'msg_1',
        conversation: 'c_1',
        role: 'person',
        from: 'd_1',
        at: now - 240000,
        blocks: [
          {
            kind: 'text',
            text: worstCase
              ? 'Controleer bartholomew.fitzgerald@northwind-industries-holdings.example.com en verifieer alle 99,420 logregels op server-01.example.com voordat we de reverse proxy herladen.'
              : t('How is the server doing? Check memory and disk space.'),
          },
        ],
      },
      {
        id: 'msg_2',
        conversation: 'c_1',
        role: 'agent',
        agent: 'a_1',
        run: 'run_1',
        at: now - 180000,
        status: 'done',
        blocks: [
          ...Array.from({ length: 12 }, (_, index) => ({ kind: 'thought' as const, text: `Checking step ${index + 1}` })),
          {
            kind: 'thought',
            text: t('Reading memory and disk use before I answer.'),
          },
          { kind: 'tool', call: 'tc_1' },
          {
            kind: 'text',
            text: t('### Server check\n\nThe server is healthy with **13.4 GiB free RAM** and **351 GiB free disk space**.\n\n| Service | Host | Status | Memory |\n| --- | --- | --- | --- |\n| Weave Server | 127.0.0.1:8790 | Healthy | 42 MiB |\n| Local model | 127.0.0.1:8080 | Reachable | 6.1 GiB |\n| Backup | server-01 | Healthy | 18 MiB |\n\n```bash\ncurl -s http://127.0.0.1:8790/api/info | jq .\n```'),
          },
          {
            kind: 'view',
            view: sampleView,
          },
          {
            kind: 'file',
            file: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
            name: 'server-report.html',
            mime: 'text/html',
            size: 14280,
          },
        ],
        sources: [
          { url: 'https://example.com/server-checklist', title: t('Server checklist'), site: 'example.com' },
        ],
        learned: [proposals[1], proposals[2]],
      },
      {
        id: 'msg_7',
        conversation: 'c_1',
        role: 'loom',
        at: now - 170000,
        blocks: [{ kind: 'mark', mark: 'thread', conversation: 'c_4', title: t('Backup plan') }],
      },
    ],
    c_4: [
      {
        id: 'msg_8',
        conversation: 'c_4',
        role: 'person',
        from: 'd_1',
        at: now - 170000,
        blocks: [{ kind: 'text', text: t('Something else: how often should we make backups?') }],
      },
      {
        id: 'msg_9',
        conversation: 'c_4',
        role: 'agent',
        agent: 'a_1',
        run: 'run_4',
        at: now - 160000,
        status: 'done',
        blocks: [{ kind: 'text', text: t('Every night, with one copy on another server. I can set that up as a routine.') }],
      },
    ],
    c_2: [
      {
        id: 'msg_3',
        conversation: 'c_2',
        role: 'person',
        from: 'd_1',
        at: now - 360000,
        blocks: [{ kind: 'text', text: t('How does the web app stay up to date?') }],
      },
      {
        id: 'msg_4',
        conversation: 'c_2',
        role: 'agent',
        agent: 'a_2',
        run: 'run_2',
        at: now - 300000,
        status: 'done',
        blocks: [
          {
            kind: 'text',
            text: t('It keeps one open connection to your server. New messages, approvals and browser images arrive over it, and after a short drop it asks for what it missed.'),
          },
        ],
      },
    ],
    c_3: worstCase
      ? [
          {
            id: 'msg_5',
            conversation: 'c_3',
            role: 'person',
            from: 'd_1',
            at: now - 120000,
            blocks: [{ kind: 'text', text: t('Restart the backup service.') }],
          },
          {
            id: 'msg_6',
            conversation: 'c_3',
            role: 'agent',
            agent: 'a_1',
            run: 'run_3',
            at: now - 110000,
            status: 'failed',
            error: t('The brain stopped before it finished: connection reset by peer.'),
            blocks: [{ kind: 'tool', call: 'tc_missing' }],
          },
        ]
      : [],
  };

  messages[DEMO_CARDS_CHAT] = demoCardMessages(now);
  if (!worstCase) messages.c_3.push({
    id: 'msg_ask', conversation: 'c_3', role: 'agent', agent: 'a_1', at: now - 1800000, status: 'done',
    blocks: [{ kind: 'card', card: { id: 'demo_question', type: 'choices', title: t('Which overview would you like?'),
      options: [t('Today’s tasks'), t('The whole week'), t('Only open questions')] } }],
  });

  const runs: DemoDataset['runs'] = {
    run_live: { run: 'run_live', conversation: 'c_1', agent: 'a_1', message: 'msg_live' },
    run_work: { run: 'run_work', conversation: 'c_2', agent: 'a_2', message: 'msg_work' },
    run_fail: { run: 'run_fail', conversation: 'c_4', agent: 'a_5', message: 'msg_fail' },
  };
  messages.c_1.push({
    id: 'msg_live', conversation: 'c_1', role: 'agent', agent: 'a_1', run: 'run_live', at: now - 1000, status: 'streaming',
    blocks: [{ kind: 'tool', call: 'tc_live' }],
  });
  messages.c_2.push({
    id: 'msg_work', conversation: 'c_2', role: 'agent', agent: 'a_2', run: 'run_work', at: now - 2000, status: 'streaming',
    blocks: [{ kind: 'thought', text: t('Checking the web app.') }, { kind: 'tool', call: 'tc_work' }],
  });
  messages.c_4.push({
    id: 'msg_fail', conversation: 'c_4', role: 'agent', agent: 'a_5', run: 'run_fail', at: now - 3000, status: 'failed', error: 'The server connection failed.',
    blocks: [{ kind: 'tool', call: 'tc_fail' }],
  });

  const tools: Record<string, ToolCallState> = {
    tc_1: {
      call: 'tc_1',
      run: 'run_1',
      tool: 'execute',
      name: 'run_command',
      doing: t('Checking memory and disk space'),
      did: t('Checked memory and disk space'),
      status: 'done',
      input: { command: 'free -h && df -h /data' },
      output: t('Mem: 22Gi total, 8.6Gi used, 13.4Gi free\n/data: 466G total, 115G used, 351G avail'),
    },
  };

  Object.assign(tools, {
    tc_live: { call: 'tc_live', run: 'run_live', tool: 'execute', name: 'run_command', doing: t('Checking the server config'), status: 'running', input: { command: 'cat weave.toml' } },
    tc_work: { call: 'tc_work', run: 'run_work', tool: 'search_tools', name: 'search_tools', doing: t('Reading the web components'), status: 'running' },
    tc_fail: { call: 'tc_fail', run: 'run_fail', tool: 'execute', name: 'run_command', did: t('Checking the server connection'), status: 'failed', output: t('Connection reset by peer.') },
  });

  const approvals: Record<string, ApprovalRequest> = worstCase
    ? {
        tc_risky: {
          run: 'run_live',
          call: 'tc_risky',
          tool: 'execute',
          title: t('Delete the old backups?'),
          detail: { command: 'rm -r /data/backups/2024' },
          can_always: false,
          risky: true,
        },
        tc_device: {
          run: 'run_live',
          call: 'tc_device',
          tool: 'computer',
          title: t('Click in the Notes app on your laptop?'),
          can_always: false,
          risky: true,
          device: 'd_2',
          request: 'req_1',
        },
        tc_pending: {
          run: 'run_live',
          call: 'tc_pending',
          tool: 'execute',
          title: t('Use GITHUB_TOKEN in a call to api.github.com?'),
          detail: { command: 'curl -H "Authorization: Bearer $GITHUB_TOKEN" https://api.github.com/user' },
          can_always: true,
          risky: false,
          secret: {
            name: 'GITHUB_TOKEN',
            kind: 'key',
            how: 'header',
            place: 'api.github.com',
            as: 'Authorization',
            call: 'GET https://api.github.com/user (Authorization: Bearer $GITHUB_TOKEN)',
          },
        },
      }
    : {
        tc_live: {
          run: 'run_live',
          call: 'tc_live',
          tool: 'execute',
          title: t('Delete the old cache?'),
          detail: { command: 'rm /tmp/weave-demo/old-index.tmp' },
          can_always: false,
          risky: true,
        },
      };

  const secrets: SecretItem[] = [
    {
      name: 'SHOP_LOGIN',
      kind: 'password',
      username: worstCase ? 'bartholomew.fitzgerald@northwind-industries-holdings.example.com' : 'robin@example.com',
      note: t('Account for the online shop'),
      sites: ['shop.example.com'],
      uses: [{ agent: 'a_1', agent_name: agents[0].name, how: 'site', place: 'shop.example.com', as: '', words: t('fills it in on shop.example.com') }],
      used: now - 7200000,
      set: true,
    },
    {
      name: 'SHOP_2FA',
      kind: 'note',
      note: t('Authenticator seed, typed in as a 6-digit code'),
      sites: ['shop.example.com'],
      uses: [{ agent: 'a_1', agent_name: agents[0].name, how: 'site', place: 'shop.example.com', as: '', words: t('types TOTP code on shop.example.com') }],
      used: now - 7200000,
      set: true,
    },
    {
      name: 'WEATHER_API_KEY',
      kind: 'key',
      sites: [],
      uses: [{ agent: '', agent_name: t('Every agent'), how: 'header', place: 'api.example.com', as: 'Authorization', words: t('in calls to api.example.com') }],
      set: true,
    },
  ];

  const routines: RoutineItem[] = [
    {
      id: 'rt_1',
      name: worstCase ? 'Nightly-Certificate-Expiry-And-Disk-Space-Audit-Across-All-Production-Servers' : t('Morning check'),
      agent: 'a_1',
      prompt: t('Check the server and report only problems.'),
      when: t('07:30, every day'),
      tz: browserTimeZone(),
      on: true,
      notify: true,
      schedule: { times: ['07:30'] },
      upcoming: [0,1,2].map(day => {
        const date = new Date(now);
        date.setHours(7,30,0,0);
        date.setDate(date.getDate() + day + Number(date.getTime() <= now));
        return date.getTime();
      }),
      last: { at: now - 64800000, status: 'quiet' },
    },
    {
      id: 'rt_2',
      name: t('Build failed'),
      agent: 'a_1',
      prompt: t('Read what was sent and say what broke.'),
      when: 'by webhook',
      tz: browserTimeZone(),
      on: true,
      notify: true,
      hook: 'h_example',
      webhook: true,
    },
  ];

  routines[0].next = routines[0].upcoming?.[0];
  if (!worstCase) messages.c_3.unshift({
    id:'msg_schedule', conversation:'c_3', role:'agent', agent:'a_1', at:now-2100000, status:'done',
    blocks:[{kind:'card',card:{id:'routine_rt_1',type:'routine', title:routines[0].name, routine:'rt_1', state:'new'}}],
  });
  const memories: MemoryItem[] = [
    {
      id: 1,
      agent: '',
      shared: true,
      text: t('Prefers short answers with the conclusion first.'),
      essential: true,
      by: 'd_1',
      at: now - 172800000,
    },
    {
      id: 2,
      agent: 'a_1',
      shared: false,
      text: t('The shop asks for a 6-digit code after the password.'),
      site: 'shop.example.com',
      by: 'a_1',
      at: now - 86400000,
    },
  ];

  const skills: SkillItem[] = [
    {
      name: 'server-check',
      description: t('Checks memory, disk space and services without changing anything.'),
      body: t('# Server check\n\n1. Read memory and disk use.\n2. Look at each service.\n3. Report only what is wrong.'),
      at: now - 259200000,
    },
  ];

  const programs = demoPrograms(now);

  const mcpServers: McpServerItem[] = [
    { name: 'notes', url: 'http://127.0.0.1:8765/mcp', status: 'connected', tools: ['notes_search', 'notes_add'], agents: ['a_1', 'a_2', 'a_3'] },
    { name: 'web-search', url: 'http://127.0.0.1:8770/mcp', status: 'untested', tools: [], agents: ['a_1'] },
  ];

  const users: UserItem[] = [
    { user: 'u_1', username: 'robin', role: 'owner', at: now - 864000000, computers: 4, computers_awake: 0 },
    { user: 'u_2', username: worstCase ? 'alex-long-invited-member-username' : 'alex', role: 'member', at: now - 172800000, computers: 2, computers_awake: 0 },
  ];

  const invites: InviteItem[] = [];

  const devices: DeviceItem[] = [
    { id: 'd_1', name: 'Weave (Chrome Web)', kind: 'web', at: now - 3600000, seen: now, online: true, app: 'weave-web-0.1.0' },
  ];

  const activity: ActivityEntry[] = [
    { id: 'act_1', agent: 'a_1', kind: 'tool', text: t('Checked memory and disk space'), by: 'auto', at: now - 180000, status: 'done' },
    { id: 'act_2', agent: 'a_1', kind: 'secret', text: t('Filled SHOP_2FA on shop.example.com'), by: 'd_1', at: now - 7200000, status: 'done' },
  ];

  return {
    agents,
    groups,
    conversations,
    messages,
    runs,
    tools,
    approvals,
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
  };
}
