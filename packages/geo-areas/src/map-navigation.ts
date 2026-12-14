import type { MapTarget } from './geojson.js'

export interface MapNavigationNode {
  target: MapTarget
  children: MapNavigationNode[]
}
/** Load the complete searchable navigation tree without importing geometry. */
export async function loadMapNavigation(): Promise<MapNavigationNode[]> {
  const { mapTargets } = await import('./generated/map-targets.js')
  function node(target: MapTarget, ancestors: string[]): MapNavigationNode {
    const children =
      target.kind === 'feature' || ancestors.includes(target.mapId)
        ? []
        : (mapTargets[target.mapId] ?? []).map((child) => node(child, [...ancestors, target.mapId]))
    return { target: structuredClone(target), children }
  }
  return [
    node(
      { kind: 'map', mapId: 'world', code: 'world', names: { 'zh-CN': '世界', en: 'World' } },
      [],
    ),
  ]
}
