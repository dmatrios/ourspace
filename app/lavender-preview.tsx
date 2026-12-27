'use client';

import Link from 'next/link';
import { lazy, Suspense, useEffect, useState } from 'react';
import { CoupleHub, MoreHub, WorkMovementsHub } from './lavender-hubs';
import Appearance from './appearance';
import { HomeView, type HomeTask } from './home-view';
import { summarizeHome, type HomeScope, type HomeMovement } from './home-data';
import { StartShiftSheet } from './start-shift-sheet';
import type { FinanceBudget } from '../lib/finance-plan';
import { LavenderBrand, LavenderIcon, isHouseTab, LavenderMonthPicker, LavenderTabBar, type MainTab } from './lavender-ui';
import styles from './design/navigation.module.css';
import { GlassButton } from './design/components';
import { moneyFromCents } from './lavender-money';

const RoomScenePreview = lazy(() => import('./room').then((module) => ({ default: module.RoomScenePreview })));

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
  const [movementScope, setMovementScope] = useState<'personal' | 'shared' | 'work'>('personal');
  const [detail, setDetail] = useState('');
  const [scope, setScope] = useState<HomeScope>('all');
  const [tasks, setTasks] = useState(exampleTasks);
  const [shiftOpen, setShiftOpen] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const requested = new URLSearchParams(window.location.search).get('tab');
      if (requested === 'couple' || requested === 'movements' || requested === 'more' || requested === 'courier' || requested === 'planner') setTab(requested);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  function selectTab(next: MainTab) {
    setTab(next); setDetail('');
    const url = new URL(window.location.href);
    if (next === 'overview') url.searchParams.delete('tab'); else url.searchParams.set('tab', next);
    window.history.replaceState(null, '', url);
    window.scrollTo(0, 0);
  }
  function openDetail(next: string) {
    if (next === 'movements') { selectTab('movements'); return; }
    setDetail(next);
  }
  return <div className="shell lav-preview-shell"><a href="#contenido" className="skip-link">Ir al contenido</a>
    <header className={styles.header}><LavenderBrand /><div className={styles.actions}>
      <GlassButton variant="icon" aria-label="Notificaciones" onClick={() => setDetail('Notificaciones')}><LavenderIcon name="bell" /></GlassButton>
      <GlassButton variant="icon" aria-label="Perfil y opciones" onClick={() => selectTab('more')}><LavenderIcon name="profile" /></GlassButton>
    </div></header>
    <main id="contenido">
      {detail ? <section className="lav-preview-detail"><button type="button" onClick={() => setDetail('')}>← Volver</button>
        {detail === 'house-preview' ? <><h1>Nuestra casa</h1>
          <p className="room-preview-intro">Mira la habitación, sus muebles y el jardín de metas. Esta vista es solo ilustrativa.</p>
          <Suspense fallback={<div className="room-preview-loading" role="status">Preparando la casa…</div>}>
            <RoomScenePreview />
          </Suspense>
          </> : detail === 'appearance' ? <Appearance /> : <><h1>{detail}</h1>
        <p>Este acceso abre el módulo existente al entrar a tu cuenta. La vista previa no guarda cambios.</p><Link href="/">Entrar a OurSpace</Link></>}</section>
      : tab === 'overview' ? <HomeView name="Daniel" today={today} month={month} onMonth={setMonth} scope={scope} onScope={setScope}
          canShare finance={summarizeHome(movements, budgets, [], month + '-26', scope)}
          work={demoWork} tasks={tasks} goal={{ id: 'demo', title: 'Nuestro departamento', space_id: 'demo', unit: 'soles',
            current_value: 2400, target_value: 10000, description: '', revision: 0, due_on: null, created_at: today }}
          onOpen={(target, shared) => {
            if (target === 'movementHistory') { setMovementScope(shared ? 'shared' : 'personal'); selectTab('movements'); }
            else if (target === 'courier') selectTab('courier');
            else openDetail(target === 'tasks' ? 'Tareas de hoy' : target === 'goals' ? 'Metas' : 'Presupuestos');
          }}
          onAction={action => {
            if (action === 'shift') setShiftOpen(true);
            else setDetail(({ expense: 'Registrar gasto', income: 'Registrar ingreso', task: 'Agendar tarea', budget: 'Presupuestos', reminder: 'Recordatorio' })[action]);
          }}
          onTask={task => setTasks(items => items.map(item => item.id === task.id ? { ...item, completed: !item.completed } : item))}
          onRetry={() => setMonth(today.slice(0, 7))} />
        : tab === 'couple' ? <CoupleHub state="paired" goalCount={2} onNavigate={openDetail} onMissYou={() => setDetail('Te extraño')} />
          : tab === 'movements' ? <div className="lav-hub"><h1>Movimientos</h1><div className="lav-scope-tabs" role="group" aria-label="Ámbito de movimientos">
              {([{ id: 'personal', label: 'Personal' }, { id: 'shared', label: 'Pareja' }, { id: 'work', label: 'Reparto' }] as const).map((item) =>
                <button key={item.id} type="button" aria-current={movementScope === item.id ? 'page' : undefined} onClick={() => setMovementScope(item.id)}>{item.label}</button>)}
              </div>{movementScope === 'work' ? <WorkMovementsHub onNavigate={() => setDetail('Trabajo de reparto')} /> :
                <section className="lav-expenses"><div className="lav-page-heading"><h2>Gastos e ingresos</h2><p>Consulta y corrige tus movimientos de cada mes.</p></div>
                  <nav className="lav-switch" aria-label="Pantallas de movimientos"><button type="button" aria-current="page">Historial</button><button type="button" onClick={() => setDetail('Registrar movimiento')}>+ Registrar</button></nav>
                  <LavenderMonthPicker month={month} onMonth={setMonth} />
                  <div className="expense-totals"><p><strong>{movementScope === 'shared' ? 'Balance en pareja' : 'Balance personal'} del mes</strong><span>{moneyFromCents(month === '2026-12' ? movementScope === 'shared' ? -4000 : 4100 : 0)}</span></p></div>
                  {month === '2026-12' ? <ul className="lav-expense-list">{(movementScope === 'shared' ? [
                    { title: 'Mercado compartido', date: '7 dic. 2026 · Hogar', payer: 'Pagó: Yo', amount: '−S/ 40.00' },
                  ] : [
                    { title: 'Ingreso freelance', date: '7 dic. 2026 · Trabajo', payer: '', amount: '+S/ 120.00' },
                    { title: 'Almuerzo', date: '8 dic. 2026 · Comida', payer: '', amount: '−S/ 79.00' },
                  ]).map((item) => <li key={item.title}><div className="lav-expense-row"><span className="lav-expense-icon" aria-hidden="true">{item.amount[0]}</span>
                      <div className="lav-expense-description"><strong>{item.title}</strong><small>{item.date}</small>{item.payer && <small>{item.payer}</small>}</div>
                      <strong className="lav-expense-amount">{item.amount}</strong></div><div className="expense-actions"><button type="button" onClick={() => setDetail('Editar movimiento')}>Editar</button></div></li>)}</ul>
                    : <p className="lav-empty">No hay movimientos en este mes.</p>}
                </section>}</div>
            : tab === 'more' ? <MoreHub onNavigate={openDetail} />
              : <section className="lav-preview-detail">
                <h1>{tab === 'courier' ? 'Reparto' : 'Agenda'}</h1>
                <Link href={`/?view=${tab}`}>Entrar a OurSpace</Link>
              </section>}
      {tab === 'movements' && !detail && <div className={styles.quick}>
        <GlassButton variant="secondary" onClick={() => setDetail('Registrar gasto')}>− Gasto</GlassButton>
        <GlassButton onClick={() => setDetail('Registrar ingreso')}>+ Ingreso</GlassButton>
      </div>}
      <p className="lav-preview-badge">Vista previa · datos de ejemplo · <Link href="/">Entrar</Link></p>
      {shiftOpen && <StartShiftSheet platforms={demoWork.platforms} odometer={demoWork.vehicle.odometer_km}
        onClose={() => setShiftOpen(false)} onStart={async () => { throw new Error('Para iniciar una jornada, entra a tu cuenta.'); }} />}
    </main>
    <LavenderTabBar active={tab} onNavigate={destination => { if (!isHouseTab(destination)) selectTab(destination); }} />
  </div>;
}
