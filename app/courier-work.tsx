'use client';
import { GlassSkeleton } from './design/components';
import { CourierDashboard } from './courier-dashboard';
import { CourierActionSheet } from './courier-actions';
import { readPerformance, readShiftSummary, type Account, type Client, type CourierSection, type DeliveryAction,
  type Pause, type Performance, type Platform, type Shift, type ShiftSummary, type Vehicle } from './courier-data';
import { limaDay } from '../lib/income-target';
import { cents, periodBounds } from '../lib/finance-plan';
import { LoadError } from './load-state';
import { confirmAction } from './confirm-action';

import { AppCheckbox, AppDateTimeInput, AppInput, AppLabel, AppSelect } from './ui-fields';

import AppToast from './app-toast';
import StatusBadge from './status-badge';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import CourierFinance from './courier-finance';
import { StartShiftSheet, startCourierShift } from './start-shift-sheet';
import CourierReports from './courier-reports';
import CourierPartnerLog from './courier-partner-log';
import CourierShiftCalendar, { type ShiftPlan } from './courier-shift-calendar';
import { allRows } from '../lib/supabase-pages';

const courierSections: { value: CourierSection; label: string }[] = [
  { value: 'jornadas', label: 'Jornada actual' }, { value: 'agenda', label: 'Calendario' },
  { value: 'historial', label: 'Historial' }, { value: 'finanzas', label: 'Cobros y gastos' },
  { value: 'reportes', label: 'Reportes' }, { value: 'ajustes', label: 'Ajustes' },
  { value: 'ayuda', label: 'Ayudar a mi pareja' },
];
const currency = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });
const dateTime = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Lima' });
const paymentLabels: Record<string, string> = { cash: 'Efectivo', yape: 'Yape', plin: 'Plin', card: 'Tarjeta' };

function money(value: string | number | null) { return currency.format(Number(value ?? 0)); }
function localDateTime(value: string) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value)).replace(' ', 'T').slice(0, 16);
}

export default function CourierWork({ client, userId, paired, onRoleChange, initialSection = 'jornadas', initialFinanceEntry = 'earnings', initialShiftId = '', forceDailyEarning = false,
  embedded = false, initialRecord, onMovementSaved, onMovementBusy, onReturn }: {
  client: Client; userId: string; paired: boolean; onRoleChange: () => Promise<void>;
  onReturn?: () => void;
  embedded?: boolean; initialRecord?: string; onMovementSaved?: () => void; onMovementBusy?: (busy: boolean) => void;
  initialSection?: 'jornadas' | 'agenda' | 'finanzas' | 'reportes'; initialFinanceEntry?: 'earnings' | 'expenses' | 'fuel' | 'receipts'; initialShiftId?: string; forceDailyEarning?: boolean;
}) {
  const [account, setAccount] = useState<Account | null>(null);
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [shiftPlans, setShiftPlans] = useState<ShiftPlan[]>([]);
  const [plansUnavailable, setPlansUnavailable] = useState(false);
  const [pauses, setPauses] = useState<Pause[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [section, setSection] = useState<CourierSection>(initialSection);
  const [settingsScreen, setSettingsScreen] = useState<'profile' | 'ruc' | 'platforms' | 'vehicle'>('profile');
  const [onboardingStep, setOnboardingStep] = useState<'welcome' | 'vehicle' | 'platform' | 'start'>('welcome');
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  const [startPlatform, setStartPlatform] = useState('');
  const [startSheet, setStartSheet] = useState<{ plan?: ShiftPlan } | null>(null);
  const [earningMode, setEarningMode] = useState('daily');
  const [vehicleName, setVehicleName] = useState('');
  const [action, setAction] = useState<DeliveryAction | null>(null);
  const [today, setToday] = useState(() => limaDay(new Date().toISOString()));
  const [refreshedAt, setRefreshedAt] = useState(Date.now);
  const [selectedWeek, setWeek] = useState<string>();
  const [performance, setPerformance] = useState<{ key: string; data: Performance | 'error' }>();
  const [summaryResult, setSummary] = useState<{ id: string; data: ShiftSummary | 'error' }>();
  const generation = useRef(0);
  const [summaryId, setSummaryId] = useState<string | null>(null);
  const [closeFlowId, setCloseFlowId] = useState<string | null>(null);
  const [summaryReload, setSummaryReload] = useState(0);

  const refresh = useCallback(async () => {
    const request = ++generation.current;
    const [profile, available, transport, history, breaks, planned] = await Promise.all([
      client.from('courier_accounts').select('user_id,enabled,allow_partner_logging,display_name,earning_mode,weekly_goal,ruc').eq('user_id', userId).maybeSingle(),
      allRows<Platform>(client, 'courier_platforms', 'id,name,active,cash_limit'),
      client.from('courier_vehicles').select('name,odometer_km').eq('user_id', userId).maybeSingle(),
      allRows<Shift>(client, 'courier_shifts', 'id,platform_id,status,started_at,ended_at,odometer_start,odometer_end,opening_cash,cash_counted'),
      allRows<Pause>(client, 'courier_pauses', 'id,shift_id,started_at,ended_at,odometer_pause,odometer_resume'),
      allRows<ShiftPlan>(client, 'courier_shift_plans', 'id,platform_id,scheduled_start_at,scheduled_end_at,status,started_shift_id,google_sync_enabled,google_reminder_minutes,google_event_id,google_sync_status')
        .then((data) => ({ data, error: null as unknown }))
        .catch((error: unknown) => ({ data: [] as ShiftPlan[], error })),
    ]);
    if (request !== generation.current) return;
    const now = Date.now();
    setRefreshedAt(now);
    setToday(limaDay(new Date(now).toISOString()));
    const error = profile.error ?? transport.error;
    if (error) throw error;
    setAccount(profile.data); setEarningMode(profile.data?.earning_mode ?? 'daily');
    setPlatforms(available.sort((a, b) => a.name.localeCompare(b.name))); setVehicle(transport.data);
    setVehicleName((current) => current || transport.data?.name || '');
    setShifts(history.sort((a, b) => b.started_at.localeCompare(a.started_at)));
    setShiftPlans(planned.data.sort((a, b) => a.scheduled_start_at.localeCompare(b.scheduled_start_at)));
    setPlansUnavailable(Boolean(planned.error));
    setPauses(breaks.sort((a, b) => b.started_at.localeCompare(a.started_at))); setLoaded(true); setLoadError(false);
  }, [client, userId]);

  useEffect(() => {
    const update = () => { void refresh().catch(() => { setLoadError(true); setMessage('No se pudo cargar el trabajo. Revisa tu conexión e inténtalo nuevamente.'); }); };
    const first = window.setTimeout(update, 0);
    const timer = window.setInterval(() => { if (!document.hidden) update(); }, 60000);
    window.addEventListener('focus', update);
    return () => { window.clearTimeout(first); window.clearInterval(timer); window.removeEventListener('focus', update); };
  }, [refresh]);

  const openShift = shifts.find(item => item.status !== 'completed');
  const activePlatforms = platforms.filter(item => item.active);
  const week = openShift || !selectedWeek ? periodBounds(today, 'week').start : selectedWeek;
  const start = openShift ? today : week;
  const days = openShift ? 1 : 7;
  const onboarding = loaded && shifts.length === 0 && !onboardingDismissed && section === 'jornadas';
  const showDashboard = !embedded && !!account?.enabled && section === 'jornadas' && !onboarding;
  const key = userId + ':' + start + ':' + days;
  const target = showDashboard ? openShift : section === 'historial' ? shifts.find(item => item.id === summaryId) : undefined;
  const summary = summaryResult && summaryResult.id === target?.id ? summaryResult.data : null;
  const nextPlan = shiftPlans.find(item => item.status === 'scheduled' && !item.started_shift_id
    && limaDay(item.scheduled_start_at) <= today && Date.parse(item.scheduled_end_at) >= refreshedAt
    && activePlatforms.some(platform => platform.id === item.platform_id));

  useEffect(() => {
    if (!showDashboard) return;
    let active = true;
    void readPerformance(client, userId, start, days).then(
      data => { if (active) setPerformance({ key, data }); },
      () => { if (active) setPerformance({ key, data: 'error' }); },
    );
    return () => { active = false; };
  }, [client, days, key, showDashboard, start, userId, summaryReload, shifts]);

  useEffect(() => {
    if (!target || embedded) return;
    let active = true;
    void readShiftSummary(client, userId, target).then(
      data => { if (active) setSummary({ id: target.id, data }); },
      () => { if (active) setSummary({ id: target.id, data: 'error' }); },
    );
    return () => { active = false; };
  }, [client, target, embedded, userId, summaryReload]);

  function showClosing(shift: Shift) {
    setSummaryId(shift.id);
    setCloseFlowId(shift.id);
    setSection('historial');
    setSummaryReload(count => count + 1);
  }

  function refreshAfterSave(notice: string, finished?: Shift) {
    setMessage(notice);
    if (finished) showClosing(finished);
    setBusy(true);
    void refresh().catch(() => setLoadError(true)).finally(() => setBusy(false));
  }

  async function act(operation: () => Promise<void>, success: string) {
    setBusy(true); setMessage('');
    try { await operation(); await refresh(); setMessage(success); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'No se pudo guardar. Revisa los datos y la conexión.'); }
    finally { setBusy(false); }
  }

  async function setRole(enabled: boolean) {
    await act(async () => {
      const { error } = account
        ? await client.from('courier_accounts').update({ enabled, ...(enabled ? {} : { allow_partner_logging: false }) }).eq('user_id', userId)
        : await client.from('courier_accounts').insert({ user_id: userId, enabled });
      if (error) throw error;
      await onRoleChange();
      if (enabled && shifts.length === 0) setOnboardingStep(vehicle ? 'platform' : 'vehicle');
    }, enabled ? 'Rol de repartidor activado. La skin de reparto está disponible en la casa.' : 'Rol desactivado. Tus datos de trabajo se conservan.');
  }

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    const weeklyGoal = String(form.get('weekly_goal') ?? '').trim();
    void act(async () => {
      const { error } = await client.from('courier_accounts').update({
        display_name: String(form.get('display_name') ?? '').trim() || null,
        earning_mode: form.get('earning_mode'), weekly_goal: weeklyGoal || null,
      }).eq('user_id', userId);
      if (error) throw error;
    }, 'Preferencias guardadas.');
  }

  function saveRuc(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get('ruc') ?? '').trim();
    if (value && !/^\d{11}$/.test(value)) { setMessage('El RUC debe tener exactamente 11 dígitos.'); return; }
    void act(async () => { const { error } = await client.from('courier_accounts')
      .update({ ruc: value || null }).eq('user_id', userId); if (error) throw error;
    }, 'RUC guardado para tus próximos gastos.');
  }

  function addPlatform(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form);
    void act(async () => {
      const { error } = await client.from('courier_platforms').insert({ user_id: userId, name: String(data.get('name')).trim() });
      if (error) throw error; form.reset();
      if (shifts.length === 0) setOnboardingStep('start');
    }, 'Plataforma añadida.');
  }

  function saveVehicle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    void act(async () => {
      const { error } = await client.from('courier_vehicles').upsert({ user_id: userId,
        name: vehicleName, odometer_km: String(data.get('odometer_km') ?? '') || null,
      });
      if (error) throw error;
      if (shifts.length === 0) setOnboardingStep('platform');
    }, 'Vehículo guardado.');
  }

  function afterStart() {
    setWeek(undefined);
    refreshAfterSave('Jornada iniciada con la hora del servidor.');
  }

  function saveCloseEarning(event: FormEvent<HTMLFormElement>, shift: Shift) {
    event.preventDefault();
    const form = event.currentTarget; const data = new FormData(form);
    void act(async () => {
      const { error } = await client.from('courier_earnings').insert({
        user_id: userId, platform_id: shift.platform_id, shift_id: shift.id, mode: 'shift',
        earned_on: localDateTime(shift.started_at).slice(0, 10), reported_amount: data.get('reported_amount'),
        tips: data.get('tips'), bonuses: data.get('bonuses'), orders: Number(data.get('orders')),
        tips_included: data.get('tips_included') === 'on', bonuses_included: data.get('bonuses_included') === 'on',
        notes: String(data.get('notes') ?? '').trim(),
      });
      if (error) throw error;
      setSummaryReload((count) => count + 1);
    }, 'Ganancia guardada. El cierre ya muestra el resultado.');
  }

  function linkReceipt(receiptId: string, shiftId: string) {
    void act(async () => {
      const { error } = await client.from('courier_receipts').update({ shift_id: shiftId }).eq('id', receiptId);
      if (error) throw error;
      setSummaryReload((count) => count + 1);
    }, 'Cobro asociado a esta jornada.');
  }

  function startPlannedShift(plan: ShiftPlan) {
    if (openShift) { setMessage('Finaliza o pausa tu jornada actual antes de iniciar otra.'); return; }
    setSection('jornadas');
    setStartSheet({ plan });
  }


  const startDialog = startSheet && !openShift && <StartShiftSheet platforms={activePlatforms} odometer={vehicle?.odometer_km ?? null}
    initialPlatform={startPlatform} plan={startSheet.plan} onClose={() => setStartSheet(null)}
    onStart={values => startCourierShift(client, values)} onStarted={afterStart} />;

  if (onboarding) {
    const step = account?.enabled ? onboardingStep : 'welcome';
    const steps = [
      { id: 'welcome', label: 'Bienvenida' },
      { id: 'vehicle', label: 'Vehículo' },
      { id: 'platform', label: 'Plataforma' },
      { id: 'start', label: 'Primera jornada' },
    ] as const;
    const current = steps.findIndex((item) => item.id === step);
    return <section className="panel courier-onboarding" aria-labelledby="courier-welcome-title">
      {onReturn && <button type="button" className="text-button" onClick={onReturn}>← Volver</button>}
      {startDialog}
      <div className="courier-onboarding-hero">
        <span className="dashboard-eyebrow">OUR SPACE · DELIVERY</span>
        <h1 id="courier-welcome-title">Bienvenido a Reparto</h1>
        <p>Prepara tu trabajo una vez. Después registra cada jornada en pocos toques.</p>
      </div>
      {loadError && <LoadError busy={retrying} onRetry={() => { setRetrying(true); void refresh().catch(() => setLoadError(true)).finally(() => setRetrying(false)); }} />}
    {message && <AppToast message={message} setMessage={setMessage} />}
      <ol className="courier-onboarding-steps" aria-label="Pasos para empezar">
        {steps.map((item, index) => <li key={item.id} data-current={index === current} data-complete={index < current} aria-current={index === current ? 'step' : undefined}>
          <span>{index < current ? '✓' : index + 1}</span><strong>{item.label}</strong>
        </li>)}
      </ol>
      <div className="courier-onboarding-stage">
        {step === 'welcome' && <>
          <h2>Tu espacio para el trabajo de delivery</h2>
          <p>Vehículo, plataforma y primera jornada. Tus cobros y ganancias quedarán separados.</p>
          <button type="button" disabled={busy} onClick={() => {
            if (account?.enabled) setOnboardingStep(vehicle ? activePlatforms.length ? 'start' : 'platform' : 'vehicle');
            else void setRole(true);
          }}>{account?.enabled ? 'Continuar' : 'Activar mi reparto'}</button>
        </>}
        {step === 'vehicle' && <>
          <h2>¿Cómo repartes?</h2>
          <p>Elige tu vehículo. El odómetro es opcional.</p>
          <form className="courier-form" onSubmit={saveVehicle}>
            <AppSelect label="Vehículo" name="name" value={vehicleName}
              options={[...(vehicleName && !['Bicicleta', 'Moto', 'Carro'].includes(vehicleName)
                ? [{ value: vehicleName, label: vehicleName }] : []),
                { value: '', label: 'Elige vehículo' }, { value: 'Bicicleta', label: 'Bicicleta' },
                { value: 'Moto', label: 'Moto' }, { value: 'Carro', label: 'Carro' }]}
              onValueChange={setVehicleName} />
            <AppLabel>Odómetro actual (km, opcional)<AppInput type="number" name="odometer_km" min="0" step="0.1" defaultValue={vehicle?.odometer_km ?? ''} /></AppLabel>
            <button disabled={busy || !vehicleName}>Guardar y continuar</button>
          </form>
          {vehicle && <button type="button" className="secondary" onClick={() => setOnboardingStep('platform')}>Continuar con {vehicle.name}</button>}
        </>}
        {step === 'platform' && <>
          <h2>¿Con qué app trabajas?</h2>
          {activePlatforms.length > 0 && <>
            <AppSelect label="Plataforma" name="onboarding_platform" value={startPlatform || activePlatforms[0].id}
              options={activePlatforms.map((item) => ({ value: item.id, label: item.name }))} onValueChange={setStartPlatform} />
            <button type="button" onClick={() => setOnboardingStep('start')}>Usar esta plataforma</button>
          </>}
          <details className="form-more" open={activePlatforms.length === 0}><summary>{activePlatforms.length ? 'Agregar otra plataforma' : 'Agregar plataforma'}</summary>
            <form className="courier-form" onSubmit={addPlatform}>
              <AppLabel>Nombre<AppInput name="name" maxLength={80} placeholder="Ej. PedidosYa" required /></AppLabel>
              <button disabled={busy}>Guardar plataforma</button>
            </form>
          </details>
        </>}
        {step === 'start' && <>
          <h2>Ya puedes empezar</h2>
          <p>{vehicle?.name ?? 'Vehículo'} · La hora de inicio se guarda automáticamente.</p>
          {activePlatforms.length ? <button type="button" disabled={busy} onClick={() => setStartSheet({ plan: nextPlan })}>Iniciar primera jornada</button>
            : <button type="button" onClick={() => setOnboardingStep('platform')}>Configurar plataforma</button>}
        </>}
        <div className="courier-onboarding-actions">
          {current > 0 && <button type="button" className="text-button" onClick={() => setOnboardingStep(steps[current - 1].id)}>← Volver</button>}
          <button type="button" className="text-button" onClick={() => setOnboardingDismissed(true)}>Ver panel de reparto</button>
          {paired && <button type="button" className="text-button" onClick={() => setSection('ayuda')}>Ayudar a mi pareja</button>}
        </div>
      </div>
    </section>;
  }

  if (embedded) {
    if (loadError) return <LoadError onRetry={() => { void refresh().catch(() => setLoadError(true)); }} />;
    if (!loaded) return <GlassSkeleton label="Cargando Reparto" rows={[[40, 60], [50, 100], [50, 100]]} />;
    if (!account?.enabled) return <p>Activa tu cuenta de Reparto para registrar movimientos.</p>;
    return <CourierFinance client={client} userId={userId} platforms={platforms} shifts={shifts}
      ruc={account.ruc} initialSection={initialFinanceEntry} initialShiftId={initialShiftId}
      initialRecord={initialRecord} forceDailyEarning={forceDailyEarning} earningMode={account.earning_mode}
      onBusy={onMovementBusy} onSaved={async () => { onMovementSaved?.(); }} />;
  }

  if (showDashboard && account) return <>
    {loadError && <LoadError onRetry={() => { void refresh().catch(() => setLoadError(true)); }} />}
    {message && <AppToast message={message} setMessage={setMessage} />}
    <CourierDashboard today={today} week={week} onWeek={setWeek}
      performance={performance?.key === key ? performance.data : null}
      shift={openShift} pauses={pauses} summary={summary} platforms={platforms} vehicle={vehicle?.name}
      plan={nextPlan} plansUnavailable={plansUnavailable} recent={shifts.filter(item => item.status === 'completed').slice(0, 3)}
      onStart={plan => setStartSheet({ plan })} onSection={value => {
        if (value === 'ajustes') setSettingsScreen(!vehicle ? 'vehicle' : !activePlatforms.length ? 'platforms' : 'profile');
        setSection(value);
      }} onAction={setAction} onHistory={showClosing} onRetry={() => {
        setPerformance(undefined);
        setSummary(undefined);
        setSummaryReload(value => value + 1);
      }} busy={busy} paired={paired} onReturn={onReturn} />
    {startDialog}
    {action && <CourierActionSheet action={action} client={client} userId={userId} account={account}
      platforms={platforms} shifts={shifts} shift={openShift} pauses={pauses} summary={summary} week={week}
      onClose={() => setAction(null)} onSaved={refreshAfterSave} />}
  </>;

  return <section className="panel courier-panel">
    {onReturn && <button type="button" className="text-button" onClick={onReturn}>← Volver</button>}
    <h1>Trabajo de reparto</h1>
    <p className="field-hint">Jornadas y movimientos privados.</p>
    {loadError && <LoadError busy={retrying} onRetry={() => { setRetrying(true); void refresh().catch(() => setLoadError(true)).finally(() => setRetrying(false)); }} />}
    {message && <AppToast message={message} setMessage={setMessage} />}
    {!loaded ? (!loadError && <GlassSkeleton label="Cargando Reparto" rows={[[36, 44, 25], [45, 100], [38, 55], [55, 50, 50], [115, 100], [50, 100]]} />) : <>
      {!account?.enabled && paired && <nav className="section-tabs" aria-label="Reparto personal o ayuda a mi pareja">
        <button type="button" className="secondary" aria-current={section !== 'ayuda' ? 'page' : undefined} onClick={() => setSection('jornadas')}>Mi reparto</button>
        <button type="button" className="secondary" aria-current={section === 'ayuda' ? 'page' : undefined} onClick={() => setSection('ayuda')}>Ayudar a mi pareja</button>
      </nav>}
      {!account?.enabled && section !== 'ayuda' && <div className="courier-role-card">
        <div><strong>¿Repartes pedidos?</strong><p>Activa tu registro y la skin de reparto.</p></div>
        <button type="button" disabled={busy} onClick={() => void setRole(true)}>Soy repartidor</button>
      </div>}
      {account?.enabled && <>
        <div className="courier-mobile-section"><AppSelect label="Ver en Reparto" name="courier_section"
          value={section} options={courierSections.filter((item) => paired || item.value !== 'ayuda')}
          onValueChange={(value) => setSection(value as CourierSection)} /></div>
        <nav className="courier-tabs" aria-label="Trabajo de reparto">
          {courierSections.filter((item) => paired || item.value !== 'ayuda').map(({ value, label }) =>
            <button key={value} type="button" className={section === value ? '' : 'secondary'}
              aria-pressed={section === value} onClick={() => setSection(value)}>
              {label}
            </button>)}
        </nav>
        {section === 'agenda' && <CourierShiftCalendar client={client} userId={userId} platforms={platforms}
          plans={shiftPlans} shifts={shifts} unavailable={plansUnavailable} activeShift={Boolean(openShift)}
          onSaved={refresh} onStartPlan={startPlannedShift} />}
        {section === 'historial' && <div className="courier-section">
          <h2>Historial de jornadas</h2>
          {shifts.length === 0 ? <p>Aún no tienes jornadas.</p> : <ul className="courier-list">{shifts.map((shift) => {
            const breaks = pauses.filter((item) => item.shift_id === shift.id);
            const pausedMs = breaks.reduce((sum, item) => sum +
              (new Date(item.ended_at ?? new Date()).getTime() - new Date(item.started_at).getTime()), 0);
            const workedHours = Math.max(0, (new Date(shift.ended_at ?? new Date()).getTime() - new Date(shift.started_at).getTime() - pausedMs) / 3600000);
            return <li key={shift.id}><strong>{platforms.find((item) => item.id === shift.platform_id)?.name ?? 'Plataforma'}</strong>
              <p>{dateTime.format(new Date(shift.started_at))} · <StatusBadge tone={shift.status === 'completed' ? 'done' : shift.status === 'paused' ? 'paused' : 'progress'}>{shift.status === 'completed' ? 'Finalizada' : shift.status === 'paused' ? 'Pausada' : 'Activa'}</StatusBadge>
                {' · '}{workedHours.toFixed(1)} h efectivas · {breaks.length} pausas
                {shift.odometer_start != null && shift.odometer_end != null ? ` · ${(Number(shift.odometer_end) - Number(shift.odometer_start)).toFixed(1)} km` : ''}</p>
              {breaks.length > 0 && <details><summary>Ver pausas</summary><ul>{breaks.map((item) => <li key={item.id}>
                {dateTime.format(new Date(item.started_at))} → {item.ended_at ? dateTime.format(new Date(item.ended_at)) : <StatusBadge tone="progress">En curso</StatusBadge>}
                {item.odometer_pause ? ` · Pausa ${item.odometer_pause} km` : ''}
                {item.odometer_resume ? ` · Reanudó ${item.odometer_resume} km` : ''}</li>)}</ul></details>}
              {shift.status === 'completed' && <>
                <button type="button" className="secondary" onClick={() => { setSummaryId(shift.id); setCloseFlowId(shift.id);
                  setSummary(undefined); setSummaryReload((count) => count + 1); }}>Ver cierre</button>
                {summaryId === shift.id && <div className="courier-shift-active">
                  <strong>Resumen de cierre</strong>
                  {summary === 'error' ? <LoadError onRetry={() => setSummaryReload(count => count + 1)} /> :
                    !summary ? <GlassSkeleton label="Cargando cierre" rows={[[25, 75], [32, 60], [24, 100]]} /> : <>
                    <p>Ganancia informada {money(summary.gross / 100)} · Cobros de clientes {money(summary.receipts / 100)} (se muestran aparte)</p>
                    <p>Gastos {money(summary.expenses / 100)} · Combustible {money(summary.fuel / 100)}</p>
                    <p>Caja esperada {money((cents(shift.opening_cash) + summary.cashReceipts - summary.cashSpent) / 100)}
                      {shift.cash_counted != null ? ` · Diferencia ${money((cents(shift.cash_counted) - cents(shift.opening_cash) - summary.cashReceipts + summary.cashSpent) / 100)}` : ''}</p>
                    {summary.movements.length > 0 && <details><summary>Movimientos ({summary.movements.length})</summary>
                      <ul className="courier-list">{summary.movements.map((item) => <li key={`${item.kind}-${item.id}`}>
                        <strong>{item.kind} · {money(item.amount)}</strong>
                        <p>{dateTime.format(new Date(item.occurred_at))} · {paymentLabels[item.payment_method ?? ''] ?? 'Sin medio'}
                          {item.description ? ` · ${item.description}` : ''}</p>
                      </li>)}</ul></details>}
                    {summary.unlinked.length > 0 && <details open={closeFlowId === shift.id}><summary>Cobros sin jornada en este horario ({summary.unlinked.length})</summary>
                      <ul className="courier-list">{summary.unlinked.map((item) => <li key={item.id}>
                        <strong>{money(item.amount)} · {paymentLabels[item.payment_method] ?? item.payment_method}</strong>
                        <p>{dateTime.format(new Date(item.occurred_at))}{item.description ? ` · ${item.description}` : ''}</p>
                        <button type="button" disabled={busy} onClick={() => linkReceipt(item.id, shift.id)}>Asociar a esta jornada</button>
                      </li>)}</ul></details>}
                    {closeFlowId === shift.id && <div>
                      <h3>Completar el cierre</h3>
                      {summary.earningCount > 0 ? <p>Ganancia de esta jornada registrada.</p>
                        : summary.dailyEarning ? <p>Ya existe una ganancia diaria para esta plataforma y fecha. Puedes revisar ese registro en Cobros y gastos.</p>
                          : <form className="courier-form" onSubmit={(event) => saveCloseEarning(event, shift)}>
                            <p>Escribe el importe informado por la plataforma. Los cobros individuales se muestran aparte y no se suman de nuevo.</p>
                            <AppLabel>Ganancia informada (PEN)<AppInput type="number" name="reported_amount" min="0" step="0.01" required /></AppLabel>
                            <AppLabel>Propinas (PEN)<AppInput type="number" name="tips" min="0" step="0.01" defaultValue="0" required /></AppLabel>
                            <AppLabel>Bonos (PEN)<AppInput type="number" name="bonuses" min="0" step="0.01" defaultValue="0" required /></AppLabel>
                            <AppLabel>Pedidos<AppInput type="number" name="orders" min="0" step="1" defaultValue="0" required /></AppLabel>
                            <AppLabel>Notas<AppInput name="notes" maxLength={500} /></AppLabel>
                            <AppLabel className="courier-check"><AppCheckbox name="tips_included" /> Propinas incluidas en el importe</AppLabel>
                            <AppLabel className="courier-check"><AppCheckbox name="bonuses_included" /> Bonos incluidos en el importe</AppLabel>
                            <button disabled={busy}>Guardar ganancia</button>
                          </form>}
                      <button type="button" className="secondary" onClick={() => setCloseFlowId(null)}>Terminar por ahora</button>
                    </div>}
                  </>}
                </div>}
                <form className="courier-form" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget);
                  void act(async () => { const { error } = await client.rpc('courier_count_cash', {
                    p_shift_id: shift.id, p_counted: data.get('cash_counted'),
                  }); if (error) throw error; setSummaryReload((count) => count + 1); }, 'Arqueo guardado.'); }}>
                  <AppLabel>Efectivo contado (PEN)<AppInput type="number" name="cash_counted" min="0" step="0.01" defaultValue={shift.cash_counted ?? ''} required /></AppLabel>
                  <button disabled={busy}>Guardar arqueo</button>
                </form>
                <details><summary>Corregir horario</summary>
                  <form className="courier-form" onSubmit={async (event) => { event.preventDefault(); const data = new FormData(event.currentTarget);
                    if (!await confirmAction('¿Confirmas la corrección de esta jornada?')) return;
                    void act(async () => { const { error } = await client.rpc('courier_correct_shift_time', {
                      p_shift_id: shift.id, p_started_at: new Date(`${data.get('started_at')}:00-05:00`).toISOString(),
                      p_ended_at: new Date(`${data.get('ended_at')}:00-05:00`).toISOString(),
                    }); if (error) throw error; }, 'Horario corregido.'); }}>
                    <AppLabel>Inicio<AppDateTimeInput name="started_at" defaultValue={localDateTime(shift.started_at)} required /></AppLabel>
                    <AppLabel>Final<AppDateTimeInput name="ended_at" defaultValue={localDateTime(shift.ended_at!)} required /></AppLabel>
                    <button disabled={busy}>Confirmar corrección</button>
                  </form></details>
              </>}
            </li>;
          })}</ul>}
        </div>}
        {section === 'finanzas' && <CourierFinance key={`${initialFinanceEntry}:${initialShiftId}`} client={client} userId={userId} platforms={platforms} shifts={shifts}
          ruc={account.ruc} initialSection={initialFinanceEntry}
          initialShiftId={initialShiftId}
          forceDailyEarning={forceDailyEarning}
          earningMode={account.earning_mode} onSaved={async () => { await refresh(); setSummaryReload((count) => count + 1); }} />}
        {section === 'reportes' && <CourierReports client={client} platforms={platforms} weeklyGoal={account.weekly_goal} />}
        {section === 'ajustes' && <div className="courier-section">
          <nav className="section-tabs" aria-label="Ajustes de reparto">
            {([{ key: 'profile', label: 'Perfil' }, { key: 'platforms', label: 'Plataformas' },
              { key: 'vehicle', label: 'Vehículo' }, { key: 'ruc', label: 'RUC' }] as const).map((item) =>
              <button key={item.key} type="button" className="secondary" aria-current={settingsScreen === item.key ? 'page' : undefined}
                onClick={() => setSettingsScreen(item.key)}>{item.label}</button>)}
          </nav>
          {settingsScreen === 'profile' && <>
          <h2>Preferencias personales</h2>
          {paired && <div className="courier-role-card">
            <div><strong>Registro asistido por mi pareja</strong>
              <p>Podrá añadir cobros y gastos de trabajo a tu jornada activa. No podrá cerrarla ni cambiar tus ajustes o reportes. Puedes quitar el permiso cuando quieras.</p></div>
            <button type="button" className={account.allow_partner_logging ? 'secondary' : ''} disabled={busy}
              onClick={() => void act(async () => { const { error } = await client.from('courier_accounts')
                .update({ allow_partner_logging: !account.allow_partner_logging }).eq('user_id', userId);
                if (error) throw error;
              }, account.allow_partner_logging ? 'Permiso retirado.' : 'Tu pareja ya puede registrar movimientos durante tus jornadas.')}
            >{account.allow_partner_logging ? 'Quitar permiso' : 'Permitir registro'}</button>
          </div>}
          <form className="courier-form" onSubmit={saveProfile}>
            <AppLabel>Nombre en el trabajo<AppInput name="display_name" maxLength={80} defaultValue={account.display_name ?? ''} /></AppLabel>
            <AppSelect label="Registrar ingresos por" name="earning_mode" value={earningMode}
              options={[{ value: 'daily', label: 'Día' }, { value: 'shift', label: 'Jornada' }]} onValueChange={setEarningMode} />
            <AppLabel>Meta semanal (PEN)<AppInput type="number" name="weekly_goal" min="0.01" step="0.01" defaultValue={account.weekly_goal ?? ''} /></AppLabel>
            <button disabled={busy}>Guardar preferencias</button>
          </form>
          <button type="button" className="secondary" disabled={busy} onClick={() => void setRole(false)}>Desactivar mi rol de repartidor</button>
          </>}
          {settingsScreen === 'ruc' && <>
          <h2>RUC para gastos</h2>
          <p>Se usará cuando marques un gasto como pagado con RUC. Puedes cambiarlo o quitarlo aquí; los gastos anteriores conservan el número que usaron.</p>
          <form className="courier-form" onSubmit={saveRuc}>
            <AppLabel>Tu RUC<AppInput name="ruc" inputMode="numeric" pattern="[0-9]{11}" maxLength={11}
              defaultValue={account.ruc ?? ''} placeholder="11 dígitos" /></AppLabel>
            <button disabled={busy}>Guardar RUC</button>
          </form>
          </>}
          {settingsScreen === 'platforms' && <>
          <h2>Plataformas</h2>
          <form className="courier-form" onSubmit={addPlatform}>
            <AppLabel>Nombre de la plataforma<AppInput name="name" maxLength={80} placeholder="Ej. PedidosYa" required /></AppLabel>
            <button disabled={busy}>Añadir plataforma</button>
          </form>
          {platforms.length === 0 ? <p>Aún no tienes plataformas.</p> : <ul className="courier-list">{platforms.map((item) => <li key={item.id}>
            <form className="courier-form" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget);
              void act(async () => { const { error } = await client.from('courier_platforms').update({
                name: String(data.get('name')).trim(), cash_limit: String(data.get('cash_limit') ?? '') || null,
                active: data.get('active') === 'on',
              }).eq('id', item.id); if (error) throw error; }, 'Plataforma actualizada.'); }}>
              <AppLabel>Nombre<AppInput name="name" defaultValue={item.name} required /></AppLabel>
              <AppLabel>Límite de efectivo (PEN)<AppInput type="number" name="cash_limit" min="0" step="0.01" defaultValue={item.cash_limit ?? ''} /></AppLabel>
              <AppLabel className="courier-check"><AppCheckbox name="active" defaultChecked={item.active} /> Activa</AppLabel>
              <button disabled={busy}>Guardar</button>
            </form>
            <button type="button" className="text-button" disabled={busy} onClick={async () => {
              if (!await confirmAction(`¿Eliminar ${item.name}? Si tiene historial, desconéctala en su lugar.`)) return;
              void act(async () => { const { error } = await client.from('courier_platforms').delete().eq('id', item.id);
                if (error?.code === '23503') throw new Error('La plataforma tiene historial. Desactívala para conservar sus jornadas y cobros.');
                if (error) throw error;
              }, 'Plataforma eliminada.');
            }}>Eliminar plataforma</button>
          </li>)}</ul>}
          </>}
          {settingsScreen === 'vehicle' && <>
          <h2>Vehículo</h2>
          <form className="courier-form" onSubmit={saveVehicle}>
            <AppSelect label="Tipo de vehículo" name="name" value={vehicleName}
              options={[...(vehicleName && !['Bicicleta', 'Moto', 'Carro'].includes(vehicleName)
                ? [{ value: vehicleName, label: vehicleName }] : []),
                { value: '', label: 'Elige vehículo' }, { value: 'Bicicleta', label: 'Bicicleta' },
                { value: 'Moto', label: 'Moto' }, { value: 'Carro', label: 'Carro' }]}
              onValueChange={setVehicleName} />
            <AppLabel>Odómetro actual (km)<AppInput type="number" name="odometer_km" min="0" step="0.1" defaultValue={vehicle?.odometer_km ?? ''} /></AppLabel>
            <button disabled={busy || !vehicleName}>Guardar vehículo</button>
          </form>
          </>}
        </div>}
        {section === 'ayuda' && paired && <CourierPartnerLog client={client} />}
      </>}
      {!account?.enabled && paired && section === 'ayuda' && <CourierPartnerLog client={client} />}
    </>}
  </section>;
}
