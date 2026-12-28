'use client';

import Image from 'next/image';
import { useState } from 'react';
import { GlassButton, GlassSelector } from './design/components';
import { LavenderIcon } from './lavender-ui';
import { illustrations, normalize, picture, type SharedGoal } from './goal-data';
import { AppInput, AppLabel } from './ui-fields';
import styles from './goals.module.css';

async function photoPreview(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error('Elige una foto JPEG, PNG o WebP de hasta 5 MB.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const ratio = Math.min(1, 560 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const photo = canvas.toDataURL('image/webp', .78);
    if (!photo.startsWith('data:image/webp;base64,UklGR') || photo.length > 180000) {
      throw new Error('Elige una foto más pequeña.');
    }
    return photo;
  } finally {
    bitmap.close();
  }
}

export function GoalLibrary({ goal, onSelect, onBack }: {
  goal: SharedGoal; onSelect: (value: Pick<SharedGoal, 'illustration' | 'photo' | 'has_photo'>) => void; onBack: () => void;
}) {
  const [mode, setMode] = useState<'art' | 'photo'>('art');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Todas');
  const [choice, setChoice] = useState(picture(goal));
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const options = illustrations.filter(([, name, group, tags]) => (category === 'Todas' || group === category)
    && normalize([name, group, tags].join(' ')).includes(normalize(query.trim())));
  const selected = mode === 'photo' ? choice?.startsWith('data:') : choice?.startsWith('/goals/');
  return <section className={styles.stack}>
    <GlassButton variant="secondary" onClick={onBack}><LavenderIcon name="back" size={16} />Volver a la meta</GlassButton>
    <GlassSelector label="Origen" value={mode} onChange={setMode} options={[
      { value: 'art', label: 'Ilustraciones' }, { value: 'photo', label: 'Mis fotos' },
    ]} />
    {mode === 'art' ? <>
      <AppInput type="search" aria-label="Buscar ilustración" placeholder="Buscar ilustración" value={query}
        onChange={event => setQuery(event.target.value)} />
      <div className={styles.chips}>
        {['Todas', ...new Set(illustrations.map(item => item[2]))].map(group =>
          <button type="button" key={group} aria-pressed={category === group} onClick={() => setCategory(group)}>{group}</button>)}
      </div>
      <div className={styles.library}>
        {options.map(([id, name]) => {
          const url = '/goals/' + id + '.webp';
          return <button type="button" aria-pressed={choice === url} key={id} onClick={() => setChoice(url)}>
            <Image src={url} alt="" width={418} height={418} unoptimized />{name}
          </button>;
        })}
      </div>
      {!options.length && <p>Sin resultados. Prueba otro nombre o categoría.</p>}
    </> : <>
      <AppLabel>Elegir una foto del dispositivo
        <input type="file" accept="image/jpeg,image/png,image/webp" disabled={loading} onChange={async event => {
          const file = event.target.files?.[0];
          if (!file) return;
          setLoading(true);
          setError('');
          try { setChoice(await photoPreview(file)); }
          catch (err) { setError(err instanceof Error ? err.message : 'No se pudo abrir la foto.'); }
          finally { setLoading(false); }
        }} />
      </AppLabel>
      <small>La foto será visible para quienes tengan acceso a esta meta.</small>
      {selected && choice && <Image src={choice} width={560} height={560} unoptimized className={styles.photo} alt="Foto elegida" />}
      {error && <p role="alert">{error}</p>}
    </>}
    <GlassButton disabled={!selected || loading} onClick={() => {
      if (!choice) return;
      onSelect(mode === 'photo' ? { photo: choice, has_photo: true, illustration: null }
        : { illustration: choice.split('/').pop()?.split('.')[0], photo: null, has_photo: false });
    }}>{mode === 'photo' ? 'Usar foto' : 'Usar ilustración'}</GlassButton>
  </section>;
}
