import { type ThreeEvent, useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import type { Group } from 'three';
import { ROOM } from '@/lib/closet-layout';
import { materials } from '../materials';
import { FRONT } from './arch';
import { Decor } from './decor';
import { Doors } from './doors';
import { MarbleFloor, Wall } from './facade';

/**
 * The front of the room: the wall, the arched doorway and its two doors.
 * Outside, it is what you see first. Once open, it frames the whole room, and
 * hides when you look from the side, so it never blocks the wardrobes.
 */
export function Entrance({
  open,
  framing,
  onOpen,
}: {
  open: boolean;
  framing: boolean; // whether the whole room is being looked at
  onOpen: () => void;
}) {
  const root = useRef<Group>(null);
  const beenInside = useRef(false);
  const [hovered, setHovered] = useState(false);
  const m = materials();

  useFrame(({ camera, size }) => {
    const inside = camera.position.z < FRONT;
    if (!open) beenInside.current = false;
    else if (inside) beenInside.current = true;
    const wide = size.width > size.height;
    const ahead = framing && Math.abs(camera.position.x) < 0.6 && wide;
    // A narrow screen would lose the sides of the room behind the frame, so
    // there it goes once you have walked through, and not before: the doors
    // have to be seen opening.
    const passing = !wide && !beenInside.current;
    root.current!.visible = !open || inside || ahead || passing;
  });

  // A hidden mesh can still be hit by the pointer, so ignore it while hidden.
  // Otherwise it stops the pointer reaching anything behind it.
  const block = (event: ThreeEvent<PointerEvent | MouseEvent>) => {
    if (!root.current!.visible) return false;
    event.stopPropagation();
    return true;
  };
  const hover = (on: boolean) => {
    setHovered(on);
    document.body.style.cursor = on && !open ? 'pointer' : '';
  };

  const depth = FRONT - ROOM.halfDepth;

  return (
    <>
      <group
        ref={root}
        onClick={(event) => {
          if (block(event) && !open && event.delta < 5) {
            hover(false);
            onOpen();
          }
        }}
        onPointerOver={block}
        onContextMenu={(event) => {
          if (block(event)) event.nativeEvent.preventDefault();
        }}
      >
        <group position={[0, 0, FRONT]}>
          <Wall />
          <Decor />
          <group onPointerOver={() => hover(true)} onPointerOut={() => hover(false)}>
            <Doors open={open} hovered={hovered} />
          </group>
        </group>

        {/* The floor and short side walls between the room and the entrance */}
        <mesh position={[0, -0.026, ROOM.halfDepth + depth / 2]} material={m.floor} receiveShadow>
          <boxGeometry args={[ROOM.halfWidth * 2, 0.05, depth]} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh
            key={side}
            position={[side * (ROOM.halfWidth + 0.025), ROOM.height / 2, ROOM.halfDepth + depth / 2]}
            material={m.wall}
          >
            <boxGeometry args={[0.05, ROOM.height, depth]} />
          </mesh>
        ))}
        <MarbleFloor entered={open} />
      </group>
      {/* Lights the doors from the front. It stays put, because adding or
          removing a light makes every material compile again. */}
      <pointLight position={[0, 2.0, FRONT + 2.1]} intensity={6} distance={6} color="#ffc58a" />
    </>
  );
}
