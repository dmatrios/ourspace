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

export function WorkspaceHeader({ tab, mainTab, navigate, client, userId, pairedSpaceId, onSignOut }:
  Navigation & {
    client: NonNullable<ReturnType<typeof connect>>;
    userId: string;
    pairedSpaceId: string | null;
    onSignOut: () => Promise<void>;
  }) {
  const root = mainTab === 'movements' ? 'movementHistory' : mainTab;
  const showBack = tab !== root || tab === 'more';
  function goBack() {
    if (tab === 'courier' && mainTab === 'movements') navigate('movementHistory', null, 'work');
    else navigate(tab === 'more' ? 'overview' : root);
  }

  return <header className={styles.header}>
    {showBack ? <GlassButton variant="secondary" onClick={goBack}>
      <LavenderIcon name="back" size={18} />Volver
    </GlassButton> : <LavenderBrand />}
    <div className={styles.actions}>
      {pairedSpaceId && <MissYou client={client} spaceId={pairedSpaceId} userId={userId} hideSend={tab === 'overview'} />}
      <Menu position="bottom-end" width={218} withinPortal shadow="md">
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
      </Menu>
    </div>
  </header>;
}

export function WorkspaceDock({ tab, mainTab, navigate, onQuickAction }:
  Navigation & { onQuickAction: (action: 'expense' | 'income') => void }) {
  return <>
    {tab === 'movements' && <div className={styles.quick}>
      <GlassButton variant="secondary" onClick={() => onQuickAction('expense')}>− Gasto</GlassButton>
      <GlassButton onClick={() => onQuickAction('income')}>+ Ingreso</GlassButton>
    </div>}
    <LavenderTabBar active={mainTab} house={isHouseTab(tab) ? tab : undefined}
      onNavigate={destination => navigate(destination === 'movements' ? 'movementHistory' : destination)} />
  </>;
}
