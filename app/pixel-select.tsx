'use client';

import { Select } from '@mantine/core';

export type PixelSelectOption = { value: string; label: string };

export default function PixelSelect({ label, name, value, options, onValueChange, className = '' }: {
  label: string;
  name: string;
  value: string;
  options: PixelSelectOption[];
  onValueChange: (value: string) => void;
  className?: string;
}) {
  return <div className={`pixel-select-field ${className}`}>
    <Select label={label} data={options} value={value || null} onChange={(next) => { if (next !== null) onValueChange(next); }}
      allowDeselect={false} searchable={options.length > 8} nothingFoundMessage="Sin resultados" comboboxProps={{ withinPortal: true }} />
    <input type="hidden" name={name} value={value} />
  </div>;
}
