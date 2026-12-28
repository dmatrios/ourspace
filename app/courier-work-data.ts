'use client';

import { readPerformance, readShiftSummary, type Account, type Client, type CourierSection, type DeliveryAction, type Pause, type Performance, type Platform, type Shift, type ShiftSummary, type Vehicle } from './courier-data';
import { limaDay } from '../lib/income-target';
import { periodBounds } from '../lib/finance-plan';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { ShiftPlan } from './courier-shift-calendar';
import { allRows } from '../lib/supabase-pages';


export type CourierWorkProps = {
  client: Client; userId: string; paired: boolean; onRoleChange: () => Promise<void>;
  onReturn?: () => void;
  embedded?: boolean; initialRecord?: string; onMovementSaved?: () => void; onMovementBusy?: (busy: boolean) => void;
  initialSection?: 'jornadas' | 'agenda' | 'finanzas' | 'reportes'; initialFinanceEntry?: 'earnings' | 'expenses' | 'fuel' | 'receipts'; initialShiftId?: string; forceDailyEarning?: boolean;
};
export function useCourierWork({ client, userId, onRoleChange, initialSection = 'jornadas', embedded = false }: CourierWorkProps) {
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
      allRows<ShiftPlan>(client, 'courier_shift_plans', 'id,platform_id,scheduled_start_at,scheduled_end_at,status,started_shift_id,color_id,google_sync_enabled,google_reminder_minutes,google_event_id,google_sync_status')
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

  function startPlannedShift(plan: ShiftPlan) {
    if (openShift) { setMessage('Finaliza o pausa tu jornada actual antes de iniciar otra.'); return; }
    setSection('jornadas');
    setStartSheet({ plan });
  }


  function retry() {
    setRetrying(true);
    void refresh().catch(() => setLoadError(true)).finally(() => setRetrying(false));
  }

  function reloadSummary() {
    setSummaryReload(count => count + 1);
  }

  function retryDashboard() {
    setPerformance(undefined);
    setSummary(undefined);
    reloadSummary();
  }

  return {
    client, userId, account, platforms, vehicle, shifts, shiftPlans, plansUnavailable, pauses, loaded, loadError,
    retrying, busy, message, setMessage, section, setSection, settingsScreen, setSettingsScreen,
    onboardingStep, setOnboardingStep, setOnboardingDismissed, startPlatform, setStartPlatform, startSheet,
    setStartSheet, earningMode, setEarningMode, vehicleName, setVehicleName, action, setAction, today, setWeek,
    performance: performance?.key === key ? performance.data : null, summary, setSummary, summaryId, setSummaryId,
    closeFlowId, setCloseFlowId, refresh, retry, retryDashboard, reloadSummary, openShift, activePlatforms, week, onboarding,
    showDashboard, nextPlan, showClosing, refreshAfterSave, act, setRole, saveProfile, saveRuc,
    addPlatform, saveVehicle, afterStart, startPlannedShift,
  };
}

export type CourierWorkState = ReturnType<typeof useCourierWork>;
