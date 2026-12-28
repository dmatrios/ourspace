'use client';
import './styles/appearance.css';

import { defaultCustomPalette, useAppTheme, type AppTheme } from './ui-provider';
import { AppField, AppInput } from './ui-fields';
import { contrast } from '../lib/palette';
import { useMantineColorScheme } from '@mantine/core';
import { GlassSelector } from './design/components';

const choices: { id: AppTheme; name: string; description: string }[] = [
  { id: 'lavender', name: 'Lavanda', description: 'El estilo original de OurSpace' },
  { id: 'ocean', name: 'Océano', description: 'Azules suaves' },
  { id: 'rose', name: 'Rosa', description: 'Tonos cálidos y delicados' },
];

export default function Appearance() {
  const { theme, setTheme, customPalette, setCustomPalette } = useAppTheme();
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const updateColor = (key: keyof typeof customPalette, value: string) => setCustomPalette({ ...customPalette, [key]: value });
  const warnings = [
    contrast(customPalette.ink, customPalette.canvas) < 4.5 && 'El texto necesita más contraste con el fondo.',
    contrast(customPalette.ink, customPalette.surface) < 4.5 && 'El texto necesita más contraste con las tarjetas.',
    contrast(customPalette.accent, customPalette.surface) < 3 && 'El acento necesita más contraste para identificar controles y foco.',
    contrast(customPalette.border, customPalette.surface) < 3 && 'Los bordes podrían ser difíciles de distinguir.',
  ].filter(Boolean);
  return <section className="lav-appearance">
    <div className="lav-page-heading"><h1>Apariencia</h1><p>Elige los colores de tu espacio. Puedes cambiarlos cuando quieras.</p></div>
    <GlassSelector label="Modo de color" value={colorScheme === 'dark' ? 'dark' : 'light'}
      options={[{ value: 'light', label: 'Claro' }, { value: 'dark', label: 'Oscuro' }]}
      onChange={setColorScheme} />
    <div className="lav-appearance-options" role="group" aria-label="Colores de la aplicación">
      {choices.map((choice) => <button type="button" key={choice.id} data-palette={choice.id}
        aria-pressed={theme === choice.id} onClick={() => setTheme(choice.id)}>
        <span className="lav-appearance-swatch" aria-hidden="true"><i /><i /><i /></span>
        <span><strong>{choice.name}</strong><small>{choice.description}</small></span>
        <span className="lav-appearance-check" aria-hidden="true">{theme === choice.id ? '✓' : ''}</span>
      </button>)}
    </div>
    <section className="lav-custom-palette" aria-labelledby="custom-palette-title">
      <div><h2 id="custom-palette-title">Mi paleta</h2><p>Personaliza los colores de la aplicación. Se guardan solo en este navegador.</p></div>
      <button type="button" className="secondary" aria-pressed={theme === 'custom'} onClick={() => setTheme('custom')}>
        Usar mi paleta
      </button>
      <div className="lav-custom-palette-fields">
        <AppField label="Fondo"><AppInput type="color" value={customPalette.canvas} onChange={(event) => updateColor('canvas', event.currentTarget.value)} /></AppField>
        <AppField label="Superficie"><AppInput type="color" value={customPalette.surface} onChange={(event) => updateColor('surface', event.currentTarget.value)} /></AppField>
        <AppField label="Texto"><AppInput type="color" value={customPalette.ink} onChange={(event) => updateColor('ink', event.currentTarget.value)} /></AppField>
        <AppField label="Bordes"><AppInput type="color" value={customPalette.border} onChange={(event) => updateColor('border', event.currentTarget.value)} /></AppField>
        <AppField label="Acento"><AppInput type="color" value={customPalette.accent} onChange={(event) => updateColor('accent', event.currentTarget.value)} /></AppField>
        <AppField label="Éxito"><AppInput type="color" value={customPalette.success} onChange={(event) => updateColor('success', event.currentTarget.value)} /></AppField>
        <AppField label="Atención"><AppInput type="color" value={customPalette.warning} onChange={(event) => updateColor('warning', event.currentTarget.value)} /></AppField>
        <AppField label="Alerta"><AppInput type="color" value={customPalette.danger} onChange={(event) => updateColor('danger', event.currentTarget.value)} /></AppField>
      </div>
      {warnings.length > 0 && <div className="notice" role="status"><strong>Revisa la legibilidad de tu paleta</strong><ul>{warnings.map((warning) => <li key={String(warning)}>{warning}</li>)}</ul></div>}
      <div className="lav-custom-palette-actions">
        <button type="button" className="secondary" onClick={() => setCustomPalette(defaultCustomPalette)}>Restablecer mi paleta</button>
      </div>
    </section>
    <p className="lav-appearance-note">La decoración de la casa se cambia dentro de Nuestra casa.</p>
  </section>;
}
