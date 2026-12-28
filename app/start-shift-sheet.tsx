'use client';

import { useRef, useState } from 'react';
import type { connect } from '../lib/supabase';
import { GlassButton } from './design/components';
import { BottomSheet } from './design/bottom-sheet';
import { LavenderIcon } from './lavender-ui';
import { AppInput } from './ui-fields';
import styles from './start-shift-sheet.module.css';

export type ShiftStart = {
  platformId: string;
  planId?: string;
  odometer: string | null;
  openingCash: string;
};
export type StartPlatform = { id: string; name: string };

export async function startCourierShift(client: NonNullable<ReturnType<typeof connect>>, values: ShiftStart) {
  const fields = { p_odometer: values.odometer, p_opening_cash: values.openingCash };
  const { error } = values.planId
    ? await client.rpc('courier_start_planned_shift', { ...fields, p_plan_id: values.planId })
    : await client.rpc('courier_start_shift', { ...fields, p_platform_id: values.platformId });
  if (error) throw error;
}

export function StartShiftSheet({ platforms, odometer, plan, initialPlatform, onClose, onStart, onStarted }: {
  platforms: StartPlatform[];
  odometer: string | null;
  plan?: { id: string; platform_id: string };
  initialPlatform?: string;
  onClose: () => void;
  onStart: (values: ShiftStart) => Promise<void>;
  onStarted?: () => void;
}) {
  const [platformId, setPlatform] = useState(plan?.platform_id ??
    platforms.find(item => item.id === initialPlatform)?.id ?? platforms[0]?.id);
  const [planId, setPlanId] = useState(plan?.id);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const submitting = useRef(false);
  const available = platforms.some(item => item.id === platformId);
  return <BottomSheet title="Iniciar jornada" busy={busy} closing={started} onClose={() => {
    onClose();
    if (started) onStarted?.();
  }}>
    <form className={styles.form} onSubmit={async event => {
      event.preventDefault();
      if (submitting.current || !available || started) return;
      submitting.current = true;
      setBusy(true);
      setError('');
      const data = new FormData(event.currentTarget);
      try {
        await onStart({ platformId, planId, odometer: String(data.get('odometer') ?? '') || null,
          openingCash: String(data.get('opening_cash') ?? '') || '0' });
        setStarted(true);
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'No se pudo iniciar la jornada. Revisa los datos e inténtalo de nuevo.');
      } finally {
        setBusy(false);
        submitting.current = false;
      }
    }}>
      <fieldset disabled={busy}>
        <legend>Plataforma</legend>
        <div className={styles.platforms}>
          {platforms.map(item => <GlassButton key={item.id} variant={item.id === platformId ? 'primary' : 'secondary'}
            aria-pressed={item.id === platformId} disabled={Boolean(planId)}
            onClick={() => setPlatform(item.id)}>
            <LavenderIcon name={/didi|uber/i.test(item.name) ? 'car' : /otra/i.test(item.name) ? 'more' : 'scooter'} />
            {item.name}
          </GlassButton>)}
        </div>
        {planId && <button type="button" className="text-button" onClick={() => setPlanId(undefined)}>Iniciar sin este turno</button>}
      </fieldset>
      <AppInput name="odometer" label="Odómetro inicial (km)" type="number" min="0" step="0.1"
        leftSection={<LavenderIcon name="odometer" />} defaultValue={odometer ?? ''} disabled={busy} />
      <AppInput name="opening_cash" label="Efectivo al iniciar (S/)" type="number" min="0" step="0.01"
        leftSection={<LavenderIcon name="cash" />} defaultValue="0.00" disabled={busy} />
      {error && <p role="alert">{error}</p>}
      <GlassButton type="submit" disabled={!available || busy || started}>{busy ? 'Iniciando…' : 'Iniciar jornada'}</GlassButton>
      <p>La jornada comenzará al confirmar.</p>
    </form>
  </BottomSheet>;
}
