import type { ReactNode } from 'react';

// A template is rebuilt on every navigation, so each page fades in.
export default function Template({ children }: { children: ReactNode }) {
  return <div className="fade">{children}</div>;
}
