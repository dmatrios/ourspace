'use client';

import { CourierReceipt } from './courier-receipt';
import { AppSelect } from './ui-fields';
import { ReceiptEditor } from './courier-finance-editors';
import { dateTime, methods, shiftAt } from './courier-finance-model';
import { clearCourierDraft, saveCourierDraft } from '../lib/courier-draft';
import type { CourierFinanceState } from './courier-finance-data';
import { asMoney, cents, moneyInput, fromLimaDateTime } from './courier-finance-values';

export function CourierReceipts({ finance }: { finance: CourierFinanceState }) {
  const {
    client, userId, platforms, shifts, initialShiftId, initialRecord, quick, cashMargin, act,
    shiftOptions, registerHistoryTabs, receipts, busy, setMessage, receiptDraft, setReceiptDraft,
    receiptVersion, setReceiptVersion, financeScreen, setFinanceScreen
  } = finance;
  return <>
    {!quick && <h2>Cobros de pedidos</h2>}
    {!quick && !initialRecord && registerHistoryTabs}
    {financeScreen === 'register' && <CourierReceipt key={receiptVersion} platforms={platforms} shifts={shifts} shiftOptions={shiftOptions}
      draft={receiptDraft} initialShiftId={initialShiftId} margin={cashMargin} busy={busy}
      onDraft={form => { saveCourierDraft(userId, 'receipt', form); setMessage('Borrador guardado por 7 días.'); }}
      onSave={(form, timestamp) => {
        const data = new FormData(form);
        void act(async () => {
          const { error } = await client.from('courier_receipts').insert({
            user_id: userId, platform_id: data.get('platform'), shift_id: data.get('shift') || null,
            amount: moneyInput(data.get('amount')), occurred_at: timestamp, payment_method: data.get('method'),
            cash_received: data.get('method') === 'cash' ? moneyInput(data.get('cash_received'), true) : null,
            description: String(data.get('description') ?? '').trim(),
          });
          if (error) throw error;
          clearCourierDraft(userId, 'receipt');
          setReceiptDraft(null);
          setReceiptVersion(value => value + 1);
        }, 'Cobro registrado.');
      }} />}
    {financeScreen === 'history' && (receipts.length === 0 ? <div className="empty-state"><p>Aún no hay cobros.</p>
      <button type="button" onClick={() => setFinanceScreen('register')}>Registrar el primero</button></div> : <ul className="courier-list">{receipts.filter(item => !initialRecord || item.id === initialRecord).map((item) => <li key={item.id}>
      <strong>{asMoney(item.amount)} · {methods.find((method) => method.value === item.payment_method)?.label}</strong>
      <p>{dateTime.format(new Date(item.occurred_at))} · {platforms.find((p) => p.id === item.platform_id)?.name} · {item.shift_id ? 'Vinculado a jornada' : 'Sin jornada'}
        {item.cash_received ? ` · Vuelto ${asMoney((cents(item.cash_received) - cents(item.amount)) / 100)}` : ''}
        {item.entered_by && item.entered_by !== userId ? ' · Registrado por tu pareja' : ''}</p>
      {!item.shift_id && <AppSelect label="Asociar a jornada" name={`receipt-${item.id}`} value="" options={shiftOptions.filter((option) =>
        option.value && shifts.some((s) => s.id === option.value && s.platform_id === item.platform_id && shiftAt(s, item.occurred_at)))}
        onValueChange={(value) => void act(async () => {
        const { error } = await client.from('courier_receipts').update({ shift_id: value }).eq('id', item.id); if (error) throw error;
      }, 'Cobro asociado a la jornada.')} />}
      <ReceiptEditor expanded={!!initialRecord} item={item} shifts={shifts} busy={busy} onSave={(data, method, chosenShift) => void act(async () => {
        const { error } = await client.from('courier_receipts').update({ amount: moneyInput(data.get('amount')),
          payment_method: method, shift_id: chosenShift || null,
          occurred_at: fromLimaDateTime(String(data.get('occurred_at'))),
          cash_received: method === 'cash' ? moneyInput(data.get('cash_received'), true) : null,
          description: String(data.get('description') ?? '').trim(),
        }).eq('id', item.id); if (error) throw error;
      }, 'Cobro actualizado.')} />
    </li>)}</ul>)}
  </>;
}
