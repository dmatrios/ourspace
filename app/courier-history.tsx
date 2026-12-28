'use client';

import { GlassSkeleton } from './design/components';
import type { Shift } from './courier-data';
import { cents } from '../lib/finance-plan';
import { LoadError } from './load-state';
import { confirmAction } from './confirm-action';
import { AppCheckbox, AppDateTimeInput, AppInput, AppLabel } from './ui-fields';
import StatusBadge from './status-badge';
import type { FormEvent } from 'react';
import type { CourierWorkState } from './courier-work-data';

const currency = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });
const dateTime = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Lima' });
const paymentLabels: Record<string, string> = { cash: 'Efectivo', yape: 'Yape', plin: 'Plin', card: 'Tarjeta' };

function money(value: string | number | null) { return currency.format(Number(value ?? 0)); }
function localDateTime(value: string) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value)).replace(' ', 'T').slice(0, 16);
}
export function CourierHistory({ work }: { work: CourierWorkState }) {
  const { shifts, pauses, platforms, summaryId, setSummaryId, setCloseFlowId, setSummary, reloadSummary } = work;
  return (
    <div className="courier-section">
      <h2>Historial de jornadas</h2>
      {shifts.length === 0 ? <p>Aún no tienes jornadas.</p> : <ul className="courier-list">{shifts.map((shift) => {
        const breaks = pauses.filter((item) => item.shift_id === shift.id);
        const pausedMs = breaks.reduce((sum, item) => sum +
          (new Date(item.ended_at ?? new Date()).getTime() - new Date(item.started_at).getTime()), 0);
        const workedHours = Math.max(0, (new Date(shift.ended_at ?? new Date()).getTime() - new Date(shift.started_at).getTime() - pausedMs) / 3600000);
        return <li key={shift.id}><strong>{platforms.find((item) => item.id === shift.platform_id)?.name ?? 'Plataforma'}</strong>
          <p>{dateTime.format(new Date(shift.started_at))} · <StatusBadge tone={shift.status === 'completed' ? 'done' : shift.status === 'paused' ? 'paused' : 'progress'}>{shift.status === 'completed' ? 'Finalizada' : shift.status === 'paused' ? 'Pausada' : 'Activa'}</StatusBadge>
            {' · '}{workedHours.toFixed(1)} h efectivas · {breaks.length} pausas
            {shift.odometer_start != null && shift.odometer_end != null ? ` · ${(Number(shift.odometer_end) - Number(shift.odometer_start)).toFixed(1)} km` : ''}</p>
          {breaks.length > 0 && <details><summary>Ver pausas</summary><ul>{breaks.map((item) => <li key={item.id}>
            {dateTime.format(new Date(item.started_at))} → {item.ended_at ? dateTime.format(new Date(item.ended_at)) : <StatusBadge tone="progress">En curso</StatusBadge>}
            {item.odometer_pause ? ` · Pausa ${item.odometer_pause} km` : ''}
            {item.odometer_resume ? ` · Reanudó ${item.odometer_resume} km` : ''}</li>)}</ul></details>}
          {shift.status === 'completed' && <>
            <button type="button" className="secondary" onClick={() => { setSummaryId(shift.id); setCloseFlowId(shift.id);
              setSummary(undefined); reloadSummary(); }}>Ver cierre</button>
            {summaryId === shift.id && <ShiftClosing work={work} shift={shift} />}
            <ShiftCorrections work={work} shift={shift} />
          </>}
        </li>;
      })}</ul>}
    </div>
  );
}

function ShiftClosing({ work, shift }: { work: CourierWorkState; shift: Shift }) {
  const { client, userId, act, summary, closeFlowId, setCloseFlowId, busy, reloadSummary } = work;
  function saveCloseEarning(event: FormEvent<HTMLFormElement>, shift: Shift) {
    event.preventDefault();
    const form = event.currentTarget; const data = new FormData(form);
    void act(async () => {
      const { error } = await client.from('courier_earnings').insert({
        user_id: userId, platform_id: shift.platform_id, shift_id: shift.id, mode: 'shift',
        earned_on: localDateTime(shift.started_at).slice(0, 10), reported_amount: data.get('reported_amount'),
        tips: data.get('tips'), bonuses: data.get('bonuses'), orders: Number(data.get('orders')),
        tips_included: data.get('tips_included') === 'on', bonuses_included: data.get('bonuses_included') === 'on',
        notes: String(data.get('notes') ?? '').trim(),
      });
      if (error) throw error;
      reloadSummary();
    }, 'Ganancia guardada. El cierre ya muestra el resultado.');
  }

  function linkReceipt(receiptId: string, shiftId: string) {
    void act(async () => {
      const { error } = await client.from('courier_receipts').update({ shift_id: shiftId }).eq('id', receiptId);
      if (error) throw error;
      reloadSummary();
    }, 'Cobro asociado a esta jornada.');
  }
  return (
    <div className="courier-shift-active">
    <strong>Resumen de cierre</strong>
    {summary === 'error' ? <LoadError onRetry={() => reloadSummary()} /> :
      !summary ? <GlassSkeleton label="Cargando cierre" rows={[[25, 75], [32, 60], [24, 100]]} /> : <>
      <p>Ganancia informada {money(summary.gross / 100)} · Cobros de clientes {money(summary.receipts / 100)} (se muestran aparte)</p>
      <p>Gastos {money(summary.expenses / 100)} · Combustible {money(summary.fuel / 100)}</p>
      <p>Caja esperada {money((cents(shift.opening_cash) + summary.cashReceipts - summary.cashSpent) / 100)}
        {shift.cash_counted != null ? ` · Diferencia ${money((cents(shift.cash_counted) - cents(shift.opening_cash) - summary.cashReceipts + summary.cashSpent) / 100)}` : ''}</p>
      {summary.movements.length > 0 && <details><summary>Movimientos ({summary.movements.length})</summary>
        <ul className="courier-list">{summary.movements.map((item) => <li key={`${item.kind}-${item.id}`}>
          <strong>{item.kind} · {money(item.amount)}</strong>
          <p>{dateTime.format(new Date(item.occurred_at))} · {paymentLabels[item.payment_method ?? ''] ?? 'Sin medio'}
            {item.description ? ` · ${item.description}` : ''}</p>
        </li>)}</ul></details>}
      {summary.unlinked.length > 0 && <details open={closeFlowId === shift.id}><summary>Cobros sin jornada en este horario ({summary.unlinked.length})</summary>
        <ul className="courier-list">{summary.unlinked.map((item) => <li key={item.id}>
          <strong>{money(item.amount)} · {paymentLabels[item.payment_method] ?? item.payment_method}</strong>
          <p>{dateTime.format(new Date(item.occurred_at))}{item.description ? ` · ${item.description}` : ''}</p>
          <button type="button" disabled={busy} onClick={() => linkReceipt(item.id, shift.id)}>Asociar a esta jornada</button>
        </li>)}</ul></details>}
      {closeFlowId === shift.id && <div>
        <h3>Completar el cierre</h3>
        {summary.earningCount > 0 ? <p>Ganancia de esta jornada registrada.</p>
          : summary.dailyEarning ? <p>Ya existe una ganancia diaria para esta plataforma y fecha. Puedes revisar ese registro en Cobros y gastos.</p>
            : <form className="courier-form" onSubmit={(event) => saveCloseEarning(event, shift)}>
              <p>Escribe el importe informado por la plataforma. Los cobros individuales se muestran aparte y no se suman de nuevo.</p>
              <AppLabel>Ganancia informada (PEN)<AppInput type="number" name="reported_amount" min="0" step="0.01" required /></AppLabel>
              <AppLabel>Propinas (PEN)<AppInput type="number" name="tips" min="0" step="0.01" defaultValue="0" required /></AppLabel>
              <AppLabel>Bonos (PEN)<AppInput type="number" name="bonuses" min="0" step="0.01" defaultValue="0" required /></AppLabel>
              <AppLabel>Pedidos<AppInput type="number" name="orders" min="0" step="1" defaultValue="0" required /></AppLabel>
              <AppLabel>Notas<AppInput name="notes" maxLength={500} /></AppLabel>
              <AppLabel className="courier-check"><AppCheckbox name="tips_included" /> Propinas incluidas en el importe</AppLabel>
              <AppLabel className="courier-check"><AppCheckbox name="bonuses_included" /> Bonos incluidos en el importe</AppLabel>
              <button disabled={busy}>Guardar ganancia</button>
            </form>}
        <button type="button" className="secondary" onClick={() => setCloseFlowId(null)}>Terminar por ahora</button>
      </div>}
    </>}
    </div>
  );
}

function ShiftCorrections({ work, shift }: { work: CourierWorkState; shift: Shift }) {
  const { client, busy, act, reloadSummary } = work;
  return <>
    <form className="courier-form" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget);
      void act(async () => { const { error } = await client.rpc('courier_count_cash', {
        p_shift_id: shift.id, p_counted: data.get('cash_counted'),
      }); if (error) throw error; reloadSummary(); }, 'Arqueo guardado.'); }}>
      <AppLabel>Efectivo contado (PEN)<AppInput type="number" name="cash_counted" min="0" step="0.01" defaultValue={shift.cash_counted ?? ''} required /></AppLabel>
      <button disabled={busy}>Guardar arqueo</button>
    </form>
    <details><summary>Corregir horario</summary>
      <form className="courier-form" onSubmit={async (event) => { event.preventDefault(); const data = new FormData(event.currentTarget);
        if (!await confirmAction('¿Confirmas la corrección de esta jornada?')) return;
        void act(async () => { const { error } = await client.rpc('courier_correct_shift_time', {
          p_shift_id: shift.id, p_started_at: new Date(`${data.get('started_at')}:00-05:00`).toISOString(),
          p_ended_at: new Date(`${data.get('ended_at')}:00-05:00`).toISOString(),
        }); if (error) throw error; }, 'Horario corregido.'); }}>
        <AppLabel>Inicio<AppDateTimeInput name="started_at" defaultValue={localDateTime(shift.started_at)} required /></AppLabel>
        <AppLabel>Final<AppDateTimeInput name="ended_at" defaultValue={localDateTime(shift.ended_at!)} required /></AppLabel>
        <button disabled={busy}>Confirmar corrección</button>
      </form></details>
  </>;
}
