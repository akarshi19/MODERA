import type { CSSProperties } from 'react';

// Position in a list, used by the CSS to stagger animations. It lives apart
// from motion.tsx so that server-rendered pages can call it too.
export const order = (index: number) =>
  ({ '--i': Math.min(index, 12) }) as CSSProperties;
