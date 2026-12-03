'use client';

import { Select } from '@mantine/core';
import type { StatusTone } from './status-badge';

export type PixelSelectOption = { value: string; label: string };

export default function PixelSelect({ label, name, value, options, onValueChange, className = '', tone }: {
  label: string;
  name: string;
  value: string;
  options: PixelSelectOption[];
  onValueChange: (value: string) => void;
  className?: string;
  tone?: StatusTone;
}) {
  return <div className={`pixel-select-field ${className}`} data-tone={tone}>
    <Select label={label} data={options} value={value || null} onChange={(next) => { if (next !== null) onValueChange(next); }}
      allowDeselect={false} searchable={options.length > 8} nothingFoundMessage="Sin resultados"
      maxDropdownHeight={220} classNames={{ dropdown: 'pixel-select-dropdown', option: 'pixel-select-option' }}
      comboboxProps={{ withinPortal: true, position: 'bottom-start', middlewares: { flip: true, shift: true } }} />
    <input type="hidden" name={name} value={value} />
  </div>;
}
