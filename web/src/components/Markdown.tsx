import React, { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { copyText } from '../lib/clipboard';
import { safeHttpUrl } from '../lib/url';
import { msg, t, useLang } from '../i18n';
import { OwnEmoji } from './OwnEmoji';
import { InlineFile } from './InlineFile';

interface CodeBlockProps {
  lang: string;
  code: string;
}

const CodeBlock: React.FC<CodeBlockProps> = ({ lang, code }) => {
  useLang();
  const [note, setNote] = useState(msg('Copy'));

  const handleCopy = async () => {
    setNote((await copyText(code)) ? msg('Copied') : msg('Copy failed'));
    window.setTimeout(() => setNote(msg('Copy')), 1800);
  };

  return (
    <div className="md-code-block">
      <div className="md-code-head">
        <span>{lang || 'text'}</span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={handleCopy}>
          {note === 'Copied' ? <Check size={13} /> : <Copy size={13} />}
          <span>{t(note)}</span>
        </button>
      </div>
      <pre tabIndex={0}>
        <code>{code}</code>
      </pre>
    </div>
  );
};

const INLINE =
  /\u2063[^\u2063\u2064\n]*\u2064|<a?:[a-z0-9_]{2,32}:[A-Za-z0-9_-]+>|`[^`]+`|\*\*[^*]+\*\*|\*[^*\s](?:[^*]*[^*\s])?\*|(!?)\[([^[\]]*)\]\(([^()\s]*(?:\([^()\s]*\)[^()\s]*)*)(?:\s+"[^"]*")?\)/g;

function renderInline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let last = 0;
  let key = 0;

  for (const match of text.matchAll(INLINE)) {
    const token = match[0];
    if (match.index > last) nodes.push(text.slice(last, match.index));
    last = match.index + token.length;

    if (token.startsWith('\u2063')) {
      nodes.push(<InlineFile key={key++} name={token.slice(1, -1)} />);
    } else if (token.startsWith('<')) {
      const [, name, id] = token.slice(1, -1).split(':');
      nodes.push(<OwnEmoji key={key++} id={id} name={name} />);
    } else if (token.startsWith('`')) {
      nodes.push(<code key={key++}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith('**')) {
      nodes.push(<strong key={key++}>{renderInline(token.slice(2, -2))}</strong>);
    } else if (token.startsWith('*')) {
      nodes.push(<em key={key++}>{renderInline(token.slice(1, -1))}</em>);
    } else {
      // The page loads nothing from other sites, so an image shows as a link to it.
      const isImage = match[1] === '!';
      const href = safeHttpUrl(match[3]);
      const label = match[2] || (isImage ? t('image') : match[3]);
      nodes.push(
        href ? (
          <a
            key={key++}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className={isImage ? 'md-image-link' : undefined}
          >
            {isImage ? t('Image: {label}', { label }) : label}
          </a>
        ) : (
          label
        )
      );
    }
  }

  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

const FENCE = /^\s*```/;
const HEADING = /^\s{0,3}(#{1,6})(?:\s+(.*))?$/;
const RULE = /^\s*(?:-\s*){3,}$|^\s*(?:\*\s*){3,}$|^\s*(?:_\s*){3,}$/;
const QUOTE = /^\s*>\s?/;
const ITEM = /^(\s*)(?:([-*+])|(\d{1,9})[.)])\s+(.*)$/;
const TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
const MAX_LIST_DEPTH = 8;

const isRule = (line: string) => line.length < 200 && RULE.test(line);

const isTableStart = (lines: string[], i: number) =>
  lines[i].includes('|') &&
  i + 1 < lines.length &&
  lines[i + 1].includes('|') &&
  TABLE_RULE.test(lines[i + 1]);

const isBlockStart = (lines: string[], i: number) =>
  FENCE.test(lines[i]) ||
  HEADING.test(lines[i]) ||
  isRule(lines[i]) ||
  QUOTE.test(lines[i]) ||
  ITEM.test(lines[i]) ||
  isTableStart(lines, i);

function parseRow(row: string): string[] {
  return row
    .replace(/\\\|/g, '\u0000')
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.replace(/\u0000/g, '|').trim());
}

interface ListItem {
  text: string;
  children: ListNode[];
}

interface ListNode {
  ordered: boolean;
  start: number;
  indent: number;
  items: ListItem[];
}

/** Reads one list with everything nested in it. Always moves past at least one line. */
function readList(lines: string[], from: number): { roots: ListNode[]; next: number } {
  const roots: ListNode[] = [];
  const open: ListNode[] = [];
  let i = from;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      // One empty line between two items keeps the list, and its numbering, whole.
      if (i + 1 < lines.length && ITEM.test(lines[i + 1]) && !isRule(lines[i + 1])) {
        i += 1;
        continue;
      }
      break;
    }
    const match = isRule(line) ? null : ITEM.exec(line);
    if (!match) {
      // An indented line goes on with the item above it.
      const list = open[open.length - 1];
      if (list && /^\s{2,}/.test(line) && !isBlockStart(lines, i)) {
        list.items[list.items.length - 1].text += `\n${line.trim()}`;
        i += 1;
        continue;
      }
      break;
    }

    const indent = match[1].replace(/\t/g, '    ').length;
    const ordered = match[3] !== undefined;
    while (open.length > 1 && indent < open[open.length - 1].indent) open.pop();
    let list: ListNode | undefined = open[open.length - 1];

    if (list && indent > list.indent + 1 && open.length < MAX_LIST_DEPTH) {
      const child: ListNode = { ordered, start: Number(match[3] ?? 1), indent, items: [] };
      list.items[list.items.length - 1].children.push(child);
      open.push(child);
      list = child;
    } else if (!list || list.ordered !== ordered) {
      const sibling: ListNode = { ordered, start: Number(match[3] ?? 1), indent, items: [] };
      open.pop();
      const parent = open[open.length - 1];
      if (parent) parent.items[parent.items.length - 1].children.push(sibling);
      else roots.push(sibling);
      open.push(sibling);
      list = sibling;
    }
    list.items.push({ text: match[4], children: [] });
    i += 1;
  }
  return { roots, next: i };
}

function renderList(list: ListNode, key: React.Key): React.ReactNode {
  const items = list.items.map((item, idx) => (
    <li key={idx}>
      {renderInline(item.text)}
      {item.children.map((child, childIdx) => renderList(child, childIdx))}
    </li>
  ));
  return list.ordered ? (
    <ol key={key} start={list.start === 1 ? undefined : list.start}>
      {items}
    </ol>
  ) : (
    <ul key={key}>{items}</ul>
  );
}

/** Every branch moves `i` forward, so unfinished text from a live reply can never hang the page. */
function renderBlocks(content: string): React.ReactNode[] {
  const lines = content.replace(/\r\n?/g, '\n').split('\n');
  const elements: React.ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i += 1;
      continue;
    }

    if (FENCE.test(line)) {
      const lang = line.trim().slice(3).trim();
      const code: string[] = [];
      i += 1;
      while (i < lines.length && !FENCE.test(lines[i])) {
        code.push(lines[i]);
        i += 1;
      }
      i += 1;
      elements.push(<CodeBlock key={key++} lang={lang} code={code.join('\n')} />);
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      const body = (heading[2] || '').replace(/\s+#+\s*$/, '').trim();
      const Tag = `h${heading[1].length}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
      if (body) elements.push(<Tag key={key++}>{renderInline(body)}</Tag>);
      i += 1;
      continue;
    }

    if (isRule(line)) {
      elements.push(<hr key={key++} />);
      i += 1;
      continue;
    }

    if (isTableStart(lines, i)) {
      const headers = parseRow(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        rows.push(parseRow(lines[i]));
        i += 1;
      }
      elements.push(
        <div className="md-table-wrap" key={key++} tabIndex={0}>
          <table>
            <thead>
              <tr>
                {headers.map((h, idx) => (
                  <th key={idx}>{renderInline(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIdx) => (
                <tr key={rowIdx}>
                  {headers.map((_, cellIdx) => (
                    <td key={cellIdx}>{renderInline(row[cellIdx] || '')}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    if (QUOTE.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && QUOTE.test(lines[i])) {
        quote.push(lines[i].replace(QUOTE, ''));
        i += 1;
      }
      elements.push(<blockquote key={key++}>{renderInline(quote.join('\n'))}</blockquote>);
      continue;
    }

    if (ITEM.test(line)) {
      const { roots, next } = readList(lines, i);
      for (const list of roots) elements.push(renderList(list, key++));
      i = next;
      continue;
    }

    // The first line always counts as text, whatever it starts with.
    const paragraph = [line];
    i += 1;
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines, i)) {
      paragraph.push(lines[i]);
      i += 1;
    }
    elements.push(<p key={key++}>{renderInline(paragraph.join('\n'))}</p>);
  }

  return elements;
}

export const Markdown: React.FC<{ content: string }> = React.memo(({ content }) => {
  const uiLang = useLang();
  const elements = useMemo(() => renderBlocks(content || ''), [content, uiLang]);
  if (!elements.length) return null;
  return <div className="md-prose">{elements}</div>;
});
Markdown.displayName = 'Markdown';
