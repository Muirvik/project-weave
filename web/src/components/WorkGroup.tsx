import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Terminal } from 'lucide-react';
import { serverText, t } from '../i18n';
import { word } from '../i18n/words';
import { useWeave } from '../state/store';
import type { ChatPrefs } from '../lib/prefs';
import type { Message, MessageBlock, ToolCallState } from '../types/protocol';

export type GroupedBlock =
  | { kind: 'process'; items: { index: number; block: MessageBlock }[] }
  | { kind: 'other'; index: number; block: MessageBlock };

/** Only consecutive process blocks collapse. Text, files and cards stay outside, and so do thoughts that must stay open. */
export function groupMessageBlocks(blocks: MessageBlock[], thoughts: ChatPrefs['thoughts'] = 'folded'): GroupedBlock[] {
  const grouped: GroupedBlock[] = [];
  let process: { index: number; block: MessageBlock }[] = [];
  const flush = () => {
    if (process.length) grouped.push({ kind: 'process', items: process });
    process = [];
  };
  blocks.forEach((block, index) => {
    if (block.parent) return;
    if (block.kind === 'thought' && thoughts === 'hidden') return;
    if ((block.kind === 'thought' && thoughts === 'folded') || block.kind === 'tool' || block.kind === 'plan') {
      process.push({ index, block });
    } else {
      flush();
      grouped.push({ kind: 'other', index, block });
    }
  });
  flush();
  return grouped;
}

export function stepLabel(item: { block: MessageBlock }, tools: Record<string, ToolCallState>): string {
  const { block } = item;
  if (block.kind === 'thought') return serverText(block.text)?.trim().split('\n')[0].replace(/[*_`#]+/g, '').trim() || t('Reasoning');
  if (block.kind === 'plan') return t('Plan');
  const call = tools[block.call || ''];
  if (!call) return t('Tool call');
  const line = call.status === 'running' ? call.doing || call.title || call.did : call.did || call.title || call.doing;
  return serverText(line) || call.name || t('Tool finished');
}

/** The words in a step's output. Engines send a list of text parts; the list itself says nothing to a person. */
function outputText(output: unknown): string {
  if (typeof output === 'string') return output;
  if (Array.isArray(output)) {
    const parts = output.map((part) => (part && typeof part === 'object' && typeof part.text === 'string' ? part.text : null));
    if (parts.every((part) => part !== null)) return parts.join('\n').trim();
  }
  return JSON.stringify(output);
}

export function stepError(item: { block: MessageBlock }, tools: Record<string, ToolCallState>): string {
  const call = item.block.call ? tools[item.block.call] : undefined;
  // A refused call is the person's own choice, not a fault.
  if (!call || call.status !== 'failed') return '';
  // Some engines give an empty list or object for a step that failed without a word.
  const { output } = call;
  const empty = !output || (typeof output === 'object' && Object.keys(output).length === 0);
  return call.error || (empty ? '' : outputText(output)) || t('Failed');
}

const shorten = (text: string): string => {
  const line = text.trim().replace(/\s+/g, ' ');
  return line.length > 220 ? `${line.slice(0, 220)}...` : line;
};

const shown = (value: unknown): string => (typeof value === 'string' ? value : JSON.stringify(value, null, 2));

export const WorkGroup: React.FC<{ message: Message; items: { index: number; block: MessageBlock }[] }> = ({ message, items }) => {
  const { tools } = useWeave();
  const [expanded, setExpanded] = useState(false);
  const [openStep, setOpenStep] = useState<number | null>(null);
  const streaming = message.status === 'streaming';
  const errors = useMemo(() => items.filter((item) => stepError(item, tools)), [items, tools]);
  const current = items.find((item) => item.block.kind === 'tool' && tools[item.block.call || '']?.status === 'running') || items.at(-1);

  const inspect = (index?: number) => {
    setExpanded(true);
    if (index !== undefined) setOpenStep(index);
  };

  return (
    <>
      <div className={`work-group ${streaming ? 'running' : ''} ${expanded ? 'expanded' : ''}`}>
        <button type="button" className="work-group-toggle" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
          <span className="work-group-left">
            {streaming ? <span className="work-pulse-dot" aria-hidden="true" /> : expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            <span className="work-group-title">
              {streaming && current
                ? t('{label} (step {count})', { label: stepLabel(current, tools), count: items.indexOf(current) + 1 })
                : items.length === 1
                  ? t('1 step completed')
                  : t('{count} steps completed', { count: items.length })}
            </span>
          </span>
          <span className="work-group-right tabular">
            {errors.length > 0 && <span className="badge badge-bad">{errors.length === 1 ? t('1 error') : t('{count} errors', { count: errors.length })}</span>}
            <span>{expanded ? t('Hide') : streaming ? t('Details') : t('Show')}</span>
          </span>
        </button>
        {expanded && (
          <div className="work-steps-list">
            {items.map((item) => {
              const call = item.block.call ? tools[item.block.call] : undefined;
              const error = stepError(item, tools);
              const open = openStep === item.index;
              return (
                <div className={`work-step-item ${open || error ? 'open' : ''}`} key={item.index}>
                  <button type="button" className="work-step-btn" aria-expanded={open} onClick={() => setOpenStep(open ? null : item.index)}>
                    <span className="work-step-label">
                      <Terminal size={13} />
                      <span>{stepLabel(item, tools)}</span>
                    </span>
                    <span className={`badge ${call?.status === 'failed' ? 'badge-bad' : call?.status === 'running' ? 'badge-warn' : call?.status === 'done' ? 'badge-ok' : ''}`}>
                      {call ? word(call.status) : item.block.kind === 'thought' ? t('Reasoning') : item.block.kind === 'plan' ? t('Plan') : t('Details not loaded')}
                    </span>
                  </button>
                  {(open || error) && (
                    <div className="work-step-detail">
                      {item.block.kind === 'thought' && <div>{serverText(item.block.text)}</div>}
                      {item.block.kind === 'plan' && (
                        <div>{item.block.entries?.map((entry) => <div key={entry.content}>{entry.content}: {word(entry.status)}</div>)}</div>
                      )}
                      {item.block.kind === 'tool' && call?.input === undefined && call?.output === undefined && !error && (
                        <div>{t('The server did not send the input, output or result of this call.')}</div>
                      )}
                      {call?.input !== undefined && <><strong>{t('Input')}</strong><pre>{shown(call.input)}</pre></>}
                      {call?.output !== undefined && !(error && !call.error) && <><strong>{t('Output')}</strong><pre>{shown(call.output)}</pre></>}
                      {error && <div className="field-error">{error}</div>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      {errors.map((item) => (
        <div className="surfaced-error" role="alert" key={item.index}>
          <div>
            <strong>{stepLabel(item, tools)}:</strong> <span>{shorten(stepError(item, tools))}</span>
          </div>
          <button type="button" className="btn btn-sm" onClick={() => inspect(item.index)}>{t('Inspect')}</button>
        </div>
      ))}
    </>
  );
};
