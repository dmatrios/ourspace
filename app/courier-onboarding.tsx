'use client';
import './styles/courier-onboarding.css';

import { LoadError } from './load-state';
import { AppInput, AppLabel, AppSelect } from './ui-fields';
import AppToast from './app-toast';
import type { ReactNode } from 'react';
import type { CourierWorkState } from './courier-work-data';

export function CourierOnboarding({ work, paired, onReturn, startDialog }: {
  work: CourierWorkState; paired: boolean; onReturn?: () => void; startDialog: ReactNode;
}) {
  const { account, onboardingStep, loadError, retrying, retry, message, setMessage, busy, setOnboardingStep,
    vehicle, activePlatforms, setRole, saveVehicle, vehicleName, setVehicleName, startPlatform, setStartPlatform,
    addPlatform, setStartSheet, nextPlan, setOnboardingDismissed, setSection } = work;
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
      {loadError && <LoadError busy={retrying} onRetry={retry} />}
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
