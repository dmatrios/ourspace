'use client';

import { useAppTheme, type AppTheme } from './ui-provider';

const choices: { id: AppTheme; name: string; description: string }[] = [
  { id: 'lavender', name: 'Lavanda', description: 'El estilo original de OurSpace' },
  { id: 'ocean', name: 'Océano', description: 'Azules suaves y fondo claro' },
  { id: 'rose', name: 'Rosa', description: 'Tonos cálidos y delicados' },
];

export default function Appearance() {
  const { theme, setTheme } = useAppTheme();
  return <section className="lav-appearance">
    <div className="lav-page-heading"><h1>Apariencia</h1><p>Elige los colores de tu espacio. Puedes cambiarlos cuando quieras.</p></div>
    <div className="lav-appearance-options" role="group" aria-label="Colores de la aplicación">
      {choices.map((choice) => <button type="button" key={choice.id} data-palette={choice.id}
        aria-pressed={theme === choice.id} onClick={() => setTheme(choice.id)}>
        <span className="lav-appearance-swatch" aria-hidden="true"><i /><i /><i /></span>
        <span><strong>{choice.name}</strong><small>{choice.description}</small></span>
        <span className="lav-appearance-check" aria-hidden="true">{theme === choice.id ? '✓' : ''}</span>
      </button>)}
    </div>
    <p className="lav-appearance-note">La decoración de la casa se cambia dentro de Nuestra casa.</p>
  </section>;
}
