import { resolveMapTargets } from './map-targets.js'
import { mapLoaders as generatedMapLoaders, type GeneratedMapId } from './generated/map-loaders.js'
import { getLocale } from './locale.js'
import type { Locale, MapGeoJSON } from './types.js'
// Keep aliases on the same loader so no additional map asset is shipped.
export type MapId = GeneratedMapId | 'china'
const mapLoaders: Record<MapId, () => Promise<{ default: MapGeoJSON }>> = {
  ...generatedMapLoaders,
  china: generatedMapLoaders['CN-provinces'],
}
export const availableMaps = Object.keys(mapLoaders) as MapId[]
function copyLocalizedMap(map: MapGeoJSON, locale: Locale): MapGeoJSON {
  const copy = structuredClone(map)
  for (const feature of copy.features) feature.properties.name = feature.properties.names[locale]
  return copy
}
// Each result is independent of the input and cached imported maps.
export function localizeGeoJSON(map: MapGeoJSON): MapGeoJSON {
  return copyLocalizedMap(map, getLocale())
}
export async function loadGeoJSON(id: MapId): Promise<MapGeoJSON> {
  // Capture before awaiting, so switching languages cannot change an in-flight request.
  const locale = getLocale()
  if (!Object.hasOwn(mapLoaders, id)) throw new Error(`Unknown map: ${id}`)
  return copyLocalizedMap((await mapLoaders[id]()).default, locale)
}
/** Map ids include `world`, `china` (alias of `CN-provinces`), six-digit adcodes, ISO country codes and `<ISO>-provinces`. */
export function hasGeoJSON(id: string): id is MapId
export function hasGeoJSON(id: number): boolean
export function hasGeoJSON(id: string | number): boolean {
  return Object.hasOwn(mapLoaders, String(id))
}

/** Map resources and terminal features are distinct, directly loadable navigation targets. */
export type MapTarget = {
  code: string
  names: Record<Locale, string>
} & ({ kind: 'map'; mapId: MapId } | { kind: 'feature'; mapId: MapId; featureCode: string })
export interface LoadedMap {
  data: MapGeoJSON
  targets: MapTarget[]
}
/** Load a map or navigation target, including terminal outlines, with its next targets. */
export async function loadMap(input: MapId | MapTarget): Promise<LoadedMap> {
  const mapId = typeof input === 'string' ? input : input.mapId
  const data = await loadGeoJSON(mapId)
  if (typeof input !== 'string' && input.kind === 'feature') {
    data.features = data.features.filter(({ properties }) => properties.code === input.featureCode)
    if (!data.features.length) throw new Error(`Missing boundary: ${input.featureCode} in ${mapId}`)
    return { data, targets: [] }
  }
  return {
    data,
    targets: resolveMapTargets(mapId === 'china' ? 'CN-provinces' : mapId, data, hasGeoJSON),
  }
}
