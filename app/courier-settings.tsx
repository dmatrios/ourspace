'use client';

import { confirmAction } from './confirm-action';
import { AppCheckbox, AppInput, AppLabel, AppSelect } from './ui-fields';
import type { CourierWorkState } from './courier-work-data';

export function CourierSettings({ work, paired }: { work: CourierWorkState; paired: boolean }) {
  const { account, client, userId, settingsScreen, setSettingsScreen, busy, act, saveProfile, earningMode,
    setEarningMode, setRole, saveRuc, addPlatform, platforms, saveVehicle, vehicleName, setVehicleName, vehicle } = work;
  if (!account) return null;
  return (
    <div className="courier-section">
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
    </div>
  );
}
