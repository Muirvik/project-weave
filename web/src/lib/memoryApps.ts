import { msg } from '../i18n';

export interface MemoryApp {
  /** The MCP server it is saved as. */
  name: string;
  title: string;
  about: string;
  needs: string;
  page: string;
  url?: string;
  command?: string;
  args?: string[];
  env?: Record<string, string>;
}

/** Paths are those of Weave's own image (Dockerfile): Mnemosyne in /opt, uv, and a home that is kept. */
export const MEMORY_APPS: MemoryApp[] = [
  {
    name: 'mnemosyne',
    title: 'Mnemosyne',
    about: msg('Remembers facts, preferences and links between them, and finds them again by word. The best start for most people.'),
    needs: msg('Built in and light. Works right away.'),
    page: 'https://github.com/mnemosyne-oss/mnemosyne',
    command: '/opt/mnemosyne/bin/mnemosyne',
    args: ['mcp'],
    env: { MNEMOSYNE_DATA_DIR: '/home/node/.mnemosyne', MNEMOSYNE_LLM_ENABLED: 'false' },
  },
  {
    name: 'mempalace',
    title: 'MemPalace',
    about: msg('Keeps whole conversations and finds them by meaning, not only by word.'),
    needs: msg('Downloads about 500 MB the first time, so the first test takes a few minutes.'),
    page: 'https://github.com/MemPalace/mempalace',
    command: 'uvx',
    args: ['--python', '3.11', '--from', 'mempalace==3.12.1', 'python', '-m', 'mempalace.mcp_server'],
  },
  {
    name: 'knowledge-graph',
    title: 'Knowledge graph',
    about: msg('A simple web of people, things and how they belong together, in one file.'),
    needs: msg('Small. Downloads itself the first time.'),
    page: 'https://github.com/modelcontextprotocol/servers/tree/main/src/memory',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-memory'],
    env: { MEMORY_FILE_PATH: '/home/node/.knowledge-graph.jsonl' },
  },
  {
    name: 'hindsight',
    title: 'Hindsight',
    about: msg('Learns from what happened and thinks about it later.'),
    needs: msg('Needs an account there.'),
    page: 'https://github.com/vectorize-io/hindsight',
    url: 'https://api.hindsight.vectorize.io/mcp/default/',
  },
  {
    name: 'supermemory',
    title: 'Supermemory',
    about: msg('One memory that your other AI apps can share.'),
    needs: msg('Needs an account there.'),
    page: 'https://github.com/supermemoryai/supermemory',
    url: 'https://mcp.supermemory.ai/mcp',
  },
  {
    name: 'basic-memory',
    title: 'Basic Memory Cloud',
    about: msg('Notes as plain Markdown files that you can read and change too.'),
    needs: msg('Needs an account there.'),
    page: 'https://github.com/basicmachines-co/basic-memory',
    url: 'https://cloud.basicmemory.com/mcp',
  },
];
