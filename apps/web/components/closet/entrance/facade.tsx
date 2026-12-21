import { MeshReflectorMaterial } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import { ExtrudeGeometry } from 'three';
import { materials } from '../materials';
import { archBand, DOORWAY, FRONT, wallShape } from './arch';

const FACE = 0.05; // the front face of the wall, from its middle
const GLOW = { width: DOORWAY.half * 2 + 1.1, height: DOORWAY.height + 0.55 };

// A ribbed column: a flat back with a row of half-round rods on it.
function Pilaster({ x }: { x: number }) {
  const m = materials();
  return (
    <group position={[x, 1.55, FACE]}>
      <mesh material={m.pilaster}>
        <boxGeometry args={[0.42, 3.1, 0.03]} />
      </mesh>
      {Array.from({ length: 8 }, (_, i) => (
        <mesh key={i} material={m.pilaster} position={[-0.175 + i * 0.05, 0, 0.016]}>
          <cylinderGeometry args={[0.021, 0.021, 3.1, 12, 1, true, -Math.PI / 2, Math.PI]} />
        </mesh>
      ))}
    </group>
  );
}

// A darker panel with a fine raised line round it, at each end of the wall.
function Panel({ x }: { x: number }) {
  const m = materials();
  const [w, h] = [1.3, 2.7];
  return (
    <group position={[x, 1.58, FACE]}>
      <mesh material={m.panel}>
        <boxGeometry args={[w, h, 0.02]} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh material={m.pilaster} position={[0, (side * (h - 0.16)) / 2, 0.012]}>
            <boxGeometry args={[w - 0.16, 0.018, 0.016]} />
          </mesh>
          <mesh material={m.pilaster} position={[(side * (w - 0.16)) / 2, 0, 0.012]}>
            <boxGeometry args={[0.018, h - 0.16, 0.016]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// The wall with its arched opening, the lit arch and what stands either side.
export function Wall() {
  const m = materials();
  const [wall, surround, trim, light] = useMemo(() => {
    const solid = { bevelEnabled: false, curveSegments: 32 };
    return [
      new ExtrudeGeometry(wallShape(14, 6), { ...solid, depth: 0.1 }),
      new ExtrudeGeometry(archBand(0.1, 0.22), { ...solid, depth: 0.11 }),
      new ExtrudeGeometry(archBand(0, 0.07), { ...solid, depth: 0.16 }),
      new ExtrudeGeometry(archBand(0.075, 0.022), { ...solid, depth: 0.135 }),
    ];
  }, []);
  return (
    <>
      <mesh geometry={wall} material={m.entranceWall} position={[0, 0, -FACE]} />
      <mesh geometry={surround} material={m.surround} position={[0, 0, -FACE]} />
      <mesh geometry={trim} material={m.brass} position={[0, 0, -0.08]} />
      <mesh geometry={light} material={m.led} position={[0, 0, -0.065]} />
      {/* Light spilling from the arch onto the wall, painted rather than lit */}
      <mesh material={m.archGlow} position={[0, GLOW.height / 2, 0.069]}>
        <planeGeometry args={[GLOW.width, GLOW.height]} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <Pilaster x={side * (DOORWAY.half + 0.62)} />
          <Panel x={side * (DOORWAY.half + 1.62)} />
        </group>
      ))}
    </>
  );
}

/**
 * Polished dark marble in front of the doors. A true reflection draws the whole
 * scene a second time, so it is only used on wide screens, and only until you
 * are inside.
 */
export function MarbleFloor({ entered }: { entered: boolean }) {
  const wide = useThree((state) => state.size.width >= 768);
  const invalidate = useThree((state) => state.invalidate);
  const [settled, setSettled] = useState(entered);
  useEffect(() => {
    if (!entered) return setSettled(false);
    const timer = setTimeout(() => setSettled(true), 3000);
    return () => clearTimeout(timer);
  }, [entered]);
  const mirrored = wide && !settled;
  useEffect(() => invalidate(), [mirrored, invalidate]);

  const m = materials();
  const depth = 8 - FRONT;
  return (
    <mesh
      position={[0, -0.004, FRONT + depth / 2]}
      rotation={[-Math.PI / 2, 0, 0]}
      material={mirrored ? undefined : m.entranceFloor}
    >
      <planeGeometry args={[14, depth]} />
      {mirrored && (
        <MeshReflectorMaterial
          map={m.entranceFloor.map}
          color="#ffffff"
          roughness={0.35}
          metalness={0.2}
          resolution={512}
          mirror={0.6}
          mixStrength={1.4}
          mixBlur={1}
          blur={[200, 60]}
        />
      )}
    </mesh>
  );
}
