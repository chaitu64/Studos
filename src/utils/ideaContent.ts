export type IdeaContentRun = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  strike?: boolean;
};

export type IdeaContentBlock =
  | { type: 'heading'; level: number; runs: IdeaContentRun[] }
  | { type: 'paragraph'; runs: IdeaContentRun[] }
  | { type: 'list'; ordered: boolean; items: { marker: string; runs: IdeaContentRun[] }[] };

type InlineStyle = Pick<IdeaContentRun, 'bold' | 'italic' | 'code' | 'strike'>;

const MARKERS = ['**', '__', '~~', '`', '*', '_'] as const;

function isEscaped(value: string, index: number): boolean {
  let backslashes = 0;
  for (let cursor = index - 1; cursor >= 0 && value[cursor] === '\\'; cursor -= 1) backslashes += 1;
  return backslashes % 2 === 1;
}

function findClosingMarker(value: string, marker: string, from: number): number {
  let index = value.indexOf(marker, from);
  while (index !== -1 && isEscaped(value, index)) index = value.indexOf(marker, index + marker.length);
  return index;
}

function parseInline(value: string, inherited: InlineStyle = {}): IdeaContentRun[] {
  const runs: IdeaContentRun[] = [];
  let plain = '';

  const flushPlain = () => {
    if (!plain) return;
    const previous = runs[runs.length - 1];
    if (previous && !previous.bold && !previous.italic && !previous.code && !previous.strike
      && !inherited.bold && !inherited.italic && !inherited.code && !inherited.strike) {
      previous.text += plain;
    } else {
      runs.push({ text: plain, ...inherited });
    }
    plain = '';
  };

  for (let index = 0; index < value.length;) {
    if (value[index] === '\\' && index + 1 < value.length && /[\\*_~`]/.test(value[index + 1])) {
      plain += value[index + 1];
      index += 2;
      continue;
    }

    const marker = MARKERS.find((candidate) => value.startsWith(candidate, index));
    if (!marker) {
      plain += value[index];
      index += 1;
      continue;
    }

    const closing = findClosingMarker(value, marker, index + marker.length);
    if (closing <= index + marker.length) {
      plain += marker;
      index += marker.length;
      continue;
    }

    const previousCharacter = value[index - 1] || '';
    const nextCharacter = value[index + marker.length] || '';
    const closingCharacter = value[closing + marker.length] || '';
    if (marker === '_' && /[A-Za-z0-9]/.test(previousCharacter) && /[A-Za-z0-9]/.test(nextCharacter)) {
      plain += marker;
      index += marker.length;
      continue;
    }
    if ((marker === '*' || marker === '_') && /[A-Za-z0-9]/.test(previousCharacter) && /[A-Za-z0-9]/.test(closingCharacter)) {
      plain += marker;
      index += marker.length;
      continue;
    }

    flushPlain();
    const content = value.slice(index + marker.length, closing);
    if (marker === '`') {
      runs.push({ text: content, ...inherited, code: true });
    } else {
      const style: InlineStyle = {
        ...inherited,
        ...(marker === '**' || marker === '__' ? { bold: true } : {}),
        ...(marker === '~~' ? { strike: true } : {}),
        ...(marker === '*' || marker === '_' ? { italic: true } : {}),
      };
      runs.push(...parseInline(content, style));
    }
    index = closing + marker.length;
  }

  flushPlain();
  return runs;
}

function asAudienceList(value: string): IdeaContentBlock[] {
  const parts = value.split(/[,;]/).map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2) return [{ type: 'paragraph', runs: parseInline(value.trim()) }];
  return [{
    type: 'list',
    ordered: false,
    items: parts.map((part) => ({
      marker: '•',
      runs: parseInline(part.replace(/^(?:and|or)\s+/i, '')),
    })),
  }];
}

function parseLabeledSteps(value: string): IdeaContentBlock[] | null {
  const labelPattern = /(^|[.!?]\s+|:\s+)([A-Z][A-Za-z0-9/&()'-]*(?:\s+[A-Z][A-Za-z0-9/&()'-]*){0,3}):\s+/g;
  const matches = [...value.matchAll(labelPattern)];
  if (matches.length < 2) return null;

  const first = matches[0];
  const firstLabelStart = (first.index || 0) + first[1].length;
  const intro = value.slice(0, firstLabelStart).trim();
  const items = matches.map((match, index) => {
    const label = match[2];
    const contentStart = (match.index || 0) + match[0].length;
    const next = matches[index + 1];
    const contentEnd = next ? (next.index || 0) + next[1].length : value.length;
    const description = value.slice(contentStart, contentEnd).trim();
    return {
      marker: '•',
      runs: [
        ...parseInline(`${label}:`, { bold: true }),
        ...(description ? [{ text: ` ${description}` }] : []),
      ],
    };
  });

  return [
    ...(intro ? [{ type: 'paragraph' as const, runs: parseInline(intro) }] : []),
    { type: 'list', ordered: false, items },
  ];
}

export function parseIdeaContent(value: string, options: { audience?: boolean } = {}): IdeaContentBlock[] {
  const normalized = value.replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];

  const blocks: IdeaContentBlock[] = [];
  let paragraphLines: string[] = [];
  let list: Extract<IdeaContentBlock, { type: 'list' }> | null = null;

  const flushParagraph = () => {
    const text = paragraphLines.join('\n').trim();
    if (text) blocks.push(...(parseLabeledSteps(text) || [{ type: 'paragraph', runs: parseInline(text) }]));
    paragraphLines = [];
  };

  const flushList = () => {
    if (list) blocks.push(list);
    list = null;
  };

  for (const line of normalized.split('\n')) {
    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }

    const heading = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      flushParagraph();
      flushList();
      blocks.push({ type: 'heading', level: heading[1].length, runs: parseInline(heading[2]) });
      continue;
    }

    const orderedItem = line.match(/^\s{0,3}(\d+)[.)]\s+(.+)$/);
    const bulletItem = line.match(/^\s{0,3}([-*+])\s+(.+)$/);
    if (orderedItem || bulletItem) {
      flushParagraph();
      const ordered = Boolean(orderedItem);
      if (list && list.ordered !== ordered) flushList();
      if (!list) list = { type: 'list', ordered, items: [] };
      list.items.push({
        marker: orderedItem ? `${orderedItem[1]}.` : '•',
        runs: parseInline((orderedItem || bulletItem)![2]),
      });
      continue;
    }

    if (list && /^\s{2,}\S/.test(line)) {
      const lastItem = list.items[list.items.length - 1];
      if (lastItem) lastItem.runs.push({ text: `\n${line.trim()}` });
      continue;
    }

    flushList();
    paragraphLines.push(line.trim());
  }

  flushParagraph();
  flushList();

  if (options.audience && blocks.length === 1 && blocks[0].type === 'paragraph') {
    return asAudienceList(value.trim());
  }

  return blocks;
}
