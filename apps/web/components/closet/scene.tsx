'use client';

import { CameraControls } from '@react-three/drei';
import {
  Canvas,
  type ThreeEvent,
  useFrame,
  useThree,
} from '@react-three/fiber';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  Box3,
  type Group,
  MathUtils,
  type PerspectiveCamera,
  PMREMGenerator,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector3,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { COLORS, imageUrl, photoUrl } from '@/lib/api';
import {
  compartments,
  DRAWERS,
  fitPhoto,
  DRAWER_HEIGHTS,
  ISLAND_DRAWERS,
  type Placement,
  ROOM,
  type ZoneId,
  zoneAtPoint,
} from '@/lib/closet-layout';
import { BackUnit, SideUnits } from './cabinetry';
import { Bag, Belt, Garment, GiftBox, Hanger, Shoe, Tie, Watch } from './garments';
import { Island, Ottoman, Rug } from './furniture';
import { materials } from './materials';
import { Box, type Vec } from './parts';
import { Room } from './room';
import { FRONT } from './entrance/arch';
import { Entrance } from './entrance/entrance';

export type View = 'overview' | ZoneId;

type Pose = [number, number, number, number, number, number];

// Where the camera stands and what it looks at, for each view.
const VIEWS: Record<View, Pose> = {
  overview: [0, 2.3, 4.8, 0, 1.1, -0.3],
  left: [-0.4, 1.7, 0.9, -2.5, 1.3, -0.9],
  sets: [-1.12, 1.5, 0.3, -1.12, 1.25, -1.6],
  long: [1.12, 1.5, 0.3, 1.12, 1.25, -1.6],
  drawers: [0, 2.05, 0.1, 0, 0.45, -1.2],
  display: [0, 2.35, 2.55, 0, 0.5, ROOM.islandZ + 0.4],
  bags: [0, 1.3, 0.3, 0, 1.1, -1.6],
  bottoms: [-0.4, 1.2, 0.9, -2.5, 0.7, -0.9],
  right: [0.4, 1.7, 0.9, 2.5, 1.25, -0.9],
  shoes: [1.2, 1.1, 0.5, 1.95, 0.85, -1.6],
};

// Where the camera starts, outside the room, facing the shut doors.
const DOORS: Pose = [0, 1.55, FRONT + 3.65, 0, 1.28, FRONT];
// Just through the doorway, on the way in on an upright screen.
const THROUGH: Pose = [0, 1.6, 1.2, 0, 1.2, -0.8];
// An upright screen has to stand further back still.
const WIDE_ROOM: Pose = [0, 2.3, 6.7, 0, 1.1, -0.3];

// The camera may roam inside the room and in front of it, never through a wall.
const BOUNDS = new Box3(
  new Vector3(-ROOM.halfWidth + 0.25, 0.25, -ROOM.halfDepth + 0.3),
  new Vector3(ROOM.halfWidth - 0.25, ROOM.height - 0.25, 8),
);

// Moves a group smoothly towards a target, drawing frames only until it arrives.
function Glide({ to, children }: { to: Vec; children: ReactNode }) {
  const ref = useRef<Group>(null);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => invalidate(), [to, invalidate]);
  useFrame((_, delta) => {
    const position = ref.current!.position;
    const step = Math.min(delta, 0.05);
    let moving = false;
    for (const [i, axis] of (['x', 'y', 'z'] as const).entries()) {
      position[axis] = MathUtils.damp(position[axis], to[i], 10, step);
      if (Math.abs(position[axis] - to[i]) > 0.001) moving = true;
    }
    if (moving) invalidate();
  });
  return <group ref={ref}>{children}</group>;
}

// Loads an item's photo. A failed load leaves the 3D shape.
function usePhoto(placement: Placement) {
  const { id, hasImage, version, displayPhotoId } = placement.item;
  const [texture, setTexture] = useState<Texture>();
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    if (!hasImage) return;
    let cancelled = false;
    let loaded: Texture | undefined;
    const url = displayPhotoId
      ? photoUrl(id, displayPhotoId, 'thumbnail')
      : imageUrl(id, 'thumbnail', version);
    new TextureLoader().load(url, (result) => {
      if (cancelled) return result.dispose();
      result.colorSpace = SRGBColorSpace;
      loaded = result;
      setTexture(result);
      invalidate();
    });
    // Free the graphics memory when the item leaves the room.
    return () => {
      cancelled = true;
      loaded?.dispose();
      setTexture(undefined);
    };
  }, [id, hasImage, version, displayPhotoId, invalidate]);
  return texture;
}

// A right-click reports the zone and where on screen, so the page can show its
// category menu. A drag (panning with the right button) is not a click.
type MenuHandler = (zone: ZoneId, x: number, y: number) => void;
const menuHandler =
  (zone: ZoneId | undefined, onMenu: MenuHandler) =>
  (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    event.nativeEvent.preventDefault();
    if (event.delta < 5 && zone) {
      onMenu(zone, event.nativeEvent.clientX, event.nativeEvent.clientY);
    }
  };

function Item({
  placement,
  selected,
  onSelect,
  onMenu,
}: {
  placement: Placement;
  selected: boolean;
  onSelect: (id: string) => void;
  onMenu: MenuHandler;
}) {
  const { item, kind, position, rotationY, size } = placement;
  const [hovered, setHovered] = useState(false);
  const texture = usePhoto(placement);
  const active = hovered || selected;

  const image = texture?.image as HTMLImageElement | undefined;
  const [width, height] = image
    ? fitPhoto(size, image.width / image.height, kind === 'hanger' && !!item.garmentLength)
    : size;

  // Items in the laundry or stored away are dimmed.
  const dimmed = item.availability !== 'available';
  const base = COLORS[item.color ?? ''] ?? item.colorHex ?? '#b9a892';
  const color = dimmed ? '#6f6a66' : base;

  // A hovered item steps out from its neighbours. The group is already turned,
  // so "forward" is simply its own z axis.
  const lift: Vec =
    kind === 'drawer' || kind === 'display'
      ? [0, active ? 0.05 : 0, 0]
      : [0, 0, active ? 0.09 : 0];

  const handlers = {
    onClick: (event: ThreeEvent<MouseEvent>) => {
      event.stopPropagation();
      // A pointer that travelled was rotating the room, not clicking.
      if (event.delta < 5) onSelect(item.id);
    },
    onContextMenu: menuHandler(placement.zone, onMenu),
    onPointerOver: (event: ThreeEvent<PointerEvent>) => {
      event.stopPropagation();
      setHovered(true);
      document.body.style.cursor = 'pointer';
    },
    onPointerOut: () => {
      setHovered(false);
      document.body.style.cursor = '';
    },
  };

  const photo = (y: number) => (
    <mesh
      position={[0, y, 0]}
      rotation={
        kind === 'drawer' || kind === 'display' ? [-Math.PI / 2, 0, 0] : [0, 0, 0]
      }
      scale={active ? 1.07 : 1}
    >
      <planeGeometry args={[width, height]} />
      {/* Basic material ignores the lights, so a photo keeps its true colours. */}
      <meshBasicMaterial
        map={texture ?? null}
        color={dimmed ? '#6f6a66' : '#ffffff'}
        transparent
        // Cut-outs have soft edges; fully clear pixels must not hide what is behind.
        alphaTest={0.02}
        side={2}
      />
    </mesh>
  );

  const shape = () => {
    if (kind === 'hanger') {
      return (
        <Garment
          slot={item.slot}
          color={color}
          width={width}
          height={height}
          active={active}
        />
      );
    }
    if (item.slot === 'bag') {
      return <Bag color={color} width={width} height={height} active={active} />;
    }
    if (item.slot === 'footwear') {
      return <Shoe color={color} length={width} active={active} />;
    }
    if (item.category === 'watch') {
      return <Watch color={color} active={active} cushion={kind === 'drawer'} />;
    }
    if (item.category === 'belt') return <Belt color={color} active={active} />;
    if (item.category === 'tie') return <Tie color={color} active={active} />;
    return <GiftBox color={color} active={active} />;
  };

  return (
    <group position={position} rotation={[0, rotationY, 0]} {...handlers}>
      <Glide to={lift}>
        {kind === 'hanger' && <Hanger width={width} />}
        {/* A soft shadow where a standing photo meets its shelf */}
        {texture && kind === 'standing' && (
          <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[width * 0.44, 0.045, 1]}>
            <circleGeometry args={[1, 32]} />
            <meshBasicMaterial color="#000000" transparent opacity={0.28} depthWrite={false} />
          </mesh>
        )}
        {texture
          ? kind === 'hanger'
            ? photo(-height / 2)
            : photo(
                kind === 'drawer' ? 0.004 : kind === 'display' ? 0.012 : height * 0.48,
              )
          : shape()}
      </Glide>
    </group>
  );
}

// Glides to the chosen view. A tall, narrow screen needs to stand further back.
function Camera({ view, entered }: { view: View; entered: boolean }) {
  const [controls, setControls] = useState<CameraControls | null>(null);
  const narrow = useThree((state) => state.size.width < state.size.height);
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const aspect = useThree((state) => state.size.width / state.size.height);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    // At least 42 degrees from side to side, within a sensible lens.
    const needed = 2 * Math.atan(Math.tan(MathUtils.degToRad(21)) / aspect);
    camera.fov = MathUtils.clamp(MathUtils.radToDeg(needed), 50, 72);
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, aspect, invalidate]);
  const arrived = useRef(false);
  const shownInside = useRef(entered);
  useEffect(() => {
    if (!controls) return;
    controls.setBoundary(BOUNDS);
    controls.boundaryEnclosesCamera = true;
    // Outside the doors there is nothing to look around.
    controls.enabled = entered;
    const look = ([x, y, z, ...target]: Pose) => {
      // The first move is instant; later ones are animated.
      controls.setLookAt(x, y, z, ...(target as Vec), arrived.current);
      arrived.current = true;
    };
    const go = () => {
      // An upright screen stands further off, so the wider doors still fit.
      if (!entered) return look(narrow ? [0, 1.35, FRONT + 4.6, 0, 1.35, FRONT] : DOORS);
      if (view === 'overview') return look(narrow ? WIDE_ROOM : VIEWS.overview);
      const [x, y, z, ...target] = VIEWS[view];
      const back = narrow ? 1.15 : 1;
      look([x * back, y, z * back, ...(target as Vec)]);
    };
    const passing = entered !== shownInside.current;
    shownInside.current = entered;
    if (!passing) {
      controls.smoothTime = 0.45;
      return go();
    }
    // Going through the doorway is slower, and always by the middle of it.
    controls.smoothTime = 0.8;
    const timers = entered
      ? // Let the doors start to swing, walk in, then on to the chosen view.
        // An upright screen goes right through before it stands back.
        [setTimeout(() => look(narrow ? THROUGH : VIEWS.overview), 600), setTimeout(go, 2200)]
      : // Step to the doorway, then back out.
        [setTimeout(() => look(VIEWS.overview), 0), setTimeout(go, 600)];
    return () => timers.forEach(clearTimeout);
  }, [controls, view, narrow, entered]);
  return (
    <CameraControls
      ref={setControls}
      smoothTime={0.45}
      minDistance={0.5}
      maxDistance={9}
      maxPolarAngle={Math.PI / 2 - 0.02}
    />
  );
}

// Soft reflections for the brass, glass and polished wood, made from a small
// built-in room, so nothing has to be downloaded.
function Reflections() {
  const { gl, scene, invalidate } = useThree();
  useEffect(() => {
    const generator = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const texture = generator.fromScene(room, 0.04).texture;
    scene.environment = texture;
    scene.environmentIntensity = 0.4;
    invalidate();
    return () => {
      scene.environment = null;
      texture.dispose();
      room.dispose();
      generator.dispose();
    };
  }, [gl, scene, invalidate]);
  return null;
}

// The drawers: a set in the middle of the back wardrobe, two under the
// long-hang rail, and two in the island. A drawer number is its place here.
const [, c1, c2, c3] = ROOM.columns; // column edges
const DRAWER_SETS = [
  {
    x: (c2 + c3) / 2,
    width: c3 - c2 - 0.04,
    heights: DRAWER_HEIGHTS,
    ids: [0, 1, 2],
  },
  { x: (c1 + c2) / 2, width: c2 - c1 - 0.04, heights: [0.4, 0.14], ids: [3, 4] },
].map((set) => ({
  ...set,
  z: ROOM.backZ,
  depth: ROOM.unitDepth,
  frontHeight: 0.21,
  pulls: [0.5, 0.5, 0.5],
  lined: false,
}));
// The island's drawers are felt-lined with compartments. The lower one comes
// out further, so both can be seen from above.
DRAWER_SETS.push({
  x: 0,
  width: 1.6,
  heights: ISLAND_DRAWERS,
  ids: [5, 6],
  z: ROOM.islandZ,
  depth: 0.7,
  frontHeight: 0.29,
  pulls: [0.45, 0.62, 0.5],
  lined: true,
});

function DrawerBox({
  id,
  x,
  z,
  depth,
  frontHeight,
  width,
  height,
  pull,
  lined,
  open,
  onToggle,
  onMenu,
  zone,
  children,
}: {
  id: number;
  x: number;
  z: number;
  depth: number;
  frontHeight: number;
  width: number;
  height: number;
  pull: number;
  lined: boolean;
  open: boolean;
  onToggle: (id: number) => void;
  onMenu: MenuHandler;
  zone: ZoneId;
  children: ReactNode;
}) {
  const m = materials();
  const toggle = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta < 5) onToggle(id);
  };
  const inner = width - 0.04; // the tray
  const run = depth - 0.1;
  const floor = height - 0.08;
  const tray = compartments(DRAWERS[id]!);
  return (
    <group position={[x, 0, z]} onContextMenu={menuHandler(zone, onMenu)}>
      {/* The opening that shows when the drawer slides out */}
      {!lined && (
        <Box
          size={[width, frontHeight - 0.01, 0.01]}
          position={[0, height, depth / 2 - 0.05]}
          material={m.cavity}
          shadow={false}
        />
      )}
      <Glide to={[0, 0, open ? pull : 0]}>
        <Box size={[inner, 0.02, run]} position={[0, floor, 0]} material={m.walnutLight} />
        <Box
          size={[width, frontHeight, 0.025]}
          position={[0, height, depth / 2 - 0.05]}
          material={m.walnut}
          onClick={toggle}
        />
        <Box
          size={[0.24, 0.018, 0.03]}
          position={[0, height + 0.04, depth / 2 - 0.025]}
          material={m.brass}
          onClick={toggle}
        />
        {/* A felt-lined tray with equal compartments, one item to each */}
        <Box size={[inner - 0.04, 0.008, run - 0.04]} position={[0, floor + 0.014, 0]} material={m.jewelFelt} shadow={false} />
        {[-1, 1].map((side) => (
          <Box key={side} size={[0.02, 0.07, run]} position={[(side * (inner - 0.02)) / 2, floor + 0.045, 0]} material={m.walnut} />
        ))}
        <Box size={[inner, 0.07, 0.02]} position={[0, floor + 0.045, -run / 2 + 0.01]} material={m.walnut} />
        {tray.acrossX.map((px) => (
          <Box key={px} size={[0.008, 0.04, tray.inner.depth]} position={[px, floor + 0.03, 0]} material={m.jewelFeltLight} shadow={false} />
        ))}
        {tray.acrossZ.map((pz) => (
          <Box key={pz} size={[tray.inner.width, 0.04, 0.008]} position={[0, floor + 0.03, pz]} material={m.jewelFeltLight} shadow={false} />
        ))}
        {/* Metal runners on both sides */}
        {[-1, 1].map((side) => (
          <Box key={side} size={[0.008, 0.016, run]} position={[(side * (inner + 0.012)) / 2, floor - 0.012, 0]} material={m.brass} shadow={false} />
        ))}
        {(open || (lined && id === 5)) && children}
      </Glide>
    </group>
  );
}

export default function Scene({
  placements,
  view,
  selectedId,
  openDrawers,
  onSelect,
  onToggleDrawer,
  onDeselect,
  onMenu,
  entered,
  onOpen,
}: {
  placements: Placement[];
  view: View;
  selectedId?: string;
  openDrawers: number[];
  onSelect: (id: string) => void;
  onToggleDrawer: (drawer: number) => void;
  onDeselect: () => void;
  onMenu: MenuHandler;
  entered: boolean;
  onOpen: () => void;
}) {
  const [doors, setDoors] = useState({ left: false, right: false });
  // Going to a side wardrobe slides its glass doors open.
  useEffect(() => {
    if (view === 'left' || view === 'bottoms' || view === 'right') {
      const side = view === 'right' ? 'right' : 'left';
      setDoors((open) => ({ ...open, [side]: true }));
    }
  }, [view]);

  return (
    <Canvas
      shadows
      frameloop="demand"
      dpr={[1, 1.5]}
      camera={{ position: [0, 2.2, 6], fov: 50 }}
      onPointerMissed={onDeselect}
      aria-label="3D view of your closet"
    >
      <color attach="background" args={['#241a14']} />
      <Reflections />
      <hemisphereLight args={['#ffe6c8', '#3a2a20', 0.7]} />
      {/* One light casts shadows; the others only warm the cabinets. */}
      <spotLight
        position={[0.2, 2.8, 0.6]}
        angle={1.25}
        penumbra={1}
        intensity={55}
        color="#ffd9a8"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
      />
      <pointLight position={[0, 1.6, -0.9]} intensity={5} distance={4} color="#ffb877" />
      <pointLight position={[-2.0, 2.2, 0]} intensity={3} distance={4} color="#ffc489" />
      <pointLight position={[2.0, 2.2, 0]} intensity={3} distance={4} color="#ffc489" />

      <Camera view={view} entered={entered} />
      <Entrance open={entered} framing={view === 'overview'} onOpen={onOpen} />
      <group
        onContextMenu={(event) =>
          menuHandler(
            zoneAtPoint(event.point.x, event.point.y, event.point.z),
            onMenu,
          )(event)
        }
      >
      <Room />
      <BackUnit />
      <SideUnits
        doors={doors}
        onToggleDoors={(side) =>
          setDoors((open) => ({ ...open, [side]: !open[side] }))
        }
      />
      <Rug />
      <Island />
      <Ottoman />
      </group>

      {/* Every drawer opens. The first three hold items; the two under the
          long-hang rail are empty for now. */}
      {DRAWER_SETS.map((set) =>
        set.ids.map((id, row) => (
          <DrawerBox
            key={id}
            id={id}
            x={set.x}
            z={set.z}
            depth={set.depth}
            frontHeight={set.frontHeight}
            width={set.width}
            height={set.heights[row]}
            pull={set.pulls[row] ?? 0.5}
            lined={set.lined}
            open={openDrawers.includes(id)}
            onToggle={onToggleDrawer}
            onMenu={onMenu}
            zone={id >= 5 ? 'display' : 'drawers'}
          >
            {placements
              .filter((p) => p.drawer === id)
              .map((p) => (
                <Item
                  key={p.item.id}
                  placement={{
                    ...p,
                    position: [p.position[0], p.position[1] - 0.06, p.position[2]],
                  }}
                  selected={p.item.id === selectedId}
                  onSelect={onSelect}
                  onMenu={onMenu}
                />
              ))}
          </DrawerBox>
        )),
      )}

      {placements
        .filter((p) => p.kind !== 'drawer')
        .map((p) => (
          <Item
            key={p.item.id}
            placement={p}
            selected={p.item.id === selectedId}
            onSelect={onSelect}
            onMenu={onMenu}
          />
        ))}
    </Canvas>
  );
}
