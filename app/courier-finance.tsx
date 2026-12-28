'use client';
import './styles/courier.css';

import { GlassSkeleton } from './design/components';
import { LoadError } from './load-state';
import AppToast from './app-toast';
import { useCourierFinance } from './courier-finance-data';
import { CourierEarnings } from './courier-earnings';
import { CourierReceipts } from './courier-receipts';
import { CourierExpenses } from './courier-expenses';
import { CourierFuel } from './courier-fuel';

export default function CourierFinance(props: Parameters<typeof useCourierFinance>[0]) {
  const finance = useCourierFinance(props);
  const { initialRecord, quick, section, setSection, setFinanceScreen, loadError, retrying, refresh,
    setLoadError, setRetrying, message, setMessage, loaded, earnings, expenses, receipts, fuel } = finance;
  return <div className="courier-section">
    {!quick && !initialRecord && <nav className="courier-tabs" aria-label="Movimientos de reparto">
      {(['earnings', 'receipts', 'expenses', 'fuel'] as const).map((name) => <button key={name} type="button"
        className={section === name ? '' : 'secondary'} aria-pressed={section === name} onClick={() => { setSection(name); setFinanceScreen('register'); }}>
        {{ earnings: 'Ganancias', receipts: 'Cobros', expenses: 'Gastos', fuel: 'Combustible' }[name]}</button>)}
    </nav>}
    {loadError && <LoadError busy={retrying} onRetry={() => { setRetrying(true); void refresh().catch(() => setLoadError(true)).finally(() => setRetrying(false)); }} />}
    {message && <AppToast message={message} setMessage={setMessage} />}
    {loaded && initialRecord && ![...earnings, ...expenses, ...receipts, ...fuel].some(item => item.id === initialRecord)
      ? <p>Este registro ya no está disponible.</p> : !loaded ? (!loadError && <GlassSkeleton label="Cargando registro" rows={[[44, 55], [54, 50, 50], [48, 100], [44, 85], [48, 100]]} />)
      : section === 'earnings' ? <CourierEarnings finance={finance} />
      : section === 'receipts' ? <CourierReceipts finance={finance} />
      : section === 'expenses' ? <CourierExpenses finance={finance} />
      : <CourierFuel finance={finance} />}
  </div>;
}
