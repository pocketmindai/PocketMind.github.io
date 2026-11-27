export type InlineNode =
  | {type: 'text'; text: string}
  | {type: 'bold'; children: InlineNode[]}
  | {type: 'italic'; children: InlineNode[]}
  | {type: 'code'; text: string}
  | {type: 'link'; text: string; href: string};

export type BlockNode =
  | {type: 'heading'; level: 1 | 2 | 3 | 4; children: InlineNode[]}
  | {type: 'paragraph'; children: InlineNode[]}
  | {type: 'code'; language: string; code: string}
  | {type: 'blockquote'; lines: InlineNode[][]}
  | {type: 'list'; ordered: boolean; items: InlineNode[][]}
  | {type: 'hr'};

/**
 * Sanitizes URLs so markdown links never execute javascript: or data: scripts.
 */
export function sanitizeHref(raw: string): string {
  const trimmed = raw.trim();
  if (/^(https?:\/\/|mailto:|#)/i.test(trimmed)) {
    return trimmed;
  }
  return '#';
}

/**
 * Parses inline markdown syntax (**bold**, *italic*, `code`, [label](url)).
 */
export function parseInlineMarkdown(input: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let i = 0;

  while (i < input.length) {
    // Inline code `...`
    if (input[i] === '`') {
      const end = input.indexOf('`', i + 1);
      if (end !== -1) {
        nodes.push({type: 'code', text: input.slice(i + 1, end)});
        i = end + 1;
        continue;
      }
    }

    // Link [text](url)
    if (input[i] === '[') {
      const closeBracket = input.indexOf(']', i + 1);
      if (closeBracket !== -1 && input[closeBracket + 1] === '(') {
        const closeParen = input.indexOf(')', closeBracket + 2);
        if (closeParen !== -1) {
          const text = input.slice(i + 1, closeBracket);
          const href = sanitizeHref(input.slice(closeBracket + 2, closeParen));
          nodes.push({type: 'link', text, href});
          i = closeParen + 1;
          continue;
        }
      }
    }

    // Bold **...**
    if (input.startsWith('**', i)) {
      const end = input.indexOf('**', i + 2);
      if (end !== -1 && end > i + 2) {
        nodes.push({
          type: 'bold',
          children: parseInlineMarkdown(input.slice(i + 2, end)),
        });
        i = end + 2;
        continue;
      }
    }

    // Italic *...* (avoid matching ** or space after *)
    if (input[i] === '*' && input[i + 1] !== '*' && input[i + 1] !== ' ') {
      const end = input.indexOf('*', i + 1);
      if (end !== -1 && end > i + 1 && input[end - 1] !== ' ') {
        nodes.push({
          type: 'italic',
          children: parseInlineMarkdown(input.slice(i + 1, end)),
        });
        i = end + 1;
        continue;
      }
    }

    // Plain text accumulation until next special token
    let next = i + 1;
    while (
      next < input.length &&
      input[next] !== '`' &&
      input[next] !== '[' &&
      input[next] !== '*'
    ) {
      next++;
    }
    const chunk = input.slice(i, next);
    const prev = nodes[nodes.length - 1];
    if (prev && prev.type === 'text') {
      prev.text += chunk;
    } else {
      nodes.push({type: 'text', text: chunk});
    }
    i = next;
  }

  return nodes;
}

/**
 * Parses block-level Markdown into an XSS-safe AST for React rendering.
 */
export function parseMarkdown(markdown: string): BlockNode[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: BlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Skip blank lines
    if (line.trim() === '') {
      i++;
      continue;
    }

    // Fenced code block ```lang
    const fenceMatch = line.match(/^```([\w.+-]*)\s*$/);
    if (fenceMatch) {
      const language = fenceMatch[1] || 'text';
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // consume closing ```
      blocks.push({
        type: 'code',
        language,
        code: codeLines.join('\n'),
      });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line.trim())) {
      blocks.push({type: 'hr'});
      i++;
      continue;
    }

    // Headings #..####
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      blocks.push({
        type: 'heading',
        level,
        children: parseInlineMarkdown(headingMatch[2].trim()),
      });
      i++;
      continue;
    }

    // Blockquote > ...
    if (/^>\s?/.test(line)) {
      const quoteLines: InlineNode[][] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        quoteLines.push(parseInlineMarkdown(lines[i].replace(/^>\s?/, '')));
        i++;
      }
      blocks.push({type: 'blockquote', lines: quoteLines});
      continue;
    }

    // Unordered or ordered list
    const isUnordered = /^\s*[-*+]\s+/.test(line);
    const isOrdered = /^\s*\d+\.\s+/.test(line);
    if (isUnordered || isOrdered) {
      const ordered = isOrdered;
      const items: InlineNode[][] = [];
      const itemRegex = ordered ? /^\s*\d+\.\s+(.*)$/ : /^\s*[-*+]\s+(.*)$/;
      while (i < lines.length) {
        const match = lines[i].match(itemRegex);
        if (!match) break;
        items.push(parseInlineMarkdown(match[1]));
        i++;
      }
      blocks.push({type: 'list', ordered, items});
      continue;
    }

    // Paragraph (consecutive non-block lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^```/.test(lines[i]) &&
      !/^#{1,4}\s+/.test(lines[i]) &&
      !/^>\s?/.test(lines[i]) &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !/^(-{3,}|\*{3,}|_{3,})\s*$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push({
      type: 'paragraph',
      children: parseInlineMarkdown(paraLines.join('\n')),
    });
  }

  return blocks;
}
