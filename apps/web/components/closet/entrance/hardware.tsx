import { materials } from '../materials';
import { DOORWAY } from './arch';

const LENGTH = 0.8;

// A long brass bar standing off the door on two short posts.
export function Handle() {
  const m = materials();
  return (
    <group position={[DOORWAY.half - 0.07, 1.05, 0.085]}>
      <mesh material={m.handle}>
        <capsuleGeometry args={[0.017, LENGTH, 4, 16]} />
      </mesh>
      {[-1, 1].map((end) => (
        <mesh
          key={end}
          material={m.handle}
          position={[0, end * (LENGTH / 2 - 0.05), -0.03]}
          rotation={[Math.PI / 2, 0, 0]}
        >
          <cylinderGeometry args={[0.01, 0.01, 0.06, 12]} />
        </mesh>
      ))}
    </group>
  );
}
