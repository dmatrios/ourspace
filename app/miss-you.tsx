'use client';
import './styles/notifications.css';

import { useCallback, useEffect, useRef, useState } from 'react';
import AppToast from './app-toast';
import { connect } from '../lib/supabase';

type Client = NonNullable<ReturnType<typeof connect>>;
type Signal = { id: string; created_at: string; read_at: string | null };
type Activity = { id: string; title: string; created_at: string };

const dateTime = new Intl.DateTimeFormat('es-PE', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Lima',
});

export default function MissYou({ client, spaceId, userId, onOpen, hideSend = false, hideInbox = false }: { hideInbox?: boolean; hideSend?: boolean; client: Client; spaceId: string; userId: string; onOpen?: () => void }) {
  const [signals, setSignals] = useState<Signal[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [seenActivity, setSeenActivity] = useState<string[]>([]);
  const [permission, setPermission] = useState<NotificationPermission | 'unavailable'>('unavailable');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [incoming, setIncoming] = useState('');
  const seenSignals = useRef<Set<string> | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const storageKey = `ourspace:activity:${userId}:${spaceId}`;

  const refresh = useCallback(async () => {
    const [inbox, cravings, wishes, expenses, tasks, goals] = await Promise.all([
      client.rpc('get_miss_you_inbox', { space_key: spaceId }),
      client.from('cravings').select('id,title,created_by,created_at').eq('space_id', spaceId).order('created_at', { ascending: false }).limit(8),
      client.from('wish_items').select('id,title,created_by,created_at').eq('space_id', spaceId).order('created_at', { ascending: false }).limit(8),
      client.from('expenses').select('id,description,entry_kind,owner_id,created_at').eq('space_id', spaceId).order('created_at', { ascending: false }).limit(8),
      client.from('tasks').select('id,title,owner_id,created_at').eq('space_id', spaceId).order('created_at', { ascending: false }).limit(8),
      client.from('shared_goals').select('id,title,created_by,created_at').eq('space_id', spaceId).order('created_at', { ascending: false }).limit(8),
    ]);
    if (inbox.error || cravings.error || wishes.error || expenses.error || tasks.error || goals.error) {
      throw inbox.error ?? cravings.error ?? wishes.error ?? expenses.error ?? tasks.error ?? goals.error;
    }
    const next = (inbox.data ?? []) as Signal[];
    if (seenSignals.current) {
      for (const item of next) {
        if (!item.read_at && !seenSignals.current.has(item.id)) {
          setIncoming('♥ Tu pareja te extraña');
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            try {
              new Notification('Te extraño ♥', {
                body: 'Tu pareja te envió un cariño en Our Space.', icon: '/icon-192.png', tag: `miss-you-${item.id}`,
              });
            } catch { /* La bandeja dentro de la app conserva el aviso. */ }
          }
        }
      }
    }
    seenSignals.current = new Set(next.map((item) => item.id));
    setSignals(next);
    const additions: Activity[] = [
      ...(cravings.data ?? []).filter((item) => item.created_by !== userId).map((item) => ({ id: `craving:${item.id}`, title: `Antojo añadido: ${item.title}`, created_at: item.created_at })),
      ...(wishes.data ?? []).filter((item) => item.created_by !== userId).map((item) => ({ id: `wish:${item.id}`, title: `Deseo añadido: ${item.title}`, created_at: item.created_at })),
      ...(expenses.data ?? []).filter((item) => item.owner_id !== userId).map((item) => ({ id: `entry:${item.id}`, title: `${item.entry_kind === 'income' ? 'Ingreso' : 'Gasto'} añadido: ${item.description}`, created_at: item.created_at })),
      ...(tasks.data ?? []).filter((item) => item.owner_id !== userId).map((item) => ({ id: `task:${item.id}`, title: `Tarea añadida: ${item.title}`, created_at: item.created_at })),
      ...(goals.data ?? []).filter((item) => item.created_by !== userId).map((item) => ({ id: `goal:${item.id}`, title: `Meta añadida: ${item.title}`, created_at: item.created_at })),
    ];
    setActivity(additions.sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 12));
  }, [client, spaceId, userId]);

  useEffect(() => {
    let initial: unknown = [];
    let inFlight = false;
    try { initial = JSON.parse(window.localStorage.getItem(storageKey) ?? '[]'); } catch { /* Reinicia los indicadores locales dañados. */ }
    const load = window.setTimeout(() => setSeenActivity(Array.isArray(initial) ? initial : []), 0);
    const update = () => {
      if (document.hidden || inFlight) return;
      inFlight = true;
      void refresh().catch(() => setMessage('No se pudieron cargar los avisos.')).finally(() => { inFlight = false; });
    };
    const onVisibility = () => { if (!document.hidden) update(); };
    const first = window.setTimeout(update, 0);
    const timer = window.setInterval(update, 15000);
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', onVisibility);
    if (typeof Notification !== 'undefined') {
      const permissionTimer = window.setTimeout(() => setPermission(Notification.permission), 0);
      return () => { window.clearTimeout(load); window.clearTimeout(first); window.clearTimeout(permissionTimer); window.clearInterval(timer); window.removeEventListener('focus', update); document.removeEventListener('visibilitychange', onVisibility); };
    }
    return () => { window.clearTimeout(load); window.clearTimeout(first); window.clearInterval(timer); window.removeEventListener('focus', update); document.removeEventListener('visibilitychange', onVisibility); };
  }, [refresh, storageKey]);

  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  async function send() {
    setBusy(true); setMessage('');
    try {
      const { data, error } = await client.rpc('send_miss_you', { space_key: spaceId });
      if (error) throw error;
      setMessage(data === 'sent' ? 'Se lo enviamos a tu pareja ♥' : data === 'cooldown'
        ? 'Podrás enviar otro en 15 minutos.' : 'Comprueba que siguen vinculados.');
    } catch { setMessage('No se pudo enviar. Comprueba tu conexión.'); }
    finally { setBusy(false); }
  }

  async function markRead(id: string) {
    const { data, error } = await client.rpc('read_miss_you', { signal_key: id });
    if (error || !data) { setMessage('No se pudo marcar el aviso como leído.'); return; }
    await refresh().catch(() => setMessage('No se pudieron actualizar los avisos.'));
  }

  function toggleInbox() {
    if (!open) {
      onOpen?.();
      void refresh().catch(() => setMessage('No se pudieron cargar los avisos.'));
      const next = [...new Set([...seenActivity, ...activity.map((item) => item.id)])].slice(-100);
      setSeenActivity(next);
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    }
    setOpen(!open);
  }

  async function enableBrowserAlerts() {
    if (typeof Notification === 'undefined') return;
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      setMessage(result === 'granted' ? 'Avisos del navegador activados mientras la app esté abierta.'
        : 'Los avisos seguirán apareciendo dentro de Our Space.');
    } catch { setMessage('No se pudo activar el aviso del navegador.'); }
  }

  const unread = signals.filter((item) => !item.read_at).length + activity.filter((item) => !seenActivity.includes(item.id)).length;
  const recent = [
    ...signals.map((item) => ({ ...item, kind: 'signal' as const })),
    ...activity.map((item) => ({ ...item, kind: 'activity' as const, read_at: null })),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 12);

  return <div className="header-notifications" ref={rootRef}>
    {!hideSend && <button type="button" className="miss-you-send" aria-label="Enviar un te extraño" title="Enviar un te extraño"
      disabled={busy} onClick={() => void send()}>♥</button>}
    {!hideInbox && <button type="button" className="notification-trigger secondary" aria-label={`Notificaciones${unread ? `, ${unread} nuevas` : ''}`}
      aria-expanded={open} aria-controls="notification-inbox" onClick={toggleInbox}>
      <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" strokeLinejoin="miter"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4" /></svg>
      {unread > 0 && <b>{unread}</b>}</button>}
    <section id="notification-inbox" className="notification-inbox" aria-label="Notificaciones recientes"
      data-open={open} aria-hidden={!open} inert={!open}>
      <div className="notification-heading"><strong>Notificaciones</strong><button type="button" className="text-button" onClick={() => setOpen(false)}>Cerrar</button></div>
      {recent.length === 0 ? <p>Sin avisos recientes.</p> : <ul>{recent.map((item) => <li key={`${item.kind}:${item.id}`}>
        <span>{item.kind === 'signal' ? '♥ Tu pareja te extraña' : item.title}<small>{dateTime.format(new Date(item.created_at))}</small></span>
        {item.kind === 'signal' && !item.read_at && <button type="button" className="text-button" onClick={() => void markRead(item.id)}>Leído</button>}
      </li>)}</ul>}
      {permission === 'default' && <button type="button" className="secondary" onClick={() => void enableBrowserAlerts()}>Activar avisos</button>}
    </section>
    {incoming && <AppToast message={incoming} setMessage={setIncoming} />}
    {message && <AppToast message={message} setMessage={setMessage} />}
  </div>;
}
