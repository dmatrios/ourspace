'use client';

import { useState, type ReactNode } from 'react';
import { GlassCard, GlassButton, GlassProgress, GlassSelector, GlassSkeleton } from './design/components';
import { LavenderIcon, LavenderMonthPicker } from './lavender-ui';
import { moneyFromCents } from './lavender-money';
import { LoadError } from './load-state';
import { BottomSheet } from './design/bottom-sheet';
import { cents, nextDay } from '../lib/finance-plan';
import { goalPercent, type SharedGoal } from './shared-goals';
import type { HomeFinance, HomeScope, HomeWork } from './home-data';
import styles from './home-view.module.css';

export type HomeTask = { id: string; title: string; shared: boolean; completed: boolean };
export type HomeAction = 'expense' | 'income' | 'task' | 'shift' | 'budget' | 'reminder';
export type HomeTarget = 'tasks' | 'movementHistory' | 'financePlanning' | 'goals' | 'courier' | 'home' | 'shopping';
type Result<T> = T | 'error' | null;
const actions = [
  ['expense', 'cart', 'Gasto'], ['income', 'plus', 'Ingreso'], ['task', 'tasks', 'Tarea'],
  ['shift', 'play', 'Iniciar jornada'], ['budget', 'pie', 'Presupuesto'], ['reminder', 'bell', 'Recordatorio'],
] as const;
const scopes = [{ value: 'personal', label: 'Personal' }, { value: 'shared', label: 'Pareja' }, { value: 'all', label: 'Todo' }] as const;
const dateLabel = new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const timeLabel = new Intl.DateTimeFormat('es-PE', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Lima' });
const asDate = (day: string) => new Date(day + 'T12:00:00Z');
const headingDate = (day: string) => {
  const date = dateLabel.format(asDate(day));
  return date[0].toUpperCase() + date.slice(1);
};
function movementDate(day: string, created: string, today: string) {
  const date = day === today ? 'Hoy' : day === nextDay(today, -1) ? 'Ayer'
    : asDate(day).toLocaleDateString('es-PE', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const timestamp = new Date(created);
  const savedDay = timestamp.toLocaleDateString('sv-SE', { timeZone: 'America/Lima' });
  return day === savedDay ? date + ', ' + timeLabel.format(timestamp) : date;
}

export function GoalCard({ goal, onOpen }: { goal: SharedGoal; onOpen: () => void }) {
  const percent = goalPercent(goal);
  const amount = (value: number | string) => goal.unit === 'soles' ? moneyFromCents(cents(value)) : Number(value).toLocaleString('es-PE');
  const housing = /departamento|casa|vivienda|apartamento|piso|mudanza/i.test(goal.title);
  return <button type="button" className={styles.goal} data-housing={housing} onClick={onOpen}>
    <strong>{goal.title}</strong>
    <span>{amount(goal.current_value)} de {amount(goal.target_value)} {goal.unit !== 'soles' && goal.unit}</span>
    <span className={styles.progress}><GlassProgress value={percent} label={'Avance de ' + goal.title} />{percent}%</span>
  </button>;
}

export function HomeView({ name, today, month, onMonth, scope, onScope, canShare, finance, work, tasks,
  goal, onOpen, onAction, onTask, onRetry, busy, shoppingCard }: {
  name: string; today: string; month: string; onMonth: (value: string) => void;
  scope: HomeScope; onScope: (value: HomeScope) => void; canShare: boolean;
  finance: Result<HomeFinance>; work: Result<HomeWork>; tasks: HomeTask[]; goal?: SharedGoal;
  onOpen: (destination: HomeTarget, shared?: boolean, month?: string) => void;
  onAction: (action: HomeAction) => void; onTask: (task: HomeTask) => void; onRetry: () => void;
  busy?: boolean; shoppingCard?: ReactNode;
}) {
  const [info, setInfo] = useState(false);
  const [cadence, setCadence] = useState<'month' | 'week' | 'day'>('month');
  const visible = tasks.filter(task => scope === 'all' || task.shared === (scope === 'shared'));
  const budgetRows = finance && finance !== 'error' ? finance.budgets.filter(b => b.cadence === cadence) : [];
  const showWork = scope !== 'shared';
  const current = month === today.slice(0, 7);
  const shiftStatus = work && work !== 'error' ? work.state : null;
  const shiftLabel = shiftStatus === 'active' ? 'Jornada activa' : shiftStatus === 'paused' ? 'En pausa' : 'Sin iniciar';
  const shiftAction = shiftStatus ? 'Ver jornada' : 'Iniciar jornada';
  return <div className={styles.home}>
    <div className={styles.primary}>
      <div className={styles.greeting}>
        <h1>{name ? 'Hola, ' + name : 'Hola'}</h1>
        <p>{headingDate(today)}</p>
      </div>
      <div className={styles.scope}>
        <GlassSelector<HomeScope> label="Ámbito de Inicio" options={[...scopes]} value={scope} onChange={onScope} />
      </div>
      {scope === 'shared' && !canShare ? <GlassCard>
        <p>Vincula tu espacio para consultar los datos de pareja.</p>
        <GlassButton onClick={() => onOpen('home')}>Ir a Casa</GlassButton>
      </GlassCard> : <>
        {finance === 'error' ? <LoadError onRetry={onRetry} /> : finance === null ? <GlassSkeleton label="Cargando balance" rows={[[23, 46, 7], [38, 64], [60, 50, 50]]} /> :
          <GlassCard className={styles.balance}>
            <div className={styles.heading}><h2>Balance del mes</h2>
              <button type="button" aria-label="Información y periodo del balance" onClick={() => setInfo(true)}><LavenderIcon name="info" size={20} /></button>
            </div>
            <strong className={styles.total}>{moneyFromCents(finance.income - finance.expenses)}</strong>
            <div className={styles.totals}>
              {(['income', 'expenses'] as const).map(kind => <div key={kind} data-kind={kind}>
                <LavenderIcon name={kind === 'income' ? 'up' : 'down'} />
                <span>{kind === 'income' ? 'Ingresos' : 'Gastos'}<strong>{moneyFromCents(finance[kind])}</strong></span>
              </div>)}
            </div>
            {!current && <LavenderMonthPicker month={month} onMonth={onMonth} />}
          </GlassCard>}
        <section>
          <h2>Acciones rápidas</h2>
          <div className={styles.actions}>
            {actions.filter(([id]) => id !== 'shift' || showWork).map(([id, icon, title]) => <GlassButton key={id} variant="secondary" onClick={() => onAction(id)}>
              <LavenderIcon name={icon} size={26} />
              <span>{id === 'shift' ? shiftAction : title}</span>
            </GlassButton>)}
          </div>
        </section>
        {showWork && (work === 'error' ? <LoadError onRetry={onRetry}>No se pudo actualizar Reparto.</LoadError> :
          !work ? <GlassSkeleton label="Cargando Reparto" rows={[[24, 25, 30], [24, 52, 25], [46, 100]]} /> :
          <GlassCard className={styles.work}>
            <div className={styles.heading}><h2>Reparto</h2><small data-state={shiftStatus ?? 'idle'}>{shiftLabel}</small></div>
            <div className={styles.week}><LavenderIcon name="calendar" size={21} />Neto esta semana<strong>{moneyFromCents(work.net)}</strong></div>
            <GlassButton onClick={() => onAction('shift')}>{shiftAction}</GlassButton>
          </GlassCard>)}
      </>}
    </div>
    {(scope !== 'shared' || canShare) && <div className={styles.secondary}>
      <section>
        <div className={styles.heading}>
          <button type="button" className={styles.titleButton} onClick={() => onOpen('tasks', scope === 'shared')}>Tareas de hoy</button>
          <span>{visible.filter(task => task.completed).length} de {visible.length} completadas</span>
        </div>
        <GlassCard className={styles.list}>
          {visible.slice(0, 3).map(task => <button type="button" key={task.id} className={styles.task}
            aria-pressed={task.completed} disabled={busy} onClick={() => onTask(task)}>
            <span className={styles.check}>{task.completed && <LavenderIcon name="check" size={16} />}</span>
            <span>{task.title}</span><small>{task.shared ? 'Pareja' : 'Personal'}</small>
          </button>)}
          {visible.length === 0 && <p>Sin tareas para hoy.</p>}
          {visible.length > 3 && <button type="button" className={styles.link} onClick={() => onOpen('tasks', scope === 'shared')}>Ver todas</button>}
        </GlassCard>
      </section>
      {finance === null && <>
        <GlassSkeleton label="Cargando presupuestos" rows={[[24, 46, 22], [55, 12, 55, 23], [55, 12, 55, 23]]} />
        <GlassSkeleton label="Cargando movimientos" rows={[[24, 55, 20], [42, 12, 46, 25], [42, 12, 46, 25]]} />
      </>}
      {finance && finance !== 'error' && <>
        <section>
          <div className={styles.heading}><h2>Presupuestos</h2>
            <select aria-label="Periodo de presupuestos" value={cadence} onChange={event => setCadence(event.target.value as typeof cadence)}>
              <option value="month">Este mes</option><option value="week">Esta semana</option><option value="day">Hoy</option>
            </select>
          </div>
          <GlassCard className={styles.list}>
            {budgetRows.slice(0, 2).map(b => <button type="button" key={b.id} className={styles.budget}
              onClick={() => onOpen('financePlanning', b.scope === 'shared')}>
              <span className={styles.icon}><LavenderIcon name={b.category_key === 'transport' ? 'car' : 'cart'} /></span>
              <span><strong>{b.label}</strong><small>{moneyFromCents(b.spent)} de {moneyFromCents(cents(b.limit_amount))}</small>
                <GlassProgress value={b.percent} label={'Uso de ' + b.label} tone={b.exceeded ? 'danger' : 'accent'} /></span>
              <small className={styles.remaining}>{moneyFromCents(b.exceeded ? b.spent - cents(b.limit_amount) : b.remaining)}
                <span>{b.exceeded ? 'de exceso' : 'restantes'}</span></small>
              <LavenderIcon name="chevron" size={16} />
            </button>)}
            {!budgetRows.length && <button type="button" className={styles.link} onClick={() => onAction('budget')}>Crear presupuesto</button>}
            {budgetRows.length > 2 && <button type="button" className={styles.link} onClick={() => onOpen('financePlanning', scope === 'shared')}>Ver todos</button>}
          </GlassCard>
        </section>
        {scope !== 'personal' && goal && <GoalCard goal={goal} onOpen={() => onOpen('goals')} />}
        <section>
          <div className={styles.heading}><h2>Últimos movimientos</h2>
            <button type="button" className={styles.link} onClick={() => onOpen('movementHistory', scope === 'shared', month)}>Ver todos <LavenderIcon name="chevron" size={16} /></button>
          </div>
          <GlassCard className={styles.list}>
            {finance.recent.map(row => <button type="button" key={row.id} className={styles.movement} data-kind={row.entry_kind}
              onClick={() => onOpen('movementHistory', Boolean(row.space_id), month)}>
              <span className={styles.icon}><LavenderIcon name={row.entry_kind === 'income' ? 'up' : 'down'} /></span>
              <span><strong>{row.entry_kind === 'income' ? 'Ingreso' : 'Gasto'}: {row.description}</strong>
                <small>{movementDate(row.occurred_on, row.created_at, today)}</small></span>
              <strong>{row.entry_kind === 'income' ? '' : '− '}{moneyFromCents(cents(row.amount))}</strong>
            </button>)}
            {!finance.recent.length && <p>Sin movimientos en este mes.</p>}
          </GlassCard>
        </section>
      </>}
      {shoppingCard}
    </div>}
    {info && <BottomSheet title="Balance del mes" onClose={() => setInfo(false)}>
      <p>Ingresos menos gastos de {scope === 'shared' ? 'pareja' : scope === 'personal' ? 'tu espacio personal' : 'tu espacio personal y de pareja'}. Reparto se muestra por separado.</p>
      <LavenderMonthPicker month={month} onMonth={onMonth} />
    </BottomSheet>}
  </div>;
}
