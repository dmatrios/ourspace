'use client';
import './styles/planner.css';

import { BottomSheet } from './design/bottom-sheet';
import { GlassButton } from './design/components';
import { syncBlock } from './agenda-block-sync';
import { AgendaColors } from './agenda-colors';
import { AgendaBoard, AgendaLoading, agendaRange, type Scope, type View } from './agenda-board';
import { AgendaTaskForm, type AgendaTask, type TaskFields } from './agenda-task';
import { AgendaReminder, type Reminder } from './agenda-reminder';
import { AgendaShiftForm } from './agenda-shift';
import { CalendarChanges } from './agenda-conflicts';
import { savePlans } from './agenda-plans';
import { GoogleEventForm, googleItems, useAgendaGoogle } from './agenda-google';
import { useGoogleCalendarAuth } from './google-calendar-auth';
import { usePlanSync, type ShiftPlan } from './courier-shift-calendar';
import { StartShiftSheet, startCourierShift } from './start-shift-sheet';
import { agendaZone, localParts } from '../lib/agenda-time';
import styles from './agenda.module.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { connect } from '../lib/supabase';
import { allRows } from '../lib/supabase-pages';
import { eachDay, findConflicts, shiftDay, type PlannerEntry, type Recurrence } from '../lib/planner';
import { agendaItems, type AgendaItem, type WorkShift } from '../lib/planner-sources';
import { AppInput, AppSelect, AppTimeInput } from './ui-fields';
import { LoadError } from './load-state';
import { LavenderIcon } from './lavender-ui';
import { confirmAction } from './confirm-action';

type Client = NonNullable<ReturnType<typeof connect>>;
type Category = { id: string; owner_id: string; space_id: string | null; name: string; color: string | null };
type EntryScope = 'personal' | 'shared';
type Section = 'agenda' | 'categories' | 'templates';
type Draft = { id: string | null; title: string; day: string; start: string; end: string; categoryId: string; color: string | null;
  recurrence: Recurrence; until: string; scope: EntryScope };
const recurrenceOptions = [{ value: 'none', label: 'No repetir' }, { value: 'daily', label: 'Cada día' },
  { value: 'weekly', label: 'Cada semana' }, { value: 'monthly', label: 'Cada mes' }];
const dateLabel = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', timeZone: 'UTC' });
function label(day: string, formatter = dateLabel) { return formatter.format(new Date(`${day}T12:00:00Z`)); }
function todayLima() { return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
function freshDraft(day: string, scope: EntryScope, zone: string): Draft {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  const start = Math.min(hour + 1, 22);
  return { id: null, title: '', day, start: `${String(start).padStart(2, '0')}:00`, end: `${String(start + 1).padStart(2, '0')}:00`,
    categoryId: '', color: null, recurrence: 'none', until: '', scope };
}
function entryDraft(entry: PlannerEntry): Draft {
  return { id: entry.id, title: entry.title, day: entry.starts_on ?? todayLima(), start: entry.start_time.slice(0, 5),
    end: entry.end_time.slice(0, 5), categoryId: entry.category_id ?? '', color: entry.color_id ?? null, recurrence: entry.recurrence,
    until: entry.repeat_until ?? '', scope: entry.space_id ? 'shared' : 'personal' };
}

type Panel = 'settings' | 'new' | 'task' | 'reminder' | 'shift' | 'google' | 'block' | 'categories' | 'templates';
const titles = { settings: 'Ajustes de Agenda', new: 'Nuevo evento', task: 'Tarea', reminder: 'Recordatorio',
  shift: 'Turno de reparto', google: 'Google Calendar', block: 'Bloque', categories: 'Categorías', templates: 'Plantillas' };

export default function Planner({ client, userId, spaceId, canShare, tasks, onOpenWork, onNavigate, onToggle, onTaskSave, initialScope }: {
  client: Client; userId: string; spaceId: string | null; canShare: boolean; tasks: AgendaTask[];
  onOpenWork: (section: 'agenda' | 'jornadas') => void; onNavigate: (section: 'tasks' | 'calendar' | 'reminders') => void;
  onToggle: (id: string) => void; onTaskSave: (fields: TaskFields, task?: AgendaTask) => Promise<void>;
  initialScope: Scope;
}) {
  const [zone, setZone] = useState(() => agendaZone(userId));
  const [day, setDay] = useState(() => localParts(new Date(), zone).day);
  const [view, setView] = useState<View>('month');
  const [section, setSection] = useState<Section>('agenda');
  const [scope, setScope] = useState<Scope>(initialScope);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [selected, setSelected] = useState<AgendaItem>();
  const [closing, setClosing] = useState(false);
  const [startPlan, setStartPlan] = useState<ShiftPlan>();
  const [vehicle, setVehicle] = useState<{ odometer_km: string | null } | null>(null);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [now, setNow] = useState(() => new Date().toISOString());
  const [revision, setRevision] = useState(0);
  const requestId = useRef('');
  const pendingStart = useRef<ShiftPlan | undefined>(undefined);
  const generation = useRef(0);
  const { token, expire } = useGoogleCalendarAuth();
  const [publish, setPublish] = useState(false);
  const [entries, setEntries] = useState<PlannerEntry[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [plans, setPlans] = useState<ShiftPlan[]>([]);
  const [shifts, setShifts] = useState<WorkShift[]>([]);
  const [platforms, setPlatforms] = useState<{ id: string; name: string; active: boolean }[]>([]);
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
    const request = ++generation.current;
    try {
      const [nextEntries, nextCategories, nextPlans, nextShifts, nextPlatforms, notices, transport] = await Promise.all([
        allRows<PlannerEntry>(client, 'planner_entries', 'id,owner_id,space_id,category_id,color_id,title,starts_on,start_time,end_time,recurrence,repeat_until,is_template'),
        allRows<Category>(client, 'planner_categories', 'id,owner_id,space_id,name,color'),
        allRows<ShiftPlan>(client, 'courier_shift_plans', '*'),
        allRows<WorkShift>(client, 'courier_shifts', 'id,platform_id,started_at,ended_at,status'),
        allRows<{ id: string; name: string; active: boolean }>(client, 'courier_platforms', 'id,name,active'),
        client.from('personal_reminders').select('id,title,remind_at,weekdays,enabled').eq('owner_id', userId).eq('enabled', true),
        client.from('courier_vehicles').select('odometer_km').eq('user_id', userId).maybeSingle(),
      ]);
      if (request !== generation.current) return;
      if (notices.error || transport.error) throw new Error('Agenda');
      setEntries(nextEntries); setCategories(nextCategories); setPlans(nextPlans); setShifts(nextShifts); setPlatforms(nextPlatforms);
      setReminders(notices.data ?? []); setVehicle(transport.data); setError(false); setNow(new Date().toISOString());
    } catch { if (request === generation.current) setError(true); }
    finally { if (request === generation.current) setLoaded(true); }
  }, [client, userId]);
  useEffect(() => {
    const update = () => { if (!document.hidden) void refresh(); };
    const invalidate = () => { generation.current++; };
    const first = window.setTimeout(update, 0);
    const timer = window.setInterval(update, 60000);
    window.addEventListener('focus', update);
    return () => { invalidate(); window.clearTimeout(first); window.clearInterval(timer); window.removeEventListener('focus', update); };
  }, [refresh]);
  usePlanSync({ client, userId, platforms, plans, unavailable: error, onSaved: refresh });
  const today = localParts(now, zone).day;
  const { start, end } = agendaRange(day, view);
  const google = useAgendaGoogle(start, end, zone, revision);
  const visibleEntries = useMemo(() => entries.filter(entry => entry.space_id ? entry.space_id === spaceId : entry.owner_id === userId), [entries, spaceId, userId]);
  const visibleCategories = categories.filter(category => scope === 'shared' ? category.space_id === spaceId && !!spaceId
    : category.space_id === null && category.owner_id === userId);
  const templates = visibleEntries.filter(entry => entry.is_template && !!entry.space_id === (scope === 'shared'));
  const authorized = tasks.filter(item => !item.space_id || item.space_id === spaceId);
  const work = shifts.some(item => item.status !== 'completed');
  function localItems(from: string, to: string) {
    const rows = agendaItems({ entries: visibleEntries, tasks: authorized, plans, shifts, platforms, start: from, end: to, now, zone });
    for (const date of eachDay(from, to)) {
      const weekday = new Date(date + 'T12:00:00Z').getUTCDay();
      for (const notice of reminders) if (notice.weekdays.includes(weekday)) rows.push({
        key: 'reminder:' + notice.id + ':' + date, id: notice.id, source: 'reminder', day: date,
        start: notice.remind_at.slice(0, 5), end: null, title: notice.title, detail: 'Recordatorio personal',
      });
    }
    return rows;
  }
  const external = googleItems(google.events.filter(event => {
    const link = event.extendedProperties?.private;
    if (link?.ourspace_user === userId && visibleEntries.some(item => !item.space_id && item.id === link.ourspace_block)) return false;
    return !(link?.ourspace_user === userId && authorized.some(item => item.id === link.ourspace_task && !item.space_id))
      && !plans.some(plan => plan.google_event_id === event.id || plan.id === link?.ourspace_shift_plan);
  }), start, end, zone);
  const all = [...localItems(start, end), ...external].sort((a, b) => a.day.localeCompare(b.day) || (a.start ?? '99').localeCompare(b.start ?? '99'));
  const matches = (item: AgendaItem) => scope === 'all' || (item.shared ? 'shared' : item.source === 'plan' || item.source === 'shift' ? 'work' : 'personal') === scope;
  const undated: AgendaItem[] = authorized.filter(task => !task.due_on).map(task => ({
    id: task.id, key: 'task:' + task.id, source: 'task', title: task.title, shared: !!task.space_id,
    day: '', start: null, end: null, done: task.completed, detail: 'Sin fecha',
  }));
  const selectedTask = selected?.source === 'task' ? authorized.find(item => item.id === selected.id) : undefined;
  const selectedPlan = selected?.source === 'plan' ? plans.find(item => item.id === selected.id) : undefined;
  const selectedGoogle = selected?.source === 'google' ? google.events.find(item => item.id === selected.id) : undefined;
  const canStart = (item: AgendaItem) => item.source === 'plan' && !work && !!vehicle &&
    plans.some(plan => plan.id === item.id && platforms.some(p => p.active && p.id === plan.platform_id));
  const activeCategories = draft ? categories.filter((category) => draft.scope === 'shared' ? category.space_id === spaceId && Boolean(spaceId)
    : category.space_id === null && category.owner_id === userId) : [];
  const candidate: PlannerEntry | null = draft ? { id: draft.id ?? '', owner_id: userId,
    space_id: draft.scope === 'shared' ? spaceId : null, category_id: draft.categoryId || null, title: draft.title,
    starts_on: draft.day, start_time: draft.start, end_time: draft.end, recurrence: draft.recurrence,
    repeat_until: draft.recurrence === 'none' ? null : draft.until || null, is_template: false } : null;
  const conflicts = candidate && candidate.start_time < candidate.end_time
    ? findConflicts(candidate, entries.filter((entry) => !entry.is_template && (entry.space_id === null ? entry.owner_id === userId : entry.space_id === spaceId))) : [];

  function openNew(date = day) {
    setOverlapAcknowledged(false);
    setPublish(!!token);
    setDraft(freshDraft(date, scope === 'shared' ? 'shared' : 'personal', zone));
    setPanel('block');
  }
  function openExisting(entry: PlannerEntry) { setPublish(!!token); setOverlapAcknowledged(false); setDraft(entryDraft(entry)); setPanel('block'); }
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
        category_id: draft.categoryId || null, color_id: draft.color, starts_on: asTemplate ? null : draft.day,
        start_time: draft.start, end_time: draft.end, recurrence: draft.recurrence,
        repeat_until: asTemplate || draft.recurrence === 'none' ? null : draft.until || null, is_template: asTemplate };
      const result = draft.id && !asTemplate
        ? await client.from('planner_entries').update({ title, category_id: payload.category_id, color_id: payload.color_id, starts_on: payload.starts_on,
          start_time: payload.start_time, end_time: payload.end_time, recurrence: payload.recurrence, repeat_until: payload.repeat_until }).eq('id', draft.id).select('id').maybeSingle()
        : await client.from('planner_entries').insert(payload).select('id').maybeSingle();
      if (result.error || !result.data) throw result.error ?? new Error('Block unavailable');
      if (!asTemplate && publish && token && !payload.space_id) {
        try {
          await syncBlock(token, { ...payload, id: result.data.id }, zone, categories.find(item => item.id === payload.category_id)?.color);
        } catch (error) {
          if (error instanceof Error && error.message === 'expired') expire();
          await refresh();
          setDraft({ ...draft, id: result.data.id });
          setMessage('Bloque guardado en OurSpace. Revisa los permisos o los cambios en Google antes de sincronizar otra vez.');
          return;
        }
      }
      await refresh(); setClosing(true); setOverlapAcknowledged(false);
      setMessage(asTemplate ? 'Plantilla guardada.' : draft.id ? 'Bloque actualizado.' : 'Bloque agendado.');
    } catch { setMessage('No se pudo guardar. Revisa la conexión e inténtalo de nuevo.'); }
    finally { setBusy(false); }
  }
  async function removeEntry(entry: PlannerEntry) {
    if (busy || !await confirmAction(`¿Quitar «${entry.title}»${entry.recurrence !== 'none' && !entry.is_template ? ' y todas sus repeticiones' : ''}?`)) return;
    setBusy(true); setMessage('');
    try {
      if (token && publish) await syncBlock(token, entry, zone, null, true);
      const { error: removeError } = await client.from('planner_entries').delete().eq('id', entry.id);
      if (removeError) throw removeError;
      await refresh(); setClosing(true); setMessage(entry.is_template ? 'Plantilla quitada.' : 'Bloque quitado.');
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
  function openPanel(value: Panel, item?: AgendaItem) {
    setMessage(''); setSelected(item); setPanel(value);
    if (value === 'shift') requestId.current = crypto.randomUUID();
  }
  function openItem(item: AgendaItem) {
    if (item.source === 'block' && item.entry) openExisting(item.entry);
    else if (item.source === 'shift') onOpenWork('jornadas');
    else if (item.source !== 'block') openPanel(item.source === 'plan' ? 'shift' : item.source, item);
  }
  function startShift(item: AgendaItem) {
    const plan = plans.find(plan => plan.id === item.id);
    if (!plan || !canStart(item)) return;
    setStartPlan(plan);
  }
  async function finish(notice: string) {
    setClosing(true); setMessage(notice); setRevision(value => value + 1);
    await refresh();
  }
  function close() {
    if (pendingStart.current) { setStartPlan(pendingStart.current); pendingStart.current = undefined; }
    setPanel(null); setClosing(false); setDraft(null); setSection('agenda'); setSelected(undefined);
    setEditingCategoryId(null); setCategoryName(''); setCategoryColor(null);
  }
  const tools = <div className={styles.editor}>
    <AppSelect label="Mostrar" name="scope" value={scope} onValueChange={value => setScope(value as Scope)}
      options={[{ value: 'all', label: 'Todo' }, { value: 'personal', label: 'Personal' },
        ...(spaceId ? [{ value: 'shared', label: 'Pareja' }] : []), { value: 'work', label: 'Reparto' }]} />
    <AppSelect label="Zona horaria" name="zone" value={zone}
      options={Array.from(new Set([zone, 'America/Lima', ...Intl.supportedValuesOf('timeZone')])).map(value => ({ value, label: value.replaceAll('_', ' ') }))}
      onValueChange={value => {
        setZone(value);
        try { localStorage.setItem('ourspace:agenda:zone:' + userId, value); }
        catch { setMessage('La zona horaria se conservará durante esta sesión.'); }
      }} />
    <GlassButton variant="secondary" onClick={() => { setScope(scope === 'shared' ? 'shared' : 'personal'); setSection('categories'); setPanel('categories'); }}>Categorías</GlassButton>
    <GlassButton variant="secondary" onClick={() => { setScope(scope === 'shared' ? 'shared' : 'personal'); setSection('templates'); setPanel('templates'); }}>Plantillas</GlassButton>
    <GlassButton variant="secondary" onClick={() => onNavigate('tasks')}>Lista e historial de tareas</GlassButton>
    <GlassButton variant="secondary" onClick={() => onNavigate('reminders')}>Mis recordatorios</GlassButton>
    <GlassButton variant="secondary" onClick={() => onOpenWork('agenda')}>Calendario de reparto</GlassButton>
  </div>;
  const content = section === 'agenda' ? null : section === 'categories' ? <div className="planner-manage"><h2>Categorías de {scope === 'shared' ? 'Pareja' : 'Personal'}</h2>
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
        <button type="button" onClick={() => { setDraft({ ...entryDraft(template), id: null, day }); setOverlapAcknowledged(false); setSection('agenda'); setPanel('block'); }}>Usar</button>
        <button type="button" className="text-button" disabled={busy} onClick={() => void removeEntry(template)}>Quitar</button></div>)}</div>
        : <p>Aún no hay plantillas. Puedes guardar una desde el formulario de un bloque.</p>}
      <button type="button" className="secondary" onClick={() => openNew()}>+ Crear plantilla</button></div>;
  return <>
    {message && !panel && <p role="status" className="lav-inline-status">{message}</p>}
    {google.failed && <LoadError onRetry={() => setRevision(value => value + 1)}>No se pudo actualizar Google Calendar.</LoadError>}
    {google.pending && <small role="status">Actualizando Google Calendar…</small>}
    {token && scope !== 'shared' && <CalendarChanges events={google.events} tasks={authorized} plans={plans}
      token={token} userId={userId} zone={zone} client={client} onTaskSave={onTaskSave}
      onRefresh={() => { setRevision(count => count + 1); void refresh(); }} />}
    {!loaded ? <AgendaLoading /> : error ? <LoadError onRetry={() => void refresh()} /> :
      <AgendaBoard day={day} today={today} zone={zone} view={view} onDay={setDay} onView={setView} items={all.filter(matches)}
        onItem={openItem} onNew={() => openPanel('new')} onSettings={() => openPanel('settings')} onGoogle={() => onNavigate('calendar')}
        onToggle={item => onToggle(item.id)} onStart={startShift} canStart={canStart} categories={categories} scope={scope}
        busy={busy} connected={!!token} undated={undated.filter(matches)} onSlot={(date, hour) => {
          setDay(date);
          if (scope === 'work') openPanel('shift');
          else {
            openNew(date);
            setDraft({ ...freshDraft(date, scope === 'shared' ? 'shared' : 'personal', zone),
              start: String(hour).padStart(2, '0') + ':00', end: hour === 23 ? '23:55' : String(hour + 1).padStart(2, '0') + ':00' });
          }
        }} />}
    {startPlan && <StartShiftSheet platforms={platforms.filter(item => item.active)} plan={startPlan} odometer={vehicle?.odometer_km ?? null}
      onClose={() => setStartPlan(undefined)} onStart={values => startCourierShift(client, values)} onStarted={() => onOpenWork('jornadas')} />}
    {panel && <BottomSheet title={panel === 'shift' ? selectedPlan ? 'Editar turno' : 'Nuevo turno' : titles[panel]} busy={busy} closing={closing} onClose={close}>
      {message && <p role="status">{message}</p>}
      {panel === 'settings' && tools}
      {panel === 'new' && <div className={styles.editor}>
        <GlassButton onClick={() => openPanel('task')}>Tarea</GlassButton>
        <GlassButton variant="secondary" onClick={() => openNew()}>Bloque de tiempo</GlassButton>
        <GlassButton variant="secondary" onClick={() => openPanel('shift')}>Turno de reparto</GlassButton>
        <GlassButton variant="secondary" onClick={() => openPanel('reminder')}>Recordatorio personal</GlassButton>
      </div>}
      {panel === 'task' && (!selected || selectedTask) && <AgendaTaskForm task={selectedTask} day={day} spaceId={canShare ? spaceId : null} shared={scope === 'shared'}
        busy={busy} items={all} onSave={async fields => {
          setBusy(true);
          try { await onTaskSave(fields, selectedTask); if (fields.due_on) setDay(fields.due_on); setClosing(true); }
          finally { setBusy(false); }
        }} />}
      {panel === 'reminder' && <AgendaReminder day={day} busy={busy} item={reminders.find(item => item.id === selected?.id)} onSave={async fields => {
        setBusy(true);
        try {
          const result = selected ? await client.from('personal_reminders').update(fields).eq('id', selected.id).eq('owner_id', userId)
            : await client.from('personal_reminders').insert({ owner_id: userId, ...fields });
          if (result.error) throw result.error;
          await finish('Recordatorio guardado.');
        } finally { setBusy(false); }
      }} />}
      {panel === 'google' && selectedGoogle && <GoogleEventForm event={selectedGoogle} zone={zone} onBusy={setBusy} onSaved={() => void finish('Evento actualizado.')} />}
      {panel === 'shift' && (!selected || selectedPlan) && (platforms.some(item => item.active) ? <AgendaShiftForm plan={selectedPlan} day={day} platforms={platforms} plans={plans}
        zone={zone} connected={!!token} busy={busy} conflicts={(from, to) => [...localItems(from, to), ...external]}
        onStart={selected && canStart(selected) ? () => { pendingStart.current = selectedPlan; setClosing(true); } : undefined}
        onCancel={selectedPlan ? async () => {
          if (!await confirmAction('¿Cancelar este turno?')) return;
          setBusy(true);
          const { data, error } = await client.from('courier_shift_plans').update({ status: 'cancelled', google_sync_status: selectedPlan.google_event_id ? 'pending' : 'not_requested' })
            .eq('id', selectedPlan.id).eq('user_id', userId).is('started_shift_id', null).select('id').maybeSingle();
          if (error || !data) setMessage('No se pudo cancelar el turno.');
          else await finish('Turno cancelado.');
          setBusy(false);
        } : undefined}
        onSave={async (batch, targets, series) => {
          setBusy(true);
          try {
            await savePlans(client, userId, zone, batch, targets, series, requestId.current);
            setDay(batch[0].day);
            await finish('Turnos guardados.');
          } finally { setBusy(false); }
        }} /> : <GlassButton onClick={() => onOpenWork('jornadas')}>Configurar Reparto</GlassButton>)}
      {(panel === 'templates' || panel === 'categories') && content}
      {panel === 'block' && draft && <form className="planner-form" onSubmit={(event) => { event.preventDefault(); void saveEntry(); }}>
        {draft.id && draft.recurrence !== 'none' && <p className="lav-inline-status">Este bloque se repite. Los cambios se aplicarán a toda la serie.</p>}
        <AppInput label="¿Qué vas a hacer?" value={draft.title} maxLength={160} required onChange={(event) => setDraft({ ...draft, title: event.currentTarget.value })} />
        <AppSelect label="Ámbito" name="scope" value={draft.scope} options={canShare ? [{ value: 'personal', label: 'Personal' }, { value: 'shared', label: 'Pareja' }] : [{ value: 'personal', label: 'Personal' }]}
          onValueChange={(value) => { setDraft({ ...draft, scope: value as EntryScope, categoryId: '' }); setOverlapAcknowledged(false); }} />
        <AppInput type="date" label="Fecha" value={draft.day} required onChange={(event) => { setDraft({ ...draft, day: event.currentTarget.value }); setOverlapAcknowledged(false); }} />
        <div className="planner-time-row"><AppTimeInput label="Desde" value={draft.start} onChange={(value) => { setDraft({ ...draft, start: value }); setOverlapAcknowledged(false); }} required />
          <AppTimeInput label="Hasta" value={draft.end} onChange={(value) => { setDraft({ ...draft, end: value }); setOverlapAcknowledged(false); }} required /></div>
        <AppSelect label="Categoría" name="category" value={draft.categoryId || 'none'} options={[{ value: 'none', label: 'Sin categoría' }, ...activeCategories.map((item) => ({ value: item.id, label: item.name }))]}
          onValueChange={(value) => setDraft({ ...draft, categoryId: value === 'none' ? '' : value })} />
        {draft.scope === 'personal' && token && <label><input type="checkbox" checked={publish}
          onChange={event => setPublish(event.target.checked)} /> Sincronizar con Google Calendar</label>}
        <AgendaColors value={draft.color} onChange={color => setDraft({ ...draft, color })} />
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
    </BottomSheet>}
  </>;
}
