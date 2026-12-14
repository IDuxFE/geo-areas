import type { MapId, MapTarget } from './geojson.js'
import type { MapGeoJSON } from './types.js'

/** Resolve only features already present in the current map. */
export function resolveMapTargets(
  mapId: MapId,
  map: MapGeoJSON,
  hasMap: (id: string) => id is MapId,
): MapTarget[] {
  return map.features.flatMap<MapTarget>(({ properties: { code, level, names } }) => {
    const id =
      mapId === 'world'
        ? hasMap(`${code}-provinces`)
          ? `${code}-provinces`
          : code
        : ['province', 'city', 'district'].includes(level ?? '')
          ? code
          : undefined
    if (!id || id === mapId) return []
    if (hasMap(id)) return [{ kind: 'map' as const, mapId: id, code, names: { ...names } }]
    return mapId === 'world'
      ? []
      : [{ kind: 'feature' as const, mapId, featureCode: code, code, names: { ...names } }]
  })
}
