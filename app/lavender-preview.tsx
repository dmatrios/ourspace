'use client';

import Link from 'next/link';
import { lazy, Suspense, useEffect, useState } from 'react';
import { CoupleHub, MoreHub, WorkMovementsHub } from './lavender-hubs';
import Appearance from './appearance';
import { LavenderHomeView, type HomeSummary } from './lavender-home';
import { LavenderBrand, LavenderIcon, isHouseTab, LavenderMonthPicker, LavenderTabBar, type MainTab } from './lavender-ui';
import styles from './design/navigation.module.css';
import { GlassButton } from './design/components';
import { moneyFromCents } from './lavender-money';

const RoomScenePreview = lazy(() => import('./room').then((module) => ({ default: module.RoomScenePreview })));

const example: HomeSummary = {
  income: 125000, expenses: 43000, workNet: 31000,
  recent: [
    { id: 'example-lunch', description: 'Almuerzo', amount: '25', entry_kind: 'expense', occurred_on: '2026-12-08', category: 'food' },
    { id: 'example-work', description: 'Ingreso freelance', amount: '120', entry_kind: 'income', occurred_on: '2026-12-07', category: 'salary' },
  ],
};

export default function LavenderPreview() {
  const [tab, setTab] = useState<MainTab>('overview');
  const [month, setMonth] = useState('2026-12');
  const [movementScope, setMovementScope] = useState<'personal' | 'shared' | 'work'>('personal');
  const [detail, setDetail] = useState('');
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
      <Link className="lav-preview-enter" href="/">Entrar</Link>
      <GlassButton variant="icon" aria-label="Perfil y opciones" onClick={() => selectTab('more')}><LavenderIcon name="profile" /></GlassButton>
    </div></header>
    <main id="contenido"><p className="lav-preview-badge">Vista previa · datos de ejemplo</p>
      {detail ? <section className="lav-preview-detail"><button type="button" onClick={() => setDetail('')}>← Volver</button>
        {detail === 'house-preview' ? <><h1>Nuestra casa</h1>
          <p className="room-preview-intro">Mira la habitación, sus muebles y el jardín de metas. Esta vista es solo ilustrativa.</p>
          <Suspense fallback={<div className="room-preview-loading" role="status">Preparando la casa…</div>}>
            <RoomScenePreview />
          </Suspense>
          </> : detail === 'appearance' ? <Appearance /> : <><h1>{detail}</h1>
        <p>Este acceso abre el módulo existente al entrar a tu cuenta. La vista previa no guarda cambios.</p><Link href="/">Entrar a OurSpace</Link></>}</section>
      : tab === 'overview' ? <LavenderHomeView month={month} summary={example} tasks={[{ id: 'task-budget', title: 'Revisar presupuesto', shared: false }, { id: 'task-market', title: 'Armar lista del súper', shared: true }]}
          taskCount={3} onMonth={setMonth} onNavigate={openDetail} onTask={() => setDetail('Tareas de hoy')} />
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
      {(tab === 'overview' || tab === 'movements') && !detail && <div className={styles.quick}>
        <GlassButton variant="secondary" onClick={() => setDetail('Registrar gasto')}>− Gasto</GlassButton>
        <GlassButton onClick={() => setDetail('Registrar ingreso')}>+ Ingreso</GlassButton>
      </div>}
    </main>
    <LavenderTabBar active={tab} onNavigate={destination => { if (!isHouseTab(destination)) selectTab(destination); }} />
  </div>;
}
