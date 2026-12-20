// Shared materials for the closet. The wood, rug and marble textures are drawn
// on a canvas when the scene first loads, so there are no image files to
// download and nothing to license. Everything here runs in the browser only.
import { DOORWAY } from './entrance/arch';
import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  DoubleSide,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';

function random(seed: number) {
  let value = seed;
  return () => (value = (value * 16807) % 2147483647) / 2147483647;
}

function paint(size: number, draw: (c: CanvasRenderingContext2D, s: number) => void) {
  const element = document.createElement('canvas');
  element.width = element.height = size;
  draw(element.getContext('2d')!, size);
  const texture = new CanvasTexture(element);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

// Long wavy lines on a flat colour look like the grain of wood.
function wood(base: string, grain: string, seed: number) {
  return paint(512, (c, s) => {
    const next = random(seed);
    c.fillStyle = base;
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 240; i++) {
      const x = next() * s;
      c.strokeStyle = grain;
      c.globalAlpha = 0.04 + next() * 0.2;
      c.lineWidth = 0.5 + next() * 2.6;
      c.beginPath();
      c.moveTo(x, 0);
      for (let y = 0; y <= s; y += 64) {
        c.lineTo(x + Math.sin(y * 0.02 + i) * 5 * next(), y);
      }
      c.stroke();
    }
    c.globalAlpha = 1;
  });
}

function marble(seed: number) {
  return paint(512, (c, s) => {
    const next = random(seed);
    c.fillStyle = '#eee6da';
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 16; i++) {
      c.strokeStyle = '#8f8479';
      c.globalAlpha = 0.1 + next() * 0.25;
      c.lineWidth = 0.6 + next() * 1.8;
      c.beginPath();
      c.moveTo(next() * s, next() * s);
      c.bezierCurveTo(next() * s, next() * s, next() * s, next() * s, next() * s, next() * s);
      c.stroke();
    }
    c.globalAlpha = 1;
  });
}

function rug(seed: number) {
  return paint(512, (c, s) => {
    const next = random(seed);
    c.fillStyle = '#cbbfae';
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 1400; i++) {
      c.fillStyle = next() > 0.5 ? '#e2d8c9' : '#b3a590';
      c.globalAlpha = 0.18;
      c.fillRect(next() * s, next() * s, 2 + next() * 9, 1 + next() * 3);
    }
    c.globalAlpha = 0.35;
    c.strokeStyle = '#9a8c78';
    for (const r of [0.46, 0.4, 0.2]) {
      c.lineWidth = 3;
      c.beginPath();
      c.arc(s / 2, s / 2, r * s, 0, Math.PI * 2);
      c.stroke();
    }
    c.globalAlpha = 1;
  });
}

// Dark marble: faint pale veins on near black.
function darkMarble(seed: number) {
  const texture = paint(1024, (c, s) => {
    const next = random(seed);
    c.fillStyle = '#2b2019';
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 26; i++) {
      c.strokeStyle = '#b79a7c';
      c.globalAlpha = 0.07 + next() * 0.2;
      c.lineWidth = 0.6 + next() * 2;
      c.beginPath();
      let x = next() * s;
      let y = next() * s;
      c.moveTo(x, y);
      for (let step = 0; step < 6; step++) {
        x += (next() - 0.3) * 150;
        y += (next() - 0.5) * 90;
        c.lineTo(x, y);
      }
      c.stroke();
    }
    c.globalAlpha = 1;
  });
  texture.repeat.set(3, 1.4);
  return texture;
}

// The soft halo of the hidden light: the arch's outline, blurred. Its picture
// covers the same width and height as the plane it is drawn on in facade.tsx.
function archHalo() {
  return paint(1024, (c, s) => {
    const { half, height, corner } = DOORWAY;
    const wide = half * 2 + 1.1;
    const tall = height + 0.55;
    const x = (metres: number) => ((metres + wide / 2) / wide) * s;
    const y = (metres: number) => s - (metres / tall) * s;
    const edge = half + 0.1;
    const top = height + 0.1;
    const radius = corner;
    c.strokeStyle = '#ffb867';
    c.lineWidth = 10;
    c.shadowColor = '#ffb867';
    for (const blur of [90, 45, 18]) {
      c.shadowBlur = blur;
      c.beginPath();
      c.moveTo(x(-edge), y(0));
      c.lineTo(x(-edge), y(top - radius));
      c.quadraticCurveTo(x(-edge), y(top), x(-edge + radius), y(top));
      c.lineTo(x(edge - radius), y(top));
      c.quadraticCurveTo(x(edge), y(top), x(edge), y(top - radius));
      c.lineTo(x(edge), y(0));
      c.stroke();
    }
  });
}

// A warm halo that fades to nothing, for behind the wall lamps.
function halo() {
  return paint(256, (c, s) => {
    const glow = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    glow.addColorStop(0, 'rgba(255, 190, 110, 0.9)');
    glow.addColorStop(0.3, 'rgba(255, 170, 90, 0.35)');
    glow.addColorStop(1, 'rgba(255, 170, 90, 0)');
    c.fillStyle = glow;
    c.fillRect(0, 0, s, s);
  });
}

function build() {
  const floor = wood('#5d4c41', '#261c16', 3);
  floor.rotation = Math.PI / 2;
  floor.center.set(0.5, 0.5);
  floor.repeat.set(1.4, 2.4);

  return {
    // The cabinets keep the walnut colours, as a smooth painted finish with no
    // wood grain.
    walnut: new MeshStandardMaterial({
      color: '#5a3b28',
      roughness: 0.5,
      metalness: 0.05,
    }),
    walnutLight: new MeshStandardMaterial({
      color: '#8e6544',
      roughness: 0.45,
      metalness: 0.05,
    }),
    // The entrance: dark wood, bronze glass, and its wall and floor.
    espresso: new MeshStandardMaterial({
      map: wood('#4a3022', '#1c0f08', 4),
      roughness: 0.42,
      metalness: 0.1,
    }),
    // Its colours come from the glass's own points: dark grooves, light crests.
    flutedGlass: new MeshStandardMaterial({
      vertexColors: true,
      emissive: new Color('#2a1808'),
      transparent: true,
      opacity: 0.86,
      roughness: 0.22,
      metalness: 0.45,
      depthWrite: false,
      side: DoubleSide,
    }),
    // Brass that can be made to glow when the pointer is on the doors.
    handle: new MeshStandardMaterial({
      color: '#d3ac72',
      metalness: 1,
      roughness: 0.25,
      emissive: new Color('#ffb25c'),
      emissiveIntensity: 0,
    }),
    entranceWall: new MeshStandardMaterial({ color: '#3a2c22', roughness: 0.9 }),
    // The paler band round the arch, the ribbed columns and the end panels.
    surround: new MeshStandardMaterial({ color: '#a08566', roughness: 0.8 }),
    pilaster: new MeshStandardMaterial({ color: '#7a624b', roughness: 0.6, metalness: 0.1 }),
    panel: new MeshStandardMaterial({ color: '#2a1f18', roughness: 0.85 }),
    archGlow: new MeshBasicMaterial({
      map: archHalo(),
      transparent: true,
      opacity: 0.55,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
    lampGlow: new MeshBasicMaterial({
      map: halo(),
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
    porcelain: new MeshStandardMaterial({ color: '#e6d9c6', roughness: 0.22, side: DoubleSide }),
    twig: new MeshStandardMaterial({ color: '#4a3524', roughness: 0.9 }),
    blossom: new MeshStandardMaterial({
      color: '#f4e6cf',
      emissive: new Color('#6b5334'),
      roughness: 0.8,
    }),
    entranceFloor: new MeshStandardMaterial({ map: darkMarble(11), roughness: 0.2, metalness: 0.25 }),
    floor: new MeshStandardMaterial({ map: floor, roughness: 0.35, metalness: 0.15 }),
    rug: new MeshStandardMaterial({ map: rug(5), roughness: 1 }),
    marble: new MeshStandardMaterial({ map: marble(7), roughness: 0.25 }),
    wall: new MeshStandardMaterial({ color: '#85705d', roughness: 0.95 }),
    ceiling: new MeshStandardMaterial({ color: '#54443a', roughness: 0.95 }),
    brass: new MeshStandardMaterial({ color: '#c9a066', metalness: 1, roughness: 0.28 }),
    // Light fittings: dark body, glowing warm colour.
    led: new MeshStandardMaterial({
      color: '#3b2512',
      emissive: new Color('#ffb25c'),
      emissiveIntensity: 2.6,
      roughness: 1,
    }),
    softLed: new MeshStandardMaterial({
      color: '#3b2512',
      emissive: new Color('#ffcf94'),
      emissiveIntensity: 1.1,
      roughness: 1,
    }),
    glass: new MeshStandardMaterial({
      color: '#1d1713',
      transparent: true,
      opacity: 0.24,
      roughness: 0.08,
      metalness: 0.3,
      depthWrite: false,
      side: DoubleSide,
    }),
    // Clear glass for the display case; the doors use the darker tint above.
    caseGlass: new MeshStandardMaterial({
      color: '#d6e0e4',
      transparent: true,
      opacity: 0.1,
      roughness: 0.05,
      metalness: 0.2,
      depthWrite: false,
      side: DoubleSide,
    }),
    // Soft lining for the trays and the display case.
    felt: new MeshStandardMaterial({ color: '#bfa585', roughness: 1 }),
    // The black lining of the jewellery trays, and its white dividers.
    jewelFelt: new MeshStandardMaterial({ color: '#111111', roughness: 1 }),
    jewelFeltLight: new MeshStandardMaterial({ color: '#f4f4f0', roughness: 0.8 }),
    // The dark opening a drawer leaves behind when it slides out.
    cavity: new MeshStandardMaterial({ color: '#0d0805', roughness: 1 }),
    mirror: new MeshStandardMaterial({ color: '#d5dade', metalness: 1, roughness: 0.04 }),
    fabric: new MeshStandardMaterial({ color: '#b7a591', roughness: 1 }),
    black: new MeshStandardMaterial({ color: '#17120f', roughness: 0.5, metalness: 0.4 }),
  };
}

let cached: ReturnType<typeof build> | undefined;
export const materials = () => (cached ??= build());
