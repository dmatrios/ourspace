'use client';

import { useState, type ReactNode } from 'react';
import type { AvatarAppearance, MemberAvatar } from './avatar';
import { GlassButton, GlassSelector } from './design/components';
import { LavenderIcon } from './lavender-ui';
import styles from './house.module.css';

type Field = keyof AvatarAppearance;
type Option = { value: string; label: string; color?: string; locked?: string };
const categories = [
  { value: 'silhouette', label: 'Aspecto' },
  { value: 'hair_style', label: 'Cabello' },
  { value: 'outfit', label: 'Ropa' },
] as const;

export function AvatarEditor({ avatar, onSave, render, options }: {
  avatar: MemberAvatar; onSave: (next: AvatarAppearance) => Promise<void>;
  render: (appearance: AvatarAppearance) => ReactNode;
  options: Record<Field, Option[]>;
}) {
  const [category, setCategory] = useState<typeof categories[number]['value']>('outfit');
  const [draft, setDraft] = useState<AvatarAppearance | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const appearance = draft ?? avatar.appearance;
  const changed = (Object.keys(appearance) as Field[]).some(field => appearance[field] !== avatar.appearance[field]);

  async function save() {
    if (!changed || saving) return;
    setSaving(true);
    try {
      await onSave(appearance);
      setDraft(null);
      setFeedback('Estilo guardado.');
    } catch {
      setFeedback('No se pudo guardar. Revisa los desbloqueos e inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  }

  function choices(field: Field, title: string) {
    return <fieldset className={styles.choices} disabled={saving}>
      <legend>{title}</legend>
      {options[field].map(option => {
        const selected = appearance[field] === option.value;
        return <button type="button" key={option.value} aria-pressed={selected} disabled={Boolean(option.locked)}
          onClick={() => {
            setDraft({ ...appearance, [field]: option.value });
            setFeedback('');
          }}>
          {option.color ? <span className={field === 'outfit' ? styles.shirt : styles.swatch}
            style={{ background: option.color }} aria-hidden="true" /> : <LavenderIcon name="profile" size={28} />}
          {option.label}
          {option.locked && <small>🔒 {option.locked}</small>}
          {selected && <span className={styles.selected}><LavenderIcon name="check" size={14} /></span>}
        </button>;
      })}
    </fieldset>;
  }

  return <section className={styles.editor}>
    <div className={styles.avatar} role="img" aria-label="Vista previa de tu avatar">{render(appearance)}</div>
    <GlassSelector label="Personalización" value={category} options={[...categories]} onChange={setCategory} />
    {choices(category, category === 'outfit' ? 'Ropa' : category === 'silhouette' ? 'Silueta' : 'Peinado')}
    {category === 'hair_style' && choices('hair_color', 'Color de cabello')}
    <GlassButton disabled={saving || !changed} onClick={save}>{saving ? 'Guardando…' : 'Guardar cambios'}</GlassButton>
    {feedback && <p role="status">{feedback}</p>}
    <small>{avatar.progress.completed_tasks} tareas completadas · {avatar.progress.active_days} días activos</small>
  </section>;
}
