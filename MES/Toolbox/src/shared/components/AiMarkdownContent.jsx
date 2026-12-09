import React from 'react';

const INLINE_TOKEN_RE = /(`[^`\n]+`|\*\*[^*\n]+?\*\*|\*[^*\n]+?\*)/g;

/** Render inline markdown (`code`, **bold**, *italic*) as safe React nodes without dangerouslySetInnerHTML. */
function renderInline(text, keyPrefix) {
  if (!text) return null;
  const parts = String(text).split(INLINE_TOKEN_RE);
  return parts.map((part, idx) => {
    const k = `${keyPrefix}_${idx}`;
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={k}
          className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 font-mono text-[11px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={k} className="font-semibold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={k}>{part.slice(1, -1)}</em>;
    }
    return <React.Fragment key={k}>{part}</React.Fragment>;
  });
}

function splitTableCells(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

function isTableSeparator(line) {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  return /^\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{0,}:?\s*\|?$/.test(trimmed);
}

/** Parse markdown text into structured block descriptors (code, table, heading, hr, ul, ol, paragraph). */
function parseBlocks(raw) {
  const lines = String(raw || '').replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed === '') {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: 'code', content: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Heading (#, ##, ###)
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({ type: 'heading', level: headingMatch[1].length, text: headingMatch[2] });
      i += 1;
      continue;
    }

    // Markdown table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = splitTableCells(line);
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(splitTableCells(lines[i]));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*•]\s+/, '').trim());
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, '').trim());
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Paragraph (stop before next structural block)
    const paraLines = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (
        curTrim === '' ||
        curTrim.startsWith('```') ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(curTrim) ||
        /^#{1,3}\s+/.test(curTrim) ||
        /^[-*•]\s+/.test(curTrim) ||
        /^\d+\.\s+/.test(curTrim) ||
        (curTrim.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(cur);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', lines: paraLines });
    } else {
      i += 1;
    }
  }

  return blocks;
}

export default function AiMarkdownContent({ text }) {
  const blocks = parseBlocks(text);

  return (
    <div className="space-y-1.5 text-xs sm:text-sm leading-relaxed break-words">
      {blocks.map((block, bIdx) => {
        const bk = `b_${bIdx}`;

        if (block.type === 'code') {
          return (
            <pre
              key={bk}
              className="p-2.5 rounded-xl bg-slate-900 text-slate-100 text-[11px] font-mono overflow-x-auto my-1"
            >
              <code>{block.content}</code>
            </pre>
          );
        }

        if (block.type === 'hr') {
          return <hr key={bk} className="my-2 border-slate-200 dark:border-slate-700" />;
        }

        if (block.type === 'heading') {
          const sizeCls =
            block.level === 1
              ? 'text-sm sm:text-base'
              : block.level === 2
              ? 'text-xs sm:text-sm'
              : 'text-xs';
          return (
            <div key={bk} className={`font-bold text-slate-900 dark:text-white pt-1 ${sizeCls}`}>
              {renderInline(block.text, bk)}
            </div>
          );
        }

        if (block.type === 'table') {
          return (
            <div key={bk} className="overflow-x-auto my-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
              <table className="w-full text-[11px] sm:text-xs border-collapse text-left">
                <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                  <tr>
                    {block.headers.map((hdr, hIdx) => (
                      <th
                        key={`${bk}_h_${hIdx}`}
                        className="px-2.5 py-1.5 font-semibold border-b border-slate-200 dark:border-slate-700 whitespace-nowrap"
                      >
                        {renderInline(hdr, `${bk}_h_${hIdx}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {block.rows.map((row, rIdx) => (
                    <tr key={`${bk}_r_${rIdx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      {block.headers.map((_, cIdx) => (
                        <td key={`${bk}_r_${rIdx}_c_${cIdx}`} className="px-2.5 py-1.5 align-top">
                          {renderInline(row[cIdx] ?? '', `${bk}_r_${rIdx}_c_${cIdx}`)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        if (block.type === 'ul') {
          return (
            <ul key={bk} className="list-disc pl-4 space-y-0.5 my-1">
              {block.items.map((item, idx) => (
                <li key={`${bk}_li_${idx}`}>{renderInline(item, `${bk}_li_${idx}`)}</li>
              ))}
            </ul>
          );
        }

        if (block.type === 'ol') {
          return (
            <ol key={bk} className="list-decimal pl-4 space-y-0.5 my-1">
              {block.items.map((item, idx) => (
                <li key={`${bk}_oi_${idx}`}>{renderInline(item, `${bk}_oi_${idx}`)}</li>
              ))}
            </ol>
          );
        }

        return (
          <p key={bk} className="leading-relaxed">
            {block.lines.map((ln, lIdx) => (
              <React.Fragment key={`${bk}_l_${lIdx}`}>
                {lIdx > 0 && <br />}
                {renderInline(ln, `${bk}_l_${lIdx}`)}
              </React.Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
