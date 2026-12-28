'use client';

import { useEffect, useState } from 'react';
import { cents, nextDay } from '../lib/finance-plan';
import { limaDay } from '../lib/income-target';
import { GlassButton, GlassCard, GlassProgress, GlassSkeleton } from './design/components';
import { LavenderIcon } from './lavender-ui';
import { moneyFromCents as money } from './lavender-money';
import { LoadError } from './load-state';
import { cashBalance, type CourierSection, type DeliveryAction, type Pause, type Performance,
  type Platform, type Shift, type ShiftSummary, type Totals } from './courier-data';
import type { ShiftPlan } from './courier-shift-calendar';
import styles from './courier-dashboard.module.css';

const weekdays = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const date = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const time = new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Lima' });
const dayLabel = (day: string) => date.format(new Date(day + 'T12:00:00Z'));
const entry = { Cobro: 'receipts', Gasto: 'expenses', Combustible: 'fuel', Ganancia: 'earnings' } as const;

function ShiftClock({ shift, pauses }: { shift: Shift; pauses: Pause[] }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (shift.status !== 'active') return;
    const tick = () => { if (!document.hidden) setNow(Date.now()); };
    const timer = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, [shift.status]);
  const end = shift.ended_at ? Date.parse(shift.ended_at) : now;
  const start = Date.parse(shift.started_at);
  const rest = pauses.reduce((sum, pause) => {
    if (pause.shift_id !== shift.id) return sum;
    const until = pause.ended_at ? Math.min(Date.parse(pause.ended_at), end) : end;
    return sum + Math.max(0, until - Math.max(start, Date.parse(pause.started_at)));
  }, 0);
  const minutes = Math.max(0, Math.floor((end - start - rest) / 60000));
  return <span aria-label="Tiempo efectivo"><LavenderIcon name="clock" size={19} />
    {String(Math.floor(minutes / 60)).padStart(2, '0')} h {String(minutes % 60).padStart(2, '0')} min</span>;
}

function WeekChart({ daily }: { daily: Performance['daily'] }) {
  const maximum = Math.max(1, ...daily.map(item => Math.abs(item.net)));
  const losses = daily.some(item => item.net < 0);
  const gains = daily.some(item => item.net > 0);
  const baseline = losses ? gains ? 50 : 0 : 100;
  const [selected, setSelected] = useState('');
  const chosen = daily.find(item => item.day === selected);
  return <div className={styles.chart}>
    <div className={styles.columns} aria-label="Neto operativo diario" role="group">
      {daily.map((item, index) => <button key={item.day} type="button" aria-pressed={selected === item.day}
        onClick={() => setSelected(item.day)} aria-label={dayLabel(item.day) + ' · ' + money(item.net)}>
        <span className={styles.track} style={{ backgroundPosition: '0 ' + baseline + '%' }}>
          <i data-loss={item.net < 0} style={{ height: Math.abs(item.net) / maximum * (gains && losses ? 50 : 100) + '%',
            bottom: item.net < 0 ? undefined : 100 - baseline + '%', top: item.net < 0 ? baseline + '%' : undefined }} />
        </span>
        {weekdays[index]}
      </button>)}
    </div>
    <small aria-live="polite">{chosen ? dayLabel(chosen.day) + ' · ' + money(chosen.net) : 'Neto diario · ' + money(gains || losses ? maximum : 0) + ' máx.'}</small>
  </div>;
}

function Earnings({ totals, active }: { totals: Totals; active: boolean }) {
  return <>
    <h2>{active ? 'Neto de hoy' : 'Neto de la semana'}</h2>
    <strong className={styles.amount} data-loss={totals.net < 0}>{money(totals.net)}</strong>
    <div className={styles.totals}>
      <span><LavenderIcon name="cash" /><span>{active ? 'Ingresos' : 'Ganancias'}<strong>{money(totals.gross)}</strong></span></span>
      <span><LavenderIcon name="wallet" /><span>Gastos<strong>{money(totals.expenses)}</strong></span></span>
    </div>
    {totals.personal > 0 && <small>Después de gastos personales · {money(totals.net - totals.personal)}</small>}
  </>;
}

function CashCard({ shift, summary, platform }: { shift: Shift; summary: ShiftSummary; platform?: Platform }) {
  const { expected, limit, margin, percent, tone } = cashBalance(shift, summary, platform);
  return <GlassCard className={styles.cash} data-tone={tone}>
    <h2><LavenderIcon name="wallet" />Balance de efectivo</h2>
    <strong className={styles.amount}>{money(expected)}</strong>
    <small>Inicial {money(cents(shift.opening_cash))} · Pagos {money(summary.cashSpent)}</small>
    <div className={styles.line}><strong>Cobros en efectivo</strong>
      <strong>{money(summary.cashReceipts)}{limit !== null && ' / ' + money(limit)}</strong></div>
    {margin === null ? <small>Sin límite configurado</small> : <>
      <span className={styles.margin}>{margin < 0 ? 'Exceso ' + money(-margin) : margin === 0 ? 'Límite alcanzado' : money(margin) + ' de margen'}</span>
      <div className={styles.line}><GlassProgress value={percent} tone={tone} label="Límite de efectivo" />
        <strong>{limit === 0 ? 'Límite cero' : percent + ' %'}</strong></div>
    </>}
  </GlassCard>;
}

export function CourierDashboard({ today, week, onWeek, performance, summary, shift, pauses, platforms, vehicle,
  plan, plansUnavailable, recent, onStart, onSection, onAction, onHistory, onRetry, busy, paired, onReturn }: {
  today: string; week: string; onWeek: (day: string) => void; performance: Performance | 'error' | null;
  summary: ShiftSummary | 'error' | null; shift?: Shift; pauses: Pause[]; platforms: Platform[]; vehicle?: string;
  plan?: ShiftPlan; plansUnavailable: boolean; recent: Shift[]; onStart: (plan?: ShiftPlan) => void;
  onSection: (value: CourierSection) => void; onAction: (action: DeliveryAction) => void;
  onHistory: (shift: Shift) => void; onRetry: () => void; busy: boolean; paired: boolean; onReturn?: () => void;
}) {
  const active = !!shift;
  const paused = shift?.status === 'paused';
  const platform = platforms.find(item => item.id === (shift?.platform_id ?? plan?.platform_id));
  const hasPlatforms = platforms.some(item => item.active);
  const ready = hasPlatforms && !!vehicle;
  const weekEnd = nextDay(week, 6);
  const recentDays = performance && performance !== 'error' ? performance.daily : [];
  return <section className={styles.dashboard}>
    <header className={styles.header}>
      {onReturn && <GlassButton variant="icon" aria-label="Volver" onClick={onReturn}><LavenderIcon name="back" /></GlassButton>}
      <h1>Reparto</h1>
      <GlassButton variant="icon" aria-label="Calendario de reparto" onClick={() => onSection('agenda')}><LavenderIcon name="calendar" /></GlassButton>
      <GlassButton variant="icon" aria-label="Ajustes de reparto" onClick={() => onSection('ajustes')}><LavenderIcon name="settings" /></GlassButton>
    </header>
    {!active && <div className={styles.week}>
      <button type="button" aria-label="Semana anterior" onClick={() => onWeek(nextDay(week, -7))}><LavenderIcon name="back" /></button>
      <strong>{week.slice(0, 7) === weekEnd.slice(0, 7) ? week.slice(-2).replace(/^0/, '') : dayLabel(week)} – {dayLabel(weekEnd)}{week.slice(0, 4) !== today.slice(0, 4) && ' ' + week.slice(0, 4)}</strong>
      <button type="button" aria-label="Semana siguiente" onClick={() => onWeek(nextDay(week, 7))}><LavenderIcon name="chevron" /></button>
    </div>}
    <div className={styles.main}>
      {performance === 'error' ? <LoadError onRetry={onRetry}>No se pudo cargar el rendimiento.</LoadError> :
        !performance ? <GlassSkeleton label="Cargando rendimiento" rows={[[24, 45, 30], [38, 60], [50, 46, 46], [active ? 26 : 112, 100]]} /> :
        <GlassCard>
          {shift && <>
            <div className={styles.line}><span className={styles.status} data-state={shift.status}>{paused ? 'En pausa' : 'Jornada activa'}</span>
              <ShiftClock shift={shift} pauses={pauses} /></div>
            <strong className={styles.platform}><LavenderIcon name="scooter" />{platform?.name ?? 'Plataforma'}</strong>
          </>}
          <Earnings totals={performance.total} active={active} />
          {!active && <WeekChart daily={performance.daily} />}
          {active && summary && summary !== 'error' && summary.receipts > 0 && !performance.total.declared &&
            <small>Hay cobros en caja. Falta registrar la ganancia de hoy.</small>}
        </GlassCard>}
      {shift ? summary === 'error' ? <LoadError onRetry={onRetry}>No se pudo actualizar la caja.</LoadError>
        : summary ? <CashCard shift={shift} summary={summary} platform={platform} />
        : <GlassSkeleton label="Cargando caja" rows={[[24, 55], [36, 48], [20, 80], [25, 48, 40], [12, 80, 12]]} />
        : <GlassCard>
          <div className={styles.line}><h2>Jornada de hoy</h2><span className={styles.status}>Sin iniciar</span></div>
          <div className={styles.line}><span><LavenderIcon name="scooter" />{platform?.name ?? (hasPlatforms ? 'Elige plataforma' : 'Sin plataforma')}{vehicle && ' · ' + vehicle}</span>
            <small>Hoy, {dayLabel(today)}</small></div>
          {plan && <small>Turno previsto · {time.format(new Date(plan.scheduled_start_at))} – {time.format(new Date(plan.scheduled_end_at))}</small>}
          {plansUnavailable && <small>No se pudieron consultar los turnos previstos.</small>}
          <GlassButton disabled={busy} onClick={() => ready ? onStart(plan) : onSection('ajustes')}>
            <LavenderIcon name="play" />{ready ? 'Iniciar jornada' : 'Completar configuración'}
          </GlassButton>
        </GlassCard>}
    </div>
    <div className={styles.secondary}>
      <section>
        {!active && <h2>Acciones rápidas</h2>}
        <div className={styles.actions} data-active={active}>
          {active ? <>
            <GlassButton variant="secondary" disabled={busy} onClick={() => onAction({ entry: 'receipts' })}><LavenderIcon name="cash" />Registrar cobro</GlassButton>
            <GlassButton variant="secondary" disabled={busy} onClick={() => onAction({ entry: 'expenses' })}><LavenderIcon name="wallet" />Registrar gasto</GlassButton>
          </> : <GlassButton variant="secondary" onClick={() => onSection('agenda')}><LavenderIcon name="calendar" />Planificar turno</GlassButton>}
          <GlassButton variant="secondary" disabled={busy} onClick={() => onAction({ entry: 'fuel' })}><LavenderIcon name="fuel" />Combustible</GlassButton>
          <GlassButton variant="secondary" disabled={busy || !hasPlatforms} onClick={() => onAction('import')}><LavenderIcon name="photo" />Importar captura</GlassButton>
          {active && <>
            <GlassButton variant={paused ? 'primary' : 'secondary'} disabled={busy} onClick={() => onAction(paused ? 'resume' : 'pause')}>
              <LavenderIcon name={paused ? 'play' : 'pause'} />{paused ? 'Reanudar' : 'Pausar'}
            </GlassButton>
            <GlassButton variant="danger" disabled={busy} onClick={() => onAction('finish')}><LavenderIcon name="stop" />Finalizar jornada</GlassButton>
          </>}
        </div>
      </section>
      <GlassCard className={styles.list}>
        <div className={styles.line}><h2>{active ? 'Últimos registros' : 'Últimas jornadas'}</h2>
          <button type="button" className={styles.link} onClick={() => onSection(active ? 'finanzas' : 'historial')}>Ver todo</button></div>
        {active ? summary && summary !== 'error' && (summary.movements.length ? summary.movements.slice(0, 3).map(item =>
          <button type="button" key={item.kind + item.id} className={styles.row}
            onClick={() => onAction({ entry: entry[item.kind], record: item.id })}>
            <LavenderIcon name={item.kind === 'Cobro' ? 'cash' : item.kind === 'Gasto' ? 'wallet' : item.kind === 'Ganancia' ? 'up' : 'fuel'} />
            <span><strong>{item.description || item.kind}</strong><small>{item.kind} · {time.format(new Date(item.occurred_at))}</small></span>
            <strong data-loss={item.kind === 'Gasto' || item.kind === 'Combustible'}>
              {item.kind === 'Gasto' || item.kind === 'Combustible' ? '−' : '+'}{money(cents(item.amount))}
            </strong>
            <LavenderIcon name="chevron" size={16} />
          </button>) : <small>Sin registros en esta jornada.</small>) : recent.length ? recent.map(item => {
            const day = limaDay(item.started_at);
            const net = recentDays.find(value => value.day === day)?.net;
            return <button type="button" key={item.id} className={styles.row} onClick={() => onHistory(item)}>
              <LavenderIcon name="calendar" />
              <span><strong>{dayLabel(day)}</strong><small>{platforms.find(p => p.id === item.platform_id)?.name}</small></span>
              {net !== undefined && <strong data-loss={net < 0}>{money(net)}<small>Neto del día</small></strong>}
              <LavenderIcon name="chevron" size={16} />
            </button>;
          }) : <small>Aún no hay jornadas finalizadas.</small>}
      </GlassCard>
      <nav className={styles.tools} aria-label="Más opciones de Reparto">
        <GlassButton variant="secondary" onClick={() => onAction({ entry: 'earnings' })}>Registrar ganancia</GlassButton>
        <GlassButton variant="secondary" onClick={() => onSection('reportes')}>Reportes y cierres</GlassButton>
        <GlassButton variant="secondary" onClick={() => onSection('finanzas')}>Cobros y gastos</GlassButton>
        {active && <GlassButton variant="secondary" onClick={() => onSection('historial')}>Historial</GlassButton>}
        {paired && <GlassButton variant="secondary" onClick={() => onSection('ayuda')}>Ayudar a mi pareja</GlassButton>}
      </nav>
    </div>
  </section>;
}
