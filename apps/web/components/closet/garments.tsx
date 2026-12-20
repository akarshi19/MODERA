import { RoundedBox } from '@react-three/drei';
import { useMemo } from 'react';
import { ExtrudeGeometry, Shape } from 'three';
import { materials } from './materials';
import { Box } from './parts';

// Garments are drawn as extruded outlines (a shirt, a coat, a dress, trousers)
// with a little thickness, so they have a side and catch the light. Their
// colour comes from the item. An item that has a photo shows the photo instead.

function outline(slot: string) {
  const s = new Shape();
  if (slot === 'one_piece') {
    s.moveTo(-0.12, 0);
    s.lineTo(-0.16, -0.28);
    s.lineTo(-0.5, -1);
    s.quadraticCurveTo(0, -1.07, 0.5, -1);
    s.lineTo(0.16, -0.28);
    s.lineTo(0.12, 0);
    s.quadraticCurveTo(0, -0.12, -0.12, 0);
  } else if (slot === 'bottom') {
    s.moveTo(-0.38, 0);
    s.lineTo(0.38, 0);
    s.lineTo(0.37, -1);
    s.lineTo(0.06, -1);
    s.lineTo(0.02, -0.38);
    s.lineTo(-0.02, -0.38);
    s.lineTo(-0.06, -1);
    s.lineTo(-0.37, -1);
  } else {
    // Tops and coats. A coat has longer sleeves and a fuller body.
    const coat = slot === 'outerwear';
    const sleeve = coat ? -0.88 : -0.42;
    const body = coat ? 0.38 : 0.33;
    s.moveTo(-0.1, -0.01);
    s.lineTo(-0.5, -0.16);
    s.lineTo(-0.5, sleeve);
    s.lineTo(-0.38, sleeve - 0.02);
    s.lineTo(-body, -0.3);
    s.lineTo(-body, -1);
    s.lineTo(body, -1);
    s.lineTo(body, -0.3);
    s.lineTo(0.38, sleeve - 0.02);
    s.lineTo(0.5, sleeve);
    s.lineTo(0.5, -0.16);
    s.lineTo(0.1, -0.01);
    s.quadraticCurveTo(0, -0.13, -0.1, -0.01);
  }
  return s;
}

const shapes = new Map<string, ExtrudeGeometry>();
function geometryFor(slot: string) {
  let geometry = shapes.get(slot);
  if (!geometry) {
    geometry = new ExtrudeGeometry(outline(slot), {
      depth: 0.02,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 2,
      curveSegments: 10,
    });
    geometry.translate(0, 0, -0.01);
    shapes.set(slot, geometry);
  }
  return geometry;
}

export function Hanger({ width }: { width: number }) {
  const { brass, walnutLight } = materials();
  // A hanger fits the shoulders, which are much narrower than a garment with
  // its sleeves, and it sits just behind the cloth, as it would inside it.
  const half = Math.min(width * 0.6, 0.26) / 2;
  const drop = 0.04;
  const angle = Math.atan(drop / half);
  const length = Math.hypot(half, drop);
  return (
    <group position={[0, 0, -0.012]}>
      <mesh position={[0, 0.03, 0]} material={brass}>
        <torusGeometry args={[0.022, 0.004, 6, 16, Math.PI * 1.4]} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[(side * half) / 2, -drop / 2, 0]}
          rotation={[0, 0, -side * angle]}
          material={walnutLight}
          castShadow
        >
          <boxGeometry args={[length, 0.012, 0.014]} />
        </mesh>
      ))}
    </group>
  );
}

export function Garment({
  slot,
  color,
  width,
  height,
  active,
}: {
  slot: string;
  color: string;
  width: number;
  height: number;
  active: boolean;
}) {
  const geometry = useMemo(() => geometryFor(slot), [slot]);
  return (
    <mesh
      geometry={geometry}
      position={[0, -0.01, 0]}
      scale={[width, height, 1]}
      castShadow
    >
      <meshStandardMaterial
        color={color}
        roughness={0.85}
        emissive="#d9ad7a"
        emissiveIntensity={active ? 0.35 : 0}
      />
    </mesh>
  );
}

export function Bag({
  color,
  width,
  height,
  active,
}: {
  color: string;
  width: number;
  height: number;
  active: boolean;
}) {
  const { brass } = materials();
  const body = height * 0.76;
  return (
    <group>
      <RoundedBox
        args={[width, body, width * 0.55]}
        radius={0.025}
        smoothness={3}
        position={[0, body / 2, 0]}
        castShadow
      >
        <meshStandardMaterial
          color={color}
          roughness={0.5}
          emissive="#d9ad7a"
          emissiveIntensity={active ? 0.35 : 0}
        />
      </RoundedBox>
      <mesh position={[0, body, 0]} material={brass}>
        <torusGeometry args={[width * 0.27, 0.007, 8, 24, Math.PI]} />
      </mesh>
      <Box
        size={[width * 0.14, 0.03, 0.012]}
        position={[0, body * 0.84, width * 0.28]}
        material={brass}
      />
    </group>
  );
}

// A low shoe seen from the side: sole, rounded upper and a small heel.
export function Shoe({
  color,
  length,
  active,
}: {
  color: string;
  length: number;
  active: boolean;
}) {
  const { black } = materials();
  const width = length * 0.4;
  return (
    <group rotation={[0, -Math.PI / 2, 0]}>
      <Box size={[length, 0.02, width]} position={[0, 0.01, 0]} material={black} />
      <mesh
        position={[length * 0.04, 0.05, 0]}
        scale={[length * 0.44, 0.045, width * 0.48]}
        castShadow
      >
        <sphereGeometry args={[1, 16, 12]} />
        <meshStandardMaterial
          color={color}
          roughness={0.4}
          emissive="#d9ad7a"
          emissiveIntensity={active ? 0.35 : 0}
        />
      </mesh>
      <Box
        size={[length * 0.14, 0.07, width * 0.8]}
        position={[-length * 0.38, 0.055, 0]}
        material={black}
      />
    </group>
  );
}

// Jewellery and accessories lie in the drawers in a small lidded box.
export function GiftBox({ color, active }: { color: string; active: boolean }) {
  const { brass } = materials();
  return (
    <group>
      <RoundedBox args={[0.2, 0.06, 0.14]} radius={0.012} smoothness={2} position={[0, 0.03, 0]} castShadow>
        <meshStandardMaterial
          color={color}
          roughness={0.6}
          emissive="#d9ad7a"
          emissiveIntensity={active ? 0.35 : 0}
        />
      </RoundedBox>
      <Box size={[0.025, 0.064, 0.145]} position={[0, 0.03, 0]} material={brass} />
    </group>
  );
}

const tieGeometry = (() => {
  const s = new Shape();
  s.moveTo(-0.012, 0.1);
  s.lineTo(0.012, 0.1);
  s.lineTo(0.016, 0.07);
  s.lineTo(0.034, -0.095);
  s.lineTo(0, -0.11);
  s.lineTo(-0.034, -0.095);
  s.lineTo(-0.016, 0.07);
  return new ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: false });
})();

// These three lie flat on the felt inside the glass top of the island.
export function Tie({ color, active }: { color: string; active: boolean }) {
  return (
    <mesh geometry={tieGeometry} rotation={[-Math.PI / 2, 0, 0]} castShadow>
      <meshStandardMaterial
        color={color}
        roughness={0.45}
        emissive="#d9ad7a"
        emissiveIntensity={active ? 0.35 : 0}
      />
    </mesh>
  );
}

export function Belt({ color, active }: { color: string; active: boolean }) {
  const { brass } = materials();
  return (
    <group>
      <mesh position={[0, 0.011, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[0.07, 0.011, 8, 36]} />
        <meshStandardMaterial
          color={color}
          roughness={0.5}
          emissive="#d9ad7a"
          emissiveIntensity={active ? 0.35 : 0}
        />
      </mesh>
      <Box size={[0.03, 0.02, 0.028]} position={[0.07, 0.012, 0]} material={brass} />
    </group>
  );
}

export function Watch({
  color,
  active,
  cushion = false,
}: {
  color: string;
  active: boolean;
  cushion?: boolean;
}) {
  const { brass, black, felt } = materials();
  return (
    <group>
      {/* In a drawer a watch rests on a little pillow, as in a watch box. */}
      {cushion && (
        <RoundedBox args={[0.1, 0.034, 0.13]} radius={0.014} smoothness={3} position={[0, 0.017, 0]} material={felt} castShadow />
      )}
      <group position={[0, cushion ? 0.03 : 0, 0]}>
      <mesh position={[0, 0.008, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1.5, 1]} castShadow>
        <torusGeometry args={[0.036, 0.008, 8, 28]} />
        <meshStandardMaterial
          color={color}
          roughness={0.5}
          emissive="#d9ad7a"
          emissiveIntensity={active ? 0.35 : 0}
        />
      </mesh>
      <mesh position={[0, 0.014, 0]} material={brass} castShadow>
        <cylinderGeometry args={[0.033, 0.033, 0.016, 24]} />
      </mesh>
      <mesh position={[0, 0.0235, 0]} material={black}>
        <cylinderGeometry args={[0.027, 0.027, 0.002, 24]} />
      </mesh>
      </group>
    </group>
  );
}
