// Line icons (24px grid, stroke = currentColor), matching the design reference.
import type { ReactNode } from 'react'

function Svg({ children, size = 18 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}

const ICONS = {
  grid: () => (
    <Svg>
      <rect x="3" y="3" width="7" height="9" rx="1" />
      <rect x="14" y="3" width="7" height="5" rx="1" />
      <rect x="14" y="12" width="7" height="9" rx="1" />
      <rect x="3" y="16" width="7" height="5" rx="1" />
    </Svg>
  ),
  spark: () => (
    <Svg>
      <path d="M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z" />
    </Svg>
  ),
  chain: () => (
    <Svg>
      <path d="M4 6h16M4 12h16M4 18h16M12 3v18" />
    </Svg>
  ),
  flask: () => (
    <Svg>
      <path d="M9 3h6M10 3v6l-5 9a2 2 0 002 3h10a2 2 0 002-3l-5-9V3" />
    </Svg>
  ),
  paper: () => (
    <Svg>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M9 13l2 2 4-4" />
    </Svg>
  ),
  search: () => (
    <Svg>
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-5-5" />
    </Svg>
  ),
  pie: () => (
    <Svg>
      <path d="M3 12a9 9 0 109-9v9z" />
    </Svg>
  ),
  bell: () => (
    <Svg>
      <path d="M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 004 0" />
    </Svg>
  ),
  cog: () => (
    <Svg>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" />
    </Svg>
  ),
  compass: () => (
    <Svg>
      <circle cx="12" cy="12" r="9" />
      <path d="M15.5 8.5l-2 5-5 2 2-5z" />
    </Svg>
  ),
  star: () => (
    <Svg>
      <path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.2L12 17.4l-5.6 2.9 1.1-6.2L3 9.7l6.2-.9z" />
    </Svg>
  ),
  bars: () => (
    <Svg>
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </Svg>
  ),
  news: () => (
    <Svg>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 8h10M7 12h10M7 16h6" />
    </Svg>
  ),
  send: () => (
    <Svg>
      <path d="M22 2L11 13M22 2l-7 20-4-9-9-4z" />
    </Svg>
  ),
  lock: () => (
    <Svg size={14}>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 018 0v4" />
    </Svg>
  ),
  plus: () => (
    <Svg size={14}>
      <path d="M12 5v14M5 12h14" />
    </Svg>
  ),
}

export type IconName = keyof typeof ICONS

export function Icon({ name }: { name: IconName }) {
  return ICONS[name]()
}

export function Logo() {
  return (
    <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
      <rect width="34" height="34" rx="10" fill="#2B1F4A" />
      <path d="M17 6l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#9B6BFF" />
      <circle cx="25" cy="9" r="3" fill="#FF3D6E" />
    </svg>
  )
}
