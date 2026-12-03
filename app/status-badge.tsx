import type { ReactNode } from 'react';

export type StatusTone = 'pending' | 'progress' | 'done' | 'paused' | 'urgent' | 'neutral';

export default function StatusBadge({ tone, children, className }: {
  tone: StatusTone;
  children: ReactNode;
  className?: string;
}) {
  return <span className={`status-badge${className ? ` ${className}` : ''}`} data-tone={tone}>{children}</span>;
}
