'use client';
import './styles/courier.css';

import { GlassSkeleton } from './design/components';
import { CourierDashboard } from './courier-dashboard';
import { CourierActionSheet } from './courier-actions';
import type { CourierSection } from './courier-data';
import { LoadError } from './load-state';
import { AppSelect } from './ui-fields';
import AppToast from './app-toast';
import CourierFinance from './courier-finance';
import { StartShiftSheet, startCourierShift } from './start-shift-sheet';
import CourierReports from './courier-reports';
import CourierPartnerLog from './courier-partner-log';
import CourierShiftCalendar from './courier-shift-calendar';
import { useCourierWork, type CourierWorkProps } from './courier-work-data';
import { CourierOnboarding } from './courier-onboarding';
import { CourierHistory } from './courier-history';
import { CourierSettings } from './courier-settings';

const courierSections: { value: CourierSection; label: string }[] = [
  { value: 'jornadas', label: 'Jornada actual' }, { value: 'agenda', label: 'Calendario' },
  { value: 'historial', label: 'Historial' }, { value: 'finanzas', label: 'Cobros y gastos' },
  { value: 'reportes', label: 'Reportes' }, { value: 'ajustes', label: 'Ajustes' },
  { value: 'ayuda', label: 'Ayudar a mi pareja' },
];
export default function CourierWork(props: CourierWorkProps) {
  const { paired, initialFinanceEntry = 'earnings', initialShiftId = '', forceDailyEarning = false,
    embedded = false, initialRecord, onMovementSaved, onMovementBusy, onReturn } = props;
  const work = useCourierWork(props);
  const { client, userId, account, platforms, vehicle, shifts, shiftPlans, plansUnavailable, pauses,
    loaded, loadError, retrying, busy, message, setMessage, section, setSection, setSettingsScreen,
    startPlatform, startSheet, setStartSheet, action, setAction, today, setWeek, performance, summary,
    refresh, retry, retryDashboard, reloadSummary, openShift, activePlatforms, week, onboarding, showDashboard,
    nextPlan, showClosing, refreshAfterSave, setRole, afterStart, startPlannedShift } = work;

  const startDialog = startSheet && !openShift && <StartShiftSheet platforms={activePlatforms} odometer={vehicle?.odometer_km ?? null}
    initialPlatform={startPlatform} plan={startSheet.plan} onClose={() => setStartSheet(null)}
    onStart={values => startCourierShift(client, values)} onStarted={afterStart} />;

  if (onboarding) return <CourierOnboarding work={work} paired={paired} onReturn={onReturn} startDialog={startDialog} />;

  if (embedded) {
    if (loadError) return <LoadError onRetry={retry} />;
    if (!loaded) return <GlassSkeleton label="Cargando Reparto" rows={[[40, 60], [50, 100], [50, 100]]} />;
    if (!account?.enabled) return <p>Activa tu cuenta de Reparto para registrar movimientos.</p>;
    return <CourierFinance client={client} userId={userId} platforms={platforms} shifts={shifts}
      ruc={account.ruc} initialSection={initialFinanceEntry} initialShiftId={initialShiftId}
      initialRecord={initialRecord} forceDailyEarning={forceDailyEarning} earningMode={account.earning_mode}
      onBusy={onMovementBusy} onSaved={async () => { onMovementSaved?.(); }} />;
  }

  if (showDashboard && account) return <>
    {loadError && <LoadError onRetry={retry} />}
    {message && <AppToast message={message} setMessage={setMessage} />}
    <CourierDashboard today={today} week={week} onWeek={setWeek}
      performance={performance}
      shift={openShift} pauses={pauses} summary={summary} platforms={platforms} vehicle={vehicle?.name}
      plan={nextPlan} plansUnavailable={plansUnavailable} recent={shifts.filter(item => item.status === 'completed').slice(0, 3)}
      onStart={plan => setStartSheet({ plan })} onSection={value => {
        if (value === 'ajustes') setSettingsScreen(!vehicle ? 'vehicle' : !activePlatforms.length ? 'platforms' : 'profile');
        setSection(value);
      }} onAction={setAction} onHistory={showClosing} onRetry={retryDashboard}
      busy={busy} paired={paired} onReturn={onReturn} />
    {startDialog}
    {action && <CourierActionSheet action={action} client={client} userId={userId} account={account}
      platforms={platforms} shifts={shifts} shift={openShift} pauses={pauses} summary={summary} week={week}
      onClose={() => setAction(null)} onSaved={refreshAfterSave} />}
  </>;

  return <section className="panel courier-panel">
    {onReturn && <button type="button" className="text-button" onClick={onReturn}>← Volver</button>}
    <h1>Trabajo de reparto</h1>
    <p className="field-hint">Jornadas y movimientos privados.</p>
    {loadError && <LoadError busy={retrying} onRetry={retry} />}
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
        {section === 'historial' && <CourierHistory work={work} />}
        {section === 'finanzas' && <CourierFinance key={`${initialFinanceEntry}:${initialShiftId}`} client={client} userId={userId} platforms={platforms} shifts={shifts}
          ruc={account.ruc} initialSection={initialFinanceEntry}
          initialShiftId={initialShiftId}
          forceDailyEarning={forceDailyEarning}
          earningMode={account.earning_mode} onSaved={async () => { await refresh(); reloadSummary(); }} />}
        {section === 'reportes' && <CourierReports client={client} platforms={platforms} weeklyGoal={account.weekly_goal} />}
        {section === 'ajustes' && <CourierSettings work={work} paired={paired} />}
        {section === 'ayuda' && paired && <CourierPartnerLog client={client} />}
      </>}
      {!account?.enabled && paired && section === 'ayuda' && <CourierPartnerLog client={client} />}
    </>}
  </section>;
}
