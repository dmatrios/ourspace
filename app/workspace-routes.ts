import type { MainTab } from './lavender-ui';

export type WorkspaceTab = MainTab | 'movementHistory' | 'home' | 'story' | 'avatar' | 'decor' | 'tasks' | 'taskNew' | 'calendar'
  | 'goals' | 'chat' | 'expenses' | 'courier' | 'courierAgenda' | 'cycle' | 'lists' | 'wishes' | 'shopping' | 'kitchen' | 'planner' | 'financePlanning' | 'incomeTarget' | 'debtsFunds' | 'reminders' | 'account' | 'appearance';
export const navigationGroups: { label: string; items: { tab: WorkspaceTab; label: string }[] }[] = [
  { label: 'Tu día', items: [
    { tab: 'overview', label: 'Inicio' }, { tab: 'movements', label: 'Movimientos' }, { tab: 'movementHistory', label: 'Historial de movimientos' }, { tab: 'couple', label: 'Pareja' }, { tab: 'more', label: 'Más' }, { tab: 'tasks', label: 'Tareas' },
    { tab: 'taskNew', label: 'Agendar' }, { tab: 'planner', label: 'Mi planificador' }, { tab: 'calendar', label: 'Google Calendar' },
    { tab: 'reminders', label: 'Recordatorios' },
    { tab: 'cycle', label: 'Calendario del ciclo' },
  ] },
  { label: 'Su espacio', items: [
    { tab: 'home', label: 'Casa' }, { tab: 'story', label: 'Su historia' },
    { tab: 'avatar', label: 'Mi avatar' }, { tab: 'decor', label: 'Decoración' },
    { tab: 'goals', label: 'Metas' }, { tab: 'chat', label: 'Chat' },
    { tab: 'lists', label: 'Antojos' }, { tab: 'wishes', label: 'Wishlist' }, { tab: 'shopping', label: 'Compras' },
    { tab: 'kitchen', label: 'Comidas' },
  ] },
  { label: 'Dinero y cuenta', items: [
    { tab: 'expenses', label: 'Gastos' }, { tab: 'financePlanning', label: 'Mis finanzas' }, { tab: 'incomeTarget', label: 'Cuánto necesito generar' }, { tab: 'debtsFunds', label: 'Deudas y fondos' },
    { tab: 'courier', label: 'Reparto' }, { tab: 'courierAgenda', label: 'Calendario de reparto' },
    { tab: 'account', label: 'Mi cuenta' }, { tab: 'appearance', label: 'Apariencia' },
  ] },
];
export const navigation = navigationGroups.flatMap((group) => group.items);

export function mainDestination(tab: WorkspaceTab, origin: string | null): MainTab {
  if (origin === 'couple' && ['planner', 'tasks', 'taskNew', 'movements', 'movementHistory', 'shopping'].includes(tab)) return 'couple';
  if (origin === 'planner' && ['tasks', 'taskNew', 'courierAgenda', 'courier'].includes(tab)) return 'planner';
  if (origin === 'movements' && tab === 'courier') return 'movements';
  switch (tab) {
    case 'home': case 'story': case 'avatar': case 'decor': case 'goals':
    case 'chat': case 'lists': case 'wishes': case 'kitchen': case 'couple': return 'couple';
    case 'expenses': case 'movementHistory': case 'movements': case 'financePlanning':
    case 'incomeTarget': case 'debtsFunds': return 'movements';
    case 'tasks': case 'taskNew': case 'planner': case 'calendar': case 'reminders': return 'planner';
    case 'courier': case 'courierAgenda': return 'courier';
    case 'overview': return 'overview';
    default: return 'more';
  }
}
