import { useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  CatmullRomCurve3,
  type InstancedMesh,
  Object3D,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { materials } from '../materials';
import { DOORWAY } from './arch';

// A fluted glass lamp on brass, with a painted halo behind it. The halo stands
// in for a real light, which would cost much more.
function Sconce({ x }: { x: number }) {
  const m = materials();
  return (
    <group position={[x, 1.95, 0.16]}>
      <mesh material={m.lampGlow} position={[0, 0, -0.05]}>
        <planeGeometry args={[0.9, 1.3]} />
      </mesh>
      <mesh material={m.led}>
        <cylinderGeometry args={[0.055, 0.055, 0.42, 24]} />
      </mesh>
      {[-1, 1].map((end) => (
        <mesh key={end} material={m.brass} position={[0, end * 0.225, 0]}>
          <cylinderGeometry args={[0.064, 0.064, 0.03, 24]} />
        </mesh>
      ))}
      {/* The arm and plate that hold it to the wall */}
      <mesh material={m.brass} position={[0, -0.28, -0.03]}>
        <boxGeometry args={[0.09, 0.09, 0.08]} />
      </mesh>
    </group>
  );
}

// The same "random" numbers every time, so the branches do not move about.
function random(seed: number) {
  let value = seed;
  return () => (value = (value * 16807) % 2147483647) / 2147483647;
}

// Curved stems rising out of the vase, and the places their blossoms sit.
function grow(seed: number) {
  const next = random(seed);
  const stems: TubeGeometry[] = [];
  const blooms: { at: Vector3; size: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const lean = (i / 6 - 0.5) * 0.7 + (next() - 0.5) * 0.15;
    const height = 0.45 + next() * 0.45;
    const curve = new CatmullRomCurve3([
      new Vector3(0, 0.55, 0),
      new Vector3(lean * 0.35, 0.55 + height * 0.5, (next() - 0.5) * 0.08),
      new Vector3(lean, 0.55 + height, (next() - 0.5) * 0.18),
    ]);
    stems.push(new TubeGeometry(curve, 16, 0.006, 5));
    for (let j = 0; j < 11; j++) {
      const at = curve.getPoint(0.35 + next() * 0.65);
      at.x += (next() - 0.5) * 0.09;
      at.y += (next() - 0.5) * 0.07;
      at.z += (next() - 0.5) * 0.07;
      blooms.push({ at, size: 0.55 + next() * 0.65 });
    }
  }
  return { stems, blooms };
}

/**
 * A porcelain vase with blossom branches. The vase is its side profile spun
 * round (a lathe). The blossoms are one shape drawn many times in a single
 * step (instancing), which is far cheaper than one mesh each.
 */
function Vase({ x, seed }: { x: number; seed: number }) {
  const m = materials();
  const profile = useMemo(
    () =>
      [
        [0, 0], [0.09, 0], [0.13, 0.08], [0.165, 0.3], [0.16, 0.42],
        [0.11, 0.52], [0.06, 0.56], [0.068, 0.6],
      ].map(([r, y]) => new Vector2(r, y)),
    [],
  );
  const { stems, blooms } = useMemo(() => grow(seed), [seed]);
  const flowers = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const place = new Object3D();
    blooms.forEach(({ at, size }, i) => {
      place.position.copy(at);
      place.scale.setScalar(size);
      place.rotation.set(i, i * 2, i * 3); // turn each a different way
      place.updateMatrix();
      flowers.current!.setMatrixAt(i, place.matrix);
    });
    flowers.current!.instanceMatrix.needsUpdate = true;
  }, [blooms]);

  return (
    <group position={[x, 0, 0.42]}>
      <mesh material={m.porcelain}>
        <latheGeometry args={[profile, 40]} />
      </mesh>
      {stems.map((stem, i) => (
        <mesh key={i} geometry={stem} material={m.twig} />
      ))}
      <instancedMesh ref={flowers} args={[undefined, undefined, blooms.length]} material={m.blossom}>
        <dodecahedronGeometry args={[0.024, 0]} />
      </instancedMesh>
    </group>
  );
}

// Lamps and vases either side of the doors. An upright screen has no room for
// them, and leaving them out spares a phone the drawing.
export function Decor() {
  const wide = useThree((state) => state.size.width >= 768 && state.size.width > state.size.height);
  if (!wide) return null;
  return (
    <>
      {[-1, 1].map((side) => (
        <group key={side}>
          <Sconce x={side * (DOORWAY.half + 0.62)} />
          <Vase x={side * (DOORWAY.half + 0.95)} seed={side + 7} />
        </group>
      ))}
    </>
  );
}
