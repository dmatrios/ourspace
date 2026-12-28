import type { Expense } from './courier-finance-model';
import { limaDay } from '../lib/income-target';

export type Recurring = { id: string; category_id: string; description: string; amount: string; cadence: 'weekly' | 'monthly'; anchor_date: string; active: boolean };

const currency = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });
export const asMoney = (value: string | number | null) => currency.format(Number(value ?? 0));
export const cents = (value: string | number) => { const [whole, fraction = ''] = String(value).split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0').slice(0, 2)); };
export const moneyInput = (value: FormDataEntryValue | null, optional = false) => {
  const raw = String(value ?? '').trim();
  if (optional && !raw) return null;
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(raw)) throw new Error('Escribe un importe válido con hasta dos decimales.');
  return raw;
};
export const today = () => limaDay(new Date().toISOString());
export const paidDate = (value: string) => new Date(`${value}T12:00:00-05:00`).toISOString();
export const fromLimaDateTime = (value: string) => {
  const date = new Date(`${value}:00-05:00`);
  return Number.isFinite(date.getTime()) ? date.toISOString() : '';
};

export function nextDue(rule: Recurring, payments: Expense[]) {
  let date = new Date(`${rule.anchor_date}T12:00:00Z`);
  for (let count = 0; count < 1200; count++) {
    if (!payments.some((payment) => payment.recurring_id === rule.id && payment.due_date === date.toISOString().slice(0, 10)))
      return date.toISOString().slice(0, 10);
    if (rule.cadence === 'weekly') date.setUTCDate(date.getUTCDate() + 7);
    else {
      const anchorDay = Number(rule.anchor_date.slice(8));
      const year = date.getUTCFullYear(); const month = date.getUTCMonth() + 1;
      date = new Date(Date.UTC(year, month, Math.min(anchorDay, new Date(Date.UTC(year, month + 1, 0)).getUTCDate()), 12));
    }
  }
  return date.toISOString().slice(0, 10);
}
