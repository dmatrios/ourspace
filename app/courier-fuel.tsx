'use client';

import { AppCheckbox, AppInput, AppLabel, AppSelect } from './ui-fields';
import { FuelEditor } from './courier-finance-editors';
import { dateTime, methods } from './courier-finance-model';
import type { CourierFinanceState } from './courier-finance-data';
import { asMoney, moneyInput } from './courier-finance-values';

export function CourierFuel({ finance }: { finance: CourierFinanceState }) {
  const {
    client, userId, initialRecord, quick, act, shiftOptions, registerHistoryTabs, fuel, busy,
    financeScreen, setFinanceScreen, fuelShiftId, setFuelShiftId, fuelMethod, setFuelMethod
  } = finance;
  return <>
    {!quick && <h2>Combustible</h2>}
    {!quick && !initialRecord && registerHistoryTabs}
    {financeScreen === 'register' && <>
    <p>Las recargas se registran aparte y cuentan una sola vez en los reportes.</p>
    <form className="courier-form" onSubmit={(event) => { event.preventDefault(); const form = event.currentTarget; const data = new FormData(form);
      void act(async () => { const { error } = await client.from('courier_fuel').insert({ user_id: userId,
        amount: moneyInput(data.get('amount')), liters: String(data.get('liters') ?? '') || null,
        odometer_km: String(data.get('odometer_km') ?? '') || null, full_tank: data.get('full_tank') === 'on',
        shift_id: fuelShiftId || null, payment_method: fuelMethod,
        cash_paid: fuelMethod === 'cash' ? moneyInput(data.get('cash_paid'), true) : null,
        notes: String(data.get('notes') ?? ''),
      }); if (error) throw error; form.reset(); }, 'Recarga guardada.'); }}>
      <AppLabel>Importe (PEN)<AppInput name="amount" type="number" min="0.01" step="0.01" required /></AppLabel>
      <AppLabel>Litros<AppInput name="liters" type="number" min="0.001" step="0.001" /></AppLabel>
      <AppLabel>Odómetro (km)<AppInput name="odometer_km" type="number" min="0" step="0.1" /></AppLabel>
      <AppSelect label="Jornada" name="shift" value={fuelShiftId} options={shiftOptions} onValueChange={setFuelShiftId} />
      <AppSelect label="Método" name="method" value={fuelMethod} options={methods} onValueChange={setFuelMethod} />
      {fuelMethod === 'cash' && <AppLabel>Efectivo entregado<AppInput name="cash_paid" type="number" min="0" step="0.01" /></AppLabel>}
      <AppLabel className="courier-check"><AppCheckbox name="full_tank" /> Tanque lleno</AppLabel>
      <AppLabel>Notas<AppInput name="notes" maxLength={500} /></AppLabel>
      <button disabled={busy}>Guardar recarga</button>
    </form>
    </>}
    {financeScreen === 'history' && (fuel.length === 0 ? <div className="empty-state"><p>Aún no hay recargas.</p>
      <button type="button" onClick={() => setFinanceScreen('register')}>Registrar la primera</button></div> : <ul className="courier-list">{fuel.filter(item => !initialRecord || item.id === initialRecord).map((item) => <li key={item.id}>
      <strong>{asMoney(item.amount)} · {item.liters ?? '—'} L</strong>
      <p>{dateTime.format(new Date(item.occurred_at))} · {item.odometer_km ?? '—'} km · {item.full_tank ? 'Tanque lleno' : 'Recarga parcial'}</p>
      <FuelEditor expanded={!!initialRecord} item={item} busy={busy} onSave={(data, method) => void act(async () => {
        const { error } = await client.from('courier_fuel').update({ amount: moneyInput(data.get('amount')),
          liters: String(data.get('liters') ?? '') || null, odometer_km: String(data.get('odometer_km') ?? '') || null,
          payment_method: method, cash_paid: method === 'cash' ? moneyInput(data.get('cash_paid'), true) : null,
          full_tank: data.get('full_tank') === 'on', notes: String(data.get('notes') ?? ''),
        }).eq('id', item.id); if (error) throw error;
      }, 'Recarga actualizada.')} />
    </li>)}</ul>)}
  </>;
}
