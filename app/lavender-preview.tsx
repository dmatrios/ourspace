'use client';
import './styles/preview.css';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AgendaPreview } from './agenda-preview';
import { CourierPreview } from './courier-preview';
import { MoreHub } from './lavender-hubs';
import { CouplePreview } from './couple-preview';
import { GoalPreview } from './goal-preview';
import { HouseHeader } from './workspace-navigation';
import Appearance from './appearance';
import { HomeView, type HomeTask } from './home-view';
import { summarizeHome, type HomeScope, type HomeMovement } from './home-data';
import { StartShiftSheet } from './start-shift-sheet';
import type { FinanceBudget } from '../lib/finance-plan';
import { LavenderBrand, LavenderIcon, isHouseTab, LavenderTabBar, type MainTab, type HouseTab } from './lavender-ui';
import styles from './design/navigation.module.css';
import { GlassButton } from './design/components';
import { MovementHistory } from './movement-history';
import MovementSheet, { type SheetRequest } from './movement-sheet';
import { expenseRow, type Scope } from './movement-data';
import { periodBounds } from '../lib/finance-plan';

// Only the public preview uses example records. The authenticated dashboard reads Supabase.
const today = '2026-12-26';
const exampleTasks: HomeTask[] = [
  { id: 'laundry', title: 'Lavar la ropa', completed: true, shared: false },
  { id: 'shopping', title: 'Hacer las compras', completed: false, shared: true },
  { id: 'internet', title: 'Pagar el internet', completed: false, shared: false },
];
const movements: HomeMovement[] = [
  { id: 'work', description: 'Reparto', amount: '1650', entry_kind: 'income', space_id: null, category: 'salary', occurred_on: today, created_at: today + 'T10:24:00-05:00' },
  { id: 'market', description: 'Supermercado', amount: '165', entry_kind: 'expense', space_id: 'demo', category: 'food', occurred_on: '2026-12-25', created_at: '2026-12-25T20:17:00-05:00' },
];
const budgets: FinanceBudget[] = [
  { id: 'food', owner_id: 'demo', space_id: 'demo', scope: 'shared', category_key: 'food', cadence: 'month', limit_amount: 600, alert_percent: 80, active: true },
  { id: 'transport', owner_id: 'demo', space_id: null, scope: 'personal', category_key: 'transport', cadence: 'month', limit_amount: 250, alert_percent: 80, active: true },
];
const demoWork = { enabled: true, state: null, net: 34500, vehicle: { odometer_km: '12450' },
  platforms: ['PedidosYa', 'Rappi', 'DiDi', 'Otra'].map(name => ({ id: name, name })) };

export default function LavenderPreview() {
  const [tab, setTab] = useState<MainTab>('overview');
  const [month, setMonth] = useState('2026-12');
  const [movementScope, setMovementScope] = useState<Scope>('all');
  const [period, setPeriod] = useState(() => periodBounds(today, 'month'));
  const [sheet, setSheet] = useState<SheetRequest | null>(null);
  const rows = movements.map(item => expenseRow({ ...item, owner_id: 'demo', paid_by: 'demo' }, []))
    .filter(item => item.day >= period.start && item.day < period.end && (movementScope === 'all' || item.scope === movementScope));
  const [house, setHouse] = useState<HouseTab>();
  const [goalId, setGoalId] = useState<string>();
  const [detail, setDetail] = useState('');
  const [scope, setScope] = useState<HomeScope>('all');
  const [tasks, setTasks] = useState(exampleTasks);
  const [shiftOpen, setShiftOpen] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const requested = new URLSearchParams(window.location.search).get('tab');
      if (requested === 'goals') { setTab('couple'); setDetail('goals'); }
      if (requested === 'couple' || requested === 'movements' || requested === 'more' || requested === 'courier' || requested === 'planner') setTab(requested);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  function selectTab(next: MainTab) {
    setGoalId(undefined);
    setHouse(undefined);
    setTab(next); setDetail(''); setSheet(null);
    const url = new URL(window.location.href);
    if (next === 'overview') url.searchParams.delete('tab'); else url.searchParams.set('tab', next);
    window.history.replaceState(null, '', url);
    window.scrollTo(0, 0);
  }
  function openDetail(next: string) {
    if (tab === 'couple' && isHouseTab(next)) {
      setHouse(next);
      setDetail('');
      window.scrollTo(0, 0);
      return;
    }
    if (next === 'coupleTasks') { selectTab('planner'); return; }
    if (next === 'coupleMovements') { setMovementScope('shared'); selectTab('movements'); return; }
    if (next === 'movements') { selectTab('movements'); return; }
    if (next === 'goals') {
      setHouse(undefined);
      window.scrollTo(0, 0);
    }
    setDetail(next);
  }
  return <div className="shell lav-preview-shell"><a href="#contenido" className="skip-link">Ir al contenido</a>
    {detail === 'goals' ? null : house && !detail ? <HouseHeader tab={house} onBack={() => setHouse(undefined)} onSettings={() => setDetail('appearance')} />
      : tab === 'couple' && !detail ? <header className={styles.header}><LavenderBrand /><div className={styles.actions}>
        <GlassButton variant="icon" aria-label="Chat" onClick={() => setDetail('Chat')}><LavenderIcon name="chat" /></GlassButton>
        <GlassButton aria-label="Te extraño" onClick={() => setDetail('Te extraño')}><LavenderIcon name="heart" /></GlassButton>
      </div></header> : (tab !== 'movements' && tab !== 'courier' && tab !== 'planner' || detail) && <header className={styles.header}><LavenderBrand /><div className={styles.actions}>
      <GlassButton variant="icon" aria-label="Notificaciones" onClick={() => setDetail('Notificaciones')}><LavenderIcon name="bell" /></GlassButton>
      <GlassButton variant="icon" aria-label="Perfil y opciones" onClick={() => selectTab('more')}><LavenderIcon name="profile" /></GlassButton>
    </div></header>}
    <main id="contenido">
      {detail === 'goals' ? <GoalPreview initialId={goalId} onBack={() => selectTab(tab)} />
      : detail ? <section className="lav-preview-detail"><button type="button" onClick={() => setDetail('')}>← Volver</button>
        {detail === 'appearance' ? <Appearance /> : <><h1>{detail}</h1>
        <p>Este acceso abre el módulo existente al entrar a tu cuenta. La vista previa no guarda cambios.</p><Link href="/">Entrar a OurSpace</Link></>}</section>
      : tab === 'overview' ? <HomeView name="Daniel" today={today} month={month} onMonth={setMonth} scope={scope} onScope={setScope}
          canShare finance={summarizeHome(movements, budgets, [], month + '-26', scope)}
          work={demoWork} tasks={tasks} goal={{ id: 'demo', title: 'Nuestro departamento', space_id: 'demo', unit: 'soles',
            current_value: 2400, target_value: 10000, description: '', revision: 0, due_on: null, created_at: today }}
          onGoal={id => { setGoalId(id); openDetail('goals'); }}
          onOpen={(target, shared, selectedMonth) => {
            if (target === 'movementHistory') {
              setPeriod(periodBounds((selectedMonth ?? month) + '-01', 'month'));
              setMovementScope(shared ? 'shared' : scope);
              selectTab('movements');
            }
            else if (target === 'courier') selectTab('courier');
            else openDetail(target === 'tasks' ? 'Tareas de hoy' : target === 'goals' ? 'Metas' : 'Presupuestos');
          }}
          onAction={action => {
            if (action === 'shift') setShiftOpen(true);
            else if (action === 'expense' || action === 'income') setSheet({ kind: action, scope: scope === 'shared' ? 'shared' : 'personal' });
            else setDetail(({ task: 'Agendar tarea', budget: 'Presupuestos', reminder: 'Recordatorio' })[action]);
          }}
          onTask={task => setTasks(items => items.map(item => item.id === task.id ? { ...item, completed: !item.completed } : item))}
          onRetry={() => setMonth(today.slice(0, 7))} />
        : tab === 'couple' ? <CouplePreview house={house} onOpen={openDetail} onGoal={id => { setGoalId(id); openDetail('goals'); }} />
          : tab === 'movements' ? <MovementHistory today={today} scope={movementScope} onScope={setMovementScope}
            period={period} onPeriod={setPeriod} rows={rows} onRetry={() => setPeriod(periodBounds(today, 'month'))}
            onOpen={row => setSheet({ row })} onRegister={() => setSheet({ kind: 'expense', scope: movementScope === 'all' ? 'personal' : movementScope })}
            onBack={() => selectTab('overview')} onTools={openDetail} />
            : tab === 'more' ? <MoreHub onNavigate={openDetail} />
              : tab === 'courier' ? <CourierPreview today={today} onStart={() => setShiftOpen(true)} onDetail={openDetail} />
              : <AgendaPreview today={today} onStart={() => setShiftOpen(true)} onDetail={openDetail} />}
      {sheet && <MovementSheet request={sheet} userId="demo" spaceId="demo" today={today}
        onClose={() => setSheet(null)} onReports={() => setDetail('Reportes')} onSaved={() => setSheet(null)} />}
      <p className="lav-preview-badge">Vista previa · datos de ejemplo · <Link href="/">Entrar</Link></p>
      {shiftOpen && <StartShiftSheet platforms={demoWork.platforms} odometer={demoWork.vehicle.odometer_km}
        onClose={() => setShiftOpen(false)} onStart={async () => { throw new Error('Para iniciar una jornada, entra a tu cuenta.'); }} />}
    </main>
    <LavenderTabBar active={tab} house={house} onNavigate={destination => {
      if (isHouseTab(destination)) openDetail(destination);
      else selectTab(destination);
    }} />
  </div>;
}
