import { t } from '../i18n';
import marks from './demoMarks.json';
import type { Message } from '../types/protocol';

/** The cards an agent puts in a chat, for the preview: they answer as a real server would. */

export const DEMO_CARDS_CHAT = 'c_6';

export function demoCardMessages(now: number): Message[] {
  const say = (id: string, ago: number, text: string, cards: Record<string, unknown>[] = []): Message => ({
    id, conversation: DEMO_CARDS_CHAT, role: 'agent', agent: 'a_2', at: now - ago, status: 'done',
    blocks: [{ kind: 'text', text }, ...cards.map((card) => ({ kind: 'card' as const, card }))],
  });
  return [
    { id: 'msg_mail', conversation: DEMO_CARDS_CHAT, role: 'person', from: 'd_1', at: now - 500000, blocks: [{ kind: 'text', text: t('Read my mail every morning and tell me what matters.') }] },
    say('msg_cards_1', 480000, t('Good plan. This is how I want to set it up.'), [
      { id: 'demo_checks', type: 'checklist', title: t('Morning mail'), items: [{ text: t('Agree on the time'), done: true }, { text: t('Connect Gmail'), done: false }, { text: t('First overview'), done: false }] },
      { id: 'demo_form', type: 'form', title: t('How do you want it?'), fields: [
        { label: t('Length'), kind: 'choice', options: [t('Short'), t('Detailed')], required: true, value: t('Short') },
        { label: t('Time'), kind: 'text', placeholder: '08:00' },
        { label: t('Also at the weekend'), kind: 'toggle' },
      ] },
      { id: 'demo_draft', type: 'draft', kind: 'email', service: 'gmail', state: 'draft', title: t('Email to Robin'), rows: [{ key: 'to', label: t('To'), value: 'robin@example.com', edit: true }, { key: 'subject', label: t('Subject'), value: t('Moving our call'), edit: true }], body: t('Hi Robin,\n\nCan we move our call to Thursday at 10:00?') },
      { id: 'demo_gmail', type: 'spool_connect', state: 'asking', entry: 'gmail', name: 'Gmail', server: 'gmail', icon_svg: (marks as Record<string, string>).gmail, address: '', agents: [{ id: 'a_2', name: 'Robin' }], secrets: [], tools: [] },
    ]),
  ];
}

interface Around {
  /** Changes one card where it is shown, after `ms`. */
  change: (message: string, card: string, patch: Record<string, unknown>, ms?: number) => void;
  say: (text: string, ms: number) => void;
  setBrowser: (agent: string, patch: Record<string, unknown>) => void;
}

export function demoCards(name: string, args: Record<string, unknown>, { change, say, setBrowser }: Around): unknown {
  const message = String(args.message || '');
  const card = String(args.card || '');
  switch (name) {
    case 'spool.connect':
      change(message, card, { state: 'connecting' });
      change(message, card, { state: 'connected', tools: Array.from({ length: 12 }, (_, i) => `tool_${i}`) }, 1200);
      say(t('Gmail is connected. Three messages need an answer from you today.'), 2200);
      return { connect: { step: 'adding' } };
    case 'draft.answer': {
      const until = Date.now() + 5000;
      if (args.answer === 'undo') change(message, card, { state: 'draft', until: 0 });
      else if (args.answer === 'reject') change(message, card, { state: 'rejected' });
      else {
        change(message, card, { state: 'sending', until });
        change(message, card, { state: 'sent', at: until }, 5200);
      }
      return {};
    }
    case 'browser.take':
      setBrowser(String(args.agent), { person: true });
      return {};
    case 'browser.give':
      setBrowser(String(args.agent), { person: false, asked: '' });
      return {};
    default:
      return undefined;
  }
}
