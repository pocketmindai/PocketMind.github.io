import React, {useState} from 'react';
import {Check, Copy} from 'lucide-react';
import {parseMarkdown, type InlineNode} from '../utils/markdown';

interface MarkdownRendererProps {
  content: string;
  fontSizeClass?: string;
}

const InlineTokens: React.FC<{nodes: InlineNode[]}> = ({nodes}) => {
  return (
    <>
      {nodes.map((node, index) => {
        switch (node.type) {
          case 'text':
            return <React.Fragment key={index}>{node.text}</React.Fragment>;
          case 'bold':
            return (
              <strong key={index} className="font-semibold text-slate-900 dark:text-white">
                <InlineTokens nodes={node.children} />
              </strong>
            );
          case 'italic':
            return (
              <em key={index} className="italic">
                <InlineTokens nodes={node.children} />
              </em>
            );
          case 'code':
            return (
              <code
                key={index}
                className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[0.86em] text-slate-900 dark:bg-slate-800 dark:text-teal-300"
              >
                {node.text}
              </code>
            );
          case 'link':
            return (
              <a
                key={index}
                href={node.href}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-teal-700 underline underline-offset-2 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300"
              >
                {node.text}
              </a>
            );
          default:
            return null;
        }
      })}
    </>
  );
};

const CodeBlock: React.FC<{language: string; code: string}> = ({language, code}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-950 text-slate-100 dark:border-slate-700/80">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-3.5 py-2">
        <span className="font-mono text-xs text-slate-400">{language || 'code'}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label={`Copy ${language || 'code'} snippet`}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-teal-400" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-[13px] leading-relaxed text-slate-100">
        <code>{code}</code>
      </pre>
    </div>
  );
};

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  fontSizeClass = 'text-[15px]',
}) => {
  const blocks = parseMarkdown(content);

  return (
    <div className={`space-y-3 leading-relaxed ${fontSizeClass}`}>
      {blocks.map((block, idx) => {
        switch (block.type) {
          case 'heading': {
            const sizes: Record<1 | 2 | 3 | 4, string> = {
              1: 'font-display text-xl font-bold text-slate-900 dark:text-white mt-2',
              2: 'font-display text-lg font-semibold text-slate-900 dark:text-white mt-2',
              3: 'font-display text-base font-semibold text-slate-900 dark:text-white mt-1.5',
              4: 'font-display text-sm font-semibold text-slate-900 dark:text-white mt-1',
            };
            const Tag = `h${block.level}` as 'h1' | 'h2' | 'h3' | 'h4';
            return (
              <Tag key={idx} className={sizes[block.level]}>
                <InlineTokens nodes={block.children} />
              </Tag>
            );
          }
          case 'paragraph':
            return (
              <p key={idx} className="whitespace-pre-wrap text-slate-800 dark:text-slate-200">
                <InlineTokens nodes={block.children} />
              </p>
            );
          case 'code':
            return <CodeBlock key={idx} language={block.language} code={block.code} />;
          case 'blockquote':
            return (
              <blockquote
                key={idx}
                className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-700 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300"
              >
                {block.lines.map((lineNodes, lineIdx) => (
                  <p key={lineIdx}>
                    <InlineTokens nodes={lineNodes} />
                  </p>
                ))}
              </blockquote>
            );
          case 'list':
            if (block.ordered) {
              return (
                <ol
                  key={idx}
                  className="list-decimal space-y-1.5 pl-5 text-slate-800 dark:text-slate-200"
                >
                  {block.items.map((itemNodes, itemIdx) => (
                    <li key={itemIdx}>
                      <InlineTokens nodes={itemNodes} />
                    </li>
                  ))}
                </ol>
              );
            }
            return (
              <ul
                key={idx}
                className="list-disc space-y-1.5 pl-5 text-slate-800 dark:text-slate-200"
              >
                {block.items.map((itemNodes, itemIdx) => (
                  <li key={itemIdx}>
                    <InlineTokens nodes={itemNodes} />
                  </li>
                ))}
              </ul>
            );
          case 'hr':
            return (
              <hr key={idx} className="my-4 border-slate-200 dark:border-slate-800" />
            );
          default:
            return null;
        }
      })}
    </div>
  );
};
