import { useState, type ReactNode } from 'react';
import { Check, Copy, PanelRightOpen } from 'lucide-react';
import {
  extractPrimaryArtifact,
  extractThinkSections,
  type ExtractedArtifact,
} from '../shared/modelThemes';
import { ThinkBlock } from './studio/ThinkBlock';

function renderInlineFormatting(text: string): ReactNode[] {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={idx}
          className="rounded-md bg-slate-900/7 dark:bg-white/10 px-1.5 py-0.5 font-mono text-[0.85em] text-slate-900 dark:text-slate-100"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-950 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard denied
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-950 text-slate-100">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-xs text-slate-400">
        <span className="font-mono">{language || 'code'}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label="Copier le bloc de code"
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
          ) : (
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{copied ? 'Copié' : 'Copier'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isMarkdownTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  return /^\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?$/.test(trimmed);
}

interface MarkdownContentProps {
  content: string;
  proseStyle?: 'editorial' | 'sans';
  accentHex?: string;
  panelLabel?: string;
  onOpenArtifact?: (artifact: ExtractedArtifact) => void;
}

export function MarkdownContent({
  content,
  proseStyle = 'sans',
  accentHex = '#2563EB',
  panelLabel,
  onOpenArtifact,
}: MarkdownContentProps) {
  const { thinking, answer, isThinkingOpen } = extractThinkSections(content);
  const artifact = onOpenArtifact ? extractPrimaryArtifact(answer) : null;

  const blocks: Array<{ type: 'code'; language: string; code: string } | { type: 'text'; text: string }> = [];
  const fenceRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = fenceRegex.exec(answer)) !== null) {
    if (match.index > lastIndex) {
      blocks.push({ type: 'text', text: answer.slice(lastIndex, match.index) });
    }
    blocks.push({ type: 'code', language: match[1] || '', code: match[2].replace(/\n$/, '') });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < answer.length) {
    blocks.push({ type: 'text', text: answer.slice(lastIndex) });
  }

  const renderTextLines = (rawText: string, blockKey: number) => {
    const lines = rawText.split('\n');
    const nodes: ReactNode[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      if (
        trimmed.startsWith('|') &&
        i + 1 < lines.length &&
        isMarkdownTableSeparator(lines[i + 1])
      ) {
        const headers = parseTableRow(trimmed);
        const bodyRows: string[][] = [];
        let j = i + 2;
        while (j < lines.length && lines[j].trim().startsWith('|')) {
          bodyRows.push(parseTableRow(lines[j]));
          j++;
        }
        nodes.push(
          <div key={`${blockKey}_tbl_${i}`} className="my-3 overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/10">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-100/80 dark:bg-white/5">
                <tr>
                  {headers.map((h, hIdx) => (
                    <th key={hIdx} className="px-3.5 py-2.5 font-semibold text-slate-950 dark:text-white">
                      {renderInlineFormatting(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/8">
                {bodyRows.map((row, rIdx) => (
                  <tr key={rIdx}>
                    {headers.map((_, cIdx) => (
                      <td key={cIdx} className="px-3.5 py-2 text-slate-700 dark:text-slate-200">
                        {renderInlineFormatting(row[cIdx] || '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        );
        i = j - 1;
        continue;
      }

      if (!trimmed) {
        nodes.push(<div key={i} className="h-1" />);
        continue;
      }

      if (trimmed.startsWith('### ')) {
        nodes.push(
          <h4 key={i} className="font-display pt-1 text-base font-bold text-slate-950 dark:text-white">
            {renderInlineFormatting(trimmed.slice(4))}
          </h4>,
        );
        continue;
      }
      if (trimmed.startsWith('## ')) {
        nodes.push(
          <h3 key={i} className="font-display pt-1.5 text-lg font-bold text-slate-950 dark:text-white">
            {renderInlineFormatting(trimmed.slice(3))}
          </h3>,
        );
        continue;
      }
      if (trimmed.startsWith('# ')) {
        nodes.push(
          <h2 key={i} className="font-display pt-2 text-xl font-bold text-slate-950 dark:text-white">
            {renderInlineFormatting(trimmed.slice(2))}
          </h2>,
        );
        continue;
      }
      if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
        nodes.push(
          <div key={i} className="flex items-start gap-2.5 pl-1">
            <span
              className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: accentHex }}
              aria-hidden="true"
            />
            <p className="flex-1">{renderInlineFormatting(trimmed.slice(2))}</p>
          </div>,
        );
        continue;
      }
      if (/^\d+\.\s/.test(trimmed)) {
        const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
        if (numMatch) {
          nodes.push(
            <div key={i} className="flex items-start gap-2.5 pl-1">
              <span
                className="font-mono text-xs font-semibold pt-1 tabular-nums"
                style={{ color: accentHex }}
              >
                {numMatch[1]}
              </span>
              <p className="flex-1">{renderInlineFormatting(numMatch[2])}</p>
            </div>,
          );
          continue;
        }
      }

      nodes.push(<p key={i}>{renderInlineFormatting(line)}</p>);
    }

    return nodes;
  };

  return (
    <div className="space-y-2.5 text-[15px] leading-relaxed text-slate-800 dark:text-slate-100 break-words">
      {thinking && (
        <ThinkBlock
          thinking={thinking}
          isStreamingOpen={isThinkingOpen || !answer.trim()}
          accentHex={accentHex}
        />
      )}

      {blocks.map((block, bIdx) => {
        if (block.type === 'code') {
          return <CodeBlock key={bIdx} language={block.language} code={block.code} />;
        }

        return (
          <div
            key={bIdx}
            className={`space-y-1.5 ${proseStyle === 'editorial' ? 'font-editorial text-[15.5px]' : ''}`}
          >
            {renderTextLines(block.text, bIdx)}
          </div>
        );
      })}

      {artifact && onOpenArtifact && (
        <div className="pt-2">
          <button
            type="button"
            onClick={() => onOpenArtifact(artifact)}
            className="glass-subtle inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-white/80 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <PanelRightOpen className="h-3.5 w-3.5" style={{ color: accentHex }} aria-hidden="true" />
            <span>
              Ouvrir {artifact.title} dans {panelLabel || 'le panneau'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
