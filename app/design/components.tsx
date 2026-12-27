'use client';

import { SegmentedControl, Skeleton } from '@mantine/core';
import { useInViewport, useReducedMotion } from '@mantine/hooks';
import type { ComponentProps, ReactNode } from 'react';
import styles from './components.module.css';
import { moneyFromCents } from '../lavender-money';

export function GlassCard({ className = '', ...props }: ComponentProps<'div'>) {
  return <div {...props} className={`${styles.card} ${className}`} />;
}

export function GlassSkeleton({ label, rows }: { label: string; rows: number[][] }) {
  const { ref, inViewport } = useInViewport<HTMLDivElement>();
  const reduced = useReducedMotion();
  return <GlassCard className={styles.skeleton} role="status" aria-busy="true">
    <span className="visually-hidden">{label}</span>
    <div ref={ref} aria-hidden="true">
      {rows.map(([height, ...widths], index) => <div key={index}>
        {widths.map((width, column) => <Skeleton key={column} height={height} width={width + '%'}
          radius="md" animate={inViewport && !reduced} />)}
      </div>)}
    </div>
  </GlassCard>;
}

export function GlassButton({ variant = 'primary', className = '', type = 'button', ...props }:
  ComponentProps<'button'> & { variant?: 'primary' | 'secondary' | 'icon' | 'danger' }) {
  return <button {...props} type={type} data-variant={variant} className={`${styles.button} ${className}`} />;
}

export function GlassSelector<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: { value: T; label: string; disabled?: boolean }[];
  onChange: (value: T) => void;
}) {
  return <SegmentedControl aria-label={label} data={options} value={value}
    onChange={(next) => {
      const selected = options.find(option => option.value === next);
      if (selected && !selected.disabled) onChange(selected.value);
    }}
    fullWidth classNames={{ root: styles.selector, label: styles.label, indicator: styles.indicator }} />;
}

export function GlassProgress({ value, max = 100, label, tone = 'accent' }: {
  value: number; max?: number; label: string; tone?: 'accent' | 'success' | 'warning' | 'danger';
}) {
  const limit = max > 0 && Number.isFinite(max) ? max : 100;
  const current = Number.isFinite(value) ? Math.max(0, Math.min(value, limit)) : 0;
  return <progress className={styles.progress} aria-label={label} value={current} max={limit} data-color={tone} />;
}

export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return <GlassCard className={styles.empty}><p>{children}</p>{action}</GlassCard>;
}

export function GlassRow({ label, detail, icon, value }: {
  label: ReactNode; detail?: ReactNode; icon?: ReactNode; value: ReactNode;
}) {
  return <div className={styles.row}>
    {icon && <span aria-hidden="true">{icon}</span>}
    <div><strong>{label}</strong>{detail && <small>{detail}</small>}</div>
    {value}
  </div>;
}

export function GlassAmount({ cents, signed = false }: { cents: number; signed?: boolean }) {
  const sign = signed && cents > 0 ? '+' : '';
  return <strong className={styles.amount} data-sign={signed ? Math.sign(cents) : 0}>
    {sign}{moneyFromCents(cents)}
  </strong>;
}
