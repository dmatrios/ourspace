'use client';

import { useEffect, useState } from 'react';
import { allRows } from '../lib/supabase-pages';
import { eachDay, shiftDay, weekStart } from '../lib/planner';
import { confirmAction } from './confirm-action';
import { GlassButton, GlassCard, GlassSelector } from './design/components';
import { BottomSheet } from './design/bottom-sheet';
import { LoadError, LoadingState } from './load-state';
import { units } from './shopping-receipts';
import { AppInput, AppSelect, AppTextarea } from './ui-fields';
import type { Client } from './workspace-data';
import styles from './shopping-receipts.module.css';

type Stock = { id: string; title: string; quantity: number; unit: string; minimum: number; expires_on: string | null; updated_at: string };
type Recipe = { id: string; title: string; ingredients: string; instructions: string; source_url: string | null };
type Meal = { id: string; day: string; meal: string; recipe_id: string };
type KitchenData = { stock: Stock[]; recipes: Recipe[]; menu: Meal[] };
const meals = ['Desayuno', 'Almuerzo', 'Cena'];
const label = (day: string) => new Date(day + 'T12:00:00Z').toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'short' });
const normalize = (text: string) => text.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function Ingredients({ recipe, stock }: { recipe: Recipe; stock: Stock[] }) {
  return <ul>{recipe.ingredients.split('\n').filter(line => line.trim()).map((line, i) => {
    const product = stock.find(item => normalize(item.title) === normalize(line));
    return <li key={i}>{line} · {product && Number(product.quantity) > 0
      ? product.quantity + ' ' + product.unit + ' disponibles' : 'Falta en el inventario'}</li>;
  })}</ul>;
}

export default function Kitchen({ client, userId, spaceId, today, onPair }: {
  client: Client; userId: string; spaceId: string | null; today: string; onPair: () => void;
}) {
  const [view, setView] = useState<'menu' | 'stock' | 'recipes'>('menu');
  const [week, setWeek] = useState(weekStart(today));
  const [data, setData] = useState<KitchenData>();
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [panel, setPanel] = useState<'stock' | 'recipes' | 'menu'>();
  const [stock, setStock] = useState<Stock>();
  const [recipe, setRecipe] = useState<Recipe>();
  const [day, setDay] = useState(today);
  const [meal, setMeal] = useState(meals[0]);
  const [recipeId, setRecipeId] = useState('');
  const [unit, setUnit] = useState('unidad');
  const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!spaceId) return;
    let active = true;
    void Promise.all([
      allRows<Stock>(client, 'pantry', 'id,title,quantity,unit,minimum,expires_on,updated_at'),
      allRows<Recipe>(client, 'recipes', 'id,title,ingredients,instructions,source_url'),
      allRows<Meal>(client, 'meal_plan', 'id,day,meal,recipe_id'),
    ]).then(([stock, recipes, menu]) => {
      if (active) { setData({ stock, recipes, menu }); setFailed(false); }
    }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [client, spaceId, revision]);
  if (!spaceId) return <GlassCard>Vincula tu espacio para compartir el menú y el inventario.
    <GlassButton onClick={onPair}>Ir a Casa</GlassButton>
  </GlassCard>;
  if (failed) return <LoadError onRetry={() => setRevision(n => n + 1)} />;
  if (!data) return <LoadingState label="Cargando cocina…" />;
  const dates = eachDay(week, shiftDay(week, 7));
  const current = data.menu.find(item => item.day === day && item.meal === meal);
  const low = data.stock.filter(item => Number(item.quantity) <= Number(item.minimum) || (item.expires_on && item.expires_on <= shiftDay(today, 2)));
  function open(next: typeof panel, item?: Stock, selected?: Recipe) {
    setMessage('');
    setStock(item);
    setUnit(item?.unit ?? 'unidad');
    setRecipe(selected);
    setPanel(next);
  }
  async function save(values: FormData) {
    if (busy || closing) return;
    setBusy(true);
    setMessage('');
    const text = (key: string) => String(values.get(key) ?? '').trim();
    const owner = { owner_id: userId, space_id: spaceId };
    try {
      if (panel === 'stock') {
        const fields = { title: text('title'), quantity: text('quantity'), unit, minimum: text('minimum'), expires_on: text('expires') || null };
        const result = stock ? await client.from('pantry').update({ ...fields, updated_at: new Date().toISOString() })
          .eq('id', stock.id).eq('updated_at', stock.updated_at).select('id').maybeSingle()
          : await client.from('pantry').insert({ ...owner, ...fields }).select('id').single();
        if (result.error || !result.data) throw new Error('El inventario cambió o el producto ya existe.');
      } else if (panel === 'recipes') {
        const fields = { title: text('title'), ingredients: text('ingredients'), instructions: text('instructions'), source_url: text('link') || null };
        const result = recipe ? await client.from('recipes').update(fields).eq('id', recipe.id).select('id').single()
          : await client.from('recipes').insert({ ...owner, ...fields }).select('id').single();
        if (result.error) throw result.error;
      } else if (panel === 'menu') {
        const result = current ? await client.from('meal_plan').update({ recipe_id: recipeId }).eq('id', current.id)
          : await client.from('meal_plan').insert({ ...owner, day, meal, recipe_id: recipeId });
        if (result.error) throw result.error;
      }
      setClosing(true);
      setRevision(n => n + 1);
    } catch { setMessage('No se pudo guardar. Revisa los datos o vuelve a cargar la cocina.'); }
    finally { setBusy(false); }
  }
  async function remove(table: 'meal_plan' | 'pantry' | 'recipes', id: string) {
    if (!await confirmAction(table === 'recipes' ? '¿Eliminar la receta y sus días del menú?' : '¿Quitar este registro?')) return;
    const { error } = await client.from(table).delete().eq('id', id);
    if (error) setMessage('No se pudo eliminar.');
    else setRevision(n => n + 1);
  }
  return <section className={styles.stack}>
    <h1>Comidas</h1>
    <GlassSelector label="Comidas" value={view} onChange={setView} options={[
      { value: 'menu', label: 'Menú' }, { value: 'stock', label: 'Inventario' }, { value: 'recipes', label: 'Recetas' },
    ]} />
    {low.length > 0 && <GlassButton variant="secondary" onClick={() => setView('stock')}>{low.length} productos por reponer o revisar</GlassButton>}
    {!panel && message && <p role="alert">{message}</p>}
    {view === 'menu' && <>
      <div className={styles.fields}>
        <GlassButton variant="secondary" onClick={() => setWeek(shiftDay(week, -7))}>← Anterior</GlassButton>
        <GlassButton variant="secondary" onClick={() => setWeek(shiftDay(week, 7))}>Siguiente →</GlassButton>
      </div>
      {!data.recipes.length && <GlassButton onClick={() => open('recipes')}>Crear mi primera receta</GlassButton>}
      {dates.map(date => <GlassCard key={date}>
        <strong>{label(date)}</strong>
        {meals.map(name => {
          const entry = data.menu.find(row => row.day === date && row.meal === name);
          const item = data.recipes.find(row => row.id === entry?.recipe_id);
          return <div key={name}>
            <button type="button" className="text-button" disabled={!data.recipes.length} onClick={() => {
              setDay(date); setMeal(name); setRecipeId(item?.id ?? data.recipes[0].id); open('menu');
            }}>{name} · {item?.title ?? 'Añadir'}</button>
            {item && entry && <details><summary>Ver ingredientes</summary><Ingredients recipe={item} stock={data.stock} />
              <button type="button" className="text-button" onClick={() => void remove('meal_plan', entry.id)}>Quitar del menú</button>
            </details>}
          </div>;
        })}
      </GlassCard>)}
    </>}
    {view === 'stock' && <>
      <GlassButton onClick={() => open('stock')}>Añadir producto</GlassButton>
      {data.stock.map(item => <GlassCard key={item.id}>
        <strong>{item.title} · {item.quantity} {item.unit}</strong>
        <small>Mínimo {item.minimum} {item.unit}{item.expires_on && ' · Vence ' + item.expires_on}</small>
        {low.includes(item) && <strong role="status">{Number(item.quantity) <= Number(item.minimum) ? 'Reponer' : 'Revisar vencimiento'}</strong>}
        <div className={styles.fields}><GlassButton variant="secondary" onClick={() => open('stock', item)}>Actualizar</GlassButton>
          <GlassButton variant="secondary" onClick={() => void remove('pantry', item.id)}>Quitar</GlassButton></div>
      </GlassCard>)}
    </>}
    {view === 'recipes' && <>
      <GlassButton onClick={() => open('recipes')}>Nueva receta</GlassButton>
      {data.recipes.map(item => <GlassCard key={item.id}><details><summary>{item.title}</summary>
        <Ingredients recipe={item} stock={data.stock} />
        <p style={{ whiteSpace: 'pre-wrap' }}>{item.instructions}</p>
        {item.source_url && <a href={item.source_url} target="_blank" rel="noreferrer">Ver receta original</a>}
        <div className={styles.fields}><GlassButton variant="secondary" onClick={() => open('recipes', undefined, item)}>Editar</GlassButton>
          <GlassButton variant="secondary" onClick={() => void remove('recipes', item.id)}>Eliminar</GlassButton></div>
      </details></GlassCard>)}
    </>}
    {panel && <BottomSheet title={panel === 'stock' ? 'Inventario' : panel === 'recipes' ? 'Receta' : meal + ' · ' + label(day)}
      busy={busy} closing={closing} onClose={() => { setClosing(false); setPanel(undefined); setMessage(''); }}>
      <form className={styles.stack} onSubmit={event => { event.preventDefault(); void save(new FormData(event.currentTarget)); }}>
        {panel !== 'menu' && <AppInput name="title" label="Nombre" defaultValue={stock?.title ?? recipe?.title} maxLength={120} required />}
        {panel === 'stock' && <>
          <AppSelect name="unit" label="Unidad" value={unit} options={units} onValueChange={setUnit} />
          <AppInput type="number" name="quantity" label="Cantidad disponible" min="0" step=".001" defaultValue={stock?.quantity} required />
          <AppInput type="number" name="minimum" label="Avisar al llegar a" min="0" step=".001" defaultValue={stock?.minimum ?? 0} required />
          <AppInput type="date" name="expires" label="Vencimiento (opcional)" defaultValue={stock?.expires_on ?? ''} />
        </>}
        {panel === 'recipes' && <>
          <AppTextarea name="ingredients" label="Ingredientes, uno por línea" description="Usa los nombres del inventario para saber qué falta." defaultValue={recipe?.ingredients} maxLength={4000} rows={5} required />
          <AppTextarea name="instructions" label="Preparación" defaultValue={recipe?.instructions} maxLength={8000} rows={4} />
          <AppInput name="link" type="url" label="Enlace de la receta (opcional)" pattern="https?://.*" defaultValue={recipe?.source_url ?? ''} />
        </>}
        {panel === 'menu' && <AppSelect label="Receta" name="recipe" options={data.recipes.map(item => ({ value: item.id, label: item.title }))}
          value={recipeId} onValueChange={setRecipeId} />}
        {message && <p role="alert">{message}</p>}
        <GlassButton type="submit" disabled={busy || closing}>Guardar</GlassButton>
      </form>
    </BottomSheet>}
  </section>;
}
