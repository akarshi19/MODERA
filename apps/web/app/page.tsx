import Link from 'next/link';
import { Icon, Reveal } from '@/components/motion';
import { order } from '@/components/order';
import { Hanger, Logo, ThemeToggle } from '@/components/ui';

const FEATURES = [
  [
    'upload',
    'Photograph it',
    'Add each piece once. Your original photo is kept exactly as you took it.',
  ],
  [
    'wardrobe',
    'Find it again',
    'Search and filter by colour, season or occasion in a moment.',
  ],
  [
    'outfits',
    'Wear more of it',
    'Get outfit ideas that learn from what you like.',
  ],
];
const RAIL = ['#6d1a36', '#d9c6a8', '#1f2a4d', '#9a6b3f', '#4f7a4c'];

export default function Landing() {
  return (
    <div className="mx-auto max-w-6xl px-6">
      <header className="flex items-center justify-between py-5">
        <Logo />
        <nav className="flex items-center gap-4 text-sm">
          <ThemeToggle />
          <Link href="/login" className="hover:text-accent transition-colors">
            Log in
          </Link>
          <Link href="/register" className="btn">
            Get started
          </Link>
        </nav>
      </header>

      <main className="grid min-h-[75vh] items-center gap-10 py-8 md:grid-cols-2">
        <div>
          <h1 className="font-serif text-4xl leading-tight md:text-6xl">
            <span className="rise block">Your wardrobe,</span>
            <span className="rise block" style={order(2)}>
              with a <em className="text-accent">point of view.</em>
            </span>
          </h1>
          <p className="text-muted rise mt-6 max-w-sm" style={order(4)}>
            A personal wardrobe platform to organize, style and make more of
            what you own.
          </p>
          <div className="rise mt-8 flex flex-wrap gap-3" style={order(6)}>
            <Link href="/register" className="btn group">
              Create your wardrobe
              <span className="transition-transform group-hover:translate-x-1">
                →
              </span>
            </Link>
            <Link href="/login" className="btn-outline">
              I have an account
            </Link>
          </div>
        </div>

        {/* A clothes rail; each garment sways, and lifts on hover. */}
        <div
          className="bg-soft rise relative flex aspect-square items-center justify-center overflow-hidden rounded-3xl"
          style={order(3)}
        >
          <div className="bg-accent/60 absolute top-[24%] right-6 left-6 h-1 rounded-full" />
          <div className="absolute top-[18%] flex w-full justify-center px-8">
            {RAIL.map((color, i) => (
              <div
                key={color}
                className="swing -mx-3 w-1/4 transition-transform hover:z-10 hover:scale-110"
                style={order(i)}
              >
                <Hanger className="text-accent w-full" />
                <div
                  className="mx-auto -mt-1 h-32 w-[62%] rounded-t-2xl rounded-b-md shadow-lg md:h-52"
                  style={{ background: color }}
                />
              </div>
            ))}
          </div>
        </div>
      </main>

      <section className="grid gap-4 py-16 md:grid-cols-3">
        {FEATURES.map(([icon, title, text], i) => (
          <Reveal key={title} index={i}>
            <div className="card lift h-full p-6">
              <div className="bg-soft text-accent flex h-11 w-11 items-center justify-center rounded-full">
                <Icon name={icon} className="h-5 w-5" />
              </div>
              <h2 className="mt-4 font-serif text-xl">{title}</h2>
              <p className="text-muted mt-2 text-sm">{text}</p>
            </div>
          </Reveal>
        ))}
      </section>

      <Reveal className="pb-16">
        <div className="bg-button text-button-ink flex flex-col items-center gap-4 rounded-3xl px-6 py-12 text-center">
          <h2 className="font-serif text-3xl">
            Start with one piece you love.
          </h2>
          <Link href="/register" className="btn-outline">
            Add your first item
          </Link>
        </div>
      </Reveal>
    </div>
  );
}
