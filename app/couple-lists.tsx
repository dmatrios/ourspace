'use client';
import './styles/lists.css';
import { LoadingState, LoadError } from './load-state';
import { confirmAction } from './confirm-action';

import { AppFileInput, AppInput, AppLabel, AppTable, AppSelect } from './ui-fields';

import AppToast from './app-toast';
import StatusBadge from './status-badge';

import Image from 'next/image';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { connect } from '../lib/supabase';
import { readPages } from '../lib/supabase-pages';

type Client = NonNullable<ReturnType<typeof connect>>;
type Craving = { id: string; title: string; kind: 'food' | 'dessert'; urgency: 'low' | 'normal' | 'high'; note: string; tried: boolean; created_at: string };
type Wish = { id: string; title: string; product_url: string | null; photo_path: string | null; bought: boolean; created_at: string };

export default function CoupleLists({ client, userId, spaceId, canEdit, view, onViewChange, startNew = false }: {
  client: Client; userId: string; spaceId: string | null; canEdit: boolean;
  view: 'cravings' | 'wishes'; onViewChange: (view: 'cravings' | 'wishes') => void; startNew?: boolean;
}) {
  const [cravings, setCravings] = useState<Craving[]>([]);
  const [wishes, setWishes] = useState<Wish[]>([]);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [kind, setKind] = useState('food');
  const [urgency, setUrgency] = useState('normal');
  const [busy, setBusy] = useState(false);
  const photoCache = useRef(new Map<string, {url:string;expires:number}>());
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [message, setMessage] = useState('');
  const [screen, setScreen] = useState<'list' | 'new'>(startNew ? 'new' : 'list');
  const refresh = useCallback(async () => {
    if (!spaceId) { setLoaded(true); setLoadError(false); return; }
    const [a, b] = await Promise.all([
      readPages<Craving>((from,to)=>client.from('cravings').select('id,title,kind,urgency,note,tried,created_at',{count:'exact'}).eq('space_id',spaceId).order('created_at',{ascending:false}).order('id').range(from,to)).then(data=>({data,error:null})),
      readPages<Wish>((from,to)=>client.from('wish_items').select('id,title,product_url,photo_path,bought,created_at',{count:'exact'}).eq('space_id',spaceId).order('created_at',{ascending:false}).order('id').range(from,to)).then(data=>({data,error:null})),
    ]);
    if (a.error || b.error) throw a.error ?? b.error;
    const nextWishes = (b.data ?? []) as Wish[];
    const signed = await Promise.all(nextWishes.filter((item) => item.photo_path).map(async (item) => {
      const path=item.photo_path!; const cached=photoCache.current.get(path);
      if(cached && cached.expires>Date.now())return [item.id,cached.url] as const;
      const { data, error } = await client.storage.from('wishlist-photos').createSignedUrl(path, 3600);
      if(error) return [item.id,''] as const;
      if(data?.signedUrl)photoCache.current.set(path,{url:data.signedUrl,expires:Date.now()+3300000});
      return [item.id, data?.signedUrl ?? ''] as const;
    }));
    setCravings(((a.data ?? []) as Craving[]).sort((left, right) => Number(left.tried) - Number(right.tried)
      || ({ high: 0, normal: 1, low: 2 }[left.urgency] ?? 1) - ({ high: 0, normal: 1, low: 2 }[right.urgency] ?? 1)
      || right.created_at.localeCompare(left.created_at))); setWishes(nextWishes);
    setPhotos(Object.fromEntries(signed)); setLoaded(true); setLoadError(false);
  }, [client, spaceId]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh().catch(() => { setLoadError(true); setMessage('No se pudieron cargar las listas. Comprueba tu conexión e inténtalo nuevamente.'); }); }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  async function act(operation: () => Promise<void>, success: string, after?: () => void) {
    setBusy(true); setMessage('');
    try { await operation(); await refresh(); after?.(); setMessage(success); }
    catch { setMessage('No se pudo guardar. Comprueba los datos y la conexión.'); }
    finally { setBusy(false); }
  }

  function addCraving(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!spaceId) return;
    const form = event.currentTarget; const data = new FormData(form);
    void act(async () => {
      const { error } = await client.from('cravings').insert({ space_id: spaceId, created_by: userId,
        title: String(data.get('title') ?? '').trim(), kind, urgency, note: String(data.get('note') ?? '').trim() });
      if (error) throw error;
      form.reset(); setKind('food'); setUrgency('normal');
    }, 'Antojo añadido para los dos.', () => setScreen('list'));
  }

  function addWish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!spaceId) return;
    const form = event.currentTarget; const data = new FormData(form);
    const rawUrl = String(data.get('product_url') ?? '').trim();
    if (rawUrl && (!rawUrl.startsWith('https://') || rawUrl.length > 1000)) { setMessage('El enlace debe comenzar con https://.'); return; }
    const file = data.get('photo');
    if (file instanceof File && file.size > 0 && (file.size > 5_242_880 || !['image/jpeg','image/png','image/webp'].includes(file.type))) {
      setMessage('La foto debe ser JPG, PNG o WebP y pesar menos de 5 MB.'); return;
    }
    void act(async () => {
      let photoPath: string | null = null;
      if (file instanceof File && file.size > 0) {
        const extension = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
        photoPath = `${spaceId}/${crypto.randomUUID()}.${extension}`;
        const { error } = await client.storage.from('wishlist-photos').upload(photoPath, file, { contentType: file.type, upsert: false });
        if (error) throw error;
      }
      const { error } = await client.from('wish_items').insert({ space_id: spaceId, created_by: userId,
        title: String(data.get('title') ?? '').trim(), product_url: rawUrl || null, photo_path: photoPath });
      if (error) {
        if (photoPath) await client.storage.from('wishlist-photos').remove([photoPath]);
        throw error;
      }
      form.reset();
    }, 'Deseo añadido a la lista.', () => setScreen('list'));
  }

  return <section className="panel couple-lists lav-child">
    <h1>{view === 'cravings' ? 'Antojos' : 'Wishlist'}</h1>
    <nav className="section-tabs" aria-label="Listas de los dos">
      <button type="button" className="secondary" aria-current={view === 'cravings' ? 'page' : undefined} onClick={() => onViewChange('cravings')}>Antojos</button>
      <button type="button" className="secondary" aria-current={view === 'wishes' ? 'page' : undefined} onClick={() => onViewChange('wishes')}>Wishlist</button>
    </nav>
    {loadError && <LoadError busy={retrying} onRetry={() => { setRetrying(true); void refresh().catch(() => setLoadError(true)).finally(() => setRetrying(false)); }} />}
    {message && <AppToast message={message} setMessage={setMessage} />}
    {!canEdit || !spaceId ? <p>Cuando tengan una casa compartida podrán guardar estas listas juntos.</p> : <>
    <nav className="section-tabs" aria-label={view === 'cravings' ? 'Pantallas de antojos' : 'Pantallas de wishlist'}>
      <button type="button" className="secondary" aria-current={screen === 'list' ? 'page' : undefined} onClick={() => setScreen('list')}>Lista</button>
      <button type="button" className="secondary" aria-current={screen === 'new' ? 'page' : undefined} onClick={() => setScreen('new')}>+ Añadir</button>
    </nav>
    {view === 'cravings' ? <>
      {screen === 'new' && <>
      <h2>Añadir antojo</h2>
      <form className="life-form" onSubmit={addCraving}>
        <AppLabel>Comida o postre<AppInput name="title" maxLength={120} required placeholder="Ej. Pie de limón" /></AppLabel>
        <AppSelect label="Tipo" name="kind" value={kind} options={[{ value: 'food', label: 'Comida' }, { value: 'dessert', label: 'Postre' }]} onValueChange={setKind} />
        <AppSelect label="Urgencia" name="urgency" value={urgency} tone={urgency === 'high' ? 'urgent' : urgency === 'low' ? 'neutral' : 'progress'} options={[{ value: 'low', label: 'Cuando se pueda' }, { value: 'normal', label: 'Pronto' }, { value: 'high', label: '¡Se me antoja ya!' }]} onValueChange={setUrgency} />
        <details className="form-more"><summary>Agregar nota</summary><div>
          <AppLabel>Nota<AppInput name="note" maxLength={300} placeholder="¿Dónde quieren probarlo?" /></AppLabel>
        </div></details>
        <button disabled={busy}>Añadir</button>
      </form>
      </>}
      {screen === 'list' && <>
      <h2>Lista de antojos</h2>
      {!loaded ? (!loadError && <LoadingState />) : cravings.length === 0 ? <div className="empty-state"><p>Aún no tienen antojos.</p>
        <button type="button" onClick={() => setScreen('new')}>Añadir el primero</button></div>
        : <div className="table-scroll"><AppTable className="data-table"><thead><tr><th>Antojo</th><th>Tipo</th><th>Urgencia</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>
          {cravings.map((item) => <tr key={item.id}><td data-label="Antojo"><strong>{item.title}</strong><small>{item.note}</small></td>
            <td data-label="Tipo">{item.kind === 'dessert' ? 'Postre' : 'Comida'}</td><td data-label="Urgencia"><StatusBadge tone={item.urgency === 'high' ? 'urgent' : item.urgency === 'low' ? 'neutral' : 'progress'}>{item.urgency === 'high' ? 'Ahora' : item.urgency === 'low' ? 'Sin prisa' : 'Pronto'}</StatusBadge></td><td data-label="Estado"><StatusBadge tone={item.tried ? 'done' : 'pending'}>{item.tried ? 'Probado' : 'Pendiente'}</StatusBadge></td><td data-label="Acciones">
              <button type="button" className="text-button" disabled={busy} onClick={() => void act(async () => {
                const { error } = await client.from('cravings').update({ tried: !item.tried }).eq('id', item.id); if (error) throw error;
              }, item.tried ? 'Vuelve a pendientes.' : 'Marcado como probado.')}>{item.tried ? 'Reabrir' : 'Probado'}</button>
              <button type="button" className="text-button" disabled={busy} onClick={async () => { if (!await confirmAction('¿Quitar este antojo?')) return;
                void act(async () => { const { error } = await client.from('cravings').delete().eq('id', item.id); if (error) throw error; }, 'Antojo retirado.');
              }}>Quitar</button></td></tr>)}
        </tbody></AppTable></div>}
      </>}
    </> : <>
      {screen === 'new' && <>
      <h2>Añadir a la wishlist</h2>
      <form className="life-form" onSubmit={addWish}>
        <AppLabel>¿Qué quieren comprar?<AppInput name="title" maxLength={160} required /></AppLabel>
        <details className="form-more"><summary>Agregar enlace o foto</summary><div>
          <AppLabel>Enlace<AppInput name="product_url" type="url" maxLength={1000} placeholder="https://…" /></AppLabel>
          <AppLabel>Foto privada<AppFileInput name="photo" accept="image/jpeg,image/png,image/webp" /></AppLabel>
        </div></details>
        <button disabled={busy}>Añadir</button>
      </form>
      </>}
      {screen === 'list' && <>
      <h2>Wishlist de los dos</h2>
      {!loaded ? (!loadError && <LoadingState />) : wishes.length === 0 ? <div className="empty-state"><p>Aún no hay deseos guardados.</p>
        <button type="button" onClick={() => setScreen('new')}>Añadir el primero</button></div>
        : <div className="table-scroll"><AppTable className="data-table"><thead><tr><th>Foto</th><th>Deseo</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>
          {wishes.map((item) => <tr key={item.id}><td data-label="Foto">{photos[item.id] ? <Image src={photos[item.id]} width={76} height={76} unoptimized alt={`Foto de ${item.title}`} /> : '—'}</td>
            <td data-label="Deseo"><strong>{item.title}</strong>{item.product_url && <small><a className="product-link" href={item.product_url} target="_blank" rel="noopener noreferrer">Abrir producto ↗</a></small>}</td>
            <td data-label="Estado"><StatusBadge tone={item.bought ? 'done' : 'pending'}>{item.bought ? 'Comprado' : 'Pendiente'}</StatusBadge></td><td data-label="Acciones">
              <button type="button" className="text-button" disabled={busy} onClick={() => void act(async () => {
                const { error } = await client.from('wish_items').update({ bought: !item.bought }).eq('id', item.id); if (error) throw error;
              }, item.bought ? 'Vuelve a pendientes.' : 'Marcado como comprado.')}>{item.bought ? 'Reabrir' : 'Comprado'}</button>
              <button type="button" className="text-button" disabled={busy} onClick={async () => { if (!await confirmAction('¿Quitar este deseo?')) return;
                void act(async () => { const { error } = await client.from('wish_items').delete().eq('id', item.id); if (error) throw error;
                  if (item.photo_path) await client.storage.from('wishlist-photos').remove([item.photo_path]);
                }, 'Deseo retirado.');
              }}>Quitar</button></td></tr>)}
        </tbody></AppTable></div>}
      </>}
    </>}
    </>}
  </section>;
}
