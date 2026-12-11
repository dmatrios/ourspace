'use client';

import { Modal } from '@mantine/core';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { connect } from '../lib/supabase';
import { allRows } from '../lib/supabase-pages';
import { eachDay, findConflicts, monthStart, nextMonth, shiftDay, weekStart, type PlannerEntry, type Recurrence } from '../lib/planner';
import { agendaItems, type AgendaItem, type PlannerTask, type ShiftPlan, type WorkShift } from '../lib/planner-sources';
import { AppInput, AppSelect, AppTimeInput } from './ui-fields';
import { LoadingState, LoadError } from './load-state';
import { LavenderIcon } from './lavender-ui';
import { confirmAction } from './confirm-action';

type Client = NonNullable<ReturnType<typeof connect>>;
type Category = { id: string; owner_id: string; space_id: string | null; name: string; color: string | null };
type EntryScope = 'personal' | 'shared';
type Scope = EntryScope | 'work';
type View = 'month' | 'week' | 'day';
type Section = 'agenda' | 'categories' | 'templates';
type Draft = { id: string | null; title: string; day: string; start: string; end: string; categoryId: string;
  recurrence: Recurrence; until: string; scope: EntryScope };
const recurrenceOptions = [{ value: 'none', label: 'No repetir' }, { value: 'daily', label: 'Cada día' },
  { value: 'weekly', label: 'Cada semana' }, { value: 'monthly', label: 'Cada mes' }];
const dateLabel = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const fullLabel = new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const monthLabel = new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric', timeZone: 'UTC' });
function label(day: string, formatter = dateLabel) { return formatter.format(new Date(`${day}T12:00:00Z`)); }
function todayLima() { return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
function freshDraft(day: string, scope: EntryScope): Draft {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Lima', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  const start = Math.min(hour + 1, 22);
  return { id: null, title: '', day, start: `${String(start).padStart(2, '0')}:00`, end: `${String(start + 1).padStart(2, '0')}:00`,
    categoryId: '', recurrence: 'none', until: '', scope };
}
function entryDraft(entry: PlannerEntry): Draft {
  return { id: entry.id, title: entry.title, day: entry.starts_on ?? todayLima(), start: entry.start_time.slice(0, 5),
    end: entry.end_time.slice(0, 5), categoryId: entry.category_id ?? '', recurrence: entry.recurrence,
    until: entry.repeat_until ?? '', scope: entry.space_id ? 'shared' : 'personal' };
}

export default function Planner({ client, userId, spaceId, canShare, tasks, onOpenTask, onOpenWork }: {
  client: Client; userId: string; spaceId: string | null; canShare: boolean;
  tasks: PlannerTask[]; onOpenTask: (id: string) => void; onOpenWork: (section: 'agenda' | 'jornadas') => void;
}) {
  const [day, setDay] = useState(todayLima);
  const [view, setView] = useState<View>('week');
  const [section, setSection] = useState<Section>('agenda');
  const [scope, setScope] = useState<Scope>('personal');
  const [entries, setEntries] = useState<PlannerEntry[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [plans, setPlans] = useState<ShiftPlan[]>([]);
  const [shifts, setShifts] = useState<WorkShift[]>([]);
  const [platforms, setPlatforms] = useState<{ id: string; name: string }[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [categoryName, setCategoryName] = useState('');
  const [categoryColor, setCategoryColor] = useState<string | null>(null);
  const [themeAccent] = useState(() => typeof document === 'undefined' ? ''
    : getComputedStyle(document.documentElement).getPropertyValue('--os-accent').trim());
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [overlapAcknowledged, setOverlapAcknowledged] = useState(false);
  const refresh = useCallback(async () => {
    try {
      const [nextEntries, nextCategories, nextPlans, nextShifts, nextPlatforms] = await Promise.all([
        allRows<PlannerEntry>(client, 'planner_entries', 'id,owner_id,space_id,category_id,title,starts_on,start_time,end_time,recurrence,repeat_until,is_template'),
        allRows<Category>(client, 'planner_categories', 'id,owner_id,space_id,name,color'),
        allRows<ShiftPlan>(client, 'courier_shift_plans', 'id,platform_id,scheduled_start_at,scheduled_end_at,status,started_shift_id'),
        allRows<WorkShift>(client, 'courier_shifts', 'id,platform_id,started_at,ended_at,status'),
        allRows<{ id: string; name: string }>(client, 'courier_platforms', 'id,name'),
      ]);
      setEntries(nextEntries); setCategories(nextCategories); setPlans(nextPlans); setShifts(nextShifts); setPlatforms(nextPlatforms); setError(false);
    } catch { setError(true); } finally { setLoaded(true); }
  }, [client]);
  useEffect(() => { const timer = window.setTimeout(() => { void refresh(); }, 0); return () => window.clearTimeout(timer); }, [refresh]);
  const visibleEntries = useMemo(() => entries.filter((entry) => scope === 'shared' ? entry.space_id === spaceId && Boolean(spaceId)
    : scope === 'personal' && entry.space_id === null && entry.owner_id === userId), [entries, scope, spaceId, userId]);
  const visibleCategories = categories.filter((category) => scope === 'shared' ? category.space_id === spaceId && Boolean(spaceId)
    : scope === 'personal' && category.space_id === null && category.owner_id === userId);
  const templates = visibleEntries.filter((entry) => entry.is_template);
  const start = view === 'day' ? day : view === 'week' ? weekStart(day) : weekStart(monthStart(day));
  const end = view === 'day' ? shiftDay(day, 1) : view === 'week' ? shiftDay(start, 7) : shiftDay(weekStart(nextMonth(day)), 7);
  const days = eachDay(start, end);
  const scheduled = agendaItems({ entries: visibleEntries,
    tasks: tasks.filter((task) => scope === 'shared' ? task.space_id === spaceId && Boolean(spaceId) : scope === 'personal' && task.space_id === null),
    plans: scope === 'work' ? plans : [], shifts: scope === 'work' ? shifts : [], platforms, start, end, now: new Date().toISOString() });
  const byDay = new Map(days.map((date) => [date, scheduled.filter((item) => item.day === date)]));
  const chosen = byDay.get(day) ?? [];
  const activeCategories = draft ? categories.filter((category) => draft.scope === 'shared' ? category.space_id === spaceId && Boolean(spaceId)
    : category.space_id === null && category.owner_id === userId) : [];
  const candidate: PlannerEntry | null = draft ? { id: draft.id ?? '', owner_id: userId,
    space_id: draft.scope === 'shared' ? spaceId : null, category_id: draft.categoryId || null, title: draft.title,
    starts_on: draft.day, start_time: draft.start, end_time: draft.end, recurrence: draft.recurrence,
    repeat_until: draft.recurrence === 'none' ? null : draft.until || null, is_template: false } : null;
  const conflicts = candidate && candidate.start_time < candidate.end_time
    ? findConflicts(candidate, entries.filter((entry) => !entry.is_template && (entry.space_id === null ? entry.owner_id === userId : entry.space_id === spaceId))) : [];

  function openNew(date = day) { if (scope === 'work') { onOpenWork('agenda'); return; }
    setOverlapAcknowledged(false); setDraft(freshDraft(date, scope)); }
  function openExisting(entry: PlannerEntry) { setOverlapAcknowledged(false); setDraft(entryDraft(entry)); }
  async function saveEntry(asTemplate = false) {
    if (!draft || busy) return;
    const title = draft.title.trim();
    if (!title || !draft.day || draft.end <= draft.start || (draft.scope === 'shared' && !canShare)) {
      setMessage('Revisa el nombre, el horario y el espacio elegido.'); return;
    }
    if (draft.recurrence !== 'none' && draft.until && (draft.until < draft.day || draft.until > shiftDay(draft.day, 730))) {
      setMessage('La repetición debe terminar dentro de los dos años siguientes.'); return;
    }
    if (!asTemplate && conflicts.length && !overlapAcknowledged) { setOverlapAcknowledged(true); return; }
    setBusy(true); setMessage('');
    try {
      const payload = { title, owner_id: userId, space_id: draft.scope === 'shared' ? spaceId : null,
        category_id: draft.categoryId || null, starts_on: asTemplate ? null : draft.day,
        start_time: draft.start, end_time: draft.end, recurrence: draft.recurrence,
        repeat_until: asTemplate || draft.recurrence === 'none' ? null : draft.until || null, is_template: asTemplate };
      const result = draft.id && !asTemplate
        ? await client.from('planner_entries').update({ title, category_id: payload.category_id, starts_on: payload.starts_on,
          start_time: payload.start_time, end_time: payload.end_time, recurrence: payload.recurrence, repeat_until: payload.repeat_until }).eq('id', draft.id).select('id').maybeSingle()
        : await client.from('planner_entries').insert(payload).select('id').maybeSingle();
      if (result.error || !result.data) throw result.error ?? new Error('Block unavailable');
      await refresh(); setDraft(null); setOverlapAcknowledged(false);
      setMessage(asTemplate ? 'Plantilla guardada.' : draft.id ? 'Bloque actualizado.' : 'Bloque agendado.');
    } catch { setMessage('No se pudo guardar. Revisa la conexión e inténtalo de nuevo.'); }
    finally { setBusy(false); }
  }
  async function removeEntry(entry: PlannerEntry) {
    if (busy || !await confirmAction(`¿Quitar «${entry.title}»${entry.recurrence !== 'none' && !entry.is_template ? ' y todas sus repeticiones' : ''}?`)) return;
    setBusy(true); setMessage('');
    try {
      const { error: removeError } = await client.from('planner_entries').delete().eq('id', entry.id);
      if (removeError) throw removeError;
      await refresh(); setDraft(null); setMessage(entry.is_template ? 'Plantilla quitada.' : 'Bloque quitado.');
    } catch { setMessage('No se pudo quitar. Inténtalo de nuevo.'); } finally { setBusy(false); }
  }
  async function saveCategory() {
    const name = categoryName.trim();
    if (scope === 'work' || !name || name.length > 40 || busy) { setMessage('Escribe un nombre de hasta 40 caracteres.'); return; }
    setBusy(true); setMessage('');
    try {
      const result = editingCategoryId
        ? await client.from('planner_categories').update({ name, color: categoryColor }).eq('id', editingCategoryId).select('id').maybeSingle()
        : await client.from('planner_categories').insert({ owner_id: userId, space_id: scope === 'shared' ? spaceId : null, name, color: categoryColor }).select('id').maybeSingle();
      if (result.error || !result.data) throw result.error ?? new Error('Category unavailable');
      await refresh(); setCategoryName(''); setCategoryColor(null); setEditingCategoryId(null); setMessage('Categoría guardada.');
    } catch { setMessage('No se pudo guardar la categoría. Comprueba si el nombre ya existe.'); } finally { setBusy(false); }
  }
  async function removeCategory(category: Category) {
    if (busy || !await confirmAction(`¿Quitar la categoría «${category.name}»? Sus bloques conservarán el horario.`)) return;
    setBusy(true);
    try {
      const { error: removeError } = await client.from('planner_categories').delete().eq('id', category.id);
      if (removeError) throw removeError;
      await refresh(); setMessage('Categoría quitada.');
    } catch { setMessage('No se pudo quitar la categoría.'); } finally { setBusy(false); }
  }
  function move(distance: number) {
    if (view === 'day') setDay(shiftDay(day, distance));
    else if (view === 'week') setDay(shiftDay(day, distance * 7));
    else setDay(distance > 0 ? nextMonth(day) : shiftDay(monthStart(day), -1));
  }
  function showEntry(item: AgendaItem) {
    const category = categories.find((category) => category.id === item.categoryId);
    const destination = () => item.source === 'block' && item.entry ? openExisting(item.entry)
      : item.source === 'task' ? onOpenTask(item.id) : onOpenWork(item.source === 'plan' ? 'agenda' : 'jornadas');
    return <button key={item.key} type="button" className="planner-block" data-source={item.source} onClick={destination}
      style={category?.color ? { borderInlineStartColor: category.color } : undefined}>
      <time>{item.start ? `${item.start}${item.end ? `–${item.end}` : ''}` : 'Sin hora'}</time><strong>{item.title}</strong>
      <small>{item.detail}</small>{category && <small>· {category.name}</small>}
    </button>;
  }

  return <section className="planner-page lav-child">
    <div className="lav-page-heading"><h1>Mi planificador</h1><p>Organiza tus bloques por día y conserva separado lo personal de lo compartido.</p></div>
    <nav className="section-tabs" aria-label="Secciones del planificador">
      {([{ id: 'agenda', label: 'Agenda' }, { id: 'categories', label: 'Categorías' }, { id: 'templates', label: 'Plantillas' }] as const)
        .filter((item) => scope !== 'work' || item.id === 'agenda').map((item) =>
        <button type="button" key={item.id} aria-current={section === item.id ? 'page' : undefined} onClick={() => setSection(item.id)}>{item.label}</button>)}
    </nav>
    <nav className="lav-scope-tabs" aria-label="Planificar para">
      <button type="button" aria-current={scope === 'personal' ? 'page' : undefined} onClick={() => setScope('personal')}>Personal</button>
      {canShare && <button type="button" aria-current={scope === 'shared' ? 'page' : undefined} onClick={() => setScope('shared')}>Pareja</button>}
      <button type="button" aria-current={scope === 'work' ? 'page' : undefined} onClick={() => { setScope('work'); setSection('agenda'); }}>Reparto</button>
    </nav>
    {message && <p role="status" className="lav-inline-status">{message}</p>}
    {!loaded ? <LoadingState label="Cargando tu planificador…" /> : error ? <LoadError onRetry={() => void refresh()} /> : section === 'agenda' ? <>
      <div className="planner-toolbar"><div className="planner-views" role="group" aria-label="Vista del planificador">
        {([{ id: 'month', label: 'Mes' }, { id: 'week', label: 'Semana' }, { id: 'day', label: 'Día' }] as const).map((item) =>
          <button type="button" key={item.id} aria-pressed={view === item.id} onClick={() => setView(item.id)}>{item.label}</button>)}
      </div><button type="button" onClick={() => openNew()}>{scope === 'work' ? '+ Agendar turno' : '+ Agendar bloque'}</button></div>
      <div className="planner-navigation"><button type="button" className="secondary" aria-label="Período anterior" onClick={() => move(-1)}>‹</button>
        <strong>{view === 'month' ? label(monthStart(day), monthLabel) : view === 'week' ? `${label(start)} – ${label(shiftDay(end, -1))}` : label(day, fullLabel)}</strong>
        <button type="button" className="secondary" aria-label="Período siguiente" onClick={() => move(1)}>›</button>
        <button type="button" className="secondary" onClick={() => setDay(todayLima())}>Hoy</button></div>
      {view === 'month' && <div className="planner-month" aria-label="Plan mensual">{['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((name, index) =>
        <strong key={index} className="planner-weekday">{name}</strong>)}{days.map((date) => <button key={date} type="button"
          className="planner-month-day" data-outside={date.slice(0, 7) !== day.slice(0, 7)} aria-pressed={date === day}
          onClick={() => { setDay(date); setView('day'); }} aria-label={`${label(date, fullLabel)}, ${(byDay.get(date) ?? []).length} actividades`}>
          <span>{Number(date.slice(-2))}</span><small>{(byDay.get(date) ?? []).length ? `${(byDay.get(date) ?? []).length} actividad${(byDay.get(date) ?? []).length === 1 ? '' : 'es'}` : ''}</small>
          {(byDay.get(date) ?? []).slice(0, 2).map((item) => <i key={item.key} title={item.title} data-source={item.source}
            style={categories.find((category) => category.id === item.categoryId)?.color ? { background: categories.find((category) => category.id === item.categoryId)!.color! } : undefined} />)}
        </button>)}</div>}
      {view === 'week' && <div className="planner-week" aria-label="Plan semanal">{days.map((date) => <section key={date} className="planner-week-day">
        <button type="button" className="planner-day-title" onClick={() => { setDay(date); setView('day'); }}>{label(date, fullLabel)}</button>
        {(byDay.get(date) ?? []).length ? (byDay.get(date) ?? []).map(showEntry) : <p>Sin actividades</p>}
        <button type="button" className="planner-add-day" onClick={() => openNew(date)}>+ Agendar</button></section>)}</div>}
      {view === 'day' && <div className="planner-day" aria-label="Plan diario">
        <div className="planner-day-head"><span>{chosen.length} {chosen.length === 1 ? 'actividad' : 'actividades'}</span><button type="button" onClick={() => openNew(day)}>+ Agendar</button></div>
        {chosen.length ? chosen.map(showEntry) : <p>Este día no tiene actividades en {scope === 'work' ? 'Reparto' : scope === 'shared' ? 'Pareja' : 'Personal'}.</p>}
      </div>}
    </> : section === 'categories' ? <div className="planner-manage"><h2>Categorías de {scope === 'shared' ? 'Pareja' : 'Personal'}</h2>
      <p>Elige nombres y colores para reconocer tus planes. Si no eliges color, se usa el de tu tema.</p>
      <div className="planner-category-list">{visibleCategories.map((category) => <div key={category.id} className="planner-category-row">
        <span className="planner-category-swatch" style={category.color ? { background: category.color } : undefined} />
        <strong>{category.name}</strong><button type="button" className="secondary" onClick={() => { setEditingCategoryId(category.id); setCategoryName(category.name); setCategoryColor(category.color); }}>Editar</button>
        <button type="button" className="text-button" disabled={busy} onClick={() => void removeCategory(category)}>Quitar</button></div>)}
        {!visibleCategories.length && <p>Aún no tienes categorías. Puedes crear la primera abajo.</p>}</div>
      <div className="planner-category-form"><AppInput label={editingCategoryId ? 'Editar nombre' : 'Nueva categoría'} value={categoryName} maxLength={40}
        onChange={(event) => setCategoryName(event.currentTarget.value)} />
        <label className="planner-color-label">Color {themeAccent && <input type="color" value={categoryColor ?? themeAccent} onChange={(event) => setCategoryColor(event.currentTarget.value)} />}</label>
        {categoryColor && <button type="button" className="secondary" onClick={() => setCategoryColor(null)}>Usar color del tema</button>}
        <button type="button" disabled={busy} onClick={() => void saveCategory()}>{editingCategoryId ? 'Guardar cambios' : 'Añadir categoría'}</button>
        {editingCategoryId && <button type="button" className="secondary" onClick={() => { setEditingCategoryId(null); setCategoryName(''); setCategoryColor(null); }}>Cancelar</button>}</div>
    </div> : <div className="planner-manage"><h2>Mis plantillas</h2><p>Guarda un horario habitual y úsalo cuando lo necesites.</p>
      {templates.length ? <div className="planner-template-list">{templates.map((template) => <div key={template.id} className="planner-template-row">
        <div><strong>{template.title}</strong><small>{template.start_time.slice(0, 5)}–{template.end_time.slice(0, 5)} · {recurrenceOptions.find((item) => item.value === template.recurrence)?.label}</small></div>
        <button type="button" onClick={() => { setDraft({ ...entryDraft(template), id: null, day }); setOverlapAcknowledged(false); setSection('agenda'); }}>Usar</button>
        <button type="button" className="text-button" disabled={busy} onClick={() => void removeEntry(template)}>Quitar</button></div>)}</div>
        : <p>Aún no hay plantillas. Puedes guardar una desde el formulario de un bloque.</p>}
      <button type="button" className="secondary" onClick={() => openNew()}>+ Crear plantilla</button></div>}
    <Modal opened={Boolean(draft)} onClose={() => setDraft(null)} title={draft?.id ? 'Editar bloque' : 'Agendar bloque'} centered size="md" returnFocus trapFocus>
      {draft && <form className="planner-form" onSubmit={(event) => { event.preventDefault(); void saveEntry(); }}>
        {draft.id && draft.recurrence !== 'none' && <p className="lav-inline-status">Este bloque se repite. Los cambios se aplicarán a toda la serie.</p>}
        <AppInput label="¿Qué vas a hacer?" value={draft.title} maxLength={160} required onChange={(event) => setDraft({ ...draft, title: event.currentTarget.value })} />
        <AppSelect label="Ámbito" name="scope" value={draft.scope} options={canShare ? [{ value: 'personal', label: 'Personal' }, { value: 'shared', label: 'Pareja' }] : [{ value: 'personal', label: 'Personal' }]}
          onValueChange={(value) => { setDraft({ ...draft, scope: value as EntryScope, categoryId: '' }); setOverlapAcknowledged(false); }} />
        <AppInput type="date" label="Fecha" value={draft.day} required onChange={(event) => { setDraft({ ...draft, day: event.currentTarget.value }); setOverlapAcknowledged(false); }} />
        <div className="planner-time-row"><AppTimeInput label="Desde" value={draft.start} onChange={(value) => { setDraft({ ...draft, start: value }); setOverlapAcknowledged(false); }} required />
          <AppTimeInput label="Hasta" value={draft.end} onChange={(value) => { setDraft({ ...draft, end: value }); setOverlapAcknowledged(false); }} required /></div>
        <AppSelect label="Categoría" name="category" value={draft.categoryId || 'none'} options={[{ value: 'none', label: 'Sin categoría' }, ...activeCategories.map((item) => ({ value: item.id, label: item.name }))]}
          onValueChange={(value) => setDraft({ ...draft, categoryId: value === 'none' ? '' : value })} />
        <AppSelect label="Repetición" name="recurrence" value={draft.recurrence} options={recurrenceOptions}
          onValueChange={(value) => { setDraft({ ...draft, recurrence: value as Recurrence }); setOverlapAcknowledged(false); }} />
        {draft.recurrence !== 'none' && <AppInput type="date" label="Repetir hasta (opcional)" min={draft.day} max={shiftDay(draft.day, 730)} value={draft.until}
          onChange={(event) => { setDraft({ ...draft, until: event.currentTarget.value }); setOverlapAcknowledged(false); }} />}
        {conflicts.length > 0 && <p className="planner-conflict" role="status"><LavenderIcon name="sparkles" size={16} />
          Se cruza con {conflicts[0].entry.title} el {label(conflicts[0].day)}{conflicts.length > 1 ? ` y ${conflicts.length - 1} fecha${conflicts.length > 2 ? 's' : ''} más` : ''}.
          {overlapAcknowledged && ' Puedes conservar ambos bloques.'}</p>}
        <div className="planner-form-actions"><button type="submit" disabled={busy}>{overlapAcknowledged ? 'Guardar de todos modos' : draft.id ? 'Guardar cambios' : 'Agendar'}</button>
          <button type="button" className="secondary" disabled={busy} onClick={() => void saveEntry(true)}>Guardar plantilla</button>
          {draft.id && <button type="button" className="text-button" disabled={busy} onClick={() => { const entry = entries.find((item) => item.id === draft.id); if (entry) void removeEntry(entry); }}>Quitar bloque</button>}</div>
      </form>}
    </Modal>
  </section>;
}
