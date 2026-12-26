import { browserTimeZone } from './format';
import type {
  AcpProgram,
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
  RoutineItem,
  SecretItem,
  SkillItem,
  ToolCallState,
  UserItem,
} from '../types/protocol';
import { t } from '../i18n';

export interface DemoDataset {
  agents: Agent[];
  groups: GroupFolder[];
  conversations: Conversation[];
  messages: Record<string, Message[]>;
  tools: Record<string, ToolCallState>;
  approvals: Record<string, ApprovalRequest>;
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
          permission: 'auto',
          instructions: t('Reviews code and explains what to change.'),
          group: 'g_1',
        },
        {
          id: 'a_3',
          name: t('Local Runner'),
          acp_agent: 'opencode',
          color: 'mint',
          permission: 'ask',
          instructions: t('Runs small jobs on a local model.'),
          group: 'g_1',
          isolated: true,
        },
      ];

  const groups: GroupFolder[] = [
    { id: 'g_1', name: worstCase ? 'Operations, Infrastructure & Long-Running Background Services' : t('Projects'), collapsed: false, at: now - 86400000 },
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
          {
            kind: 'thought',
            text: t('Reading memory and disk use before I answer.'),
          },
          { kind: 'tool', call: 'tc_1' },
          {
            kind: 'text',
            text: t('### Server check\n\nThe server is healthy with **13.4 GiB free RAM** and **351 GiB free disk space**.\n\n| Service | Host | Status | Memory |\n| --- | --- | --- | --- |\n| Weave Server | 127.0.0.1:8790 | Healthy | 42 MiB |\n| Local model | 127.0.0.1:8080 | Reachable | 6.1 GiB |\n| Backup | server-01 | Healthy | 18 MiB |\n\n```bash\ncurl -s http://127.0.0.1:8790/api/info | jq .\n```'),
          },
        ],
        sources: [
          { url: 'https://example.com/server-checklist', title: t('Server checklist'), site: 'example.com' },
        ],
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
    : {};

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
      next: now + 21600000,
      last: { at: now - 64800000, status: 'quiet' },
    },
  ];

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

  const programs: AcpProgram[] = [
    {
      name: 'antigravity-acp',
      title: 'Google Antigravity',
      source: 'antigravity-acp',
      version: '1.6.2',
      latest: '1.6.2',
      settings: [],
      login: { state: 'signed_in', account: 'robin@example.com' },
    },
    {
      name: 'opencode',
      title: 'OpenCode',
      source: 'opencode',
      version: '2.6.7',
      latest: '2.6.7',
      settings: ['OPENAI_BASE_URL'],
      share: { tokens: 500000, per: 'day', left: 482000 },
    },
  ];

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
    tools,
    approvals,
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
  };
}
