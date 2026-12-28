'use client';

import SharedGoals from './shared-goals';
import type { SharedGoal } from './goal-data';

const home: SharedGoal = {
  id: 'demo', title: 'Nuestro departamento', space_id: 'demo', unit: 'soles', kind: 'mixed',
  current_value: 2400, target_value: 10000, description: '', revision: 0, due_on: '2027-03-31', created_at: '2025-01-10',
  steps: [{ title: 'Definir presupuesto', done: true }, { title: 'Ahorrar garantía', done: false },
    { title: 'Buscar departamento', done: false }],
};
const goals: SharedGoal[] = [
  { ...home, kind: 'savings' },
  { ...home, id: 'trip', title: 'Viaje juntos', kind: 'savings', current_value: 520, target_value: 2000, due_on: null, steps: [] },
  { ...home, id: 'washer', title: 'Nueva lavadora', kind: 'savings', current_value: 260, target_value: 1200, due_on: null, steps: [] },
  { ...home, id: 'laptop', space_id: null, title: 'Mi laptop', kind: 'savings', current_value: 720, target_value: 2800, steps: [] },
];

export function GoalPreview({ onBack, initialId }: { onBack: () => void; initialId?: string }) {
  return <SharedGoals userId="demo" spaceId="demo" canEdit goals={goals} readError={false} initialId={initialId}
    onBack={onBack} onSaved={async () => {}} names={['Daniel', 'Dayanne']} sample={[
      { id: 'one', author_id: 'demo', goal_id: 'demo', unit: 'soles', amount: 200, created_at: '2025-01-12T12:00:00Z' },
      { id: 'two', author_id: 'partner', goal_id: 'demo', unit: 'soles', amount: 150, created_at: '2025-01-10T12:00:00Z' },
    ]} />;
}
