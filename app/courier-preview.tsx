'use client';

import { useState } from 'react';
import { nextDay, periodBounds } from '../lib/finance-plan';
import { GlassSelector } from './design/components';
import { BottomSheet } from './design/bottom-sheet';
import { CourierDashboard } from './courier-dashboard';
import { CourierReceipt } from './courier-receipt';
import { cashBalance, type Platform, type Shift, type ShiftSummary } from './courier-data';

// These examples are confined to the public preview. No account or courier service is used.
const platform: Platform = { id: 'demo', name: 'PedidosYa', active: true, cash_limit: '300' };
const summary: ShiftSummary = {
  gross: 9200, receipts: 18000, cashReceipts: 18000, cashSpent: 2000, expenses: 0, fuel: 2000,
  earningCount: 1, dailyEarning: false, unlinked: [],
  movements: [
    { id: 'receipt', kind: 'Cobro', description: 'Pedido', amount: '12.50', payment_method: 'cash', occurred_at: '2026-12-26T11:48:00-05:00' },
    { id: 'fuel', kind: 'Combustible', description: '', amount: '20', payment_method: 'cash', occurred_at: '2026-12-26T10:37:00-05:00' },
  ],
};
const amounts = [[30, 10], [80, 20], [50, 12], [76, 18], [137, 40], [92, 20], [0, 0]];
const labels = { agenda: 'Planificar turno', ajustes: 'Ajustes de reparto', historial: 'Historial de jornadas',
  reportes: 'Reportes y cierres', jornadas: 'Jornada actual', finanzas: 'Cobros y gastos', ayuda: 'Ayudar a mi pareja' };

export function CourierPreview({ today, onStart, onDetail }: { today: string; onStart: () => void; onDetail: (name: string) => void }) {
  const [state, setState] = useState<'idle' | 'active' | 'paused'>('idle');
  const [week, setWeek] = useState(() => periodBounds(today, 'week').start);
  const [receipt, setReceipt] = useState(false);
  const [notice, setNotice] = useState('');
  const [start] = useState(() => Date.now() - 155 * 60000);
  const base: Shift = { id: 'demo', platform_id: platform.id, status: 'active', started_at: new Date(start).toISOString(),
    ended_at: null, odometer_start: '12450', odometer_end: null, opening_cash: '20', cash_counted: null };
  const shift: Shift | undefined = state === 'idle' ? undefined : { ...base, status: state };
  const daily = amounts.map(([income, expense], index) => {
    const day = nextDay(week, index);
    const gross = week === periodBounds(today, 'week').start ? income * 100 : 0;
    const expenses = gross ? expense * 100 : 0;
    return { day, gross, expenses, net: gross - expenses, personal: 0, declared: gross > 0 };
  });
  const total = daily.reduce((sum, row) => ({
    gross: sum.gross + row.gross, expenses: sum.expenses + row.expenses, net: sum.net + row.net,
    personal: 0, declared: sum.declared || row.declared,
  }), { gross: 0, expenses: 0, net: 0, personal: 0, declared: false });
  const recent: Shift[] = [1, 2].map(index => ({ ...base, id: String(index), status: 'completed',
    started_at: nextDay(today, -index) + 'T08:00:00-05:00', ended_at: nextDay(today, -index) + 'T18:00:00-05:00' }));
  return <>
    <CourierDashboard today={today} week={week} onWeek={setWeek} platforms={[platform]} vehicle="Moto"
      shift={shift} summary={shift ? summary : null} recent={recent} plansUnavailable={false} paired busy={false}
      pauses={state === 'paused' ? [{ id: 'pause', shift_id: base.id, started_at: new Date(start + 155 * 60000).toISOString(),
        ended_at: null, odometer_pause: null, odometer_resume: null }] : []}
      performance={{ daily, total: shift ? { ...daily[5], gross: 9200, expenses: 2000, net: 7200, declared: true } : total }}
      onStart={onStart} onSection={section => onDetail(labels[section])} onHistory={() => onDetail('Historial de jornadas')}
      onRetry={() => setWeek(periodBounds(today, 'week').start)} onAction={action => {
        if (action === 'pause') setState('paused');
        else if (action === 'resume') setState('active');
        else if (action === 'finish') onDetail('Finalizar jornada');
        else if (action === 'import') onDetail('Importar captura');
        else if (action.entry === 'receipts' && !action.record) { setNotice(''); setReceipt(true); }
        else onDetail(action.record ? 'Editar registro' : 'Registrar movimiento');
      }} />
    <GlassSelector label="Estado de ejemplo" value={state} onChange={setState}
      options={[{ value: 'idle', label: 'Sin iniciar' }, { value: 'active', label: 'Activa' }, { value: 'paused', label: 'Pausada' }]} />
    {receipt && <BottomSheet title="Registrar cobro" onClose={() => setReceipt(false)}>
      <CourierReceipt platforms={[platform]} shifts={[base]} initialShiftId={base.id}
        shiftOptions={[{ value: '', label: 'Sin jornada' }, { value: base.id, label: platform.name }]}
        margin={cashBalance(base, summary, platform).margin} onSave={() => setNotice('Entra a tu cuenta para guardar el cobro.')} />
      {notice && <p role="status">{notice}</p>}
    </BottomSheet>}
  </>;
}
