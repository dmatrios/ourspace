'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CoupleHub, MoreHub } from './lavender-hubs';
import { LavenderHomeView, type HomeSummary } from './lavender-home';
import { LavenderBrand, LavenderTabBar, type MainTab } from './lavender-ui';
import { moneyFromCents } from './lavender-money';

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
  const [detail, setDetail] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const requested = new URLSearchParams(window.location.search).get('tab');
      if (requested === 'couple' || requested === 'movements' || requested === 'more') setTab(requested);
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
    <header className="topbar"><LavenderBrand /><Link className="lav-preview-enter" href="/">Entrar</Link></header>
    <main id="contenido"><p className="lav-preview-badge">Vista previa · datos de ejemplo</p>
      {detail ? <section className="lav-preview-detail"><button type="button" onClick={() => setDetail('')}>← Volver</button><h1>{detail}</h1>
        <p>Este acceso abre el módulo existente al entrar a tu cuenta. La vista previa no guarda cambios.</p><Link href="/">Entrar a OurSpace</Link></section>
      : tab === 'overview' ? <LavenderHomeView month={month} summary={example} tasks={[{ id: 'task-budget', title: 'Revisar presupuesto', shared: false }, { id: 'task-market', title: 'Armar lista del súper', shared: true }]}
          taskCount={3} onMonth={setMonth} onNavigate={openDetail} onTask={() => setDetail('Tareas de hoy')} />
        : tab === 'couple' ? <CoupleHub state="paired" goalCount={2} onNavigate={openDetail} onMissYou={() => setDetail('Te extraño')} />
          : tab === 'movements' ? <div className="lav-hub"><h1>Movimientos</h1><div className="lav-scope-tabs"><button type="button" aria-current="page">Personal</button><button type="button" onClick={() => setDetail('Movimientos en pareja')}>Pareja</button><button type="button" onClick={() => setDetail('Movimientos de Reparto')}>Reparto</button></div>
              <div className="lav-balance"><h2>Balance del mes</h2><strong className="lav-balance-amount">{moneyFromCents(4100)}</strong><div className="lav-balance-breakdown"><p><span>Ingresos</span><strong>{moneyFromCents(12000)}</strong></p><p><span>Gastos</span><strong>{moneyFromCents(7900)}</strong></p></div></div>
              <p className="lav-empty">Ejemplo visual. En tu cuenta verás tus movimientos reales.</p></div>
            : <MoreHub onNavigate={openDetail} />}
    </main>
    <div className="lav-bottom-dock">{(tab === 'overview' || tab === 'movements') && <div className="lav-quick-actions"><button type="button" onClick={() => setDetail('Registrar gasto')}>− Gasto</button><button type="button" onClick={() => setDetail('Registrar ingreso')}>+ Ingreso</button></div>}
      <LavenderTabBar active={tab} onNavigate={selectTab} /></div>
  </div>;
}
