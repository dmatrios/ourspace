'use client';
import { LoadingState, LoadError } from './load-state';
import { confirmAction } from './confirm-action';

import { AppCheckbox, AppDateTimeInput, AppInput, AppLabel, AppSelect } from './ui-fields';

import AppToast from './app-toast';
import StatusBadge from './status-badge';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import CourierFinance from './courier-finance';
import CourierReports from './courier-reports';
import CourierPartnerLog from './courier-partner-log';
import CourierShiftCalendar, { type ShiftPlan } from './courier-shift-calendar';
import { connect } from '../lib/supabase';
import { allRows } from '../lib/supabase-pages';

type Client = NonNullable<ReturnType<typeof connect>>;
type Account = { user_id: string; enabled: boolean; allow_partner_logging: boolean; display_name: string | null; earning_mode: 'daily' | 'shift'; weekly_goal: string | null; ruc: string | null };
type Platform = { id: string; name: string; active: boolean; cash_limit: string | null };
type Vehicle = { name: string; odometer_km: string | null };
type Shift = { id: string; platform_id: string; status: 'active' | 'paused' | 'completed'; started_at: string; ended_at: string | null;
  odometer_start: string | null; odometer_end: string | null; opening_cash: string; cash_counted: string | null };
type Pause = { id: string; shift_id: string; started_at: string; ended_at: string | null;
  odometer_pause: string | null; odometer_resume: string | null };
type ShiftMovement = { id: string; kind: 'Cobro' | 'Gasto' | 'Combustible'; amount: string;
  occurred_at: string; description: string; payment_method: string | null };
type UnlinkedReceipt = { id: string; amount: string; occurred_at: string; description: string; payment_method: string };
type CourierSection = 'jornadas' | 'agenda' | 'historial' | 'finanzas' | 'reportes' | 'ajustes' | 'ayuda';
const courierSections: { value: CourierSection; label: string }[] = [
  { value: 'jornadas', label: 'Jornada actual' }, { value: 'agenda', label: 'Calendario' },
  { value: 'historial', label: 'Historial' }, { value: 'finanzas', label: 'Cobros y gastos' },
  { value: 'reportes', label: 'Reportes' }, { value: 'ajustes', label: 'Ajustes' },
  { value: 'ayuda', label: 'Ayudar a mi pareja' },
];
type ShiftSummary = { gross: number; receipts: number; cashReceipts: number; cashSpent: number;
  expenses: number; fuel: number; earningCount: number; dailyEarning: boolean;
  movements: ShiftMovement[]; unlinked: UnlinkedReceipt[] };
const currency = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });
const dateTime = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Lima' });
const paymentLabels: Record<string, string> = { cash: 'Efectivo', yape: 'Yape', plin: 'Plin', card: 'Tarjeta' };

function money(value: string | number | null) { return currency.format(Number(value ?? 0)); }
function cents(value: string | number | null) {
  const [whole, fraction = ''] = String(value ?? 0).split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0').slice(0, 2));
}
function localDateTime(value: string) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value)).replace(' ', 'T').slice(0, 16);
}

export default function CourierWork({ client, userId, paired, onRoleChange, initialSection = 'jornadas', initialFinanceEntry = 'earnings', initialShiftId = '', forceDailyEarning = false }: {
  client: Client; userId: string; paired: boolean; onRoleChange: () => Promise<void>;
  initialSection?: 'jornadas' | 'agenda' | 'finanzas'; initialFinanceEntry?: 'earnings' | 'expenses'; initialShiftId?: string; forceDailyEarning?: boolean;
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
  const [financeEntry, setFinanceEntry] = useState<'earnings' | 'receipts' | 'expenses' | 'fuel'>(initialFinanceEntry);
  const [startPlatform, setStartPlatform] = useState('');
  const [startPlanId, setStartPlanId] = useState<string | null>(null);
  const [earningMode, setEarningMode] = useState('daily');
  const [vehicleName, setVehicleName] = useState('');
  const [pauseOdometer, setPauseOdometer] = useState('');
  const [summaryId, setSummaryId] = useState<string | null>(null);
  const [closeFlowId, setCloseFlowId] = useState<string | null>(null);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const [summary, setSummary] = useState<ShiftSummary | null>(null);
  const [summaryReload, setSummaryReload] = useState(0);

  const refresh = useCallback(async () => {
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

  useEffect(() => {
    const timer = window.setInterval(() => setClockNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!summaryId) return;
    let active = true;
    const load = async () => {
      const shift = shifts.find((item) => item.id === summaryId);
      if (!shift) return;
      const day = localDateTime(shift.started_at).slice(0, 10);
      const [earnings, daily, receipts, expenses, fuel, unlinked] = await Promise.all([
        client.from('courier_earnings').select('reported_amount,tips,bonuses,tips_included,bonuses_included').eq('shift_id', summaryId),
        client.from('courier_earnings').select('id').eq('platform_id', shift.platform_id).eq('earned_on', day).eq('mode', 'daily'),
        client.from('courier_receipts').select('id,amount,payment_method,description,occurred_at').eq('shift_id', summaryId),
        client.from('courier_expenses').select('id,amount,payment_method,description,occurred_at').eq('shift_id', summaryId),
        client.from('courier_fuel').select('id,amount,payment_method,notes,occurred_at').eq('shift_id', summaryId),
        client.from('courier_receipts').select('id,amount,payment_method,description,occurred_at')
          .eq('platform_id', shift.platform_id).is('shift_id', null)
          .gte('occurred_at', shift.started_at).lte('occurred_at', shift.ended_at ?? new Date().toISOString()),
      ]);
      if (!active || earnings.error || daily.error || receipts.error || expenses.error || fuel.error || unlinked.error) return;
      const gross = (earnings.data ?? []).reduce((sum, item) => sum + cents(item.reported_amount) +
        (item.tips_included ? 0 : cents(item.tips)) + (item.bonuses_included ? 0 : cents(item.bonuses)), 0);
      const receiptTotal = (receipts.data ?? []).reduce((sum, item) => sum + cents(item.amount), 0);
      const cashReceipts = (receipts.data ?? []).filter((item) => item.payment_method === 'cash')
        .reduce((sum, item) => sum + cents(item.amount), 0);
      const cashSpent = [...(expenses.data ?? []), ...(fuel.data ?? [])].filter((item) => item.payment_method === 'cash')
        .reduce((sum, item) => sum + cents(item.amount), 0);
      const movements: ShiftMovement[] = [
        ...(receipts.data ?? []).map((item) => ({ id: item.id, kind: 'Cobro' as const, amount: item.amount,
          payment_method: item.payment_method, occurred_at: item.occurred_at, description: item.description })),
        ...(expenses.data ?? []).map((item) => ({ id: item.id, kind: 'Gasto' as const, amount: item.amount,
          payment_method: item.payment_method, occurred_at: item.occurred_at, description: item.description })),
        ...(fuel.data ?? []).map((item) => ({ id: item.id, kind: 'Combustible' as const, amount: item.amount,
          payment_method: item.payment_method, occurred_at: item.occurred_at, description: item.notes })),
      ].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
      setSummary({ gross, receipts: receiptTotal, cashReceipts, cashSpent,
        expenses: (expenses.data ?? []).reduce((sum, item) => sum + cents(item.amount), 0),
        fuel: (fuel.data ?? []).reduce((sum, item) => sum + cents(item.amount), 0),
        earningCount: earnings.data?.length ?? 0, dailyEarning: Boolean(daily.data?.length),
        movements, unlinked: unlinked.data ?? [] });
    };
    void load();
    return () => { active = false; };
  }, [client, shifts, summaryId, summaryReload]);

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

  function startShift(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form);
    void act(async () => {
      const odometer = String(data.get('odometer') ?? '') || null;
      const openingCash = String(data.get('opening_cash') ?? '') || 0;
      const { error } = startPlanId
        ? await client.rpc('courier_start_planned_shift', { p_plan_id: startPlanId, p_odometer: odometer, p_opening_cash: openingCash })
        : await client.rpc('courier_start_shift', { p_platform_id: activePlatforms.find((item) => item.id === startPlatform)?.id ?? activePlatforms[0]?.id,
          p_odometer: odometer, p_opening_cash: openingCash });
      if (error) throw error; form.reset();
      setStartPlanId(null);
    }, 'Jornada iniciada con la hora del servidor.');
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

  const openShift = shifts.find((item) => item.status !== 'completed');
  const activePlatforms = platforms.filter((item) => item.active);
  const nextPlan = shiftPlans.find((item) => item.status === 'scheduled' && !item.started_shift_id
    && new Date(item.scheduled_end_at).getTime() >= clockNow
    && activePlatforms.some((platform) => platform.id === item.platform_id));
  function startPlannedShift(plan: ShiftPlan) {
    if (openShift) { setMessage('Finaliza o pausa tu jornada actual antes de iniciar otra.'); return; }
    setStartPlanId(plan.id); setStartPlatform(plan.platform_id); setSection('jornadas');
    window.requestAnimationFrame(() => document.getElementById('courier-start-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }
  function openFinance(entry: typeof financeEntry) { setFinanceEntry(entry); setSection('finanzas'); }

  if (loaded && shifts.length === 0 && !onboardingDismissed && section !== 'ayuda' && section !== 'finanzas') {
    const step = account?.enabled ? onboardingStep : 'welcome';
    const steps = [
      { id: 'welcome', label: 'Bienvenida' },
      { id: 'vehicle', label: 'Vehículo' },
      { id: 'platform', label: 'Plataforma' },
      { id: 'start', label: 'Primera jornada' },
    ] as const;
    const current = steps.findIndex((item) => item.id === step);
    return <section className="panel courier-onboarding" aria-labelledby="courier-welcome-title">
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
          {activePlatforms.length ? <form className="courier-form" onSubmit={startShift}>
            <AppSelect label="Plataforma" name="platform" value={startPlatform || activePlatforms[0].id}
              options={activePlatforms.map((item) => ({ value: item.id, label: item.name }))} onValueChange={setStartPlatform} />
            <details className="form-more"><summary>Odómetro y efectivo inicial (opcionales)</summary><div>
              <AppLabel>Odómetro inicial (km)<AppInput type="number" name="odometer" min="0" step="0.1" defaultValue={vehicle?.odometer_km ?? ''} /></AppLabel>
              <AppLabel>Efectivo inicial (PEN)<AppInput type="number" name="opening_cash" min="0" step="0.01" defaultValue="0" /></AppLabel>
            </div></details>
            <button disabled={busy}>Iniciar primera jornada</button>
          </form> : <button type="button" onClick={() => setOnboardingStep('platform')}>Configurar plataforma</button>}
        </>}
        <div className="courier-onboarding-actions">
          {current > 0 && <button type="button" className="text-button" onClick={() => setOnboardingStep(steps[current - 1].id)}>← Volver</button>}
          <button type="button" className="text-button" onClick={() => setOnboardingDismissed(true)}>Ver panel de reparto</button>
          {paired && <button type="button" className="text-button" onClick={() => setSection('ayuda')}>Ayudar a mi pareja</button>}
        </div>
      </div>
    </section>;
  }

  return <section className="panel courier-panel">
    <h1>Trabajo de reparto</h1>
    <p className="field-hint">Jornadas y movimientos privados.</p>
    {loadError && <LoadError busy={retrying} onRetry={() => { setRetrying(true); void refresh().catch(() => setLoadError(true)).finally(() => setRetrying(false)); }} />}
    {message && <AppToast message={message} setMessage={setMessage} />}
    {!loaded ? (!loadError && <LoadingState />) : <>
      {!account?.enabled && paired && <nav className="section-tabs" aria-label="Reparto personal o ayuda a mi pareja">
        <button type="button" className="secondary" aria-current={section !== 'ayuda' ? 'page' : undefined} onClick={() => setSection('jornadas')}>Mi reparto</button>
        <button type="button" className="secondary" aria-current={section === 'ayuda' ? 'page' : undefined} onClick={() => setSection('ayuda')}>Ayudar a mi pareja</button>
      </nav>}
      {!account?.enabled && section !== 'ayuda' && <div className="courier-role-card">
        <div><strong>¿Repartes pedidos?</strong><p>Activa tu registro y la skin de reparto.</p></div>
        <button type="button" disabled={busy} onClick={() => void setRole(true)}>Soy repartidor</button>
      </div>}
      {account?.enabled && <>
        <div className="courier-quickbar" aria-label="Registro rápido de reparto">
          <strong>Registrar rápido</strong>
          <div className="courier-actions">
            <button type="button" onClick={() => openFinance('receipts')}>+ Cobro</button>
            <button type="button" className="secondary" onClick={() => openFinance('expenses')}>+ Gasto</button>
            <button type="button" className="secondary" onClick={() => openFinance('fuel')}>+ Combustible</button>
            <button type="button" className="secondary" onClick={() => openFinance('earnings')}>+ Ganancia</button>
          </div>
        </div>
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
        {section === 'jornadas' && <div className="courier-section">
          {shifts.length === 0 && <div className="courier-shift-active">
            <h2>Primeros pasos en reparto</h2>
            <p>Configura una plataforma e inicia tu primera jornada.</p>
            <div className="courier-actions"><button type="button" className="secondary" onClick={() => { setSettingsScreen(vehicle ? 'platforms' : 'vehicle'); setSection('ajustes'); }}>
              {vehicle ? 'Revisar vehículo y plataformas' : 'Configurar vehículo'}</button>
              <button type="button" className="secondary" onClick={() => openFinance('receipts')}>Ver cómo anotar un cobro</button></div>
          </div>}
          {nextPlan && !openShift && <div className="courier-shift-active courier-next-plan">
            <div><span className="field-hint">Próximo turno agendado</span>
              <strong>{platforms.find((item) => item.id === nextPlan.platform_id)?.name ?? 'Plataforma'}</strong>
              <p>{dateTime.format(new Date(nextPlan.scheduled_start_at))}–{dateTime.format(new Date(nextPlan.scheduled_end_at))}</p>
              <small>El tiempo trabajado empieza al iniciar, no a la hora prevista.</small></div>
            <div className="courier-actions"><button type="button" disabled={busy} onClick={() => startPlannedShift(nextPlan)}>Iniciar este turno</button>
              <button type="button" className="secondary" onClick={() => setSection('agenda')}>Ver calendario</button></div>
          </div>}
          <h2>Tu jornada</h2>
          {openShift ? <div className="courier-shift-active">
            <strong>{platforms.find((item) => item.id === openShift.platform_id)?.name ?? 'Plataforma'} <StatusBadge tone={openShift.status === 'paused' ? 'paused' : 'progress'}>{openShift.status === 'paused' ? 'En pausa' : 'En curso'}</StatusBadge></strong>
            <p>Comenzó {dateTime.format(new Date(openShift.started_at))} · Efectivo inicial {money(openShift.opening_cash)}</p>
            <p>Tiempo efectivo: {(() => {
              const paused = pauses.filter((item) => item.shift_id === openShift.id).reduce((sum, item) => sum +
                (new Date(item.ended_at ?? clockNow).getTime() - new Date(item.started_at).getTime()), 0);
              const minutes = Math.max(0, Math.floor((clockNow - new Date(openShift.started_at).getTime() - paused) / 60000));
              return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
            })()}</p>
            <button type="button" className="secondary" onClick={() => { setSummaryId(openShift.id); setSummary(null); setSummaryReload((count) => count + 1); }}>Ver caja actual</button>
            {summaryId === openShift.id && <div>
              {!summary ? <LoadingState /> : <>
                <p>Caja esperada {money((cents(openShift.opening_cash) + summary.cashReceipts - summary.cashSpent) / 100)}</p>
                <p>Cobros en efectivo {money(summary.cashReceipts / 100)} · Pagos en efectivo {money(summary.cashSpent / 100)}</p>
                {platforms.find((item) => item.id === openShift.platform_id)?.cash_limit != null && <p>
                  Exceso sobre límite de plataforma: {money(Math.max(0, summary.cashReceipts -
                    cents(platforms.find((item) => item.id === openShift.platform_id)!.cash_limit)) / 100)}</p>}
              </>}
            </div>}
            <section className="courier-shift-control" aria-labelledby="shift-transition-title">
              <div className="courier-shift-control-copy">
                <h3 id="shift-transition-title">{openShift.status === 'paused' ? 'Continuar trabajando' : 'Tomar una pausa'}</h3>
                <p>{openShift.status === 'paused' ? 'Registra el odómetro para reanudar el tiempo efectivo.' : 'Registra el odómetro para pausar el tiempo efectivo.'}</p>
              </div>
              <AppLabel>Odómetro al {openShift.status === 'paused' ? 'reanudar' : 'pausar'} {openShift.odometer_start != null ? '(obligatorio)' : '(sin odómetro inicial)'}
                <AppInput type="number" min="0" step="0.1" value={pauseOdometer} disabled={openShift.odometer_start == null}
                  onChange={(event) => setPauseOdometer(event.target.value)} /></AppLabel>
              <button type="button" disabled={busy || Boolean(openShift.odometer_start != null && !pauseOdometer)} onClick={() => void act(async () => {
                const { error } = await client.rpc('courier_transition_shift', { p_shift_id: openShift.id,
                  p_action: openShift.status === 'paused' ? 'resume' : 'pause',
                  p_odometer: pauseOdometer || null }); if (error) throw error; setPauseOdometer('');
              }, openShift.status === 'paused' ? 'Jornada reanudada.' : 'Pausa iniciada.')}>{openShift.status === 'paused' ? 'Reanudar jornada' : 'Pausar jornada'}</button>
            </section>
            <form className="courier-form" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget);
              void act(async () => { const { error } = await client.rpc('courier_transition_shift', {
                p_shift_id: openShift.id, p_action: 'finish', p_odometer: String(data.get('odometer_end') ?? '') || null,
              }); if (error) throw error; setSummaryId(openShift.id); setCloseFlowId(openShift.id); setSummary(null); setSummaryReload((count) => count + 1);
                setSection('historial');
              }, 'Jornada terminada. Registra la ganancia y cuenta el efectivo.'); }}>
              <div className="courier-shift-finish-copy"><h3>Terminar por hoy</h3><p>La jornada se cerrará y podrás revisar tu resumen.</p></div>
              <AppLabel>Odómetro final (km)<AppInput type="number" name="odometer_end" min="0" step="0.1"
                required={openShift.odometer_start != null && openShift.status !== 'paused'} disabled={openShift.odometer_start == null} /></AppLabel>
              <button className="courier-finish-button" disabled={busy}>Finalizar jornada</button>
            </form>
          </div> : <form id="courier-start-form" className="courier-form" onSubmit={startShift}>
            {startPlanId ? <p className="courier-start-plan-label">Turno agendado · {platforms.find((item) => item.id === startPlatform)?.name ?? 'Plataforma'}</p>
              : <AppSelect label="Plataforma" name="platform" value={startPlatform || activePlatforms[0]?.id || ''}
                options={activePlatforms.map((item) => ({ value: item.id, label: item.name }))} onValueChange={setStartPlatform} />}
            <details className="form-more"><summary>Odómetro y efectivo inicial</summary><div>
              <AppLabel>Odómetro inicial (km)<AppInput type="number" name="odometer" min="0" step="0.1" defaultValue={vehicle?.odometer_km ?? ''} /></AppLabel>
              <AppLabel>Efectivo inicial (PEN)<AppInput type="number" name="opening_cash" min="0" step="0.01" defaultValue="0" /></AppLabel>
            </div></details>
            <button disabled={busy || activePlatforms.length === 0}>{startPlanId ? 'Iniciar jornada agendada' : 'Iniciar jornada'}</button>
            {startPlanId && <button type="button" className="secondary" disabled={busy} onClick={() => setStartPlanId(null)}>Iniciar sin este turno</button>}
          </form>}
          {activePlatforms.length === 0 && <p>Primero añade una plataforma en Ajustes.</p>}
        </div>}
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
                  setSummary(null); setSummaryReload((count) => count + 1); }}>Ver cierre</button>
                {summaryId === shift.id && <div className="courier-shift-active">
                  <strong>Resumen de cierre</strong>
                  {!summary ? <LoadingState /> : <>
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
        {section === 'finanzas' && <CourierFinance key={`${financeEntry}:${initialShiftId}`} client={client} userId={userId} platforms={platforms} shifts={shifts}
          ruc={account.ruc} initialSection={financeEntry}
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
