'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { connect } from '../lib/supabase';
import { readPages } from '../lib/supabase-pages';
import { LoadingState, LoadError } from './load-state';
import { LavenderIcon } from './lavender-ui';
import { moneyFromCents } from './lavender-money';
import { ShoppingHomeSummary } from './shopping';

type Client = NonNullable<ReturnType<typeof connect>>;
type Movement = { id: string; description: string; amount: string | number; entry_kind: 'income' | 'expense'; occurred_on: string; category: string };
type Earning = { reported_amount: string | number; tips: string | number; bonuses: string | number; tips_included: boolean; bonuses_included: boolean };
type WorkExpense = { amount: string | number; category_id: string };
type WorkCategory = { id: string; kind: 'operational' | 'personal' };
export type HomeSummary = { income: number; expenses: number; workNet: number; recent: Movement[] };
export type HomeTask = { id: string; title: string; shared: boolean };

function cents(value: string | number): number { return Math.round(Number(value) * 100); }
function limaDay(): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}
function weekRange(day: string) {
  const start = new Date(`${day}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 7);
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
}
function nextMonth(month: string, delta: number) {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + delta);
  return date.toISOString().slice(0, 7);
}
function monthLabel(month: string) {
  if (!month) return 'Mes actual';
  const label = new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function LavenderHomeView({ month, summary, tasks, taskCount, loading = false, error = false, onMonth, onNavigate, onTask, busy = false, onRetry, shoppingCard }: {
  month: string; summary: HomeSummary | null; tasks: HomeTask[]; taskCount: number; loading?: boolean; error?: boolean;
  onMonth: (month: string) => void; onNavigate: (destination: string) => void;
  onTask: (id: string) => void; busy?: boolean; onRetry?: () => void; shoppingCard?: React.ReactNode;
}) {
  return <div className="lav-home">
    <div className="lav-month" aria-label="Mes del resumen">
      <button type="button" aria-label="Mes anterior" onClick={() => onMonth(nextMonth(month, -1))} disabled={!month}><LavenderIcon name="back" /></button>
      <strong>{monthLabel(month)}</strong>
      <button type="button" aria-label="Mes siguiente" onClick={() => onMonth(nextMonth(month, 1))} disabled={!month}><LavenderIcon name="chevron" /></button>
    </div>
    <section className="lav-balance" aria-label="Balance personal del mes">
      <h1>Balance del mes</h1>
      <strong className="lav-balance-amount">{loading ? <span className="lav-skeleton balance-loading" aria-label="Cargando balance" /> : error ? 'No disponible' : moneyFromCents((summary?.income ?? 0) - (summary?.expenses ?? 0))}</strong>
      <div className="lav-balance-breakdown"><p><span>Ingresos</span><strong>{loading || error ? '—' : moneyFromCents(summary?.income ?? 0)}</strong></p>
        <p><span>Gastos</span><strong>{loading || error ? '—' : moneyFromCents(summary?.expenses ?? 0)}</strong></p></div>
      <small>Movimientos personales registrados en {monthLabel(month).toLowerCase()}.</small>
    </section>
    <button type="button" className="lav-courier-card" onClick={() => onNavigate('courier')}>
      <LavenderIcon name="scooter" size={38} /><span><strong>Reparto</strong><small>{loading ? 'Cargando tu semana…' : error ? 'Ganancia semanal no disponible' : `${moneyFromCents(summary?.workNet ?? 0)} neto esta semana`}</small></span><LavenderIcon name="chevron" />
    </button>
    {shoppingCard}
    <section className="lav-recent"><div className="lav-heading"><h2>Últimos movimientos</h2><button type="button" onClick={() => onNavigate('movements')}>Ver todos <LavenderIcon name="chevron" size={16} /></button></div>
      {error && <LoadError onRetry={() => onRetry?.()} />}
      {loading ? <LoadingState label="Cargando movimientos…" /> : summary?.recent.length ? <div className="lav-movement-list">{summary.recent.map((item) =>
        <button type="button" key={item.id} onClick={() => onNavigate('movements')}><span className="lav-movement-dot" aria-hidden="true">{item.entry_kind === 'income' ? '+' : '−'}</span><span>{item.description}</span><strong>{item.entry_kind === 'income' ? '+' : '−'}{moneyFromCents(cents(item.amount))}</strong></button>)}</div>
        : !error && <p className="lav-empty">Aún no tienes movimientos personales en este mes.</p>}
    </section>
    <section className="lav-tasks"><div className="lav-heading"><h2>Tareas de hoy <span>{taskCount} pendientes</span></h2><button type="button" onClick={() => onNavigate('tasks')}>Ver todas <LavenderIcon name="chevron" size={16} /></button></div>
      {tasks.length ? <ul>{tasks.slice(0, 2).map((task) => <li key={task.id}><button type="button" className="lav-task-check" aria-label={`Marcar ${task.title} como hecha`} disabled={busy} onClick={() => onTask(task.id)} /><span>{task.title}</span><small>{task.shared ? 'Pareja' : 'Personal'}</small></li>)}</ul>
        : <p>Ya no tienes tareas pendientes para hoy.</p>}
    </section>
  </div>;
}

export default function LavenderHome({ client, userId, tasks, taskCount, onNavigate, onTask, busy }: {
  client: Client; userId: string; tasks: HomeTask[]; taskCount: number;
  onNavigate: (destination: string) => void; onTask: (id: string) => void; busy: boolean;
}) {
  const [month, setMonth] = useState('');
  const [summary, setSummary] = useState<HomeSummary | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [summaryMonth, setSummaryMonth] = useState('');
  const generation = useRef(0);
  useEffect(() => { const timer = window.setTimeout(() => setMonth(limaDay().slice(0, 7)), 0); return () => window.clearTimeout(timer); }, []);
  const refresh = useCallback(async (foreground = false) => {
    if (!month) return;
    const request = ++generation.current;
    if (foreground) setLoading(true);
    try {
    const next = nextMonth(month, 1);
    const week = weekRange(limaDay());
    const from = `${week.start}T00:00:00-05:00`;
    const until = `${week.end}T00:00:00-05:00`;
    const [personal, earnings, workExpenses, fuel, categories] = await Promise.all([
      readPages<Movement>((offset, end) => client.from('expenses').select('id,description,amount,entry_kind,occurred_on,category', { count: 'exact' }).eq('owner_id', userId).is('space_id', null).gte('occurred_on', `${month}-01`).lt('occurred_on', `${next}-01`).order('occurred_on', { ascending: false }).order('created_at', { ascending: false }).order('id').range(offset, end)).then(data => ({ data, error: null })),
      readPages<Earning>((offset, end) => client.from('courier_earnings').select('reported_amount,tips,bonuses,tips_included,bonuses_included', { count: 'exact' }).eq('user_id', userId).gte('earned_on', week.start).lt('earned_on', week.end).order('id').range(offset, end)).then(data => ({ data, error: null })),
      readPages<WorkExpense>((offset, end) => client.from('courier_expenses').select('amount,category_id', { count: 'exact' }).eq('user_id', userId).gte('occurred_at', from).lt('occurred_at', until).order('id').range(offset, end)).then(data => ({ data, error: null })),
      readPages<{amount:string|number}>((offset, end) => client.from('courier_fuel').select('amount', { count: 'exact' }).eq('user_id', userId).gte('occurred_at', from).lt('occurred_at', until).order('id').range(offset, end)).then(data => ({ data, error: null })),
      readPages<WorkCategory>((offset, end) => client.from('courier_categories').select('id,kind', { count: 'exact' }).eq('user_id', userId).order('id').range(offset, end)).then(data => ({ data, error: null })),
    ]);
    if (request !== generation.current) return;
    if (personal.error || earnings.error || workExpenses.error || fuel.error || categories.error) { setError(true); setLoading(false); return; }
    const movementRows = (personal.data ?? []) as Movement[];
    const earningRows = (earnings.data ?? []) as Earning[];
    const expenseRows = (workExpenses.data ?? []) as WorkExpense[];
    const categoryRows = (categories.data ?? []) as WorkCategory[];
    const income = movementRows.filter((item) => item.entry_kind === 'income').reduce((sum, item) => sum + cents(item.amount), 0);
    const expenses = movementRows.filter((item) => item.entry_kind === 'expense').reduce((sum, item) => sum + cents(item.amount), 0);
    const gross = earningRows.reduce((sum, item) => sum + cents(item.reported_amount) + (item.tips_included ? 0 : cents(item.tips)) + (item.bonuses_included ? 0 : cents(item.bonuses)), 0);
    const operational = expenseRows.filter((item) => categoryRows.some((category) => category.id === item.category_id && category.kind === 'operational')).reduce((sum, item) => sum + cents(item.amount), 0);
    const fuelTotal = (fuel.data ?? []).reduce((sum, item) => sum + cents(item.amount), 0);
    setSummary({ income, expenses, workNet: gross - operational - fuelTotal, recent: movementRows.slice(0, 2) });
    setSummaryMonth(month); setError(false);
    } catch { if (request === generation.current) setError(true); }
    finally { if (request === generation.current) setLoading(false); }
  }, [client, month, userId]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh(true); }, 0);
    const onFocus = () => { void refresh(); };
    window.addEventListener('focus', onFocus);
    const invalidate = () => { generation.current++; };
    return () => { invalidate(); window.clearTimeout(timer); window.removeEventListener('focus', onFocus); };
  }, [refresh]);
  return <LavenderHomeView month={month} summary={summary} tasks={tasks} taskCount={taskCount} loading={loading || (!error && summaryMonth !== month)} error={error} onRetry={() => { void refresh(true); }} onMonth={setMonth} onNavigate={onNavigate} onTask={onTask} busy={busy}
    shoppingCard={<ShoppingHomeSummary client={client} userId={userId} onOpen={() => onNavigate('shopping')} />} />;
}
