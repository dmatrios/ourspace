'use client';

import { useMemo, useState } from 'react';
import { nextDay, periodBounds } from '../lib/finance-plan';
import { GlassButton, GlassCard, GlassSelector, GlassSkeleton } from './design/components';
import { LavenderIcon } from './lavender-ui';
import { moneyFromCents } from './lavender-money';
import { LoadError } from './load-state';
import { scopes, type Movement, type Period, type Scope } from './movement-data';
import styles from './movement-history.module.css';

const dateFormat = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const iconByCategory = {
  food: 'cart', home: 'home', transport: 'car', salary: 'wallet', earning: 'scooter',
  fuel: 'odometer', receipt: 'cash', health: 'heart', fun: 'sparkles', sale: 'cart', gift: 'heart',
} as const;
const types = [
  { value: 'all', label: 'Todos' }, { value: 'income', label: 'Ingresos' },
  { value: 'expense', label: 'Gastos' }, { value: 'cash', label: 'Cobros' },
] as const;
const normalize = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const dayTitle = (day: string, today: string) => {
  const prefix = day === today ? 'Hoy, ' : day === nextDay(today, -1) ? 'Ayer, ' : '';
  return prefix + dateFormat.format(new Date(day + 'T12:00:00Z'));
};

function Summary({ rows, work }: { rows: Movement[]; work: boolean }) {
  let income = 0;
  let expenses = 0;
  let net = 0;
  let cash = 0;
  for (const row of rows) {
    if (row.kind === 'income') income += row.amount;
    if (row.kind === 'expense') expenses += row.amount;
    if (row.kind === 'cash') cash += row.amount;
    if (row.scope === 'work' && row.kind !== 'cash' && !row.personalCost) {
      net += row.kind === 'income' ? row.amount : -row.amount;
    }
  }
  return <GlassCard className={styles.summary}>
    <div className={styles.totals}>
      <div data-kind="income"><LavenderIcon name="up" /><span>Ingresos<strong>{moneyFromCents(income)}</strong></span></div>
      <div data-kind="expense"><LavenderIcon name="down" /><span>Gastos<strong>{moneyFromCents(expenses)}</strong></span></div>
    </div>
    <small>{rows.length} {rows.length === 1 ? 'movimiento' : 'movimientos'} · Saldo {moneyFromCents(income - expenses)}</small>
    {work && <small>Neto operativo de Reparto {moneyFromCents(net)}{cash > 0 && ' · Cobros fuera del saldo ' + moneyFromCents(cash)}</small>}
  </GlassCard>;
}

function DayRows({ rows, today, onOpen }: { rows: Movement[]; today: string; onOpen: (row: Movement) => void }) {
  const groups = new Map<string, Movement[]>();
  for (const row of rows) {
    const group = groups.get(row.day);
    if (group) group.push(row);
    else groups.set(row.day, [row]);
  }
  return <>{Array.from(groups, ([day, items]) => <section key={day} className={styles.day}>
    <h2>{dayTitle(day, today)}</h2>
    {items.map(row => <button type="button" key={row.id} className={styles.row} data-kind={row.kind} onClick={() => onOpen(row)}>
      <span className={styles.icon}><LavenderIcon name={iconByCategory[row.category as keyof typeof iconByCategory] ?? 'layers'} /></span>
      <span><strong>{row.description}</strong><small>{scopes.find(item => item.value === row.scope)?.label}
        {row.scope === 'work' && ' · ' + row.label}</small></span>
      <strong>{row.kind === 'cash' ? '' : row.kind === 'income' ? '+' : '−'}{moneyFromCents(row.amount)}</strong>
    </button>)}
  </section>)}</>;
}

export function MovementHistory({ today, scope, onScope, period, onPeriod, rows, onRetry, onOpen, onRegister, onBack, onTools }: {
  today: string; scope: Scope; onScope: (scope: Scope) => void; period: Period; onPeriod: (period: Period) => void;
  rows: Movement[] | 'error' | null; onRetry: () => void; onOpen: (row: Movement) => void; onRegister: () => void;
  onBack: () => void; onTools: (tool: 'financePlanning' | 'debtsFunds' | 'shopping' | 'incomeTarget' | 'courier') => void;
}) {
  const [search, setSearch] = useState(false);
  const [filters, setFilters] = useState(false);
  const [text, setText] = useState('');
  const [type, setType] = useState<KindFilter>('all');
  const [category, setCategory] = useState('');
  const [limit, setLimit] = useState(50);
  const month = periodBounds(period.start, 'month');
  const isMonth = month.start === period.start && month.end === period.end;
  const work = scope === 'all' || scope === 'work';
  const items = Array.isArray(rows) ? rows : null;
  const options = useMemo(() => new Map(items?.map(row => [row.category, row.label])), [items]);
  const visible = useMemo(() => {
    const query = normalize(text.trim());
    return items?.filter(row => (type === 'all' || row.kind === type) && (!category || category === row.category)
      && (!query || normalize(row.description + ' ' + row.label).includes(query))) ?? [];
  }, [items, type, category, text]);
  function changePeriod(next: Period) {
    setCategory('');
    setLimit(50);
    onPeriod(next);
  }
  function clear() {
    setCategory('');
    setText('');
    setType('all');
    setLimit(50);
  }
  const filtered = Boolean(category || text || type !== 'all');
  return <section className={styles.history}>
    <header className={styles.header}>
      <GlassButton variant="icon" aria-label="Volver" onClick={onBack}><LavenderIcon name="back" /></GlassButton>
      <h1>Movimientos</h1>
      <GlassButton variant="icon" aria-label="Buscar movimientos" aria-pressed={search} onClick={() => {
        if (search) setText('');
        setSearch(!search);
      }}><LavenderIcon name="search" /></GlassButton>
      <GlassButton variant="icon" aria-label="Filtros y herramientas" aria-pressed={filters} onClick={() => setFilters(!filters)}>
        <LavenderIcon name="filter" />
      </GlassButton>
    </header>
    <GlassSelector label="Ámbito de movimientos" options={[...scopes]} value={scope} onChange={value => {
      setCategory('');
      if (value !== 'work' && value !== 'all' && type === 'cash') setType('all');
      setLimit(50);
      onScope(value);
    }} />
    {search && <input type="search" autoFocus aria-label="Buscar por descripción o categoría" placeholder="Buscar descripción o categoría"
      value={text} onChange={event => { setText(event.target.value); setLimit(50); }} />}
    <label className={styles.period}><LavenderIcon name="calendar" />
      <input type="month" aria-label="Mes del historial" value={period.start.slice(0, 7)} onChange={event => {
        if (event.target.value) changePeriod(periodBounds(event.target.value + '-01', 'month'));
      }} />
    </label>
    {filters && <GlassCard className={styles.filters}>
      <label>Desde<input type="date" max={nextDay(period.end, -1)} value={period.start} onChange={event => {
        if (event.target.value && event.target.value < period.end) changePeriod({ ...period, start: event.target.value });
      }} /></label>
      <label>Hasta<input type="date" min={period.start} value={nextDay(period.end, -1)} onChange={event => {
        if (event.target.value >= period.start) changePeriod({ ...period, end: nextDay(event.target.value, 1) });
      }} /></label>
      <label>Categoría<select value={category} onChange={event => { setCategory(event.target.value); setLimit(50); }}>
        <option value="">Todas las categorías</option>
        {Array.from(options, ([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <div className={styles.tools}>
        <button type="button" onClick={() => onTools('financePlanning')}>Planes y presupuestos</button>
        <button type="button" onClick={() => onTools('debtsFunds')}>Deudas y fondos</button>
        <button type="button" onClick={() => onTools('incomeTarget')}>Objetivo mensual</button>
        <button type="button" onClick={() => onTools('shopping')}>Compras</button>
        <button type="button" onClick={() => onTools('courier')}>Reparto y reportes</button>
      </div>
    </GlassCard>}
    {!isMonth && <button className={styles.link} type="button" onClick={() => changePeriod(month)}>
      {dayTitle(period.start, today)} – {dayTitle(nextDay(period.end, -1), today)} · Ver mes completo
    </button>}
    {rows === 'error' ? <LoadError onRetry={onRetry}>No pudimos consultar todas las fuentes del periodo. Reintenta para ver el saldo completo.</LoadError>
      : !items ? <GlassSkeleton label="Cargando movimientos" rows={[[48, 46, 46], [20, 46], [34, 100], [52, 12, 50, 24], [52, 12, 50, 24]]} />
      : <>
        <Summary rows={items} work={work && items.some(row => row.scope === 'work')} />
        <div className={styles.types} role="group" aria-label="Tipo de movimiento">
          {types.filter(item => item.value !== 'cash' || work && items.some(row => row.kind === 'cash')).map(item =>
            <button key={item.value} type="button" aria-pressed={type === item.value} onClick={() => { setType(item.value); setLimit(50); }}>
              {item.label}
            </button>)}
        </div>
        {filtered && <div className={styles.results}><span>{visible.length} {visible.length === 1 ? 'resultado' : 'resultados'}{category && ' · ' + options.get(category)}</span>
          <button className={styles.link} type="button" onClick={clear}>Limpiar filtros</button></div>}
        {visible.length ? <DayRows rows={visible.slice(0, limit)} today={today} onOpen={onOpen} />
          : <GlassCard>{filtered ? 'Sin coincidencias para estos filtros.' : 'Sin movimientos en este periodo.'}</GlassCard>}
        {limit < visible.length && <GlassButton variant="secondary" onClick={() => setLimit(limit + 50)}>Ver más</GlassButton>}
      </>}
    <GlassButton className={styles.register} onClick={onRegister}><LavenderIcon name="plus" />Registrar movimiento</GlassButton>
  </section>;
}

type KindFilter = typeof types[number]['value'];
