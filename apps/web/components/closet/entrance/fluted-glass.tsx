import { useMemo } from 'react';
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { materials } from '../materials';
import { DOORWAY } from './arch';

const PITCH = 0.036; // width of one flute
const BULGE = 0.014; // how far a flute stands out
const STEPS = 6; // slices across one flute

/**
 * A pane of reeded glass, built by hand. It is a row
 * of narrow vertical strips. Each strip's edge is pushed forward along a half
 * circle, so the light falls differently across every flute.
 */
function flutedPane(inset: number) {
  const radius = Math.max(0.01, DOORWAY.corner - inset);
  const left = inset;
  const right = DOORWAY.half - inset;
  const top = DOORWAY.height - inset;
  const centre = { x: left + radius, y: top - radius };
  // The height of the pane at x: the arch near the hinge, flat after it.
  const topAt = (x: number) =>
    x >= centre.x ? top : centre.y + Math.sqrt(Math.max(0, radius ** 2 - (centre.x - x) ** 2));

  const columns = Math.round((right - left) / PITCH) * STEPS;
  const positions: number[] = [];
  const colours: number[] = [];
  const index: number[] = [];
  const groove = new Color('#33200f');
  const crest = new Color('#a67a4b');
  const colour = new Color();

  for (let i = 0; i <= columns; i++) {
    const x = left + ((right - left) * i) / columns;
    const curve = Math.sin(((i % STEPS) / STEPS) * Math.PI); // 0 in a groove
    colour.lerpColors(groove, crest, curve);
    for (const y of [inset, topAt(x)]) {
      positions.push(x, y, curve * BULGE);
      colours.push(colour.r, colour.g, colour.b);
    }
    if (i > 0) {
      const at = i * 2; // this column's bottom point
      index.push(at - 2, at, at - 1, at, at + 1, at - 1);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export function FlutedGlass({ inset }: { inset: number }) {
  const geometry = useMemo(() => flutedPane(inset), [inset]);
  return <mesh geometry={geometry} material={materials().flutedGlass} />;
}
