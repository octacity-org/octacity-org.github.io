import { Component, For, JSX } from 'solid-js';

type SocialLink = {
  label: string;
  href: string;
  icon: JSX.Element;
  // The X mark is a filled glyph; the others are stroked outlines.
  filled?: boolean;
  viewBox?: string;
};

// Traveling light: a soft white band sweeps diagonally across each icon, one icon after
// another from left to right, then rests before the next pass. The first pass starts as
// the logo's intro spin finishes.
const SHINE_START = 2.3; // seconds after load
const SHINE_STAGGER = 0.18; // seconds between neighbouring icons
const SHINE_CYCLE = 5; // seconds per pass, sweep included
const reducedMotion =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const Icon = (props: { link: SocialLink; index: number }) => {
  const id = `social-shine-${props.index}`;
  const paint = `url(#${id})`;
  return (
    <svg
      class="social-icon"
      viewBox={props.link.viewBox ?? '0 0 24 24'}
      fill={props.link.filled ? paint : 'none'}
      stroke={props.link.filled ? 'none' : paint}
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={id}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="0"
          x2="24"
          y2="24"
          gradientTransform="translate(-20 -20)"
        >
          <stop offset="0" stop-color="currentColor" />
          <stop offset="0.3" stop-color="currentColor" />
          <stop offset="0.5" stop-color="#ffffff" />
          <stop offset="0.7" stop-color="currentColor" />
          <stop offset="1" stop-color="currentColor" />
          {!reducedMotion && (
            <animateTransform
              attributeName="gradientTransform"
              type="translate"
              values="-20 -20; 20 20; 20 20"
              keyTimes="0; 0.24; 1"
              calcMode="spline"
              keySplines="0.45 0 0.25 1; 0 0 1 1"
              dur={`${SHINE_CYCLE}s`}
              begin={`${SHINE_START + props.index * SHINE_STAGGER}s`}
              repeatCount="indefinite"
            />
          )}
        </linearGradient>
      </defs>
      {props.link.icon}
    </svg>
  );
};

const links: SocialLink[] = [
  {
    label: 'Octacity on GitHub',
    href: 'https://github.com/octacity-org',
    icon: (
      <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22" />
    ),
  },
  {
    label: 'Octacity on LinkedIn',
    href: 'https://www.linkedin.com/company/octacity-org',
    icon: (
      <>
        <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
        <rect x="2" y="9" width="4" height="12" />
        <circle cx="4" cy="4" r="2" />
      </>
    ),
  },
  {
    label: 'Octacity Leaderboard',
    href: 'https://octacity-org.github.io/octacity-leaderboard/',
    // Podium: three columns in 2-1-3 order, tops evenly 5 units apart. The gaps are wider
    // than the stroke so the outlines never overlap (overlapping semi-transparent strokes
    // show as bright seams).
    icon: (
      <>
        <rect x="2" y="8" width="5.2" height="13.5" rx="1.2" />
        <rect x="9.4" y="3" width="5.2" height="18.5" rx="1.2" />
        <rect x="16.8" y="13" width="5.2" height="8.5" rx="1.2" />
      </>
    ),
  },
  {
    label: 'Octacity on Instagram',
    href: 'https://www.instagram.com/octacityorg',
    icon: (
      <>
        <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
        <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
        <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
      </>
    ),
  },
  {
    label: 'Octacity on X',
    href: 'https://x.com/octacityorg',
    filled: true,
    // Padded viewBox so the filled glyph matches the stroke icons' visual size.
    viewBox: '-3 -3 30 30',
    icon: (
      <path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z" />
    ),
  },
];

export const SocialLinks: Component = () => {
  return (
    <nav class="social-links" aria-label="Octacity on social media">
      <For each={links}>
        {(link, index) => (
          <a
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            class="social-link"
            aria-label={link.label}
            title={link.label}
          >
            <Icon link={link} index={index()} />
          </a>
        )}
      </For>
    </nav>
  );
};
