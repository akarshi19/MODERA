import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { ExtrudeGeometry, type Group, type Material, type Shape } from 'three';
import { materials } from '../materials';
import { DOORWAY, leafFrame } from './arch';
import { FlutedGlass } from './fluted-glass';
import { Handle } from './hardware';

const OPEN_ANGLE = 1.75; // about 100 degrees
const SECONDS = 1.8; // how long the swing takes
const DEPTH = 0.05; // thickness of the outer frame

// Slow to start and slow to stop.
const ease = (t: number) => (1 - Math.cos(Math.PI * t)) / 2;

// Extruding pushes a flat shape into depth; the bevel rounds its edges, so
// they catch the light instead of looking like cut paper.
const extrude = (shape: Shape, depth: number) =>
  new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 24,
  });

// The layers of one door, from the outside in. Each sits at its own depth,
// which is what makes the steps between them.
function useLeafGeometry() {
  return useMemo(() => {
    const m = materials();
    const layers: [ExtrudeGeometry, Material, number][] = [
      [extrude(leafFrame(0.003, 0.115), DEPTH), m.espresso, -DEPTH / 2],
      [extrude(leafFrame(0.118, 0.012), 0.044), m.brass, -0.022],
      [extrude(leafFrame(0.13, 0.05), 0.026), m.espresso, -0.013],
      [extrude(leafFrame(0.18, 0.012), 0.03), m.brass, -0.015],
    ];
    return layers;
  }, []);
}

/**
 * The two doors. Each is inside a group standing on its outer edge, so turning
 * that group swings the door on a hinge. The right one is the left one
 * mirrored, which lets both turn by the same angle.
 */
export function Doors({ open, hovered }: { open: boolean; hovered: boolean }) {
  const layers = useLeafGeometry();
  const left = useRef<Group>(null);
  const right = useRef<Group>(null);
  // 0 is shut, 1 is fully open.
  const progress = useRef(open ? 1 : 0);
  const crack = useRef(0);
  // Closing waits for the camera to step back out first.
  const wait = useRef(0);
  const invalidate = useThree((state) => state.invalidate);

  // The handles light up under the pointer.
  useEffect(() => {
    materials().handle.emissiveIntensity = hovered && !open ? 0.5 : 0;
    invalidate();
  }, [hovered, open, invalidate]);

  useEffect(() => {
    wait.current = open ? 0 : 0.9;
    invalidate();
  }, [open, hovered, invalidate]);

  // Runs before each frame. The canvas only draws when asked, so keep asking
  // while the doors are still moving.
  useFrame((_, delta) => {
    const step = Math.min(delta, 0.05);
    const target = open ? 1 : 0;
    // A pointer over shut doors opens them a hair, as an invitation.
    const hint = hovered && !open ? 0.035 : 0;
    let moving = false;
    if (progress.current !== target) {
      moving = true;
      if (wait.current > 0) wait.current -= step;
      else {
        const next = progress.current + (open ? step : -step) / SECONDS;
        progress.current = Math.min(1, Math.max(0, next));
      }
    }
    if (Math.abs(crack.current - hint) > 0.001) {
      moving = true;
      crack.current += (hint - crack.current) * Math.min(1, step * 8);
    }
    // A negative turn brings the meeting edge forwards, out of the room.
    const angle = -(ease(progress.current) * OPEN_ANGLE + crack.current);
    left.current!.rotation.y = angle;
    right.current!.rotation.y = angle;
    if (moving) invalidate();
  });

  const leaf = (
    <>
      {layers.map(([geometry, material, z], i) => (
        <mesh key={i} geometry={geometry} material={material} position={[0, 0, z]} />
      ))}
      <FlutedGlass inset={0.188} />
      <Handle />
    </>
  );

  return (
    <>
      <group position={[-DOORWAY.half, 0, 0]}>
        <group ref={left}>{leaf}</group>
      </group>
      <group position={[DOORWAY.half, 0, 0]} scale={[-1, 1, 1]}>
        <group ref={right}>{leaf}</group>
      </group>
    </>
  );
}
