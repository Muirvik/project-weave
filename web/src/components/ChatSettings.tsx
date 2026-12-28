import React from 'react';
import { Bug, Eye, Gauge, Lightbulb, MessageSquare, MessagesSquare, Palette } from 'lucide-react';
import { chatPrefs, type ChatPrefs } from '../lib/prefs';
import type { Defaults } from '../types/protocol';
import { SetGroup, SetSelect, SetSwitch } from './SettingRows';
import { t } from '../i18n';

/** How chats look here (this browser) and what agents do in them (your account). */
export const ChatSettings: React.FC<{ defaults: Defaults | null; onDefault: (key: keyof Defaults, value: unknown) => Promise<unknown> }> = ({ defaults, onDefault }) => {
  const prefs = chatPrefs.use();
  const keep = async (patch: Partial<ChatPrefs>) => chatPrefs.set(patch);
  return (
    <>
      <SetGroup title={t('In this browser')}>
        <SetSelect
          icon={<MessageSquare size={16} />}
          label={t('Agent replies')}
          value={prefs.replies}
          choices={[{ value: 'bubbles', label: t('Bubbles') }, { value: 'plain', label: t('Plain') }]}
          onSave={(v) => keep({ replies: v as ChatPrefs['replies'] })}
        />
        <SetSwitch icon={<Palette size={16} />} label={t('Vibrant bubbles')} about={t('Your messages in the full color of the agent')} checked={prefs.vibrant} onSave={(vibrant) => keep({ vibrant })} />
        <SetSelect
          icon={<Eye size={16} />}
          label={t('Thoughts')}
          about={t('What an agent thinks before it answers')}
          value={prefs.thoughts}
          choices={[{ value: 'hidden', label: t('Hidden') }, { value: 'folded', label: t('Folded') }, { value: 'open', label: t('Open') }]}
          onSave={(v) => keep({ thoughts: v as ChatPrefs['thoughts'] })}
        />
        <SetSwitch icon={<Gauge size={16} />} label={t('Show context')} about={t('How full the memory of a chat is')} checked={prefs.context} onSave={(context) => keep({ context })} />
      </SetGroup>
      {defaults && (
        <SetGroup title={t('On all your devices')}>
          <SetSelect
            icon={<MessagesSquare size={16} />}
            label={t('New topic in a long chat')}
            about={t('A fresh session starts without the older messages')}
            value={defaults.new_topic || 'fresh'}
            choices={[{ value: 'ask', label: t('Ask') }, { value: 'fresh', label: t('Fresh session') }, { value: 'keep', label: t('Keep going') }]}
            onSave={(v) => onDefault('new_topic', v)}
          />
          <SetSwitch icon={<Lightbulb size={16} />} label={t('Suggest my next message')} checked={defaults.suggest !== false} onSave={(v) => onDefault('suggest', v)} />
          <SetSwitch icon={<Bug size={16} />} label={t('Offer to report bugs')} about={t('To the makers of Loom, which this app is built on')} checked={defaults.report_bugs !== false} onSave={(v) => onDefault('report_bugs', v)} />
        </SetGroup>
      )}
    </>
  );
};
