'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import type { connect } from '../lib/supabase';
import { Relationship, type CoupleOnboardingData } from './couple-onboarding';
import { GlassButton, GlassCard, GlassSkeleton } from './design/components';
import { readHomeFinance } from './home-data';
import { GoalCard } from './goal-card';
import { moneyFromCents } from './lavender-money';
import { LavenderIcon } from './lavender-ui';
import { activeGoals, type SharedGoal } from './goal-data';
import styles from './couple.module.css';

type Summary = { cravings: number | null; wishes: number | null; plans: number | null; balance: number | null };
type Props = {
  state: 'waiting' | 'paired' | 'retained' | 'separated' | null;
  data: CoupleOnboardingData | null;
  goals: SharedGoal[];
  pending: number;
  spaceId: string | null;
  onNavigate: (destination: string) => void;
  onGoal?: (id: string) => void;
};

export function CoupleHub({ client, userId, today, revision, ...props }: Props & {
  client: NonNullable<ReturnType<typeof connect>>; userId: string; today: string; revision: number;
}) {
  const { spaceId, state } = props;
  const [summary, setSummary] = useState<Summary | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!spaceId || (state !== 'paired' && state !== 'retained')) return;
    let active = true;
    let generation = 0;
    const count = (table: string) => client.from(table).select('id', { head: true, count: 'exact' })
      .eq('space_id', spaceId).then(result => result.error ? null : result.count);
    async function refresh() {
      const request = ++generation;
      const [cravings, wishes, plans, balance] = await Promise.all([
        count('cravings'), count('wish_items'), count('shopping_plans'),
        readHomeFinance(client, userId, spaceId, today, 'shared').then(result => result.income - result.expenses),
      ].map(query => Promise.resolve(query).catch(() => null)));
      if (active && generation === request) setSummary({ cravings, wishes, plans, balance });
    }
    void refresh();
    window.addEventListener('focus', refresh);
    return () => { active = false; window.removeEventListener('focus', refresh); };
  }, [client, userId, spaceId, state, today, revision, attempt]);
  return <CoupleView {...props} summary={state === 'paired' || state === 'retained' ? summary : null}
    onRetry={() => { setSummary(null); setAttempt(value => value + 1); }} />;
}

export function CoupleView({ state, data, goals, pending, spaceId, onNavigate, onGoal, summary, onRetry }: Props & {
  summary: Summary | null; onRetry?: () => void;
}) {
  const hasHome = state === 'paired' || state === 'retained' || state === 'separated';
  const shared = state === 'paired' || state === 'retained';
  const active = activeGoals(goals, spaceId);
  const count = (value: number | null | undefined, label: string) => value == null ? '' : value + ' ' + label;
  const links = [
    ['goal', 'Metas', 'goals', count(active.length, 'en seguimiento')],
    ['cart', 'Antojos', 'lists', count(summary?.cravings, 'guardados')],
    ['list', 'Wishlist', 'wishes', count(summary?.wishes, 'artículos')],
    ['wallet', 'Compras', 'shopping', count(summary?.plans, 'planes')],
    ['cart', 'Comidas', 'kitchen', 'Menú y recetas'],
  ] as const;
  const rows = [
    ['tasks', 'Tareas', 'coupleTasks', shared ? count(pending, 'pendientes') : ''],
    ['finance', 'Finanzas', 'coupleMovements', shared && summary?.balance != null ? moneyFromCents(summary.balance) : ''],
    ['chat', 'Chat', 'chat', ''],
  ] as const;
  return <div className={styles.hub}>
    <h1>Pareja</h1>
    {state && <Relationship data={data} paired={state === 'paired'} onOpen={() => onNavigate('story')} />}
    {!shared && <p role="status">{state === 'separated' ? 'Hay una decisión pendiente sobre la casa y sus recuerdos.'
      : state === 'waiting' ? 'Invita a tu pareja para compartir este espacio.' : 'Crea tu espacio o únete con un código.'}</p>}
    {active[0] && <GoalCard goal={active[0]} onOpen={() => onGoal ? onGoal(active[0].id) : onNavigate('goals')} />}
    {shared && !summary && <GlassSkeleton label="Cargando resúmenes" rows={[[16, 46, 46]]} />}
    {shared && summary && Object.values(summary).includes(null) && <GlassButton variant="secondary" onClick={onRetry}>
      Reintentar carga de resúmenes
    </GlassButton>}
    <div className={styles.links}>
      {links.map(([icon, title, target, detail]) => <button type="button" key={target} onClick={() => onNavigate(target)}>
        <LavenderIcon name={icon} /><span><strong>{title}</strong>{detail && <small>{detail}</small>}</span>
        <LavenderIcon name="chevron" size={15} />
      </button>)}
    </div>
    <h2>Compartido</h2>
    <GlassCard className={styles.rows}>
      {rows.map(([icon, title, target, detail]) => <button type="button" key={target} onClick={() => onNavigate(target)}>
        <LavenderIcon name={icon} /><strong>{title}</strong>
        {detail && <small>{detail}</small>}<LavenderIcon name="chevron" size={15} />
      </button>)}
    </GlassCard>
    <button className={styles.cabin} type="button" onClick={() => onNavigate('home')}>
      <strong>Nuestra casa</strong>
      <Image src="/cabin-pixel.png" width={480} height={328} alt="" unoptimized />
      <span>{hasHome ? 'Entrar' : 'Ver casa'} <LavenderIcon name="chevron" size={16} /></span>
    </button>
  </div>;
}
