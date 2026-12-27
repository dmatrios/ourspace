'use client';

import { useRef, useState, type FormEvent } from 'react';
import { GlassButton, GlassSelector } from './design/components';
import { AppInput } from './ui-fields';
import { categories, type Client, type CustomCategory, type Kind } from './movement-data';
import styles from './movement-sheet.module.css';

type Owner = 'personal' | 'shared';
export function MovementCategories({ client, userId, spaceId, initialKind, initialScope, items, onChange, onBack, onBusy }: {
  client: Client; userId: string; spaceId: string | null; initialKind: Kind; initialScope: Owner;
  items: CustomCategory[]; onChange: (item: CustomCategory, select: boolean) => void;
  onBack: () => void; onBusy: (busy: boolean) => void;
}) {
  const [kind, setKind] = useState(initialKind);
  const [scope, setScope] = useState(initialScope);
  const [editing, setEditing] = useState('');
  const [error, setError] = useState('');
  const running = useRef(false);
  const space = scope === 'shared' ? spaceId : null;
  const visible = items.filter(item => item.space_id === space && item.entry_kind === kind)
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));

  async function update(event: FormEvent<HTMLFormElement> | null, item?: CustomCategory) {
    event?.preventDefault();
    if (running.current) return;
    const name = event ? String(new FormData(event.currentTarget).get('name')).trim() : '';
    if (event && !name) return;
    running.current = true;
    onBusy(true);
    setError('');
    try {
      const query = item
        ? client.from('expense_categories').update(event ? { name } : { active: !item.active }).eq('id', item.id)
        : client.from('expense_categories').insert({ owner_id: userId, space_id: space, entry_kind: kind, name });
      const { data, error } = await query.select('id,owner_id,space_id,entry_kind,name,active').single();
      if (error || !data) {
        setError(error?.code === '23505' ? 'Ya existe una categoría con ese nombre.' : 'No se pudo guardar la categoría.');
        return;
      }
      setEditing('');
      onChange(data, !item);
    } catch {
      setError('No se pudo guardar la categoría. Revisa tu conexión.');
    } finally {
      onBusy(false);
      running.current = false;
    }
  }

  return <div className={styles.stack}>
    <GlassButton variant="secondary" onClick={onBack}>Volver al registro</GlassButton>
    <GlassSelector label="Tipo de categoría" value={kind} onChange={value => { setEditing(''); setKind(value); }}
      options={[{ value: 'expense', label: 'Gastos' }, { value: 'income', label: 'Ingresos' }]} />
    {spaceId && <GlassSelector label="Ámbito de categoría" value={scope} onChange={value => { setEditing(''); setScope(value); }}
      options={[{ value: 'personal', label: 'Personal' }, { value: 'shared', label: 'Pareja' }]} />}
    <small>Incluidas · {categories[kind].map(option => option.label).join(', ')}</small>
    <form className={styles.stack} onSubmit={event => update(event)}>
      <AppInput label="Nueva categoría" name="name" maxLength={40} required />
      <GlassButton type="submit">Agregar</GlassButton>
    </form>
    {error && <p role="alert">{error}</p>}
    {visible.map(item => editing === item.id ? <form key={item.id} className={styles.stack} onSubmit={event => update(event, item)}>
      <AppInput name="name" label="Nombre" defaultValue={item.name} maxLength={40} required />
      <GlassButton type="submit">Guardar</GlassButton>
      <GlassButton variant="secondary" onClick={() => setEditing('')}>Cancelar</GlassButton>
    </form> : <div key={item.id} className={styles.stack}>
      <strong>{item.name}{!item.active && ' · Archivada'}</strong>
      <div className={styles.actions}>
        {item.active && <GlassButton variant="secondary" onClick={() => setEditing(item.id)}>Editar nombre</GlassButton>}
        <GlassButton variant="secondary" onClick={() => update(null, item)}>{item.active ? 'Archivar' : 'Restaurar'}</GlassButton>
      </div>
    </div>)}
  </div>;
}
