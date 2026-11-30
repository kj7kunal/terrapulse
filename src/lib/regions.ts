// Curated "focus areas" for quick navigation. Not official or tectonic boundaries.
// Longitudes above 180 continue eastward across the antimeridian.
export type Bounds = [[number, number], [number, number]]
export interface Region { id: string; group: 'area' | 'ring'; bounds: Bounds }

export const REGIONS: Region[] = [
  { id: 'global', group: 'area', bounds: [[30, -55], [290, 70]] },
  { id: 'japan', group: 'area', bounds: [[122, 24], [150, 46]] },
  { id: 'wpac', group: 'area', bounds: [[95, -25], [180, 50]] },
  { id: 'npac', group: 'area', bounds: [[120, 30], [240, 66]] },
  { id: 'americas', group: 'area', bounds: [[-170, -58], [-30, 72]] },
  { id: 'ring', group: 'area', bounds: [[90, -60], [300, 65]] },
  { id: 'japan-kurils', group: 'ring', bounds: [[128, 30], [160, 51]] },
  { id: 'kamchatka-alaska', group: 'ring', bounds: [[150, 48], [225, 66]] },
  { id: 'cascadia-california', group: 'ring', bounds: [[-130, 31], [-114, 50]] },
  { id: 'mexico-central-america', group: 'ring', bounds: [[-112, 7], [-77, 24]] },
  { id: 'andes', group: 'ring', bounds: [[-82, -56], [-62, 12]] },
  { id: 'indonesia-philippines', group: 'ring', bounds: [[94, -12], [130, 21]] },
  { id: 'tonga-kermadec', group: 'ring', bounds: [[172, -38], [188, -14]] },
  { id: 'new-zealand', group: 'ring', bounds: [[165, -48], [180, -33]] },
]

export const DEFAULT_REGION = 'global'

export function regionById(id: string): Region {
  return REGIONS.find((r) => r.id === id) ?? REGIONS[0]
}
