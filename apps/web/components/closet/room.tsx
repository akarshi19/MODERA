import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import { ROOM } from '@/lib/closet-layout';
import { materials } from './materials';
import { Box, Led } from './parts';

// Hides a wall when the camera is behind it, like a doll's house.
function Wall({
  size,
  position,
  visibleWhen,
}: {
  size: [number, number, number];
  position: [number, number, number];
  visibleWhen: (camera: { x: number; z: number }) => boolean;
}) {
  const ref = useRef<Group>(null);
  useFrame(({ camera }) => {
    ref.current!.visible = visibleWhen(camera.position);
  });
  return (
    <group ref={ref}>
      <Box size={size} position={position} material={materials().wall} shadow={false} />
    </group>
  );
}

// Floor, walls and ceiling, with the lights that are built into the ceiling.
export function Room() {
  const m = materials();
  const { halfWidth: hw, halfDepth: hd, height } = ROOM;
  return (
    <>
      <mesh position={[0, -0.025, 0]} material={m.floor} receiveShadow>
        <boxGeometry args={[hw * 2, 0.05, hd * 2]} />
      </mesh>

      <Wall
        size={[hw * 2, height, 0.05]}
        position={[0, height / 2, -hd - 0.025]}
        visibleWhen={(c) => c.z > -hd}
      />
      <Wall
        size={[0.05, height, hd * 2]}
        position={[-hw - 0.025, height / 2, 0]}
        visibleWhen={(c) => c.x > -hw}
      />
      <Wall
        size={[0.05, height, hd * 2]}
        position={[hw + 0.025, height / 2, 0]}
        visibleWhen={(c) => c.x < hw}
      />

      {/* The ceiling faces down, so from above you see straight into the room. */}
      <mesh position={[0, height, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.ceiling}>
        <planeGeometry args={[hw * 2, hd * 2]} />
      </mesh>

      {/* Light hidden in a cove around the top of the walls */}
      <Led size={[hw * 2 - 0.1, 0.03, 0.05]} position={[0, height - 0.05, -hd + 0.04]} />
      <Led size={[0.05, 0.03, hd * 2 - 0.1]} position={[-hw + 0.04, height - 0.05, 0]} />
      <Led size={[0.05, 0.03, hd * 2 - 0.1]} position={[hw - 0.04, height - 0.05, 0]} />

      {/* The oval ceiling light over the middle of the room */}
      <group position={[0, height - 0.01, 0.35]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.56, 1]}>
        <mesh material={m.led}>
          <ringGeometry args={[0.92, 1, 64]} />
        </mesh>
        <mesh material={m.softLed} position={[0, 0, -0.002]}>
          <circleGeometry args={[0.92, 64]} />
        </mesh>
      </group>

      {/* Small downlights */}
      {[-1.7, 1.7].flatMap((x) =>
        [-0.9, 1.1].map((z) => (
          <mesh
            key={`${x}${z}`}
            position={[x, height - 0.01, z]}
            rotation={[Math.PI / 2, 0, 0]}
            material={m.softLed}
          >
            <circleGeometry args={[0.04, 16]} />
          </mesh>
        )),
      )}
    </>
  );
}
