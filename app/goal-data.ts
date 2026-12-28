import type { connect } from '../lib/supabase';
import { cents } from '../lib/finance-plan';
import { moneyFromCents } from './lavender-money';

export type GoalClient = NonNullable<ReturnType<typeof connect>>;
export type GoalType = 'savings' | 'steps' | 'mixed' | 'numeric';
export type Step = { title: string; done: boolean };
export type SharedGoal = {
  id: string; space_id: string | null; title: string; description: string; unit: string;
  target_value: number | string; current_value: number | string; due_on: string | null;
  revision: number; created_at: string; created_by?: string | null;
  kind?: GoalType; steps?: Step[]; illustration?: string | null; fund_id?: string | null;
  has_photo?: boolean; photo?: string | null;
};
export type GoalEvent = { id: string; goal_id: string; author_id: string | null; amount: number; unit: string; created_at: string };
export type GoalFund = { id: string; name: string; space_id: string | null; active: boolean; balance: number };

export const units = ['soles', 'días', 'veces', 'horas', 'pasos', 'kilómetros', 'libros', 'porcentaje'];
export const kinds = [
  { value: 'savings', label: 'Ahorro' }, { value: 'steps', label: 'Pasos' },
  { value: 'mixed', label: 'Mixta' }, { value: 'numeric', label: 'Otra unidad' },
] as const;

export function goalType(goal: SharedGoal): GoalType {
  return !goal.kind || goal.kind === 'numeric' ? goal.unit === 'soles' ? 'savings' : 'numeric' : goal.kind;
}

export function stepCount(goal: SharedGoal) {
  return goal.steps?.filter(item => item.done).length ?? 0;
}

export function goalPercent(goal: SharedGoal) {
  const amount = Number(goal.target_value) > 0 ? Math.min(1, Number(goal.current_value) / Number(goal.target_value)) : 0;
  const progress = goal.kind === 'mixed' ? (amount + stepCount(goal) / Math.max(1, goal.steps?.length ?? 0)) / 2 : amount;
  return progress >= 1 ? 100 : Math.min(99, Math.round(progress * 100));
}

export function activeGoals(goals: SharedGoal[], spaceId: string | null) {
  return goals.filter(goal => goal.space_id === spaceId && goalPercent(goal) < 100)
    .sort((a, b) => (a.due_on ?? '9999').localeCompare(b.due_on ?? '9999') || a.id.localeCompare(b.id));
}

export function overallGoalPercent(goals: SharedGoal[]) {
  const shared = goals.filter(goal => goal.space_id);
  return shared.length ? Math.round(shared.reduce((sum, goal) => sum + goalPercent(goal), 0) / shared.length) : 0;
}

export function amount(value: number | string, unit: string) {
  return unit === 'soles' ? moneyFromCents(cents(value)) : Number(value).toLocaleString('es-PE');
}

export const illustrations = [
  ['home', 'Departamento', 'Vivienda', 'casa vivienda departamento mudanza apartamento piso'],
  ['beach', 'Playa', 'Viajes', 'playa mar vacaciones'],
  ['cusco', 'Cusco', 'Viajes', 'cusco cuzco machu picchu'],
  ['plane', 'Avión', 'Viajes', 'viaje avion vuelo viajar'],
  ['laptop', 'Laptop', 'Tecnología', 'laptop computadora macbook pc ordenador'],
  ['phone', 'Teléfono', 'Tecnología', 'celular telefono iphone movil'],
  ['scooter', 'Moto', 'Transporte', 'moto scooter transporte vehiculo'],
  ['washer', 'Lavadora', 'Hogar', 'lavadora ropa hogar'],
  ['dinner', 'Cena', 'Hogar', 'cena restaurante aniversario comida'],
] as const;

export function normalize(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function suggest(title: string) {
  const words = normalize(title).split(/\W+/);
  return illustrations.find(([, , , tags]) => tags.split(' ').some(tag => words.includes(tag)))?.[0] ?? 'beach';
}

export function picture(goal: SharedGoal) {
  if (goal.photo) return goal.photo;
  if (goal.has_photo) return undefined;
  const id = illustrations.find(([key]) => key === goal.illustration)?.[0] ?? suggest(goal.title);
  return '/goals/' + id + '.webp';
}
