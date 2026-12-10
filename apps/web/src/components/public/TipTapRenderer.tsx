import type { ReactNode } from 'react';
import type { TipTapDoc, TipTapNode } from '@naffs/shared';

function isSafeHref(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  return (
    trimmed.startsWith('/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('mailto:')
  );
}

function renderTextNode(node: TipTapNode, key: string): ReactNode {
  let content: ReactNode = node.text ?? '';
  for (const mark of node.marks ?? []) {
    if (mark.type === 'bold' || mark.type === 'strong') {
      content = <strong key={`${key}-b`}>{content}</strong>;
    } else if (mark.type === 'italic' || mark.type === 'em') {
      content = <em key={`${key}-i`}>{content}</em>;
    } else if (mark.type === 'code') {
      content = (
        <code key={`${key}-c`} className="rounded bg-[var(--surface-muted)] px-1.5 py-0.5 text-sm">
          {content}
        </code>
      );
    } else if (mark.type === 'link' && isSafeHref(mark.attrs?.href)) {
      content = (
        <a
          key={`${key}-a`}
          href={mark.attrs.href}
          className="font-semibold text-[var(--brand-navy)] underline"
          rel="noopener noreferrer"
        >
          {content}
        </a>
      );
    }
  }
  return <span key={key}>{content}</span>;
}

function renderNode(node: TipTapNode, key: string): ReactNode {
  const children = (node.content ?? []).map((child, idx) => renderNode(child, `${key}-${idx}`));

  switch (node.type) {
    case 'text':
      return renderTextNode(node, key);
    case 'paragraph':
      return (
        <p key={key} className="leading-7 text-[var(--text-secondary)]">
          {children}
        </p>
      );
    case 'heading': {
      const level = Number(node.attrs?.level ?? 3);
      if (level <= 2) {
        return (
          <h2 key={key} className="mt-6 text-2xl font-bold text-[var(--brand-navy)]">
            {children}
          </h2>
        );
      }
      return (
        <h3 key={key} className="mt-5 text-xl font-bold text-[var(--brand-navy)]">
          {children}
        </h3>
      );
    }
    case 'bulletList':
      return (
        <ul key={key} className="list-disc space-y-1.5 pl-6 text-[var(--text-secondary)]">
          {children}
        </ul>
      );
    case 'orderedList':
      return (
        <ol key={key} className="list-decimal space-y-1.5 pl-6 text-[var(--text-secondary)]">
          {children}
        </ol>
      );
    case 'listItem':
      return <li key={key}>{children}</li>;
    case 'blockquote':
      return (
        <blockquote
          key={key}
          className="border-l-4 border-[var(--brand-amber)] pl-4 italic text-[var(--text-secondary)]"
        >
          {children}
        </blockquote>
      );
    case 'hardBreak':
      return <br key={key} />;
    default:
      return <div key={key}>{children}</div>;
  }
}

/**
 * Pure SSR renderer for TipTap ProseMirror JSON (zero dangerouslySetInnerHTML).
 */
export function TipTapRenderer({ doc }: { doc: TipTapDoc }) {
  return (
    <div className="space-y-4">
      {(doc.content ?? []).map((node, idx) => renderNode(node, `tt-${idx}`))}
    </div>
  );
}
