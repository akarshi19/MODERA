// The measurements and outlines of the entrance, shared by the wall and doors.
// A THREE.Shape is a flat 2D outline; geometry is made from it.
import { Path, Shape } from 'three';
import { ROOM } from '@/lib/closet-layout';

// How far forward the entrance stands, a step in front of the room's own edge.
export const FRONT = ROOM.halfDepth + 0.4;

export const DOORWAY = {
  half: 1.35, // half the width: one door
  height: 2.55,
  corner: 0.02, // the top corners are square, only just softened
};

// One door's outline, `inset` in from its edges. x runs from the hinge (0) to
// the meeting edge; only the hinge-side top corner is round.
export function leafOutline<T extends Path>(path: T, inset: number) {
  const { half, height, corner } = DOORWAY;
  const radius = Math.max(0.01, corner - inset);
  const left = inset;
  const right = half - inset;
  const top = height - inset;
  path.moveTo(left, inset);
  path.lineTo(right, inset);
  path.lineTo(right, top);
  path.lineTo(left + radius, top);
  path.absarc(left + radius, top - radius, radius, Math.PI / 2, Math.PI, false);
  path.lineTo(left, inset);
  return path;
}

// A band that follows a door's outline, like a picture frame.
export function leafFrame(inset: number, width: number) {
  const shape = leafOutline(new Shape(), inset);
  shape.holes.push(leafOutline(new Path(), inset + width));
  return shape;
}

// The doorway's edge from the floor on the left, over the top, to the floor on
// the right, with x = 0 in the middle. `grow` moves the whole edge outwards.
function archEdge(path: Path, grow: number) {
  const half = DOORWAY.half + grow;
  const top = DOORWAY.height + grow;
  const radius = DOORWAY.corner;
  path.lineTo(-half, 0);
  path.lineTo(-half, top - radius);
  path.absarc(-half + radius, top - radius, radius, Math.PI, Math.PI / 2, true);
  path.lineTo(half - radius, top);
  path.absarc(half - radius, top - radius, radius, Math.PI / 2, 0, true);
  path.lineTo(half, 0);
}

// The front wall: a rectangle with the doorway cut up into it from the floor.
export function wallShape(width: number, height: number) {
  const shape = new Shape();
  shape.moveTo(-width / 2, 0);
  archEdge(shape, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(width / 2, height);
  shape.lineTo(-width / 2, height);
  shape.lineTo(-width / 2, 0);
  return shape;
}

// A thin arched ribbon around the doorway, for the trim and the hidden light.
export function archBand(grow: number, width: number) {
  const outer = DOORWAY.half + grow + width;
  const shape = new Shape();
  shape.moveTo(-outer, 0);
  archEdge(shape, grow);
  shape.lineTo(outer, 0);
  // Back again along the outside edge, which is the same arch, grown.
  const top = DOORWAY.height + grow + width;
  const radius = DOORWAY.corner;
  shape.lineTo(outer, top - radius);
  shape.absarc(outer - radius, top - radius, radius, 0, Math.PI / 2, false);
  shape.lineTo(-outer + radius, top);
  shape.absarc(-outer + radius, top - radius, radius, Math.PI / 2, Math.PI, false);
  shape.lineTo(-outer, 0);
  return shape;
}
