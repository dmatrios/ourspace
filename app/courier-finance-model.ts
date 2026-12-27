export type Shift = { id: string; platform_id: string; started_at: string; ended_at: string | null; status: string };

export type Category = { id: string; name: string; kind: 'operational' | 'personal'; active: boolean };

export type Receipt = { id: string; platform_id: string; shift_id: string | null; amount: string; payment_method: string;
  cash_received: string | null; description: string; occurred_at: string; entered_by: string | null };

export type Expense = { id: string; category_id: string; shift_id: string | null; amount: string; description: string;
  occurred_at: string; payment_method: string | null; cash_paid: string | null; ruc: string | null; notes: string;
  recurring_id: string | null; due_date: string | null; entered_by: string | null; paid_with_ruc: boolean };

export type Fuel = { id: string; shift_id: string | null; amount: string; liters: string | null; odometer_km: string | null;
  full_tank: boolean; occurred_at: string; payment_method: string | null; cash_paid: string | null; notes: string };

export const dateTime = new Intl.DateTimeFormat('es-PE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Lima' });

export const methods = [{ value: 'cash', label: 'Efectivo' }, { value: 'yape', label: 'Yape' },
  { value: 'plin', label: 'Plin' }, { value: 'card', label: 'Tarjeta' }];

export const limaDateTime = (value: Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit',
  day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(value).replace(' ', 'T').slice(0, 16);

export const shiftAt = (shift: Shift, occurredAt: string) => new Date(occurredAt).getTime() >= new Date(shift.started_at).getTime()
  && new Date(occurredAt).getTime() <= new Date(shift.ended_at ?? new Date()).getTime();
