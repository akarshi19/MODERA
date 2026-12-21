// The artwork behind the Outfits page: folds of silk in the light theme, and
// thin glowing copper curves in the dark one. It is drawn here, so it is sharp
// at any size and takes its colours from the theme (--art-a, --art-b).
export function OutfitsArt() {
  const a = 'rgb(var(--art-a))';
  const b = 'rgb(var(--art-b))';
  const silk = [
    // [path, gradient, opacity]
    ['M430 0C560 120 700 40 800 150S1010 260 1200 160V0Z', 'url(#s1)', 0.9],
    ['M620 0C660 170 820 130 900 260S1100 390 1200 300V80C1110 150 1010 80 930 0Z', 'url(#s2)', 0.85],
    ['M760 0C840 90 930 60 1000 170S1130 250 1200 220V0Z', 'url(#s3)', 0.8],
    ['M980 0C1010 120 1100 120 1200 40V0Z', 'url(#s1)', 0.7],
  ] as const;
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute -inset-x-5 -top-24 z-0 h-[34rem] overflow-hidden md:-inset-x-8 [mask-image:linear-gradient(to_bottom,black_60%,transparent)]"
    >
      {/* A warm wash over the top of the page */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 70% 80% at 85% 0%, rgb(var(--art-b) / 0.38), transparent 70%), radial-gradient(ellipse 50% 60% at 10% 0%, rgb(var(--art-b) / 0.14), transparent 70%)',
        }}
      />
      <svg viewBox="0 0 1200 460" preserveAspectRatio="xMaxYMin slice" className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="s1" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={a} stopOpacity="0.95" />
            <stop offset="0.55" stopColor={b} stopOpacity="0.28" />
            <stop offset="1" stopColor={a} stopOpacity="0.7" />
          </linearGradient>
          <linearGradient id="s2" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={b} stopOpacity="0.5" />
            <stop offset="0.5" stopColor={a} stopOpacity="0.9" />
            <stop offset="1" stopColor={b} stopOpacity="0.3" />
          </linearGradient>
          <linearGradient id="s3" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor={b} stopOpacity="0.45" />
            <stop offset="1" stopColor={a} stopOpacity="0.95" />
          </linearGradient>
          <linearGradient id="streak" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor={b} stopOpacity="0" />
            <stop offset="0.65" stopColor={a} stopOpacity="1" />
            <stop offset="1" stopColor={a} stopOpacity="0" />
          </linearGradient>
          <filter id="fold" x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation="9" />
          </filter>
          <filter id="glow" x="-20%" y="-60%" width="140%" height="220%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
        </defs>

        <g style={{ opacity: 'calc(1 - var(--art-glow))' }}>
          <g filter="url(#fold)">
            {silk.map(([d, fill, opacity], i) => (
              <path key={i} d={d} fill={fill} opacity={opacity} />
            ))}
          </g>
          {/* Soft creases where the cloth folds */}
          <g fill="none" stroke={a} strokeLinecap="round" opacity="0.8" filter="url(#glow)">
            <path d="M520 20C660 120 760 60 860 190S1040 300 1200 220" strokeWidth="3" />
            <path d="M700 10C770 130 880 110 960 230S1110 330 1200 290" strokeWidth="2" />
          </g>
        </g>

        <g style={{ opacity: 'var(--art-glow)' }} fill="none" strokeLinecap="round">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => {
            const d = `M${300 + i * 22} ${400 - i * 12}C${620 + i * 22} ${300 - i * 8} ${900 + i * 10} ${130 - i * 10} 1200 ${-20 + i * 26}`;
            return (
              <g key={i}>
                <path d={d} stroke="url(#streak)" strokeWidth={9 - i} opacity="0.5" filter="url(#glow)" />
                <path d={d} stroke="url(#streak)" strokeWidth={2.4 - i * 0.28} />
              </g>
            );
          })}
          <path d="M640 420C880 370 1080 270 1200 130" stroke="url(#streak)" strokeWidth="1.2" opacity="0.8" />
          <path d="M760 440C980 400 1110 320 1200 210" stroke="url(#streak)" strokeWidth="1" opacity="0.6" />
        </g>
      </svg>
    </div>
  );
}
