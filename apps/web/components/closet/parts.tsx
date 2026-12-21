import type { ThreeEvent } from '@react-three/fiber';
import type { Material } from 'three';
import { materials } from './materials';

export type Vec = [number, number, number];

// A plain box that both casts and receives shadows.
export function Box({
  size,
  position,
  rotation,
  material,
  color,
  shadow = true,
  onClick,
}: {
  size: Vec;
  position: Vec;
  rotation?: Vec;
  material?: Material;
  color?: string;
  shadow?: boolean;
  onClick?: (event: ThreeEvent<MouseEvent>) => void;
}) {
  return (
    <mesh
      position={position}
      rotation={rotation}
      material={material}
      onClick={onClick}
      castShadow={shadow}
      receiveShadow={shadow}
    >
      <boxGeometry args={size} />
      {!material && <meshStandardMaterial color={color ?? '#8a6a4d'} roughness={0.7} />}
    </mesh>
  );
}

// A glowing strip. It gives no light of its own; the warm lamps nearby do.
export function Led({
  size,
  position,
  soft = false,
}: {
  size: Vec;
  position: Vec;
  soft?: boolean;
}) {
  const { led, softLed } = materials();
  return (
    <mesh position={position} material={soft ? softLed : led}>
      <boxGeometry args={size} />
    </mesh>
  );
}

// A rail is a thin brass tube.
export function Rail({
  position,
  length,
  along,
}: {
  position: Vec;
  length: number;
  along: 'x' | 'z';
}) {
  return (
    <mesh
      position={position}
      rotation={along === 'z' ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2]}
      material={materials().brass}
      castShadow
    >
      <cylinderGeometry args={[0.014, 0.014, length, 12]} />
    </mesh>
  );
}
