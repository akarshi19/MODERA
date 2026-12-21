import { materials } from './materials';
import { ROOM } from '@/lib/closet-layout';
import { Box, Led } from './parts';

// The island in the middle: a walnut carcass with a glass top. The top drawer
// sits right under the glass, so its watches are visible while it is closed;
// both drawers pull out (they are in the scene).
export function Island() {
  const m = materials();
  const top = ROOM.islandTop;
  const w = 1.7;
  const d = 0.6;
  return (
    <group position={[0, 0, ROOM.islandZ]}>
      {/* Carcass: sides, back, base and the shelf between the drawers */}
      {[-1, 1].map((side) => (
        <Box key={side} size={[0.05, top, d]} position={[(side * (w - 0.05)) / 2, top / 2, 0]} material={m.walnut} />
      ))}
      <Box size={[w, top, 0.03]} position={[0, top / 2, -d / 2 + 0.015]} material={m.walnut} />
      <Box size={[w, 0.04, d]} position={[0, 0.02, 0]} material={m.walnut} />
      <Box size={[w - 0.1, 0.02, d]} position={[0, 0.495, 0]} material={m.walnut} />
      {/* Glass top with a brass edge */}
      <mesh position={[0, top, 0]} material={m.caseGlass}>
        <boxGeometry args={[w - 0.02, 0.008, d - 0.02]} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <Box size={[w, 0.014, 0.014]} position={[0, top + 0.004, (side * (d - 0.02)) / 2]} material={m.brass} shadow={false} />
          <Box size={[0.014, 0.014, d]} position={[(side * (w - 0.02)) / 2, top + 0.004, 0]} material={m.brass} shadow={false} />
        </group>
      ))}
      <Led soft size={[w - 0.2, 0.006, 0.008]} position={[0, top - 0.02, -d / 2 + 0.04]} />
    </group>
  );
}

export function Rug() {
  return (
    <mesh position={[0, 0.004, 0.25]} rotation={[-Math.PI / 2, 0, 0]} material={materials().rug} receiveShadow>
      <circleGeometry args={[1.6, 64]} />
    </mesh>
  );
}

export function Ottoman() {
  return (
    <group position={[1.7, 0, 0.1]}>
      <mesh position={[0, 0.18, 0]} material={materials().fabric} castShadow receiveShadow>
        <cylinderGeometry args={[0.38, 0.4, 0.36, 40]} />
      </mesh>
      <mesh position={[0, 0.36, 0]} rotation={[Math.PI / 2, 0, 0]} material={materials().fabric} castShadow>
        <torusGeometry args={[0.34, 0.05, 12, 40]} />
      </mesh>
      <mesh position={[0, 0.375, 0]} rotation={[-Math.PI / 2, 0, 0]} material={materials().fabric}>
        <circleGeometry args={[0.34, 40]} />
      </mesh>
    </group>
  );
}
