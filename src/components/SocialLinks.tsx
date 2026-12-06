import { Component, For, JSX } from 'solid-js';

type SocialLink = {
  label: string;
  href: string;
  icon: JSX.Element;
};

const strokeIcon = (children: JSX.Element) => (
  <svg
    class="social-icon"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

const links: SocialLink[] = [
  {
    label: 'Octacity on GitHub',
    href: 'https://github.com/octacity-org',
    icon: strokeIcon(
      <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22" />
    ),
  },
  {
    label: 'Octacity on LinkedIn',
    href: 'https://www.linkedin.com/company/octacity-org',
    icon: strokeIcon(
      <>
        <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
        <rect x="2" y="9" width="4" height="12" />
        <circle cx="4" cy="4" r="2" />
      </>
    ),
  },
  {
    label: 'Octacity on Instagram',
    href: 'https://www.instagram.com/octacityorg',
    icon: strokeIcon(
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
    // The X mark is a filled glyph; the padded viewBox matches the stroke icons' visual size.
    icon: (
      <svg class="social-icon" viewBox="-3 -3 30 30" fill="currentColor" aria-hidden="true">
        <path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z" />
      </svg>
    ),
  },
];

export const SocialLinks: Component = () => {
  return (
    <nav class="social-links" aria-label="Octacity on social media">
      <For each={links}>
        {(link) => (
          <a
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            class="social-link"
            aria-label={link.label}
            title={link.label}
          >
            {link.icon}
          </a>
        )}
      </For>
    </nav>
  );
};
