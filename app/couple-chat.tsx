'use client';
import './styles/chat.css';
import { LoadingState, LoadError } from './load-state';

import { AppLabel, AppTextarea } from './ui-fields';
import StatusBadge from './status-badge';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { connect } from '../lib/supabase';

type Client = NonNullable<ReturnType<typeof connect>>;
type Message = { id: string; sender_id: string | null; body: string; created_at: string };
type Channel = ReturnType<Client['channel']>;

const time = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Lima' });

export default function CoupleChat({ client, userId, spaceId, state, partnerName }: {
  client: Client; userId: string; spaceId: string | null;
  state: 'waiting' | 'paired' | 'separated' | 'retained' | null; partnerName: string;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [limit, setLimit] = useState(100);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [live, setLive] = useState<'connecting' | 'live' | 'polling'>('connecting');
  const channelRef = useRef<Channel | null>(null);
  const logRef = useRef<HTMLUListElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const stickToBottom = useRef(true);
  const readable = Boolean(spaceId && (state === 'paired' || state === 'retained'));
  const lastMessageId = messages.at(-1)?.id;

  const refresh = useCallback(async () => {
    if (!spaceId || (state !== 'paired' && state !== 'retained')) return;
    const { data, error: loadError } = await client.from('couple_messages').select('id,sender_id,body,created_at')
      .eq('space_id', spaceId).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(limit);
    if (loadError) throw loadError;
    setMessages(((data ?? []) as Message[]).reverse());
    setLoaded(true); setError('');
  }, [client, spaceId, state, limit]);

  useEffect(() => {
    if (!readable) return;
    const update = () => { void refresh().catch(() => { setError('No se pudieron cargar los mensajes. Revisa la conexión.'); }); };
    const first = window.setTimeout(update, 0);
    const timer = window.setInterval(() => { if (!document.hidden) update(); }, 5000);
    window.addEventListener('focus', update);
    return () => { window.clearTimeout(first); window.clearInterval(timer); window.removeEventListener('focus', update); };
  }, [readable, refresh]);

  useEffect(() => {
    if (!spaceId || state !== 'paired') return;
    let active = true;
    const channel = client.channel(`ourspace:chat:${spaceId}`, { config: { private: true, broadcast: { self: false } } });
    channel.on('broadcast', { event: 'new-message' }, () => { if (active) void refresh().catch(() => setLive('polling')); });
    channel.subscribe((status) => {
      if (!active) return;
      if (status === 'SUBSCRIBED') { channelRef.current = channel; setLive('live'); }
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        channelRef.current = null; setLive('polling');
      }
    });
    return () => { active = false; channelRef.current = null; void client.removeChannel(channel); };
  }, [client, spaceId, state, refresh]);

  useEffect(() => {
    const log = logRef.current;
    if (log && stickToBottom.current) log.scrollTop = log.scrollHeight;
  }, [lastMessageId, limit]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!spaceId || state !== 'paired' || busy) return;
    const body = draft.trim();
    if (!body || body.length > 2000) return;
    setBusy(true); setError('');
    try {
      const { error: saveError } = await client.from('couple_messages').insert({ space_id: spaceId, sender_id: userId, body });
      if (saveError) throw saveError;
      setDraft(''); stickToBottom.current = true;
      await refresh().catch(() => setError('Mensaje enviado. No se pudo actualizar la conversación todavía.'));
      if (channelRef.current) void channelRef.current.send({ type: 'broadcast', event: 'new-message', payload: {} });
    } catch { setError('No se pudo enviar. El texto sigue aquí para que lo intentes de nuevo.'); }
    finally { setBusy(false); }
  }

  return <section className="panel couple-chat lav-child">
    <h1>Chat de los dos</h1>
    {!readable ? <p>Vincúlense para conversar aquí.</p> : <>
      <p className="chat-status"><StatusBadge tone={state !== 'paired' ? 'paused' : live === 'live' ? 'done' : live === 'connecting' ? 'progress' : 'pending'}>{state === 'paired' ? live === 'live' ? 'En vivo'
        : 'Reconectando'
        : 'Historial conservado'}</StatusBadge></p>
      {error && <LoadError onRetry={() => { void refresh().catch(() => setError('No pudimos actualizar la conversación.')); }}>{error}</LoadError>}
      {!loaded ? (!error && <LoadingState />) : <>
        {messages.length === limit && <button type="button" className="secondary" onClick={() => {
          stickToBottom.current = false; setLimit((current) => current + 100);
        }}>Cargar mensajes anteriores</button>}
        {messages.length === 0 ? <p>Aún no hay mensajes.</p>
          : <ul ref={logRef} className="chat-messages" role="log" aria-label="Conversación" aria-live="polite"
            onScroll={(event) => { const node = event.currentTarget;
              stickToBottom.current = node.scrollHeight - node.scrollTop - node.clientHeight < 90;
            }}>{messages.map((item) => <li key={item.id} className={item.sender_id === userId ? 'chat-mine' : 'chat-partner'}>
              <div><strong>{item.sender_id === userId ? 'Tú' : partnerName || 'Tu pareja'}</strong>
                <time dateTime={item.created_at}>{time.format(new Date(item.created_at))}</time></div>
              <p>{item.body}</p>
            </li>)}</ul>}
      </>}
      {state === 'paired' && <form ref={formRef} className="chat-compose" onSubmit={(event) => void send(event)}>
        <AppLabel htmlFor="chat-draft">Mensaje</AppLabel>
        <AppTextarea id="chat-draft" value={draft} maxLength={2000} rows={2} placeholder="Escribe a tu pareja…"
          onChange={(event) => setDraft(event.currentTarget.value)}
          onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault(); formRef.current?.requestSubmit();
          } }} />
        <div>{draft.length > 1800 && <span>{draft.length}/2000</span>}
          <button disabled={busy || !draft.trim()}>{busy ? 'Enviando…' : 'Enviar'}</button></div>
      </form>}
    </>}
  </section>;
}
