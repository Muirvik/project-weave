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
          name: 'Aleksandra Wisniewska-Kowalczyk (Fleet Infrastructure Coordinator)',
          acp_agent: 'antigravity-acp',
          color: 'apricot',
          permission: 'ask',
          instructions: 'Audit homelab servers, verify live state first, never touch secrets in plaintext.',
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
          instructions: 'Short helper for local Helix models.',
          isolated: true,
        },
        {
          id: 'a_3',
          name: 'Homelab-Beveiligingsanalist-En-Netwerkmonitoringsassistent',
          acp_agent: 'claude-acp',
          color: 'sky',
          permission: 'ask',
          instructions: 'Check SSH, firewall rules and reverse proxy logs.',
          group: 'g_1',
          private: true,
        },
      ]
    : [
        {
          id: 'a_1',
          name: 'Genie',
          acp_agent: 'antigravity-acp',
          color: 'apricot',
          permission: 'ask',
          instructions: 'Evidence-first personal assistant for homelab, research and daily workflows.',
          pinned: now - 500000,
          isolated: false,
        },
        {
          id: 'a_2',
          name: 'Magnum',
          acp_agent: 'claude-acp',
          color: 'periwinkle',
          permission: 'auto',
          instructions: 'Deep code reviews, refactors and system architecture.',
          group: 'g_1',
        },
        {
          id: 'a_3',
          name: 'Helix Runner',
          acp_agent: 'opencode',
          color: 'mint',
          permission: 'ask',
          instructions: 'Local OpenCode worker running Halogen and Muse models on Helix.',
          group: 'g_1',
          isolated: true,
        },
      ];

  const groups: GroupFolder[] = [
    { id: 'g_1', name: worstCase ? 'Operations, Infrastructure & Long-Running Homelab Services' : 'Homelab', collapsed: false, at: now - 86400000 },
  ];

  const conversations: Conversation[] = [
    {
      id: 'c_1',
      agent: 'a_1',
      title: worstCase ? 'Verificatie van Docker-netwerken, TLS-certificaten en geheugenlimieten op Agentica' : 'Agentica Health Check',
      main: true,
      at: now - 3600000,
      context: { used: worstCase ? 184290 : 28400, size: 200000, compacts: true },
    },
    {
      id: 'c_2',
      agent: 'a_2',
      title: 'Weave Web App Review',
      main: true,
      at: now - 7200000,
      context: { used: 14200, size: 200000, compacts: true },
    },
    {
      id: 'c_3',
      agent: '',
      title: 'Homelab Squad',
      at: now - 1800000,
      room: {
        name: worstCase ? 'Cross-Server-Coordinatiekanaal-Agentica-DockBox-Helix' : 'Homelab Squad',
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
              ? 'Controleer bartholomew.fitzgerald@northwind-industries-holdings.example.com en verifieer alle 99,420 logregels op 10.0.0.10 voordat we de reverse proxy herladen.'
              : 'Check Agentica status and verify our sealed vault secrets work with the headless browser.',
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
            text: 'Checking live Docker container stats and verifying sealed secret names without reading any raw values.',
          },
          { kind: 'tool', call: 'tc_1' },
          {
            kind: 'text',
            text: '### Live Verification Complete\n\nAgentica is healthy with **13.4 GiB free RAM** and **351 GiB free NVMe**.\n\n| Service | Host | Status | Memory |\n| --- | --- | --- | --- |\n| Weave Server | 127.0.0.1:8790 | Healthy | 42 MiB |\n| Helix AI | 10.0.0.100:8736 | Reachable | GPU active |\n| Vault | Sealed (`secret.key`) | 3 entries | TOTP ready |\n\n```bash\ncurl -s http://127.0.0.1:8790/api/info | jq .\n```',
          },
        ],
        sources: [
          { url: 'https://github.com/aaen-studios/loom', title: 'Upstream loom protocol', site: 'github.com' },
        ],
      },
    ],
    c_2: [
      {
        id: 'msg_3',
        conversation: 'c_2',
        role: 'person',
        from: 'd_1',
        at: now - 360000,
        blocks: [{ kind: 'text', text: 'Summarize what makes Weave web client work over a single WebSocket.' }],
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
            text: 'Every live update flows over `/ws`: `hello` catches up missed events, `delta` streams UTF-8 reply blocks, `cmd` runs settings and vault actions, and binary frames deliver JPEG snapshots of the agent browser.',
          },
        ],
      },
    ],
    c_3: [],
  };

  const tools: Record<string, ToolCallState> = {
    tc_1: {
      call: 'tc_1',
      run: 'run_1',
      tool: 'execute',
      name: 'run_command',
      doing: 'Checking Agentica memory and disk headroom',
      did: 'Checked Agentica memory and disk headroom',
      status: 'done',
      input: { command: 'free -h && df -h /data' },
      output: 'Mem: 22Gi total, 8.6Gi used, 13.4Gi free\n/data: 466G total, 115G used, 351G avail',
    },
  };

  const approvals: Record<string, ApprovalRequest> = worstCase
    ? {
        tc_pending: {
          run: 'run_live',
          call: 'tc_pending',
          tool: 'execute',
          title: 'Use GITHUB_TOKEN in a call to api.github.com?',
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
      name: 'DISCORD_BOT_LOGIN',
      kind: 'password',
      username: worstCase ? 'bartholomew.fitzgerald@northwind-industries-holdings.example.com' : 'openbotagentica@ik.me',
      note: 'Portal account for bot management',
      sites: ['discord.com'],
      uses: [{ agent: 'a_1', agent_name: agents[0].name, how: 'site', place: 'discord.com', as: '', words: 'fills it in on discord.com' }],
      used: now - 7200000,
      set: true,
    },
    {
      name: 'DISCORD_2FA_TOTP',
      kind: 'note',
      note: 'otpauth://totp/ authenticator seed (typed as 6-digit code automatically)',
      sites: ['discord.com'],
      uses: [{ agent: 'a_1', agent_name: agents[0].name, how: 'site', place: 'discord.com', as: '', words: 'types TOTP code on discord.com' }],
      used: now - 7200000,
      set: true,
    },
    {
      name: 'PORKBUN_API_KEY',
      kind: 'key',
      sites: [],
      uses: [{ agent: '', agent_name: 'Every agent', how: 'header', place: 'api.porkbun.com', as: 'Authorization', words: 'in calls to api.porkbun.com' }],
      set: true,
    },
  ];

  const routines: RoutineItem[] = [
    {
      id: 'rt_1',
      name: worstCase ? 'Nightly-Certificate-Expiry-And-Disk-Space-Audit-Across-All-Five-Homelab-Nodes' : 'Morning Fleet Digest',
      agent: 'a_1',
      prompt: 'Check container health and report only warnings.',
      when: '07:30, every day',
      tz: 'Europe/Dublin',
      on: true,
      notify: true,
      next: now + 21600000,
      last: { at: now - 64800000, status: 'quiet' },
    },
  ];

  const memories: MemoryItem[] = [
    {
      id: 'mem_1',
      agent: '',
      shared: true,
      text: 'Maurice prefers dark warm hearthlight interfaces and direct Dutch communication.',
      by: 'd_1',
      at: now - 172800000,
    },
    {
      id: 'mem_2',
      agent: 'a_1',
      shared: false,
      text: 'Always use the dedicated 2FA seed on the Discord Developer Portal login screen.',
      site: 'discord.com',
      by: 'a_1',
      at: now - 86400000,
    },
  ];

  const skills: SkillItem[] = [
    {
      name: 'homelab-audit',
      description: 'Read-only health check across Docker, disk space, and reverse proxies.',
      body: '# Homelab Audit\n\n1. Check disk headroom.\n2. Inspect container health.\n3. Report anomalies only.',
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
      login: { signed_in: true, who: 'Google AI Pro' },
    },
    {
      name: 'opencode',
      title: 'OpenCode (Helix)',
      source: 'opencode',
      version: '2.6.7',
      latest: '2.6.7',
      settings: ['OPENAI_BASE_URL'],
      share: { tokens: 500000, per: 'day', left: 482000 },
    },
  ];

  const mcpServers: McpServerItem[] = [
    { name: 'mnemosyne', url: 'http://127.0.0.1:8765/mcp', status: 'connected', tools: ['mnemosyne_recall', 'mnemosyne_remember'] },
    { name: 'searxng', url: 'http://127.0.0.1:8770/searxng/mcp', status: 'connected', tools: ['searxng_search'] },
  ];

  const users: UserItem[] = [
    { user: 'u_1', username: 'maurice', role: 'owner', at: now - 864000000, computers: 4, computers_awake: 0 },
    { user: 'u_2', username: worstCase ? 'harry-long-invited-member-username' : 'harry', role: 'member', at: now - 172800000, computers: 2, computers_awake: 0 },
  ];

  const invites: InviteItem[] = [];

  const devices: DeviceItem[] = [
    { id: 'd_1', name: 'Weave (Chrome Web)', kind: 'web', at: now - 3600000, seen: now, online: true, app: 'weave-web-0.1.0' },
  ];

  const activity: ActivityEntry[] = [
    { id: 'act_1', agent: 'a_1', kind: 'tool', text: 'Checked Agentica memory and disk headroom', by: 'auto', at: now - 180000, status: 'done' },
    { id: 'act_2', agent: 'a_1', kind: 'secret', text: 'Filled DISCORD_2FA_TOTP on discord.com', by: 'd_1', at: now - 7200000, status: 'done' },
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
