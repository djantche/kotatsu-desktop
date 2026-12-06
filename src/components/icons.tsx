// Jeu d'icônes au trait, sans dépendance.
const PATHS = {
  history: 'M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7.5V12l3 2',
  heart: 'M19.5 12.6 12 20l-7.5-7.4A5 5 0 0 1 12 6.1a5 5 0 0 1 7.500 6.5Z',
  compass: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM15.5 8.500l-2 5-5 2 2-5 5-2Z',
  bell: 'M6 9a6 6 0 1 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2.2 2.2 0 0 0 4 0',
  sparkles: 'M12 4l1.8 4.700 4.700 1.8-4.700 1.8L12 17l-1.8-4.700-4.700-1.8 4.700-1.8L12 4ZM19 16l.700 1.800 1.800.700-1.800.700L19 21l-.700-1.800-1.800-.700 1.800-.700L19 16Z',
  bookmark: 'M6 4h12v16l-6-4-6 4V4Z',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z',
  download: 'M12 4v11m0 0 4.500-4.500M12 15l-4.500-4.500M5 20h14',
  chart: 'M5 20V11M12 20V4M19 20v-6',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5ZM9 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4',
  back: 'M15 5l-7 7 7 7',
  forward: 'M9 5l7 7-7 7',
  down: 'M5 9l7 7 7-7',
  up: 'M5 15l7-7 7 7',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M4.500 12.500 10 18 19.500 7',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  filter: 'M4 6h16M7 12h10M10 18h4',
  refresh: 'M20 11a8 8 0 0 0-14-4.500L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4.500L20 15M20 20v-5h-5',
  play: 'M7 5l12 7-12 7V5Z',
  pause: 'M8 5v14M16 5v14',
  trash: 'M4 7h16M10 4h4M6 7l1 13h10l1-13M10 11v5M14 11v5',
  pin: 'M9 4h6l-1 6 3 3H7l3-3-1-6ZM12 13v7',
  external: 'M14 4h6v6M20 4l-9 9M18 14v5H5V6h5',
  link: 'M10 14a4 4 0 0 0 6 .400l2.500-2.500a4 4 0 0 0-5.700-5.700L11.500 7.500M14 10a4 4 0 0 0-6-.400l-2.500 2.500a4 4 0 0 0 5.700 5.700l1.300-1.300',
  swap: 'M4 8h14l-3-3M20 16H6l3 3',
  sync: 'M5 9a7.500 7.500 0 0 1 13-3l2 2.500M20 4v5h-5M19 15a7.500 7.500 0 0 1-13 3l-2-2.500M4 20v-5h5',
  edit: 'M4 20h4L19 9a2.800 2.800 0 0 0-4-4L4 16v4ZM13.500 6.500l4 4',
  eye: 'M2 12s3.500-6.500 10-6.500S22 12 22 12s-3.500 6.500-10 6.500S2 12 2 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  eyeOff: 'M4 4l16 16M9.500 5.800A10 10 0 0 1 12 5.500c6.500 0 10 6.500 10 6.500a17 17 0 0 1-3 3.700M6.200 7.400C3.500 9.300 2 12 2 12s3.500 6.500 10 6.500c1.500 0 2.900-.300 4-.900',
  expand: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  shrink: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  grid: 'M4 4h7v7H4V4ZM13 4h7v7h-7V4ZM4 13h7v7H4v-7ZM13 13h7v7h-7v-7Z',
  star: 'M12 4l2.500 5 5.500.800-4 3.900.900 5.500L12 16.600 7.100 19.200 8 13.700 4 9.800l5.500-.800L12 4Z',
  lock: 'M6 11h12v9H6v-9ZM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  image: 'M4 5h16v14H4V5ZM4 16l5-5 5 5 2-2 4 4M15.500 9.500h.01',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3.500 2',
  sort: 'M7 4v16m0 0-3-3m3 3 3-3M17 20V4m0 0-3 3m3-3 3 3',
  rotate: 'M20 12a8 8 0 1 1-2.300-5.600M20 4v5h-5',
  book: 'M3 5.500C5 4.500 8.500 4.300 12 6c3.500-1.700 7-1.500 9-.500V19c-2-1-5.500-1.200-9 .500C8.500 17.800 5 18 3 19V5.500ZM12 6v13.500',
  spread: 'M4 5h7v14H4V5ZM13 5h7v14h-7V5Z',
  fitWidth: 'M4 6v12M20 6v12M8 12h8M8 12l2.500-2.500M8 12l2.500 2.500M16 12l-2.500-2.500M16 12l-2.500 2.500',
  fitHeight: 'M6 4h12M6 20h12M12 8v8M12 8 9.500 10.500M12 8l2.500 2.500M12 16l-2.500-2.500M12 16l2.500-2.500',
  page: 'M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z',
  actualSize: 'M4 4h16v16H4V4ZM9 9h6v6H9V9Z',
  keyboard: 'M4 6h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1ZM7 10h.01M11 10h.01M15 10h.01M17 10h.01M8 14h8',
  palette: 'M12 21a9 9 0 1 1 9-9c0 2.200-1.800 3-3.500 3H15a2 2 0 0 0-1.400 3.400A1.500 1.500 0 0 1 12 21ZM7.500 11h.01M10 7.500h.01M14.500 7.500h.01',
  tap: 'M9 11V5a1.500 1.500 0 0 1 3 0v5M12 10V8.500a1.500 1.500 0 0 1 3 0V11M15 10.500a1.500 1.500 0 0 1 3 0V14a7 7 0 0 1-7 7h-.500a6 6 0 0 1-4.800-2.400L3.500 15.500a1.500 1.500 0 0 1 2.300-1.900L9 16.500',
  monitor: 'M3 5h18v12H3V5ZM8 21h8M12 17v4',
  loupe: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4M8 11h6M11 8v6',
  strip: 'M7 3h10v18H7V3ZM7 9h10M7 15h10',
  arrowDown: 'M12 4v16m0 0-5-5m5 5 5-5',
  arrowRight: 'M5 12h14m0 0-6-6m6 6-6 6',
  arrowLeft: 'M19 12H5m0 0 6-6m-6 6 6 6',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2.500v2M12 19.500v2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M2.500 12h2M19.500 12h2M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400',
  contrast: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 3v18M12 8h4.500M12 12h6M12 16h4.500',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5M12 8h.01',
  undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  crop: 'M6 2v14a2 2 0 0 0 2 2h14M18 22V8a2 2 0 0 0-2-2H2',
  skipBack: 'M18 19 8 12l10-7v14ZM5 19V5',
  skipForward: 'M6 5l10 7-10 7V5ZM19 5v14',
  warning: 'M12 3.500 2.500 20h19L12 3.500ZM12 10v4M12 17h.01',
  layers: 'M12 3 3 8l9 5 9-5-9-5ZM3 13l9 5 9-5',
  hash: 'M5 9h15M4 15h15M10 4 8 20M16 4l-2 16',
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name, size = 18, filled = false, className = '' }: {
  name: IconName
  size?: number
  filled?: boolean
  className?: string
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={name === 'more' ? 2.6 : 1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={`shrink-0 ${className}`}
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
