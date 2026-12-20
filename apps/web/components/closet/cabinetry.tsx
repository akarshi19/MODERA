import { useRef } from 'react';
import type { Group } from 'three';
import { MathUtils } from 'three';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { BAG_SHELVES, ROOM, SHOE_SHELVES } from '@/lib/closet-layout';
import { materials } from './materials';
import { Box, Led, Rail } from './parts';

const { columns, backZ, unitDepth: depth, cabinetTop: top } = ROOM;
const centre = (i: number) => (columns[i] + columns[i + 1]) / 2;
const width = (i: number) => columns[i + 1] - columns[i];

function Shelf({
  x,
  w,
  y,
  led = false,
}: {
  x: number;
  w: number;
  y: number;
  led?: boolean;
}) {
  return (
    <>
      <Box
        size={[w - 0.03, 0.03, depth - 0.02]}
        position={[x, y, backZ]}
        material={materials().walnutLight}
      />
      {led && (
        <Led
          size={[w - 0.08, 0.012, 0.02]}
          position={[x, y - 0.022, backZ + depth / 2 - 0.06]}
        />
      )}
    </>
  );
}

// The wardrobe along the back wall, in five columns:
// shelves · long hang · bags and drawers · full-height hang · shoes.
export function BackUnit() {
  const m = materials();
  const total = columns[5] - columns[0];
  const light = backZ + depth / 2 - 0.06;
  return (
    <>
      <Box
        size={[total, top, 0.03]}
        position={[0, top / 2, backZ - depth / 2 + 0.015]}
        material={m.walnut}
      />
      <Box size={[total, 0.04, depth]} position={[0, top, backZ]} material={m.walnut} />
      <Led size={[total - 0.1, 0.012, 0.02]} position={[0, top - 0.03, light]} />
      {columns.map((x) => (
        <Box key={x} size={[0.03, top, depth]} position={[x, top / 2, backZ]} material={m.walnut} />
      ))}

      {/* Column 0: open shelves */}
      {[0.5, 0.95, 1.4, 1.85].map((y) => (
        <Shelf key={y} x={centre(0)} w={width(0)} y={y} led />
      ))}

      {/* Column 1: long hang (its drawers are in the scene, so they can open) */}
      <Rail position={[centre(1), ROOM.longRailY, backZ]} length={width(1) - 0.04} along="x" />
      <Led size={[width(1) - 0.08, 0.012, 0.02]} position={[centre(1), top - 0.07, light]} />
      <Shelf x={centre(1)} w={width(1)} y={0.72} led />

      {/* Column 2: an arched niche for bags, with the drawers below */}
      <Box
        size={[width(2) - 0.03, 1.1, 0.02]}
        position={[centre(2), 1.35, backZ - depth / 2 + 0.04]}
        material={m.walnutLight}
      />
      <mesh position={[centre(2), 1.8, backZ - depth / 2 + 0.04]} material={m.walnutLight}>
        <circleGeometry args={[(width(2) - 0.03) / 2, 40, 0, Math.PI]} />
      </mesh>
      <mesh position={[centre(2), 1.8, backZ + depth / 2 - 0.03]} material={m.led}>
        <torusGeometry args={[(width(2) - 0.06) / 2, 0.012, 8, 40, Math.PI]} />
      </mesh>
      <Shelf x={centre(2)} w={width(2)} y={0.78} />
      {BAG_SHELVES.map((y) => (
        <Shelf key={y} x={centre(2)} w={width(2)} y={y} led />
      ))}

      {/* Column 3: hanging only, clear to the floor for the longest dresses */}
      <Rail position={[centre(3), ROOM.longRailY, backZ]} length={width(3) - 0.04} along="x" />
      <Led size={[width(3) - 0.08, 0.012, 0.02]} position={[centre(3), top - 0.07, light]} />

      {/* Column 4: shoe shelves */}
      {SHOE_SHELVES.map((y) => (
        <Shelf key={y} x={centre(4)} w={width(4)} y={y} led />
      ))}
    </>
  );
}

// The wardrobe along a side wall: a long rail under a top shelf.
function SideUnit({ side }: { side: -1 | 1 }) {
  const m = materials();
  const x = side * ROOM.sideX;
  const mid = (ROOM.railFrom + ROOM.railTo) / 2;
  const length = ROOM.railTo - ROOM.railFrom + 0.1;
  const run = ROOM.halfDepth * 2 - 0.02;
  return (
    <group>
      <Box
        size={[0.03, top, run]}
        position={[side * (ROOM.halfWidth - 0.015), top / 2, 0]}
        material={m.walnut}
      />
      <Box size={[depth, 0.04, run]} position={[x, top, 0]} material={m.walnut} />
      <Led
        size={[0.02, 0.012, run - 0.1]}
        position={[x - side * (depth / 2 - 0.06), top - 0.03, 0]}
      />
      <Rail position={[x, ROOM.sideRailY, mid]} length={length} along="z" />
      {[ROOM.railFrom - 0.05, ROOM.railTo + 0.05].map((z) => (
        <Box
          key={z}
          size={[0.03, top - ROOM.sideRailY, 0.03]}
          position={[x, (top + ROOM.sideRailY) / 2, z]}
          material={m.brass}
        />
      ))}
      {/* The left wall has a second rail below: a two-floor wardrobe */}
      {side < 0 && (
        <Rail position={[x, ROOM.lowerRailY, mid]} length={length} along="z" />
      )}
    </group>
  );
}

// Tinted glass doors in four panels. The two in the middle slide apart, one
// towards each end, and park in front of the outer two. A brass pull on each
// middle panel opens or closes them at any time; closed, the glass itself can
// be tapped too. Open, the glass lets taps through to the clothes behind it.
function SlidingDoors({
  side,
  open,
  onToggle,
}: {
  side: -1 | 1;
  open: boolean;
  onToggle: () => void;
}) {
  const { glass, black, brass } = materials();
  const panels = 4;
  const length = (ROOM.halfDepth * 2 - 0.04) / panels;
  // The outer panels stay; the middle ones slide a panel's length outwards.
  const slide = [0, -length, length, 0];
  const track = [0, 1, 1, 0];
  const pull = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta < 5) onToggle();
  };
  return (
    <>
      {slide.map((offset, i) => (
        <Slide
          key={i}
          to={open ? offset : 0}
          x={side * (ROOM.sideX - depth / 2 - 0.02 - track[i] * 0.04)}
          z={-ROOM.halfDepth + 0.02 + length * (i + 0.5)}
        >
          <mesh
            material={glass}
            onClick={open ? undefined : pull}
          >
            <boxGeometry args={[0.012, 2.35, length]} />
          </mesh>
          {[-1, 1].map((end) => (
            <mesh key={end} position={[0, 0, (end * length) / 2]} material={black}>
              <boxGeometry args={[0.018, 2.35, 0.012]} />
            </mesh>
          ))}
          {track[i] === 1 && (
            <group
              position={[-side * 0.016, 0, (i === 1 ? 1 : -1) * (length / 2 - 0.1)]}
              onClick={pull}
              onPointerOver={() => {
                document.body.style.cursor = 'pointer';
              }}
              onPointerOut={() => {
                document.body.style.cursor = '';
              }}
            >
              <mesh material={brass}>
                <boxGeometry args={[0.024, 0.9, 0.04]} />
              </mesh>
              {/* A wider invisible target, so the pull is easy to hit edge-on */}
              <mesh visible={false}>
                <boxGeometry args={[0.1, 1.3, 0.18]} />
              </mesh>
            </group>
          )}
        </Slide>
      ))}
    </>
  );
}

function Slide({
  to,
  x,
  z,
  children,
}: {
  to: number;
  x: number;
  z: number;
  children: React.ReactNode;
}) {
  const ref = useRef<Group>(null);
  const invalidate = useThree((state) => state.invalidate);
  useFrame((_, delta) => {
    const group = ref.current!;
    group.position.z = MathUtils.damp(group.position.z, z + to, 5, Math.min(delta, 0.05));
    if (Math.abs(group.position.z - (z + to)) > 0.002) invalidate();
  });
  return (
    <group ref={ref} position={[x, 1.2 + 0.025, z]}>
      {children}
    </group>
  );
}

export function SideUnits({
  doors,
  onToggleDoors,
}: {
  doors: { left: boolean; right: boolean };
  onToggleDoors: (side: 'left' | 'right') => void;
}) {
  return (
    <>
      <SideUnit side={-1} />
      <SideUnit side={1} />
      <SlidingDoors side={-1} open={doors.left} onToggle={() => onToggleDoors('left')} />
      <SlidingDoors side={1} open={doors.right} onToggle={() => onToggleDoors('right')} />
    </>
  );
}
