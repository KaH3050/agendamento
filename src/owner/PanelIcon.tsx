/** Drawn on a 20 × 20 grid, one stroke width, like the lines of an agenda. */
const PATHS = {
  // A day line with its marker: the first thing "Início" shows.
  home: 'M3 6h14M3 10h14M3 14h14M11 3v14',
  agenda: 'M4 5h12v12H4zM4 9h12M7.5 3v3.5M12.5 3v3.5',
  people: 'M10 9.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4 16.5c.6-2.7 3-4.2 6-4.2s5.4 1.5 6 4.2',
  services: 'M4 4h6l6.5 6.5-6 6L4 10zM7.2 7.2h.01',
  team: 'M7.5 9.5a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2zM2.8 16c.4-2.4 2.3-3.8 4.7-3.8s4.3 1.4 4.7 3.8M12.5 9.3a2.4 2.4 0 1 0-.4-4.7M14.5 12.5c1.5.5 2.4 1.7 2.7 3.5',
  hours: 'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM10 6v4.2l2.8 1.8',
} as const

export type PanelIconName = keyof typeof PATHS

/** The word beside it says the same, so screen readers skip the drawing. */
export function PanelIcon({ name }: { name: PanelIconName }) {
  return (
    <svg className="panel-icon" viewBox="0 0 20 20" aria-hidden="true">
      <path
        d={PATHS[name]}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
