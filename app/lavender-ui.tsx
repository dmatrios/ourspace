'use client';

import styles from './design/navigation.module.css';

export type MainTab = 'overview' | 'movements' | 'courier' | 'planner' | 'couple' | 'more';
export type HouseTab = 'home' | 'decor' | 'avatar' | 'story';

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

export function LavenderIcon({ name, size = 22 }: { name: 'settings' | 'clock' | 'pause' | 'stop' | 'photo' | 'fuel' | 'search' | 'filter' | 'home' | 'list' | 'heart' | 'more' | 'chevron' | 'back' | 'scooter' | 'goal' | 'chat' | 'tasks' | 'book' | 'calendar' | 'wallet' | 'sparkles' | 'finance' | 'profile' | 'sofa' | 'cart' | 'plus' | 'play' | 'pie' | 'bell' | 'car' | 'up' | 'down' | 'info' | 'layers' | 'people' | 'odometer' | 'cash' | 'check'; size?: number }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true as const };
  const paths: Record<typeof name, React.ReactNode> = {
    settings: <><circle cx="12" cy="12" r="3" /><path d="m10 2-1 3-2 1-3-1-2 4 2 2v2l-2 2 2 4 3-1 2 1 1 3h4l1-3 2-1 3 1 2-4-2-2v-2l2-2-2-4-3 1-2-1-1-3z" /></>,
    clock: <><circle cx="12" cy="13" r="9" /><path d="M12 8v5l3 2M10 1h4" /></>,
    pause: <><circle cx="12" cy="12" r="10" /><path d="M9 8v8m6-8v8" /></>,
    stop: <rect x="4" y="4" width="16" height="16" rx="3" />,
    photo: <><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="8" cy="8" r="2" /><path d="m3 17 5-5 4 4 5-6 4 4" /></>,
    fuel: <path d="M4 21V4a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v17M4 10h10M2 21h14M14 13h2a2 2 0 0 1 2 2v3a2 2 0 0 0 4 0V8l-4-4m4 6h-3V6" />,
    search: <><circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" /></>,
    filter: <path d="M3 4h18l-7 8v8l-4-2v-6z" />,
    cart: <><path d="M2 4h3l3 12h12l2-9H6" /><circle cx="9" cy="20" r="1" /><circle cx="18" cy="20" r="1" /></>,
    plus: <path d="M4 12h16M12 4v16" />,
    play: <path d="M6 3v18l15-9z" />,
    pie: <><circle cx="12" cy="12" r="10" /><path d="M12 2v10h10" /></>,
    bell: <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4M12 2V1" />,
    car: <path d="M4 17v3h2v-3h12v3h2v-3h1v-6l-3-6H6l-3 6v6zM4 11h16M6 14h2m8 0h2" />,
    up: <path d="M12 21V3m-8 8 8-8 8 8" />,
    down: <path d="M12 3v18m-8-8 8 8 8-8" />,
    info: <><circle cx="12" cy="12" r="10" /><path d="M12 11v6m0-10v.2" /></>,
    layers: <path d="m2 8 10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5" />,
    people: <><circle cx="9" cy="7" r="4" /><path d="M2 21v-2c0-6 14-6 14 0v2M16 3a4 4 0 0 1 0 8m2 3c3 1 4 3 4 7" /></>,
    odometer: <path d="M3 19a10 10 0 1 1 18 0M12 15l5-6M5 13h1m6-6v1m6 5h1" />,
    cash: <><rect x="2" y="5" width="20" height="14" rx="2" /><circle cx="12" cy="12" r="3" /><path d="M5 9h1m12 6h1" /></>,
    check: <path d="m4 12 5 5 11-11" />,
    finance: <path d="M5 20v-6m7 6V9m7 11V4" strokeWidth="3" />,
    profile: <><circle cx="12" cy="7" r="4" /><path d="M4 20v-1c0-4 4-6 8-6s8 2 8 6v1z" /></>,
    sofa: <path d="M5 12V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v4M5 12a2 2 0 0 0-3 2v4h20v-4a2 2 0 0 0-3-2l-1 3H6zM5 18v2m14-2v2" />,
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
  { id: 'movements', label: 'Finanzas', icon: 'finance' },
  { id: 'courier', label: 'Reparto', icon: 'layers' },
  { id: 'planner', label: 'Agenda', icon: 'calendar' },
  { id: 'couple', label: 'Pareja', icon: 'people' },
];

const houseTabs = [
  { id: 'home', label: 'Casa', icon: 'home' },
  { id: 'decor', label: 'Decoración', icon: 'sofa' },
  { id: 'avatar', label: 'Avatar', icon: 'profile' },
  { id: 'story', label: 'Historia', icon: 'book' },
] as const;

export function isHouseTab(tab: string): tab is HouseTab {
  return houseTabs.some(item => item.id === tab);
}

export function LavenderTabBar({ active, onNavigate, house }: {
  active: MainTab;
  onNavigate: (tab: MainTab | HouseTab) => void;
  house?: HouseTab;
}) {
  return <nav className={styles.dock} data-os-dock data-house={house ? '' : undefined}
    aria-label={house ? 'Espacios de la casa' : 'Navegación principal'}>
    {(house ? houseTabs : tabs).map(tab =>
      <button type="button" key={tab.id} className={styles.tab}
        aria-current={(house ?? active) === tab.id ? 'page' : undefined}
        onClick={() => onNavigate(tab.id)}><LavenderIcon name={tab.icon} size={24} /><span>{tab.label}</span></button>)}
  </nav>;
}

export function LavenderBrand() {
  return <span className={styles.brand}><span className={styles.mark} aria-hidden="true"><i /><i /></span>OurSpace</span>;
}
