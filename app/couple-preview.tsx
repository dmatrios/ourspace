'use client';

import { lazy, Suspense, useState } from 'react';
import { defaultAvatar, type MemberAvatar } from './avatar';
import { StoryProfiles, type CoupleOnboardingData } from './couple-onboarding';
import { CoupleView } from './couple-hub';
import { GlassButton, GlassSkeleton } from './design/components';
import { HouseProgress, HouseStage, Presence } from './house-panel';
import type { HouseTab } from './lavender-ui';
import styles from './house.module.css';

const Scene = lazy(() => import('./room').then(module => ({ default: module.RoomScenePreview })));
const Editor = lazy(() => import('./room').then(module => ({ default: module.RoomAvatarEditor })));

const data: CoupleOnboardingData = {
  relationship_since: '2025-03-17',
  introductions: [
    { is_mine: true, display_name: 'Daniel', interests: 'Escuchar música y salir', short_goals: 'Ahorrar juntos', long_goals: 'Mudarnos', revision: 0 },
    { is_mine: false, display_name: 'Dayanne', interests: 'Viajar y cocinar', short_goals: 'Viajar juntos', long_goals: 'Ahorrar para nuestro hogar', revision: 0 },
  ],
};
const goal = { id: 'demo', title: 'Nuestro departamento', space_id: 'demo', unit: 'soles' as const,
  current_value: 2400, target_value: 10000, description: '', revision: 0, due_on: null, created_at: '2026-12-26' };

export function CouplePreview({ house, onOpen, onGoal }: { house?: HouseTab; onOpen: (target: string) => void; onGoal: (id: string) => void }) {
  const [avatar, setAvatar] = useState<MemberAvatar>({
    ...defaultAvatar, progress: { ...defaultAvatar.progress, active_days: 6, completed_tasks: 1,
      unlocked_outfits: ['sage', 'plum', 'ocean', 'coral'], unlocked_hair_styles: ['short', 'medium', 'long'] },
  });
  if (!house) return <CoupleView state="paired" spaceId="demo" data={data} goals={[goal]} pending={3}
    summary={{ cravings: 5, wishes: 8, plans: 2, balance: -16500 }} onGoal={onGoal} onNavigate={onOpen} />;
  if (house === 'story') return <div className={styles.room}>
    <StoryProfiles data={data} paired />
    <GlassButton variant="secondary" onClick={() => onOpen('Editar mi presentación')}>Editar mi presentación</GlassButton>
  </div>;
  return <div className={styles.room}>
    <Suspense fallback={<GlassSkeleton label="Cargando casa" rows={[[320, 100], [45, 33, 33, 33], [75, 100]]} />}>
      {house === 'avatar' ? <Editor avatar={avatar} onSave={async appearance => setAvatar(current => ({ ...current, appearance }))} />
        : <>
          <Presence names={data.introductions.map(person => person.display_name)} status="connected" />
          <HouseStage onDecor={house === 'home' ? () => onOpen('decor') : undefined}>
            <Scene appearance={avatar.appearance} />
          </HouseStage>
          {house === 'home' ? <>
            <div className={styles.actions}>
              {['Abrazo', 'Beso', 'Tomarse de la mano', 'Chipotle chillón'].map(label =>
                <GlassButton key={label} variant="secondary" onClick={() => onOpen(label)}>{label}</GlassButton>)}
            </div>
            <HouseProgress total={1} completed={1} percent={24} onTasks={() => onOpen('coupleTasks')} onGoals={() => onOpen('goals')} />
          </> : <GlassButton variant="secondary" onClick={() => onOpen('Decoración')}>Personalizar muebles y colores</GlassButton>}
        </>}
    </Suspense>
  </div>;
}
