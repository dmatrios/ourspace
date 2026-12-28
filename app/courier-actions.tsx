'use client';
import './styles/courier.css';

import { useRef, useState } from 'react';
import { BottomSheet } from './design/bottom-sheet';
import { GlassButton } from './design/components';
import { AppInput, AppSelect } from './ui-fields';
import CourierCloseImport from './courier-close-import';
import CourierFinance from './courier-finance';
import { cashBalance, type Client, type DeliveryAction, type Platform, type Shift, type ShiftSummary,
  type Account, type Pause } from './courier-data';
import styles from './courier-actions.module.css';

const titles = {
  receipts: 'Registrar cobro', expenses: 'Registrar gasto', fuel: 'Registrar combustible',
  earnings: 'Registrar ganancia', import: 'Importar captura', pause: 'Pausar jornada',
  resume: 'Reanudar jornada', finish: 'Finalizar jornada',
};

export function CourierActionSheet({ action, client, userId, account, platforms, shifts, shift, pauses,
  summary, week, onClose, onSaved }: {
  action: DeliveryAction; client: Client; userId: string; account: Account; platforms: Platform[];
  shifts: Shift[]; shift?: Shift; pauses: Pause[]; summary: ShiftSummary | 'error' | null; week: string;
  onClose: () => void; onSaved: (notice: string, finished?: Shift) => void;
}) {
  const selected = platforms.find(item => item.id === shift?.platform_id);
  const [platformId, setPlatform] = useState(selected?.id ?? platforms.find(item => item.active)?.id ?? platforms[0]?.id);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState('');
  const [error, setError] = useState('');
  const running = useRef(false);
  const platform = platforms.find(item => item.id === platformId);
  const lastPause = pauses.find(item => item.shift_id === shift?.id);
  const minimum = lastPause?.odometer_resume ?? lastPause?.odometer_pause ?? shift?.odometer_start;
  const title = typeof action === 'string' ? titles[action] : action.record ? 'Editar registro' : titles[action.entry];
  const margin = shift && summary && summary !== 'error' ? cashBalance(shift, summary, selected).margin : null;

  async function transition(odometer: string) {
    if (!shift || typeof action !== 'string' || action === 'import' || running.current) return;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      const { error } = await client.rpc('courier_transition_shift', {
        p_shift_id: shift.id, p_action: action, p_odometer: odometer || null,
      });
      if (error) throw error;
      setSaved(action === 'finish' ? 'Jornada finalizada. Revisa la ganancia y el arqueo.' :
        action === 'pause' ? 'Pausa iniciada.' : 'Jornada reanudada.');
    } catch {
      setError('No se pudo actualizar la jornada. Revisa el odómetro y el estado actual.');
      running.current = false;
    } finally {
      setBusy(false);
    }
  }

  return <BottomSheet title={title} busy={busy} closing={!!saved} onClose={() => {
    onClose();
    if (saved) onSaved(saved, action === 'finish' ? shift : undefined);
  }}>
    <div className={styles.stack} inert={busy || !!saved}>
      {action === 'import' ? platform && <>
        <AppSelect label="Plataforma" name="platform" value={platform.id} onValueChange={setPlatform}
          options={platforms.map(item => ({ value: item.id, label: item.name }))} />
        <p>Semana del {week.split('-').reverse().join('/')}</p>
        <CourierCloseImport key={platform.id + week} client={client} platform={platform} weekStart={week}
          onBusy={setBusy} onSaved={async () => { onSaved('Captura guardada.'); }} />
      </> : typeof action === 'string' ? shift && <form className={styles.stack} onSubmit={event => {
        event.preventDefault();
        void transition(String(new FormData(event.currentTarget).get('odometer') ?? ''));
      }}>
        <p>{action === 'finish' ? 'Al confirmar podrás revisar los movimientos, registrar la ganancia y contar el efectivo.' :
          action === 'pause' ? 'El tiempo efectivo se detendrá al confirmar.' : 'El tiempo efectivo continuará al confirmar.'}</p>
        {shift.odometer_start != null && <AppInput label={action === 'finish' ? 'Odómetro final (km)' : 'Odómetro actual (km)'}
          name="odometer" type="number" min={minimum ?? '0'} step="0.1" required={action !== 'finish' || shift.status !== 'paused'}
          description={'Última lectura ' + minimum + ' km'} />}
        {error && <p role="alert">{error}</p>}
        <GlassButton type="submit" variant={action === 'finish' ? 'danger' : 'primary'}>{title}</GlassButton>
      </form> : <CourierFinance client={client} userId={userId} platforms={platforms} shifts={shifts}
        ruc={account.ruc} earningMode={account.earning_mode} initialSection={action.entry}
        initialRecord={action.record} initialShiftId={action.record || (action.entry === 'earnings' && account.earning_mode === 'daily') ? '' : shift?.id}
        quick cashMargin={margin} onBusy={setBusy} onSaved={async () => setSaved('Registro de reparto guardado.')} />}
    </div>
  </BottomSheet>;
}
