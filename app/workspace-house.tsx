'use client';
import './styles/invitations.css';
import './styles/room.css';

import dynamic from 'next/dynamic';
import { LoadingState } from './load-state';
import { confirmAction } from './confirm-action';
import { AppInput, AppLabel } from './ui-fields';
import type { FormEvent } from 'react';
import houseStyles from './house.module.css';
import type { WorkspaceTab } from './workspace-routes';
import InvitationActions from './invitation-actions';
import { overallGoalPercent } from './goal-data';
import { roomPalettes, type RoomPalette } from '../lib/room-style';
import type { WorkspaceData } from './workspace-data';

const Room = dynamic(() => import('./room'), { ssr: false, loading: () => <LoadingState label="Cargando habitación…" /> });

function photoAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No se pudo incluir una foto en la copia.'));
    reader.readAsDataURL(blob);
  });
}

export function WorkspaceHouse({ data, tab, navigate, openTasks }: {
  data: WorkspaceData; tab: 'home' | 'avatar' | 'decor'; navigate: (tab: WorkspaceTab) => void; openTasks: () => void;
}) {
  const { client, userId, space, hasHome, canEditHome, sharedGoals, homeTasks, completed, memberAvatar, saveAvatar,
    onboarding, roomStyle, pending, invite, setInvite, act, busy, setMessage, exported, setExported } = data;

  function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const code = String(new FormData(form).get('code')).trim();
    void act(async () => {
      const { data, error } = await client.rpc('request_invitation', { invite_code: code });
      if (error) throw error;
      setMessage(data ? 'Solicitud enviada. La otra persona debe aprobarla.' : 'Este código no está disponible. Revisa el código o inténtalo más tarde.');
      if (data) form.reset();
    });
  }

  return (
    <section className={`house-screen ${houseStyles.screen}`}>
      {hasHome && space ? (
        <>
          <Room key={space.id} completed={completed} totalTasks={homeTasks.length} goalProgress={overallGoalPercent(sharedGoals)} goalCount={sharedGoals.length}
            palette={roomStyle?.palette ?? 'forest'} avatar={memberAvatar}
            client={client} spaceId={space.id} userId={userId} ownerId={space.owner_id} paired={space.state === 'paired'}
            canEdit={canEditHome} onAvatarChange={saveAvatar} openTasks={openTasks}
            openGoals={() => navigate('goals')} view={tab} onDecor={() => navigate('decor')}
            names={[onboarding?.introductions.find(item => item.is_mine)?.display_name || 'Tú',
              onboarding?.introductions.find(item => !item.is_mine)?.display_name || 'Tu pareja']} />
          {tab === 'decor' && canEditHome && roomStyle && (
            <section className="decor-palettes"><h2>Colores de la casa</h2><fieldset className="room-palettes" disabled={busy}>
              <legend className="visually-hidden">Paleta de colores</legend>
              {(Object.keys(roomPalettes) as RoomPalette[]).map((palette) => (
                <button key={palette} type="button" className="secondary" aria-pressed={roomStyle.palette === palette}
                  onClick={() => {
                    if (roomStyle.palette === palette) return;
                    void act(async () => {
                      const { data, error } = await client.rpc('save_room_style', {
                        palette_name: palette, expected_revision: roomStyle.revision,
                      });
                      if (error) throw error;
                      setMessage(data ? 'Decoración guardada.' : 'La decoración cambió en otra sesión. Revisa la casa e inténtalo de nuevo.');
                    });
                  }}>
                  <span aria-hidden="true" style={{ background: roomPalettes[palette].rug }} />
                  {roomPalettes[palette].label}
                </button>
              ))}
            </fieldset></section>
          )}
          {tab === 'home' && space.state === 'paired' && <button className="text-button" disabled={busy} onClick={async () => {
            if (!await confirmAction('¿Quieres desvincularte? Perderás acceso a la casa y sus tareas compartidas.')) return;
            void act(async () => {
              const { data, error } = await client.rpc('leave_space');
              if (error || !data) throw error ?? new Error('Space changed');
            });
          }}>Desvincularme</button>}
          {tab === 'home' && space.state === 'separated' && (
            <div className="stack separation">
              <p>La otra persona se desvinculó. Puedes conservar la casa con su historial o descargar una copia antes de eliminarla.</p>
              <button disabled={busy} onClick={() => void act(async () => {
                const { data, error } = await client.rpc('settle_space', { keep_home: true });
                if (error || !data) throw error ?? new Error('Space changed');
              })}>Conservar la casa y su historial</button>
              <button className="secondary" disabled={busy} onClick={() => void act(async () => {
                const { data, error } = await client.rpc('export_separated_space');
                if (error || !data) throw error ?? new Error('Space unavailable');
                const [cravingResult, wishResult] = await Promise.all([
                  client.from('cravings').select('title,kind,note,tried,created_at').eq('space_id', space.id),
                  client.from('wish_items').select('title,product_url,photo_path,bought,created_at').eq('space_id', space.id),
                ]);
                if (cravingResult.error || wishResult.error) throw cravingResult.error ?? wishResult.error;
                const wishes = await Promise.all((wishResult.data ?? []).map(async (item) => {
                  if (!item.photo_path) return item;
                  const { data: image, error: imageError } = await client.storage.from('wishlist-photos').download(item.photo_path);
                  if (imageError || !image) throw imageError ?? new Error('Foto no disponible');
                  return { ...item, photo_data_url: await photoAsDataUrl(image) };
                }));
                const file = new Blob([JSON.stringify({ ...data, cravings: cravingResult.data, wishlist: wishes }, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(file);
                const link = document.createElement('a');
                link.href = url;
                link.download = 'our-space.json';
                link.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                setExported(true);
              })}>Descargar copia</button>
              {exported && <button className="danger" disabled={busy} onClick={async () => {
                if (!await confirmAction('Confirma que guardaste la copia. ¿Eliminar la casa y sus tareas compartidas de forma permanente?')) return;
                void act(async () => {
                  const { data: photos, error: photoError } = await client.from('wish_items').select('photo_path').eq('space_id', space.id);
                  if (photoError) throw photoError;
                  const paths = (photos ?? []).map((item) => item.photo_path).filter((path): path is string => Boolean(path));
                  if (paths.length) {
                    const { error: removeError } = await client.storage.from('wishlist-photos').remove(paths);
                    if (removeError) throw removeError;
                  }
                  const { data, error } = await client.rpc('settle_space', { keep_home: false });
                  if (error || !data) throw error ?? new Error('Space changed');
                  setExported(false);
                });
              }}>Eliminar casa y datos compartidos</button>}
            </div>
          )}
        </>
      ) : tab === 'home' ? (
        <>
          {space?.state === 'waiting' && <button type="button" className="secondary" onClick={() => navigate('story')}>Completar mi presentación</button>}
          <div className="pair-grid">
            <div className="stack">
              <h2>Invitar a mi pareja</h2>
              <p>Comparte el código en privado. Caduca en 24 horas.</p>
              {invite && <div className="invite-card">
                <span className="invite-caption">Código de invitación</span>
                <output className="invite" aria-label="Código de invitación">{invite}</output>
                <InvitationActions code={invite} />
              </div>}
              {pending && <button disabled={busy} onClick={() => void act(async () => {
                const { data, error } = await client.rpc('approve_partner', { expected_email: pending });
                if (error || !data) throw error ?? new Error('Request changed');
              })}>Aceptar a {pending}</button>}
              <button className={pending ? 'secondary' : undefined} disabled={busy} onClick={async () => {
                if (pending && !await confirmAction('Generar otro código cancelará la solicitud pendiente. ¿Continuar?')) return;
                void act(async () => {
                  const { data, error } = await client.rpc('issue_invitation');
                  if (error) throw error;
                  if (typeof data !== 'string' || !/^\d{6}$/.test(data)) {
                    setInvite('');
                    setMessage('No pudimos preparar un código válido. Inténtalo nuevamente más tarde.');
                    return;
                  }
                  setInvite(data);
                });
              }}>{space ? 'Generar otro código' : 'Crear espacio y código'}</button>
            </div>
            {!space && <form onSubmit={join} className="stack">
              <h2>Unirme a un espacio</h2>
              <AppLabel>Código de invitación<AppInput name="code" inputMode="numeric" autoComplete="one-time-code"
                pattern="[0-9]{6}" minLength={6} maxLength={6} placeholder="000000" aria-describedby="invite-code-help" required /></AppLabel>
              <p id="invite-code-help" className="field-hint">Escribe los 6 dígitos que te compartieron.</p>
              <button disabled={busy} className="secondary">Enviar solicitud</button>
            </form>}
          </div>
        </>
      ) : <div className="panel"><p>Primero crea tu casa para personalizarla.</p>
        <button type="button" onClick={() => navigate('home')}>Ir a Casa</button></div>}
    </section>
  );
}
