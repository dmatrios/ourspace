'use client';

export type MainTab = 'overview' | 'movements' | 'couple' | 'more';

function moveMonth(month: string, distance: number) {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + distance);
  return date.toISOString().slice(0, 7);
}

export function LavenderMonthPicker({ month, onMonth }: { month: string; onMonth: (month: string) => void }) {
  const label = new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(`${month}-01T00:00:00Z`));
  return <div className="lav-month" role="group" aria-label="Mes del historial">
    <button type="button" aria-label="Mes anterior" onClick={() => onMonth(moveMonth(month, -1))}><LavenderIcon name="back" /></button>
    <strong>{label.charAt(0).toUpperCase() + label.slice(1)}</strong>
    <button type="button" aria-label="Mes siguiente" onClick={() => onMonth(moveMonth(month, 1))}><LavenderIcon name="chevron" /></button>
  </div>;
}

export function LavenderIcon({ name, size = 22 }: { name: 'home' | 'list' | 'heart' | 'more' | 'chevron' | 'back' | 'scooter' | 'goal' | 'chat' | 'tasks' | 'book' | 'calendar' | 'wallet' | 'sparkles'; size?: number }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true as const };
  const paths: Record<typeof name, React.ReactNode> = {
    home: <><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" /></>,
    list: <><path d="M9 6h12M9 12h12M9 18h12" /><circle cx="4" cy="6" r="1" /><circle cx="4" cy="12" r="1" /><circle cx="4" cy="18" r="1" /></>,
    heart: <path d="M20.8 8.6c0 4.4-8.8 11-8.8 11s-8.8-6.6-8.8-11a5 5 0 0 1 8.8-3.2 5 5 0 0 1 8.8 3.2z" />,
    more: <><circle cx="4" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="20" cy="12" r="1.5" /></>,
    chevron: <path d="m9 5 7 7-7 7" />,
    back: <path d="m15 5-7 7 7 7" />,
    scooter: <><circle cx="5" cy="18" r="2" /><circle cx="19" cy="18" r="2" /><path d="M7 18h6l3-7h3l2 7M5 14l3-4h6l-2 5M14 5h4l2 3" /></>,
    goal: <><circle cx="11" cy="13" r="8" /><circle cx="11" cy="13" r="4" /><path d="m11 13 9-9m-4 0h4v4" /></>,
    chat: <path d="M21 11a8 8 0 0 1-8 8H4l2-4a8 8 0 1 1 15-4z" />,
    tasks: <><rect x="3" y="4" width="18" height="17" rx="2" /><path d="m7 12 3 3 7-7" /></>,
    book: <><path d="M12 20c-2-2-5-2-9-2V4c4 0 7 0 9 2 2-2 5-2 9-2v14c-4 0-7 0-9 2zM12 6v14" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4M17 3v4M3 10h18" /></>,
    wallet: <><rect x="3" y="6" width="18" height="15" rx="2" /><path d="M3 10h18M16 15h2" /></>,
    sparkles: <><path d="m12 2 1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8zM20 18v4M18 20h4" /></>,
  };
  return <svg {...common}>{paths[name]}</svg>;
}

const tabs: { id: MainTab; label: string; icon: Parameters<typeof LavenderIcon>[0]['name'] }[] = [
  { id: 'overview', label: 'Inicio', icon: 'home' },
  { id: 'movements', label: 'Movimientos', icon: 'list' },
  { id: 'couple', label: 'Pareja', icon: 'heart' },
  { id: 'more', label: 'Más', icon: 'more' },
];

export function LavenderTabBar({ active, onNavigate }: { active: MainTab; onNavigate: (tab: MainTab) => void }) {
  return <nav className="lav-tabbar" aria-label="Navegación principal">{tabs.map((tab) =>
    <button type="button" key={tab.id} className="lav-tab" aria-current={active === tab.id ? 'page' : undefined}
      onClick={() => onNavigate(tab.id)}><LavenderIcon name={tab.icon} size={25} /><span>{tab.label}</span></button>)}</nav>;
}

export function LavenderBrand() {
  return <span className="lav-brand"><span className="lav-brand-mark" aria-hidden="true"><i /><i /></span>OurSpace</span>;
}
