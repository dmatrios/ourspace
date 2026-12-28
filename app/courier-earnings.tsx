'use client';

import { AppCheckbox, AppDateInput, AppInput, AppLabel, AppSelect } from './ui-fields';
import { dateTime } from './courier-finance-model';
import { earningGross } from '../lib/income-target';
import type { CourierFinanceState } from './courier-finance-data';
import { asMoney, moneyInput, today } from './courier-finance-values';

export function CourierEarnings({ finance }: { finance: CourierFinanceState }) {
  const {
    client, platforms, shifts, earningMode, initialShiftId, forceDailyEarning, initialRecord, quick,
    act, registerHistoryTabs, addEarning, earnings, history, busy, financeScreen, setFinanceScreen,
    platformId, setPlatformId, shiftId, setShiftId
  } = finance;
  return <>
    {!quick && <h2>Ganancias de plataforma</h2>}
    {!quick && !initialRecord && registerHistoryTabs}
    {financeScreen === 'register' && <>
    <p>Registra el importe que informa la plataforma. Propinas y bonos sólo se agregan al bruto cuando no están incluidos.</p>
    <form className="courier-form" onSubmit={addEarning}>
      {(earningMode === 'daily' || forceDailyEarning) && !initialShiftId ? <>
        <AppSelect label="Plataforma" name="platform" value={platformId || platforms[0]?.id || ''}
          options={platforms.map((item) => ({ value: item.id, label: item.name }))} onValueChange={setPlatformId} />
        <AppLabel>Fecha<AppDateInput name="earned_on" defaultValue={today()} required /></AppLabel>
      </> : <AppSelect label="Jornada" name="shift" value={shiftId} options={shifts.map((item) => ({ value: item.id,
        label: `${platforms.find((p) => p.id === item.platform_id)?.name} · ${dateTime.format(new Date(item.started_at))}` }))}
        onValueChange={setShiftId} />}
      <AppLabel>Importe informado (PEN)<AppInput type="number" name="reported_amount" min="0" step="0.01" required /></AppLabel>
      <AppLabel>Propinas (PEN)<AppInput type="number" name="tips" min="0" step="0.01" defaultValue="0" required /></AppLabel>
      <AppLabel>Bonos (PEN)<AppInput type="number" name="bonuses" min="0" step="0.01" defaultValue="0" required /></AppLabel>
      <AppLabel>Pedidos<AppInput type="number" name="orders" min="0" step="1" defaultValue="0" required /></AppLabel>
      <AppLabel>Notas<AppInput name="notes" maxLength={500} /></AppLabel>
      <AppLabel className="courier-check"><AppCheckbox name="tips_included" /> Propinas incluidas</AppLabel>
      <AppLabel className="courier-check"><AppCheckbox name="bonuses_included" /> Bonos incluidos</AppLabel>
      <button disabled={busy || platforms.length === 0}>Guardar ganancia</button>
    </form>
    </>}
    {financeScreen === 'history' && (earnings.length === 0 ? <div className="empty-state"><p>Aún no registraste ganancias.</p>
      <button type="button" onClick={() => setFinanceScreen('register')}>Registrar la primera</button></div> : <ul className="courier-list">{earnings.filter(item => !initialRecord || item.id === initialRecord).map((item) => <li key={item.id}>
      <strong>{platforms.find((platform) => platform.id === item.platform_id)?.name} · {item.earned_on} · {asMoney(earningGross(item) / 100)}</strong>
      <p>Informado {asMoney(item.reported_amount)} · Propinas {asMoney(item.tips)} · Bonos {asMoney(item.bonuses)} · {item.orders} pedidos</p>
      {history.some((change) => change.earning_id === item.id) && <details><summary>Historial de cambios</summary><ul>
        {history.filter((change) => change.earning_id === item.id).map((change) => <li key={change.id}>
          {dateTime.format(new Date(change.changed_at))}: {asMoney(change.before_value.reported_amount)} → {asMoney(change.after_value.reported_amount)}
        </li>)}</ul></details>}
      <details open={!!initialRecord}><summary>Editar ganancia</summary><form className="courier-form" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget);
        void act(async () => { const { data: updated, error } = await client.from('courier_earnings').update({
          reported_amount: moneyInput(data.get('reported_amount')), tips: moneyInput(data.get('tips')),
          bonuses: moneyInput(data.get('bonuses')), orders: Number(data.get('orders')), notes: String(data.get('notes') ?? ''),
          tips_included: data.get('tips_included') === 'on', bonuses_included: data.get('bonuses_included') === 'on',
          revision: item.revision + 1,
        }).eq('id', item.id).eq('revision', item.revision).select('id').maybeSingle();
        if (error || !updated) throw error ?? new Error('Este ingreso cambió. Recarga antes de editarlo.');
        }, 'Ganancia actualizada e historial guardado.'); }}>
        <AppLabel>Importe informado<AppInput name="reported_amount" type="number" min="0" step="0.01" defaultValue={item.reported_amount} required /></AppLabel>
        <AppLabel>Propinas<AppInput name="tips" type="number" min="0" step="0.01" defaultValue={item.tips} required /></AppLabel>
        <AppLabel>Bonos<AppInput name="bonuses" type="number" min="0" step="0.01" defaultValue={item.bonuses} required /></AppLabel>
        <AppLabel>Pedidos<AppInput name="orders" type="number" min="0" step="1" defaultValue={item.orders} required /></AppLabel>
        <AppLabel>Notas<AppInput name="notes" defaultValue={item.notes} /></AppLabel>
        <AppLabel className="courier-check"><AppCheckbox name="tips_included" defaultChecked={item.tips_included} /> Propinas incluidas</AppLabel>
        <AppLabel className="courier-check"><AppCheckbox name="bonuses_included" defaultChecked={item.bonuses_included} /> Bonos incluidos</AppLabel>
        <button disabled={busy}>Guardar edición</button>
      </form></details>
    </li>)}</ul>)}
  </>;
}
