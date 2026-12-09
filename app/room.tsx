'use client';

import { Canvas, useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Group } from 'three';
import PixelSelect, { type PixelSelectOption } from './pixel-select';
import StatusBadge from './status-badge';
import { defaultAvatar, type AvatarAppearance, type AvatarHairColor, type AvatarHairStyle, type AvatarOutfit, type MemberAvatar } from './avatar';
import { connect } from '../lib/supabase';
import { roomPalettes, type RoomPalette } from '../lib/room-style';
import { defaultRoomItems, FurnitureControls, FurnitureScene, gridPoint, useRoomFurniture } from './room-furniture';

type Position = [number, number, number];
type Client = NonNullable<ReturnType<typeof connect>>;
type Channel = ReturnType<Client['channel']>;

function Block({ position, size, color }: { position: Position; size: Position; color: string }) {
  return <mesh position={position}><boxGeometry args={size} /><meshStandardMaterial color={color} /></mesh>;
}

function GoalGarden({ percent }: { percent: number }) {
  const sprouts = Math.ceil(percent / 25);
  return <group position={[2.08, 0, -1.92]}>
    <Block position={[0, .14, 0]} size={[.83, .28, .37]} color="#a76c51" />
    <Block position={[0, .29, 0]} size={[.72, .06, .29]} color="#654f3f" />
    {[0, 1, 2, 3].slice(0, sprouts).map((index) => {
      const height = .18 + percent / 400;
      const x = -.26 + index * .17;
      return <group key={index}>
        <Block position={[x, .32 + height / 2, 0]} size={[.055, height, .055]} color="#6c9863" />
        <Block position={[x, .32 + height, 0]} size={[.15, .14, .15]} color={index % 2 ? '#f4cb70' : '#ef9eae'} />
      </group>;
    })}
  </group>;
}

function PixelHome({ colors, completed }: { colors: typeof roomPalettes[RoomPalette]; completed: number }) {
  return <group>
    <Block position={[0, -.2, 0]} size={[6, .4, 5]} color={colors.trim} />
    <Block position={[0, 1, -2.42]} size={[6, 2, .16]} color={colors.wall} />
    <Block position={[-2.92, 1, 0]} size={[.16, 2, 4.7]} color={colors.side} />
    <Block position={[0, .03, 0]} size={[5.94, .06, 4.9]} color={colors.side} />
    {[ -1.9, -1.25, -.6, .05, .7, 1.35, 2 ].map((z) => <Block key={`board-${z}`}
      position={[0, .065, z]} size={[5.86, .012, .018]} color={colors.trim} />)}
    {[-2.1, -1.2, -.3, .6, 1.5, 2.35].map((x) => <Block key={`seam-${x}`}
      position={[x, .066, .25]} size={[.012, .014, 4.7]} color={colors.background} />)}

    <Block position={[1.15, 1.15, -2.31]} size={[2.34, 1.36, .1]} color={colors.trim} />
    <Block position={[1.15, 1.17, -2.24]} size={[2.12, 1.13, .06]} color={colors.background} />
    {[-.49, .24, .97, 1.7, 2.43].map((x) => <Block key={`curtain-${x}`}
      position={[x, 1.15, -2.17]} size={[.09, 1.17, .11]} color={colors.rug} />)}
    <Block position={[1.15, 1.17, -2.13]} size={[.025, 1.05, .025]} color={colors.trim} />
    <Block position={[1.15, 1.17, -2.13]} size={[1.98, .025, .025]} color={colors.trim} />
    <Block position={[-.55, 1, -2.3]} size={[.12, 1.68, .14]} color={colors.trim} />
    <Block position={[2.85, 1, -2.3]} size={[.12, 1.68, .14]} color={colors.trim} />

    <Block position={[-1.38, 1.37, -2.31]} size={[1.1, .83, .1]} color={colors.trim} />
    <Block position={[-1.38, 1.37, -2.23]} size={[.9, .63, .05]} color={colors.rug} />
    <Block position={[-1.38, 1.37, -2.19]} size={[.78, .045, .025]} color={colors.background} />
    <Block position={[-1.38, 1.53, -2.19]} size={[.48, .035, .025]} color={colors.side} />

    <Block position={[.65, .085, .75]} size={[3.5, .045, 2.48]} color={colors.trim} />
    <Block position={[.65, .115, .75]} size={[3.34, .035, 2.32]} color={colors.rug} />
    <Block position={[.65, .14, .75]} size={[3.18, .018, 2.16]} color={colors.background} />
    <Block position={[.65, .152, .75]} size={[2.8, .012, .035]} color={colors.side} />
    <Block position={[.65, .152, .75]} size={[.035, .012, 1.8]} color={colors.side} />

    <Block position={[0, .035, -2.31]} size={[6, .19, .14]} color={colors.trim} />
    <Block position={[-2.82, 1, 0]} size={[.14, .18, 4.7]} color={colors.trim} />
    <Block position={[.8, .02, .8]} size={[2.8, .04, 2.04]} color={colors.rug} />
    <Block position={[.61, .02, .8]} size={[2.1, .05, .1]} color={colors.trim} />
    <Block position={[.61, .02, 1.1]} size={[1.4, .05, .07]} color={completed > 0 ? colors.background : colors.trim} />
  </group>;
}

export function RoomScenePreview() {
  const colors = roomPalettes.sunset;
  const partnerAppearance: AvatarAppearance = {
    silhouette: 'feminine', hair_style: 'long', hair_color: 'blonde', outfit: 'plum',
  };
  return <div className="room-preview-scene" aria-label="Vista ilustrativa de Nuestra casa">
    <div className="room-art room-art-preview">
      <Canvas orthographic camera={{ position: [8, 7, 10], zoom: 47 }} dpr={0.65} gl={{ antialias: false }}
        frameloop="demand" fallback={<div className="room-fallback" role="img"
          aria-label="Habitación pixel art con dos avatares, muebles y jardín de metas">La casa se presenta como una ilustración.</div>}>
        <color attach="background" args={[colors.background]} />
        <ambientLight intensity={1.45} />
        <directionalLight position={[4, 7, 3]} intensity={2.1} />
        <PixelHome colors={colors} completed={2} />
        <GoalGarden percent={55} />
        <FurnitureScene items={defaultRoomItems} editing={false} selectedId={null} onSelect={() => undefined} openTasks={() => undefined} />
        <Avatar destination={{ x: .16, z: 1.02 }} appearance={defaultAvatar.appearance} reducedMotion />
        <Avatar destination={{ x: .68, z: 1.02 }} appearance={partnerAppearance} reducedMotion />
      </Canvas>
    </div>
    <p className="room-preview-caption">Una casa para compartir y personalizar juntos.</p>
  </div>;
}

function InteractionSpark({ kind, first, second }: { kind: Interaction; first: Destination; second: Destination }) {
  const x = (first.x + second.x) / 2;
  const z = (first.z + second.z) / 2;
  return <group position={[x, 0, z]}>
    {kind === 'hands' && <Block position={[0, .38, 0]} size={[.42, .07, .08]} color="#e6b08b" />}
    {kind === 'hug' && <>
      <Block position={[-.1, .83, 0]} size={[.18, .18, .08]} color="#e888a1" />
      <Block position={[.1, .83, 0]} size={[.18, .18, .08]} color="#e888a1" />
      <Block position={[0, .69, 0]} size={[.2, .16, .08]} color="#e888a1" />
    </>}
    {kind === 'kiss' && <>
      <Block position={[0, .65, 0]} size={[.2, .09, .08]} color="#c85770" />
      <Block position={[0, .77, 0]} size={[.12, .1, .08]} color="#e888a1" />
    </>}
    {kind === 'chipotle' && <>
      <Block position={[0, .48, 0]} size={[.16, .32, .14]} color="#d64b42" />
      <Block position={[0, .67, 0]} size={[.1, .08, .1]} color="#699053" />
    </>}
  </group>;
}

type Destination = { x: number; z: number };
type Interaction = 'hug' | 'kiss' | 'hands' | 'chipotle';
const interactions: { kind: Interaction; label: string }[] = [
  { kind: 'hug', label: 'Abrazo' }, { kind: 'kiss', label: 'Beso' },
  { kind: 'hands', label: 'Tomarse de la mano' }, { kind: 'chipotle', label: 'Chipotle chillón' },
];
type Partner = { userId: string; destination: Destination; appearance: AvatarAppearance };
const initialDestination: Destination = { x: 0.36, z: 1.08 };
const partnerStart: Destination = { x: -0.42, z: 1.08 };

function readDestination(value: unknown): Destination | null {
  if (!value || typeof value !== 'object') return null;
  const point = value as Record<string, unknown>;
  if (typeof point.x !== 'number' || typeof point.z !== 'number'
    || !Number.isFinite(point.x) || !Number.isFinite(point.z)) return null;
  return insideRoom(point.x, point.z);
}

function readAppearance(value: unknown): AvatarAppearance | null {
  if (!value || typeof value !== 'object') return null;
  const appearance = value as Record<string, unknown>;
  if (!['neutral', 'masculine', 'feminine'].includes(String(appearance.silhouette))
    || !['short', 'medium', 'long', 'curly'].includes(String(appearance.hair_style))
    || !['brown', 'black', 'blonde'].includes(String(appearance.hair_color))
    || !['sage', 'plum', 'ocean', 'coral', 'courier_red'].includes(String(appearance.outfit))) return null;
  return appearance as AvatarAppearance;
}

const outfitColors: Record<AvatarOutfit, string> = {
  sage: '#668663', plum: '#946085', ocean: '#52758a', coral: '#c66f5e', courier_red: '#e43e64',
};
const hairColors: Record<AvatarHairColor, string> = { brown: '#5b4439', black: '#302d35', blonde: '#d2a85e' };
const silhouetteOptions: PixelSelectOption[] = [
  { value: 'neutral', label: 'Neutra' },
  { value: 'masculine', label: 'Masculina' },
  { value: 'feminine', label: 'Femenina' },
];
const hairStyleLabels: Record<AvatarHairStyle, string> = { short: 'Corto', medium: 'Medio', long: 'Largo', curly: 'Rizado' };
const hairColorOptions: PixelSelectOption[] = [
  { value: 'brown', label: 'Castaño' },
  { value: 'black', label: 'Negro' },
  { value: 'blonde', label: 'Rubio' },
];
const outfitLabels: Record<AvatarOutfit, string> = { sage: 'Verde', plum: 'Ciruela', ocean: 'Azul', coral: 'Coral', courier_red: 'Repartidor Peya' };

function Hair({ style, color }: { style: AvatarHairStyle; color: string }) {
  return (
    <group>
      <Block position={[0, 0.72, 0]} size={[0.32, 0.09, 0.29]} color={color} />
      {style === 'short' && <Block position={[0, 0.65, -0.09]} size={[0.27, 0.13, 0.12]} color={color} />}
      {style === 'medium' && <>
        <Block position={[-0.13, 0.59, -0.01]} size={[0.09, 0.2, 0.2]} color={color} />
        <Block position={[0.13, 0.59, -0.01]} size={[0.09, 0.2, 0.2]} color={color} />
      </>}
      {style === 'long' && <>
        <Block position={[-0.13, 0.53, -0.01]} size={[0.09, 0.32, 0.2]} color={color} />
        <Block position={[0.13, 0.53, -0.01]} size={[0.09, 0.32, 0.2]} color={color} />
        <Block position={[0, 0.42, -0.08]} size={[0.27, 0.11, 0.1]} color={color} />
      </>}
      {style === 'curly' && <>
        {[-0.1, 0, 0.1].map((x) => <Block key={x} position={[x, 0.79, 0]} size={[0.1, 0.1, 0.1]} color={color} />)}
        <Block position={[-0.14, 0.7, -0.02]} size={[0.1, 0.12, 0.15]} color={color} />
        <Block position={[0.14, 0.7, -0.02]} size={[0.1, 0.12, 0.15]} color={color} />
      </>}
    </group>
  );
}

function Avatar({ destination, appearance, reducedMotion, interaction, small }: {
  destination: Destination; appearance: AvatarAppearance; reducedMotion: boolean;
  interaction?: Interaction | null; small?: boolean;
}) {
  const avatar = useRef<Group>(null);
  const legs = useRef<Group>(null);
  const phase = useRef(0);
  const [startingPosition] = useState(destination);

  useLayoutEffect(() => {
    avatar.current?.position.set(startingPosition.x, 0, startingPosition.z);
  }, [startingPosition]);

  useFrame(({ invalidate }, delta) => {
    const body = avatar.current;
    const feet = legs.current;
    if (!body || !feet) return;
    const targetScale = small ? .55 : 1;
    const scale = reducedMotion ? targetScale : body.scale.x + (targetScale - body.scale.x) * Math.min(1, delta * 10);
    body.scale.setScalar(scale);
    if (Math.abs(scale - targetScale) > .005) invalidate();
    const dx = destination.x - body.position.x;
    const dz = destination.z - body.position.z;
    const distance = Math.hypot(dx, dz);
    if (distance > 0.001) body.rotation.y = Math.atan2(dx, dz);
    const step = reducedMotion ? distance : Math.min(distance, Math.min(delta || 1 / 60, 0.05) * 2.6);
    if (distance > step) {
      body.position.x += (dx / distance) * step;
      body.position.z += (dz / distance) * step;
      phase.current += step * 11;
      feet.children[0].rotation.x = Math.sin(phase.current) * 0.48;
      feet.children[1].rotation.x = -feet.children[0].rotation.x;
      invalidate();
    } else {
      body.position.set(destination.x, 0, destination.z);
      feet.children[0].rotation.x = 0;
      feet.children[1].rotation.x = 0;
    }
    if (interaction && !reducedMotion) {
      body.position.y = interaction === 'chipotle' ? Math.abs(Math.sin(Date.now() / 90)) * .045
        : Math.sin(Date.now() / 220) * .018;
      invalidate();
    } else body.position.y = 0;
  });

  return (
    <group ref={avatar}>
      <group ref={legs}>
        {[-0.09, 0.09].map((x) => <group key={x} position={[x, 0.19, 0]}>
          <Block position={[0, -0.07, 0]} size={[0.14, 0.17, 0.14]} color="#47405a" />
          <Block position={[0, -0.15, 0.02]} size={[0.15, 0.1, 0.19]} color="#473642" />
        </group>)}
      </group>
      <Block position={[0, 0.33, 0]} size={appearance.silhouette === 'masculine' ? [0.4, 0.3, 0.25] : appearance.silhouette === 'feminine' ? [0.32, 0.3, 0.24] : [0.35, 0.29, 0.24]} color={outfitColors[appearance.outfit]} />
      {appearance.outfit === 'courier_red' && <>
        <Block position={[0, 0.34, -0.19]} size={[0.44, 0.43, 0.26]} color="#b6234d" />
        <Block position={[0, 0.34, -0.33]} size={[0.29, 0.13, 0.025]} color="#fff0d0" />
        <Block position={[0, 0.49, 0.136]} size={[0.28, 0.045, 0.03]} color="#fff0d0" />
        <Block position={[0, 0.79, 0.035]} size={[0.38, 0.09, 0.35]} color="#e43e64" />
        <Block position={[0, 0.74, 0.24]} size={[0.28, 0.035, 0.15]} color="#b6234d" />
      </>}
      <Block position={[-0.211, interaction ? .42 : .32, 0]} size={[0.082, 0.22, 0.18]} color={outfitColors[appearance.outfit]} />
      <Block position={[0.211, interaction ? .42 : .32, 0]} size={[0.082, 0.22, 0.18]} color={outfitColors[appearance.outfit]} />
      <Block position={[0, 0.57, 0.02]} size={[0.28, 0.28, 0.24]} color="#d9a075" />
      <Hair style={appearance.hair_style} color={hairColors[appearance.hair_color]} />
      <Block position={[-0.065, 0.57, 0.148]} size={[0.035, 0.034, 0.014]} color="#4f3835" />
      <Block position={[0.065, 0.57, 0.148]} size={[0.035, 0.034, 0.014]} color="#4f3835" />
    </group>
  );
}

const movement = [
  { key: 'ArrowUp', symbol: '↑', label: 'Arriba', dx: 0, dz: -0.46 },
  { key: 'ArrowLeft', symbol: '←', label: 'Izquierda', dx: -0.46, dz: 0 },
  { key: 'ArrowDown', symbol: '↓', label: 'Abajo', dx: 0, dz: 0.46 },
  { key: 'ArrowRight', symbol: '→', label: 'Derecha', dx: 0.46, dz: 0 },
] as const;

function insideRoom(x: number, z: number): Destination {
  return { x: Math.max(-1.12, Math.min(2.42, x)), z: Math.max(-0.88, Math.min(2.07, z)) };
}

export default function Room({ completed, goalProgress, goalCount, palette, avatar, client, spaceId, userId, ownerId,
  paired, canEdit, onAvatarChange, openTasks, openGoals, view = 'home' }: {
  completed: number; goalProgress: number; goalCount: number; palette: RoomPalette; avatar: MemberAvatar;
  client: Client; spaceId: string; userId: string; ownerId: string; paired: boolean; canEdit: boolean;
  onAvatarChange: (appearance: AvatarAppearance) => Promise<void>; openTasks: () => void; openGoals: () => void;
  view?: 'home' | 'avatar' | 'decor';
}) {
  const colors = roomPalettes[palette];
  const furniture = useRoomFurniture(client, spaceId);
  const [destination, setDestination] = useState<Destination>(() => userId === ownerId ? initialDestination : partnerStart);
  const [partner, setPartner] = useState<Partner | null>(null);
  const [liveStatus, setLiveStatus] = useState<'connecting' | 'connected' | 'error'>('connecting');
  const [connectionAttempt, setConnectionAttempt] = useState(0);
  const retryCount = useRef(0);
  const [interaction, setInteraction] = useState<Interaction | null>(null);
  const [selfSmall, setSelfSmall] = useState(false);
  const [partnerSmall, setPartnerSmall] = useState(false);
  const interactionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const channelRef = useRef<Channel | null>(null);
  const partnerId = useRef<string | null>(null);
  const latestDestination = useRef(destination);
  const latestAppearance = useRef(avatar.appearance);
  const trackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [savingAppearance, setSavingAppearance] = useState(false);
  const [appearanceMessage, setAppearanceMessage] = useState('');
  const [classicHouse, setClassicHouse] = useState(false);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(preference.matches);
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!paired) return;
    let active = true;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let absenceTimer: ReturnType<typeof setTimeout> | null = null;
    const channel = client.channel(`ourspace:room:${spaceId}`, {
      config: { private: true, presence: { key: userId, enabled: true }, broadcast: { self: false } },
    });
    const clearAbsence = () => {
      if (absenceTimer) clearTimeout(absenceTimer);
      absenceTimer = null;
    };
    const markAbsent = () => {
      if (!partnerId.current || absenceTimer) return;
      absenceTimer = setTimeout(() => {
        if (!active) return;
        partnerId.current = null;
        setPartner(null);
        absenceTimer = null;
      }, 12000);
    };
    const reconnect = () => {
      if (!active || reconnectTimer) return;
      channelRef.current = null;
      setLiveStatus('error');
      markAbsent();
      const delay = Math.min(1000 * 2 ** Math.min(retryCount.current, 4), 15000);
      retryCount.current += 1;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (!active) return;
        setLiveStatus('connecting');
        setConnectionAttempt((attempt) => attempt + 1);
      }, delay);
    };
    const retryNow = () => {
      if (!active || !reconnectTimer) return;
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
      setLiveStatus('connecting');
      setConnectionAttempt((attempt) => attempt + 1);
    };
    const syncPartner = () => {
      if (!active) return;
      for (const [key, entries] of Object.entries(channel.presenceState())) {
        if (key === userId) continue;
        for (const entry of entries) {
          const data = entry as Record<string, unknown>;
          const position = readDestination(data.destination);
          const appearance = readAppearance(data.appearance);
          if (position && appearance) {
            clearAbsence();
            partnerId.current = key;
            setPartner({ userId: key, destination: position, appearance });
            return;
          }
        }
      }
      markAbsent();
    };
    channel.on('presence', { event: 'sync' }, syncPartner);
    channel.on('broadcast', { event: 'move' }, ({ payload }) => {
      if (!active) return;
      if (payload.user_id !== partnerId.current) return;
      const position = readDestination(payload.destination);
      if (position) setPartner((current) => current ? { ...current, destination: position } : null);
    });
    channel.on('broadcast', { event: 'interaction' }, ({ payload }) => {
      if (!active || payload.user_id !== partnerId.current || !interactions.some((item) => item.kind === payload.kind)) return;
      if (interactionTimer.current) clearTimeout(interactionTimer.current);
      setInteraction(payload.kind as Interaction);
      setSelfSmall(payload.kind === 'chipotle'); setPartnerSmall(false);
      interactionTimer.current = setTimeout(() => { setInteraction(null); setSelfSmall(false); setPartnerSmall(false); }, 3800);
    });
    channel.subscribe((status) => {
      if (!active) return;
      if (status === 'SUBSCRIBED') {
        if (reconnectTimer) clearTimeout(reconnectTimer);
        reconnectTimer = null;
        channelRef.current = channel;
        void channel.track({ user_id: userId, destination: latestDestination.current,
          appearance: latestAppearance.current }).then((result) => {
            if (!active) return;
            if (result === 'ok') {
              retryCount.current = 0;
              setLiveStatus('connected');
            }
            else reconnect();
          }).catch(reconnect);
        syncPartner();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        reconnect();
      }
    });
    const restore = () => {
      if (document.hidden) return;
      if (!channelRef.current) { retryNow(); return; }
      void channel.track({ user_id: userId, destination: latestDestination.current,
        appearance: latestAppearance.current }).then((result) => {
          if (result === 'ok') syncPartner();
          else reconnect();
        }).catch(reconnect);
    };
    document.addEventListener('visibilitychange', restore);
    window.addEventListener('online', retryNow);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', restore);
      window.removeEventListener('online', retryNow);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearAbsence();
      channelRef.current = null;
      if (trackTimer.current) clearTimeout(trackTimer.current);
      if (interactionTimer.current) clearTimeout(interactionTimer.current);
      void client.removeChannel(channel);
    };
  }, [client, paired, spaceId, userId, connectionAttempt]);

  useEffect(() => {
    latestAppearance.current = avatar.appearance;
    if (channelRef.current) void channelRef.current.track({ user_id: userId,
      destination: latestDestination.current, appearance: avatar.appearance }).catch(() => setLiveStatus('error'));
  }, [avatar.appearance, userId]);

  function goTo(position: Destination) {
    latestDestination.current = position;
    setDestination(position);
    const channel = channelRef.current;
    if (!channel) return;
    void channel.send({ type: 'broadcast', event: 'move', payload: { user_id: userId, destination: position } }).catch(() => setLiveStatus('error'));
    if (trackTimer.current) clearTimeout(trackTimer.current);
    trackTimer.current = setTimeout(() => {
      void channel.track({ user_id: userId, destination: latestDestination.current,
        appearance: latestAppearance.current }).catch(() => setLiveStatus('error'));
    }, 350);
  }

  function move(dx: number, dz: number) {
    const { x, z } = latestDestination.current;
    goTo(insideRoom(x + dx, z + dz));
  }

  function interact(kind: Interaction) {
    if (!partner || !channelRef.current) return;
    if (interactionTimer.current) clearTimeout(interactionTimer.current);
    setInteraction(kind); setSelfSmall(false); setPartnerSmall(kind === 'chipotle');
    if (kind !== 'chipotle') goTo(insideRoom(partner.destination.x + (kind === 'hands' ? -.39 : -.24), partner.destination.z));
    void channelRef.current.send({ type: 'broadcast', event: 'interaction', payload: { user_id: userId, kind } }).catch(() => setLiveStatus('error'));
    interactionTimer.current = setTimeout(() => { setInteraction(null); setSelfSmall(false); setPartnerSmall(false); }, 3800);
  }

  async function changeAppearance(field: keyof AvatarAppearance, value: string) {
    if (savingAppearance) return;
    const next = { ...avatar.appearance, [field]: value } as AvatarAppearance;
    setSavingAppearance(true);
    setAppearanceMessage('');
    try {
      await onAvatarChange(next);
      setAppearanceMessage('Estilo guardado.');
    } catch {
      setAppearanceMessage('No se pudo guardar. Inténtalo de nuevo.');
    } finally {
      setSavingAppearance(false);
    }
  }

  const hairstyleOptions = avatar.progress.unlocked_hair_styles.map((style) => ({ value: style, label: hairStyleLabels[style] }));
  const outfitOptions = avatar.progress.unlocked_outfits.map((outfit) => ({ value: outfit, label: outfitLabels[outfit] }));

  return (
    <div className="room" style={{ backgroundColor: colors.background }}>
      <div className={`room-art${classicHouse ? ' room-art-classic' : ' room-art-new'}`} aria-hidden="true">
        <Canvas orthographic camera={{ position: [8, 7, 10], zoom: 47 }} dpr={0.55} gl={{ antialias: false }}
          frameloop="demand" fallback={<div className="room-fallback">La vista 3D requiere WebGL.</div>}>
          <color attach="background" args={[colors.background]} />
          <ambientLight intensity={1.45} />
          <directionalLight position={[4, 7, 3]} intensity={2.1} />
          <mesh position={[0, 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]}
            onClick={({ point, stopPropagation }) => {
              stopPropagation();
              if (view === 'decor' && canEdit && furniture.place(gridPoint(point.x, point.z).x, gridPoint(point.x, point.z).z)) return;
              goTo(insideRoom(point.x, point.z));
            }}>
            <planeGeometry args={[6, 5]} /><meshBasicMaterial visible={false} />
          </mesh>
          <Avatar destination={destination} appearance={avatar.appearance} reducedMotion={reducedMotion} interaction={interaction} small={selfSmall} />
          {paired && partner && <Avatar key={partner.userId} destination={partner.destination}
            appearance={partner.appearance} reducedMotion={reducedMotion} interaction={interaction} small={partnerSmall} />}
          {paired && partner && interaction && <InteractionSpark kind={interaction} first={destination} second={partner.destination} />}
          {!classicHouse ? <PixelHome colors={colors} completed={completed} /> : <>
            <Block position={[0, -0.2, 0]} size={[6, 0.4, 5]} color="#bb845f" />
            <Block position={[0, 1, -2.42]} size={[6, 2, 0.16]} color={colors.wall} />
            <Block position={[-2.92, 1, 0]} size={[0.16, 2, 4.7]} color={colors.side} />
            <Block position={[0.8, 0.02, 0.8]} size={[2.8, 0.04, 2.04]} color={colors.rug} />
            {[0.1, 0.8, 1.5, 2.2].map((z) => <Block key={z} position={[0, 0, z]} size={[5.94, 0.012, 0.025]} color="#9f674a" />)}
            <Block position={[-0.75, 1.44, -2.31]} size={[1.46, 0.86, 0.11]} color="#714e41" />
            <Block position={[-0.75, 1.44, -2.24]} size={[1.18, 0.64, 0.05]} color="#e7b77a" />
            <Block position={[-0.75, 1.44, -2.2]} size={[0.058, 0.68, 0.035]} color="#a46c53" />
            <Block position={[-0.75, 1.44, -2.2]} size={[1.22, 0.058, 0.035]} color="#a46c53" />
            <Block position={[0.61, 0.02, 0.8]} size={[2.1, 0.05, 0.1]} color={colors.trim} />
            <Block position={[0.61, 0.02, 1.1]} size={[1.4, 0.05, 0.07]} color={completed > 0 ? '#9bbd7a' : colors.trim} />
          </>}
          {goalCount > 0 && <GoalGarden percent={goalProgress} />}
          <FurnitureScene items={furniture.layout.items} editing={view === 'decor' && canEdit && furniture.editing}
            selectedId={furniture.selectedId} onSelect={furniture.setSelectedId} openTasks={openTasks} />
        </Canvas>
      </div>
      {paired && <div className="room-presence-status" role="status"><StatusBadge tone={liveStatus === 'error' ? 'urgent' : liveStatus === 'connecting' ? 'progress' : partner ? 'done' : 'neutral'}>{liveStatus === 'error' ? 'Reconectando la casa en vivo…'
          : liveStatus === 'connecting' ? 'Conectando la casa en vivo…'
            : partner ? 'Los dos están en la casa.' : 'Tu pareja no está en la casa ahora.'}</StatusBadge>
        {liveStatus === 'error' && <button type="button" className="text-button" onClick={() => {
          setLiveStatus('connecting'); setConnectionAttempt((attempt) => attempt + 1);
        }}>Reconectar</button>}</div>}
      {view === 'home' && paired && <div className="room-interactions" role="group" aria-label="Interactuar con tu pareja">
        {interactions.map((item) => <button key={item.kind} type="button" className="secondary" disabled={!partner || liveStatus !== 'connected'}
          onClick={() => interact(item.kind)}>{item.label}</button>)}
      </div>}
      {view === 'home' && <div className="room-goals-status"><p>{goalCount > 0
        ? `Jardín de metas: ${goalProgress}% de avance conjunto. Las flores crecen con sus metas.`
        : 'Su jardín de metas aparecerá aquí cuando creen la primera meta.'}</p>
        <button type="button" className="secondary" onClick={openGoals}>Abrir metas</button></div>}
      {view === 'decor' && canEdit && <div className="room-controls"><FurnitureControls state={furniture} /></div>}
      {view === 'home' && <div className="room-controls"><div className="room-control-row">
          <div className="d-pad" role="group" aria-label="Mover avatar" onKeyDown={(event) => {
          const direction = movement.find(({ key }) => key === event.key);
          if (!direction) return;
          event.preventDefault();
          move(direction.dx, direction.dz);
          }}>
            {movement.map(({ key, symbol, label, dx, dz }) => (
              <button className="secondary" key={key} type="button" aria-label={label} onClick={() => move(dx, dz)}>{symbol}</button>
            ))}
          </div>
          <button className="desk-button" onClick={openTasks}>Abrir tareas del escritorio</button>
          <button type="button" className="secondary room-scene-toggle" aria-pressed={classicHouse}
            onClick={() => setClassicHouse((current) => !current)}>
            {classicHouse ? 'Ver la nueva casa' : 'Volver a la casa clásica'}
          </button>
        </div></div>}
      {view === 'avatar' && <div className="room-controls"><section className="avatar-customization" aria-labelledby="avatar-customization-title">
          <h2 id="avatar-customization-title">Personaliza tu avatar</h2>
          <fieldset className="avatar-options" disabled={savingAppearance}>
            <PixelSelect label="Silueta" name="avatar-silhouette" value={avatar.appearance.silhouette}
              options={silhouetteOptions} onValueChange={(value) => void changeAppearance('silhouette', value)} />
            <PixelSelect label="Largo y peinado" name="avatar-hair-style" value={avatar.appearance.hair_style}
              options={hairstyleOptions} onValueChange={(value) => void changeAppearance('hair_style', value)} />
            <PixelSelect label="Color de cabello" name="avatar-hair-color" value={avatar.appearance.hair_color}
              options={hairColorOptions} onValueChange={(value) => void changeAppearance('hair_color', value)} />
            <div className="avatar-tone-picker"><strong>Tono de ropa</strong><div role="group" aria-label="Tono de ropa">
              {outfitOptions.map((option) => <button key={option.value} type="button" className="avatar-tone secondary"
                aria-label={option.label} aria-pressed={avatar.appearance.outfit === option.value}
                onClick={() => void changeAppearance('outfit', option.value)}>
                <span style={{ background: outfitColors[option.value as AvatarOutfit] }} aria-hidden="true" />{option.label}
              </button>)}
            </div></div>
          </fieldset>
          <p className="avatar-progress">{avatar.progress.completed_tasks} tareas completadas · {avatar.progress.active_days} días activos</p>
          {avatar.progress.courier_enabled && <p className="avatar-progress">Skin de repartidor desbloqueada por tu rol de trabajo.</p>}
          <ul className="avatar-unlocks">
            <li aria-label={avatar.progress.active_days >= 7 ? 'Desbloqueado' : 'Bloqueado'}>{avatar.progress.active_days >= 7 ? '✓' : '🔒'} Cabello rizado · 7 días activos</li>
          </ul>
          {appearanceMessage && <p role="status">{appearanceMessage}</p>}
        </section></div>}
    </div>
  );
}
