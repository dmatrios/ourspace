'use client';

import { Menu } from '@mantine/core';
import type { connect } from '../lib/supabase';
import { GlassButton } from './design/components';
import styles from './design/navigation.module.css';
import { isHouseTab, LavenderBrand, LavenderIcon, LavenderTabBar, type MainTab } from './lavender-ui';
import MissYou from './miss-you';
import type { WorkspaceTab } from './workspace-routes';

type Navigation = {
  tab: WorkspaceTab;
  mainTab: MainTab;
  navigate: (tab: WorkspaceTab, action?: null, scope?: 'work') => void;
};

const houseNames = { home: 'Nuestra casa', decor: 'Decoración', avatar: 'Mi avatar', story: 'Nuestra historia' };

export function HouseHeader({ tab, onBack, onSettings }: {
  tab: keyof typeof houseNames; onBack: () => void; onSettings: () => void;
}) {
  return <header className={styles.houseHeader}>
    <GlassButton variant="secondary" onClick={onBack}><LavenderIcon name="back" size={16} />Volver</GlassButton>
    <h1>{houseNames[tab]}</h1>
    <GlassButton variant="icon" aria-label="Opciones de la casa" onClick={onSettings}><LavenderIcon name="settings" /></GlassButton>
  </header>;
}

export function WorkspaceHeader({ tab, mainTab, navigate, client, userId, pairedSpaceId, onSignOut }:
  Navigation & {
    client: NonNullable<ReturnType<typeof connect>>;
    userId: string;
    pairedSpaceId: string | null;
    onSignOut: () => Promise<void>;
  }) {
  const root = mainTab === 'movements' ? 'movementHistory' : mainTab;
  const standalone = tab === 'goals' || tab === 'movementHistory' || tab === 'movements' || tab === 'expenses' || tab === 'courier' || tab === 'planner';
  const showBack = tab !== root || tab === 'more';
  function goBack() {
    if (tab === 'courier' && mainTab === 'movements') navigate('movementHistory', null, 'work');
    else navigate(tab === 'more' ? 'overview' : root);
  }

  const house = isHouseTab(tab);
  return <>
    {house && <HouseHeader tab={tab} onBack={goBack} onSettings={() => navigate('more')} />}
    <header className={styles.header} data-compact={standalone || house}>
    {!standalone && !house && <>
    {showBack ? <GlassButton variant="secondary" onClick={goBack}>
      <LavenderIcon name="back" size={18} />Volver
    </GlassButton> : <LavenderBrand />}
    </>}
    <div className={styles.actions}>
      {tab === 'couple' && <GlassButton variant="icon" aria-label="Chat" onClick={() => navigate('chat')}><LavenderIcon name="chat" /></GlassButton>}
      {pairedSpaceId && <MissYou key={pairedSpaceId} client={client} spaceId={pairedSpaceId} userId={userId}
        hideSend={tab !== 'couple'} hideInbox={standalone || house} />}
      {!standalone && !house && tab !== 'couple' && <Menu position="bottom-end" width={218} withinPortal shadow="md">
        <Menu.Target>
          <GlassButton variant="icon" aria-label="Perfil y opciones"><LavenderIcon name="profile" /></GlassButton>
        </Menu.Target>
        <Menu.Dropdown className={styles.profile}>
          <Menu.Item onClick={() => navigate('account')}>Mi cuenta</Menu.Item>
          <Menu.Item onClick={() => navigate('appearance')}>Apariencia</Menu.Item>
          <Menu.Item onClick={() => navigate('more')}>Más</Menu.Item>
          <Menu.Divider />
          <Menu.Item onClick={() => void onSignOut()}>Cerrar sesión</Menu.Item>
        </Menu.Dropdown>
      </Menu>}
    </div>
  </header>
  </>;
}

export function WorkspaceDock({ tab, mainTab, navigate }: Navigation) {
  return <LavenderTabBar active={mainTab} house={isHouseTab(tab) ? tab : undefined}
      onNavigate={destination => navigate(destination === 'movements' ? 'movementHistory' : destination)} />;
}
