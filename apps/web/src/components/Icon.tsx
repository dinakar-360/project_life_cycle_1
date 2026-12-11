// One line-icon family: 1.6px stroke, round caps, currentColor (brand book: Iconography).
const PATHS: Record<string, string> = {
  home: 'M3 3h6v6H3zM11 3h6v6h-6zM3 11h6v6H3zM11 11h6v6h-6z',
  jobs: 'M3 3h4v14H3zM8 3h4v9H8zM13 3h4v11h-4z',
  approvals: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM7 10l2 2 4-4',
  clients: 'M3 7h14v10H3zM7 7V4h6v3',
  stats: 'M4 16V9M10 16V4M16 16v-5',
  team: 'M8 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM2.5 17c.8-3 3-4.5 5.5-4.5s4.7 1.5 5.5 4.5M14 4.5a3 3 0 0 1 0 5M15.5 12.5c1.2.6 2 1.9 2.3 3.5',
  reports: 'M5 3h7l3 3v11H5zM8 10h4M8 13h4',
  server: 'M3.5 4h13v5h-13zM3.5 11h13v5h-13zM6.5 6.5h.01M6.5 13.5h.01M10 6.5h4M10 13.5h4',
  upload: 'M10 13V4M6.5 7.5 10 4l3.5 3.5M4 13v3h12v-3',
  clock: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM10 6.5V10l2.5 1.5',
  search: 'M9 4.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12.5 12.5l3 3',
  bell: 'M5.5 13.5V9a4.5 4.5 0 0 1 9 0v4.5l1.5 1.5H4zM8.5 17h3',
  plus: 'M10 4v12M4 10h12',
  arrowRight: 'M4 10h11M10.5 5.5 15 10l-4.5 4.5',
  arrowLeft: 'M16 10H5M9.5 5.5 5 10l4.5 4.5',
  check: 'M5 10.5l3.5 3.5L15 7',
  trend: 'M3 14l4.5-4.5 3 3L17 6',
  download: 'M10 3.5v9M6 8.5l4 4 4-4M4 16.5h12',
  folder: 'M2.5 5.5h5l1.8 1.8h8.2v8.2h-15z',
  filter: 'M3 5h14M6 10h8M8.5 15h3',
  chevronDown: 'M6 8l4 4 4-4',
  sun: 'M10 6.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM10 2v2M10 16v2M2 10h2M16 10h2M4.3 4.3l1.4 1.4M14.3 14.3l1.4 1.4M4.3 15.7l1.4-1.4M14.3 5.7l1.4-1.4',
  moon: 'M16 12.5A6.5 6.5 0 0 1 7.5 4a6.5 6.5 0 1 0 8.5 8.5z',
  logout: 'M8 4H4v12h4M12 6.5 15.5 10 12 13.5M15.5 10H8',
  file: 'M5 3h7l3 3v11H5z',
  play: 'M7 4.5v11l8.5-5.5z',
  pause: 'M6 4.5h2.5v11H6zM11.5 4.5H14v11h-2.5z',
  loop: 'M4 9a6 6 0 0 1 10.5-3.5L16 7M16 3.5V7h-3.5M16 11a6 6 0 0 1-10.5 3.5L4 13M4 16.5V13h3.5',
  alert: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM10 6.5v4M10 13.5v.01',
  key: 'M7 9a3.5 3.5 0 1 1 6.5 1.8L17 14.5V17h-2.5v-1.5H13V14l-1.3-1.3A3.5 3.5 0 0 1 7 9z',
  more: 'M4.5 10h.01M10 10h.01M15.5 10h.01',
  star: 'M10 2.5l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.6-4.8 2.6.9-5.4-3.9-3.8 5.4-.8z',
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, fill = false, className }: { name: IconName; size?: number; fill?: boolean; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" className={className}
      fill={fill ? 'currentColor' : 'none'} stroke={fill ? 'none' : 'currentColor'}
      strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}

export function Star({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true"><path d={PATHS.star} fill="#ffb020" /></svg>
  );
}
