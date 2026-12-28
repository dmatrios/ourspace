'use client';
import './styles/courier-reports.css';

import { useState } from 'react';
import type { connect } from '../lib/supabase';
import { AppCheckbox, AppField, AppInput, AppLabel } from './ui-fields';

type Client = NonNullable<ReturnType<typeof connect>>;
type ImportKind = 'activity' | 'balance';
type DayEntry = { day: string; amount: string; source: string; confidence: number | null };
type Platform = { id: string; name: string };

const weekdays = [/lunes|lun\.?/i, /martes|mar\.?/i, /miércoles|miercoles|mié\.?|mie\.?/i,
  /jueves|jue\.?/i, /viernes|vie\.?/i, /sábado|sabado|sáb\.?|sab\.?/i, /domingo|dom\.?/i];

function parseLocalizedAmount(token: string) {
  let value = token.replace(/[^\d.,]/g, '');
  if (!value) return '';
  if (value.includes(',') && value.includes('.')) value = value.replace(/,/g, '');
  else if (value.includes(',')) value = value.replace(',', '.');
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount.toFixed(2) : '';
}

function parseActivity(text: string, start: string, confidence: number): DayEntry[] {
  const entries = Array.from({ length: 7 }, (_, index) => ({ day: shiftDay(start, index), amount: '', source: '', confidence: null } as DayEntry));
  if (confidence < 55) return entries;
  const amountPattern = /(?:S\s*\/?\s*|PEN\s*)?(\d{1,3}(?:,\d{3})*(?:\.\d{2})|\d+(?:[.,]\d{2}))/i;
  for (const line of text.split(/\r?\n/)) {
    const dayIndex = weekdays.findIndex((pattern) => pattern.test(line));
    if (dayIndex < 0) continue;
    const match = line.match(amountPattern);
    if (!match) continue;
    const amount = parseLocalizedAmount(match[1]);
    if (!amount) continue;
    entries[dayIndex] = { ...entries[dayIndex], amount, source: line.trim().slice(0, 150), confidence };
  }
  return entries;
}

function parseBalance(text: string, confidence: number) {
  if (confidence < 55) return '';
  for (const line of text.split(/\r?\n/)) {
    if (!/balance|saldo|total/i.test(line)) continue;
    const match = line.match(/(?:S\s*\/?\s*|PEN\s*)(\d{1,3}(?:,\d{3})*(?:\.\d{2})|\d+(?:[.,]\d{2}))/i);
    if (match) return parseLocalizedAmount(match[1]);
  }
  return '';
}

function shiftDay(day: string, offset: number) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

async function fingerprint(file: File) {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export default function CourierCloseImport({ client, platform, weekStart, onSaved, onBusy }: {
  client: Client; platform: Platform; weekStart: string; onSaved: () => Promise<void>; onBusy?: (busy: boolean) => void;
}) {
  const [kind, setKind] = useState<ImportKind>('activity');
  const [entries, setEntries] = useState<DayEntry[]>([]);
  const [balance, setBalance] = useState('');
  const [sundayVisible, setSundayVisible] = useState(false);
  const [hash, setHash] = useState('');
  const [recognizedText, setRecognizedText] = useState('');
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState('');

  async function readFile(file: File | undefined) {
    setMessage(''); setRecognizedText(''); setHash(''); setEntries([]); setBalance('');
    setSundayVisible(false);
    if (!file) return;
    if (!file.type.startsWith('image/')) { setMessage('Elige una captura en formato de imagen.'); return; }
    if (file.size > 12 * 1024 * 1024) { setMessage('La captura debe pesar menos de 12 MB.'); return; }
    setReading(true); setProgress(0); onBusy?.(true);
    try {
      setHash(await fingerprint(file));
      const { createWorker, PSM } = await import('tesseract.js');
      const worker = await createWorker('spa', 1, { logger: (status) => {
        if (typeof status.progress === 'number') setProgress(Math.round(status.progress * 100));
      } });
      try {
        await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
        const result = await worker.recognize(file);
        setRecognizedText(result.data.text);
        if (kind === 'activity') setEntries(parseActivity(result.data.text, weekStart, result.data.confidence));
        else setBalance(parseBalance(result.data.text, result.data.confidence));
        setMessage('Revisa cada valor. La captura no se guarda y nada se importa hasta que confirmes.');
      } finally { await worker.terminate(); }
    } catch {
      setEntries(kind === 'activity' ? Array.from({ length: 7 }, (_, index) => ({ day: shiftDay(weekStart, index), amount: '', source: '', confidence: null })) : []);
      setMessage('No se pudo leer la captura. Puedes escribir los valores manualmente antes de confirmar.');
    } finally { setReading(false); onBusy?.(false); }
  }

  async function save() {
    if (!hash) { setMessage('Selecciona una captura para continuar.'); return; }
    setSaving(true); setMessage(''); onBusy?.(true);
    try {
      if (kind === 'activity') {
        const rows = entries.filter((entry) => entry.amount.trim() !== '');
        if (!rows.length || rows.some((entry) => !/^\d{1,12}(?:\.\d{1,2})?$/.test(entry.amount) || Number(entry.amount) < 0)) {
          setMessage('Completa al menos un día con un importe válido o cero.'); return;
        }
        const { error } = await client.rpc('courier_import_activity_screenshot', {
          p_platform_id: platform.id, p_week_start: weekStart, p_fingerprint: hash,
          p_entries: rows.map(({ day, amount }) => ({ day, amount })),
        });
        if (error) { setMessage(error.message.includes('already imported') ? 'Esta captura ya se había importado.' : 'No se pudo guardar la actividad. Revisa la semana y vuelve a intentarlo.'); return; }
        setMessage(`${rows.length} ${rows.length === 1 ? 'día importado' : 'días importados'}. Las diferencias sin explicación quedan por verificar.`);
      } else {
        if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(balance) || Number(balance) < 0) { setMessage('Escribe un balance válido de cero o más.'); return; }
        const { error } = await client.rpc('courier_import_balance_screenshot', {
          p_platform_id: platform.id, p_week_start: weekStart, p_fingerprint: hash,
          p_amount: balance, p_sunday_adjustment_visible: sundayVisible,
        });
        if (error) { setMessage(error.message.includes('already imported') ? 'Esta captura ya se había importado.' : 'No se pudo guardar el balance. Vuelve a intentarlo.'); return; }
        setMessage(sundayVisible ? 'Balance guardado; cierre verificado.' : 'Balance guardado. El cierre queda pendiente hasta que aparezca el ajuste del domingo.');
      }
      await onSaved();
    } catch { setMessage('No se pudo guardar. Comprueba tu conexión e inténtalo de nuevo.'); }
    finally { setSaving(false); onBusy?.(false); }
  }

  return <section className="courier-close-import" aria-labelledby="courier-close-import-title">
    <div><h3 id="courier-close-import-title">Importar captura</h3>
      <p>La lectura ocurre en este dispositivo. La imagen no se sube ni se conserva; solo guardamos los importes que confirmes.</p></div>
    <div className="courier-close-import-tabs" role="group" aria-label="Tipo de captura">
      <button type="button" aria-pressed={kind === 'activity'} onClick={() => { setKind('activity'); setEntries([]); setBalance(''); setHash(''); setRecognizedText(''); }}>
        Actividad diaria</button>
      <button type="button" aria-pressed={kind === 'balance'} onClick={() => { setKind('balance'); setEntries([]); setBalance(''); setHash(''); setRecognizedText(''); }}>
        Balance</button>
    </div>
    <AppField label={`Captura de ${kind === 'activity' ? 'Actividad' : 'Balance'} de ${platform.name}`} htmlFor="close-import-image"
      description="Elige una imagen clara de esta semana. También puedes tomarla ahora con la cámara.">
      <AppInput id="close-import-image" type="file" accept="image/*" capture="environment" onChange={(event) => void readFile(event.target.files?.[0])} />
    </AppField>
    {reading && <p role="status">Leyendo captura en el dispositivo… {progress}%</p>}
    {kind === 'activity' && entries.length > 0 && <div className="courier-close-import-days">
      {entries.map((entry, index) => <div className="courier-close-import-day" key={entry.day}>
        <AppField label={`${new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' })
          .format(new Date(`${entry.day}T12:00:00Z`))} (PEN)`} htmlFor={`close-import-day-${entry.day}`}>
          <AppInput id={`close-import-day-${entry.day}`} type="number" min="0" step="0.01" value={entry.amount} placeholder="Revisar o ingresar importe"
            onChange={(event) => setEntries((current) => current.map((item, position) => position === index ? { ...item, amount: event.target.value } : item))} />
        </AppField>
        {entry.source && <small>Leído: “{entry.source}” · certeza general {Math.round(entry.confidence ?? 0)}%</small>}
      </div>)}
    </div>}
    {kind === 'balance' && hash && <>
      <AppField label="Balance leído (PEN)" htmlFor="close-import-balance">
        <AppInput id="close-import-balance" type="number" min="0" step="0.01" value={balance}
          placeholder="Revisar o ingresar importe" onChange={(event) => setBalance(event.target.value)} />
      </AppField>
      <AppLabel className="courier-close-import-check"><AppCheckbox checked={sundayVisible} onChange={(event) => setSundayVisible(event.currentTarget.checked)} /> El ajuste del domingo ya aparece en este balance</AppLabel>
    </>}
    {message && <p className="courier-close-import-message" role="status">{message}</p>}
    {recognizedText && <details><summary>Ver texto detectado</summary><pre>{recognizedText}</pre></details>}
    {hash && <button type="button" disabled={reading || saving} onClick={() => void save()}>
      {saving ? 'Guardando…' : kind === 'activity' ? 'Revisar e importar días' : 'Confirmar balance semanal'}</button>}
  </section>;
}
