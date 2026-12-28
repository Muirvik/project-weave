import type { Dispatch, SetStateAction } from 'react';
import { t } from '../i18n';
import type { CatalogConnect, CatalogEntry, CustomEmoji, McpServerItem, ShopExample, ShopPackage, VoiceEngine } from '../types/protocol';
import { createDemoDataset } from './demo';
import { getCustomEmoji, setCustomEmoji } from './emoji';
import marks from './demoMarks.json';

/** Sample answers for Spools, the shop, emoji and voice, loaded only in the preview. */

const icon = (name: string) => (marks as Record<string, string>)[name];

const entry = (id: string, name: string, category: string, description: string, maker: string, more: Partial<CatalogEntry> = {}): CatalogEntry => ({
  id,
  name,
  category,
  description,
  maker,
  icon_svg: icon(id),
  runs: 'remote',
  sign_in: 'oauth',
  servers: [],
  secrets: [],
  fields: [],
  tools: [],
  tools_checked: false,
  ...more,
});

const ENTRIES: CatalogEntry[] = [
  entry('acta', 'Acta', 'Work', 'Notes and documents your agents can read and write.', 'Acta'),
  entry('t3', 'T3 Code', 'Code', 'Coding threads in T3 Code, from any chat.', 'T3', { sign_in: 'none', runs: 'instance' }),
  entry('github', 'GitHub', 'Code', 'Issues, pull requests and code.', 'GitHub', {
    tools: [
      { name: 'list_issues', kind: 'read' },
      { name: 'get_file_contents', kind: 'read' },
      { name: 'create_issue', kind: 'change' },
      { name: 'merge_pull_request', kind: 'change' },
    ],
    tools_checked: true,
  }),
  entry('linear', 'Linear', 'Work', 'Issues, projects and cycles.', 'Linear'),
  entry('notion', 'Notion', 'Work', 'Pages and databases in your workspace.', 'Notion'),
  entry('todoist', 'Todoist', 'Work', 'Tasks and projects.', 'Doist'),
  entry('gmail', 'Gmail', 'Mail & calendar', 'Read, search and draft mail.', 'Google'),
  entry('sentry', 'Sentry', 'Code', 'Errors from your apps, with their traces.', 'Sentry'),
  entry('home-assistant', 'Home Assistant', 'Home', 'Lights, sensors and scenes in your house.', 'Home Assistant', {
    sign_in: 'secret',
    fields: [{ name: 'url', label: 'Address', placeholder: 'http://homeassistant.local:8123' }],
    secrets: [{ name: 'HA_TOKEN', label: 'Access token', placeholder: 'Long-lived token' }],
  }),
  entry('playwright', 'Playwright', 'Code', 'Drives a browser on the server.', 'Microsoft', { sign_in: 'none', runs: 'instance' }),
  entry('stripe', 'Stripe', 'Work', 'Customers, payments and invoices.', 'Stripe', { sign_in: 'secret', secrets: [{ name: 'STRIPE_KEY', label: 'API key', have: true }] }),
  entry('composio', 'Composio', 'Work', 'One sign-in for hundreds of apps.', 'Composio'),
];

const model = (id: string, name: string, line = '') => ({ id, name, line });

export function demoVoice(): { dictation: VoiceEngine[]; speech: VoiceEngine[] } {
  const cloud = (id: string, name: string, line: string, models: VoiceEngine['models'], logo = id): VoiceEngine => ({
    id, name, line, icon: 'cloud', icon_svg: icon(`voice-${logo}`), key: id, models, picked: models?.[0]?.id,
  });
  const local = (id: string, name: string, line: string, logo = ''): VoiceEngine => ({ id, name, line, icon: 'laptop', icon_svg: icon(`voice-${logo}`), key: '', models: [] });
  return {
    dictation: [
      cloud('elevenlabs', 'ElevenLabs', 'Words appear as you speak', [model('scribe_v3_live', 'Scribe v3 Live'), model('scribe_v2_realtime', 'Scribe v2 Realtime')]),
      cloud('deepgram', 'Deepgram', 'Words appear as you speak', [model('nova-3', 'Nova-3'), model('flux-general-en', 'Flux English'), model('flux-general-multi', 'Flux Multilingual')]),
      cloud('openai', 'OpenAI', 'Words appear as you speak', [model('gpt-live-transcribe', 'GPT Live Transcribe'), model('gpt-transcribe', 'GPT Transcribe')]),
      cloud('groq', 'Groq', 'Words appear when you pause', [model('whisper-large-v3-turbo', 'Whisper v3 Turbo'), model('whisper-large-v3', 'Whisper v3')]),
      local('parakeet', 'Parakeet v3', '25 languages', 'nvidia'),
      local('whisper', 'Whisper large v3 turbo', '99 languages', 'openai'),
    ],
    speech: [
      cloud('elevenlabs', 'ElevenLabs', 'Natural multilingual voices', [model('eleven_v4_turbo', 'Eleven v4 Turbo'), model('eleven_v4', 'Eleven v4')]),
      cloud('fish', 'Fish Audio', 'Expressive voices', [model('drama-3', 'Drama 3'), model('s2.1-pro', 'S2.1 Pro')], 'fish-audio'),
      cloud('openai', 'OpenAI', 'Realtime speech voices', [model('gpt-realtime-2.1-mini', 'GPT Realtime 2.1 mini')]),
      cloud('deepgram', 'Deepgram', 'Low-latency voices', [model('flux', 'Flux'), model('aura-2', 'Aura-2')]),
      local('kokoro', 'Kokoro v1.1', '365 MB'),
      local('supertonic', 'Supertonic 3', '130 MB'),
    ],
  };
}

export const demoEmoji = (): CustomEmoji[] => [];

let packages: ShopPackage[] | null = null;

function shop(): ShopPackage[] {
  if (packages) return packages;
  const view = createDemoDataset(false).apps.find((a) => a.view)?.view || null;
  const example: ShopExample = { name: 'Example', view };
  const make = (name: string, description: string, category: string, installs: number, verified = false): ShopPackage => ({
    name, author: name.split('/')[0], verified, version: '1.2.0', description, license: 'MIT', categories: [category], can_do: [], components: ['Card'], installs, preview: example, examples: [example], installed: '',
  });
  packages = [
    make('loom/checklist', 'A list that agents and people tick off together.', 'work', 1240, true),
    make('marlow/habit-tracker', 'Days in a row for each habit.', 'home', 310),
    make('loom/weather-card', 'Today and the coming days.', 'home', 2210, true),
  ];
  return packages;
}

interface Around {
  servers: McpServerItem[];
  setServers: Dispatch<SetStateAction<McpServerItem[]>>;
  onConnect: (step: CatalogConnect) => void;
}

/** The answer to a command, or undefined when this has none. */
export function demoSpools(name: string, args: Record<string, unknown>, { servers, setServers, onConnect }: Around): unknown {
  const mine = (id: string) => servers.filter((s) => s.catalog === id).map((s) => s.name);
  switch (name) {
    case 'catalog.list':
      return { entries: ENTRIES.map((e) => ({ ...e, servers: mine(e.id), connected: mine(e.id).length > 0 })), categories: [] };
    case 'catalog.search':
      return { entries: [], curated: [] };
    case 'catalog.connect': {
      const found = ENTRIES.find((e) => e.id === args.id);
      if (!found) return undefined;
      const connect: CatalogConnect = { entry: found.id, server: found.id, step: 'agents', said: '', tools: (found.tools || []).map((tool) => tool.name) };
      setServers((prev) => [
        ...prev.filter((s) => s.name !== found.id),
        { name: found.id, catalog: found.id, icon_svg: found.icon_svg, status: 'connected', signed_in_as: 'robin', tools: connect.tools, agents: [] },
      ]);
      window.setTimeout(() => onConnect(connect), 700);
      return { connect: { ...connect, step: 'adding' } };
    }
    case 'mcp.test':
    case 'mcp.sign_out':
      return {};
    case 'shop.search': {
      const query = String(args.query || '').toLowerCase();
      const found = shop().filter((p) => (!args.category || p.categories?.includes(String(args.category))) && `${p.name} ${p.description}`.toLowerCase().includes(query));
      return { packages: args.sort === 'new' ? [...found].reverse() : [...found].sort((a, b) => (b.installs || 0) - (a.installs || 0)), categories: ['home', 'work'] };
    }
    case 'shop.package':
      return shop().find((p) => p.name === args.name) || {};
    case 'shop.installed':
      return { packages: shop().filter((p) => p.installed) };
    case 'shop.install':
    case 'shop.remove':
      packages = shop().map((p) => (p.name === args.name ? { ...p, installed: name === 'shop.install' ? p.version : '' } : p));
      return {};
    case 'shop.report':
      return {};
    case 'emoji.list':
      return { emoji: getCustomEmoji(), most: 200 };
    case 'emoji.rename':
      setCustomEmoji(getCustomEmoji().map((e) => (e.id === args.emoji ? { ...e, name: String(args.name) } : e)));
      return {};
    case 'emoji.delete':
      setCustomEmoji(getCustomEmoji().filter((e) => e.id !== args.emoji));
      return {};
    case 'emoji.add':
      throw new Error(t('This needs a real server. The preview only shows sample data.'));
    default:
      return undefined;
  }
}
