const P = (d: string) => (
  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d={d} fill="currentColor" /></svg>
)
export const IconPlay = () => P('M5 3.2v9.6L12.8 8z')
export const IconPause = () => P('M4.5 3h2.6v10H4.5zM8.9 3h2.6v10H8.9z')
export const IconBack = () => P('M3.5 3h1.6v10H3.5zM12.8 3.4v9.2L6.2 8z')
export const IconForward = () => P('M10.9 3h1.6v10h-1.6zM3.2 3.4v9.2L9.8 8z')
export const IconRestart = () => P('M2.5 3h1.6v10H2.5zM9 3.4v9.2L4.6 8zM14 3.4v9.2L9.6 8z')
export const IconClose = () => P('M4.1 3 8 6.9 11.9 3 13 4.1 9.1 8l3.9 3.9-1.1 1.1L8 9.1 4.1 13 3 11.9 6.9 8 3 4.1z')
