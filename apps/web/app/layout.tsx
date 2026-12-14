import type { Metadata } from 'next';
import { Newsreader } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';

const display = Newsreader({ subsets: ['latin'], variable: '--font-display' });

export const metadata: Metadata = {
  title: 'Modéra',
  description: 'Your wardrobe, with a point of view.',
};

// Runs before the page is drawn, so a saved theme does not flash.
const applyTheme = `try{const t=localStorage.getItem('theme');if(t)document.documentElement.dataset.theme=t}catch{}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={display.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: applyTheme }} />
      </head>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
