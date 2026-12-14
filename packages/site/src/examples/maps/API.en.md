---
index: 3
title: API (English)
---

## GeoJSON maps

Import from `/geojson` or the main entry.

```ts
export type MapId = GeneratedMapId | 'china'
```

`GeneratedMapId` is internal. IDs are case-sensitive; their format alone does not guarantee coverage. `china` aliases `CN-provinces` and supports both loader and direct JSON imports. `availableMaps` includes the alias; `manifest.coverage.maps` lists source assets only.

| ID                      | Content                                                                                                                                |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `world`                 | World overview from [Apache ECharts repository test data](https://github.com/apache/echarts/blob/master/test/data/map/json/world.json) |
| Six-digit adcode        | DataV China national/province/city map; some are outlines only                                                                         |
| Country code, e.g. `US` | Natural Earth independent country/territory outline, not its subdivisions                                                              |
| `<code>-provinces`      | Available Natural Earth non-China first-level subdivision boundaries                                                                   |
| `china`                 | Alias of `CN-provinces`; registering under ECharts' `china` map name adds its built-in South China Sea inset                           |
| `CN-provinces`          | ECharts 3.8.5 China province map, a special source for this suffix                                                                     |

`100000` has 34 province features and a South China Sea inset. `CN-provinces` has 34 province features without that inset. Their sources differ. `CN` is an independent country outline, not a province overview. Outline-only maps appear in `coverage.chinaOutlineOnlyMaps`.

```ts
import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson'

export interface MapProperties {
  name: string
  names: LocalizedName
  code: string
  adcode?: string
  countryCode?: string
  level?: AdministrativeLevel
  center?: Coordinate
  centroid?: Coordinate
  [key: string]: unknown
}

export type MapGeoJSON = FeatureCollection<Polygon | MultiPolygon, MapProperties>
```

The top-level type is `FeatureCollection`; features have type `Feature`, the properties above and non-null Polygon/MultiPolygon geometry. Standard optional fields such as `id`/`bbox` remain optional.

| Property             | Meaning                                                                                                                                                          |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`               | Current display label; raw JSON defaults to Chinese, loaders/localization follow `getLocale()`                                                                   |
| `names`              | Both languages, retained during localization                                                                                                                     |
| `code`               | Stable feature code: adcode, alpha-2 or ISO 3166-2 where mapped; some features retain source identifiers rather than ISO codes                                   |
| `adcode`             | Optional China administrative code; not necessarily in the Vant tree                                                                                             |
| `countryCode`        | Optional parent country/region code; not present in every source                                                                                                 |
| `level`              | Optional administrative level; auxiliary inset geometry has no invented level                                                                                    |
| `center`, `centroid` | Optional upstream coordinates; unlike required nullable `ChinaArea` fields, they may be omitted                                                                  |
| Other keys           | Source extensions typed as `unknown`, such as `boundarySource`, `sourceName`, `administrativeType`, `chineseName` or DataV fields; narrow their types before use |

Polygon coordinates are rings of positions (outer ring first, then holes). MultiPolygon adds a polygon-array level. Geometry positions follow GeoJSON `number[]`, rather than the fixed two-item `Coordinate`; longitude precedes latitude.

```ts
export const availableMaps: MapId[]

export function hasGeoJSON(id: string): id is MapId
export function hasGeoJSON(id: number): boolean

export function loadGeoJSON(id: MapId): Promise<MapGeoJSON>

export function localizeGeoJSON(map: MapGeoJSON): MapGeoJSON
```

- `availableMaps`: all registered IDs without loading all geometry. Treat the unfrozen array as read-only.
- `hasGeoJSON(id)`: uses `String(id)` without changing case. The string overload narrows to `MapId`; the numeric overload returns only boolean.
- `loadGeoJSON(id)`: imports a registered map and returns a localized deep copy. Each result is independent; its declared input is a `MapId` string.
- `localizeGeoJSON(map)`: deep-copies a conforming input and sets each feature's `name = names[getLocale()]`. Does not mutate input or validate/fill arbitrary third-party `names`.

Unknown IDs reject with `Error('Unknown map: <id>')`; import failures propagate. Registration does not guarantee that the runtime can load the file.

```ts
import map from '@idux/geo-areas/geojson/370000.json' with { type: 'json' }
// map: MapGeoJSON; Chinese name by default, both languages in names
```

Direct imports do not localize or create a new copy per access. The runtime/bundler must support JSON imports. Missing paths fail resolution/loading; wildcard type declarations do not establish file existence. Use `loadGeoJSON` or `localizeGeoJSON` for independent mutable results.

ECharts matches by name by default; match the current label language, or use `nameProperty: 'code'`:

```ts
import * as echarts from 'echarts'
import { loadGeoJSON } from '@idux/geo-areas/geojson'

echarts.registerMap('china', await loadGeoJSON('china'))
const series = {
  type: 'map',
  map: 'china',
  nameProperty: 'code',
  data: [{ name: '370000', value: 100 }],
}
```

| Need                         | API                                              | Result                                                    |
| ---------------------------- | ------------------------------------------------ | --------------------------------------------------------- |
| Display geometry             | `loadGeoJSON(mapId)`                             | Localized `MapGeoJSON`                                    |
| Click to drill down          | `loadMap(mapIdOrTarget)`                         | `{ data, targets }`; pass a target back to `loadMap`      |
| Search all navigable regions | `loadMapNavigation()` from `/geojson/navigation` | An asynchronously loaded bilingual tree, without geometry |

`loadMap` uses the same geometry loader as `loadGeoJSON`, adding navigation and terminal-feature handling. Choose it when navigation is needed; there is no need to call both for the same selection.

### Basic drill-down

```ts
import { loadMap, type MapTarget, type LoadedMap } from '@idux/geo-areas/geojson'

const world = await loadMap('world')
const target = world.targets.find(({ code }) => code === 'CN')
if (target) {
  const next = await loadMap(target)
  // Register next.data with ECharts. next.targets contains the next clickable regions.
}
```

`loadMap(input: MapId | MapTarget): Promise<LoadedMap>` loads only the selected geometry and resolves targets from its actual features. It does not import the complete navigation index. `LoadedMap` contains `data: MapGeoJSON` and `targets: MapTarget[]`. Each call returns independent data; locale is captured at call time, just as for `loadGeoJSON`. Unknown map IDs and missing terminal features reject with an error.

```ts
export type MapTarget = {
  code: string
  names: Record<Locale, string>
} & ({ kind: 'map'; mapId: MapId } | { kind: 'feature'; mapId: MapId; featureCode: string })
```

`code` matches the clicked feature's `properties.code`; `names` always retains both languages. `kind: 'map'` selects a standalone map; `kind: 'feature'` selects a terminal outline within `mapId`. Pass either target directly to `loadMap`; the loader filters terminal features and returns an empty `targets` array. Callers do not need to filter GeoJSON or infer whether a selection is terminal. A standalone outline map can also have no targets. Map feature hierarchy may differ from the administrative tree.

### Complete region search (optional)

```ts
import { loadMapNavigation, type MapNavigationNode } from '@idux/geo-areas/geojson/navigation'
import { loadMap } from '@idux/geo-areas/geojson'

const roots = await loadMapNavigation()
// Build search/cascader options from node.target.names, node.target.code, and node.children.
const selected = roots[0].children.find(({ target }) => target.code === 'CN')
if (selected) await loadMap(selected.target)
```

`loadMapNavigation(): Promise<MapNavigationNode[]>` asynchronously imports the complete bilingual navigation index, without geometry. Each node contains `target: MapTarget` and `children: MapNavigationNode[]`; the root represents the world. Every call returns an independent tree. The world node also includes standalone countries or territories absent from the world overview geometry, so search covers regions that cannot be clicked in the overview. Basic `loadMap('world').targets` contains only actual clickable features.

Import this optional subpath only for complete region search. The full index adds a separate asset to the build and is fetched when `loadMapNavigation()` is called; basic drill-down does not require it. Use the returned `children` for search hierarchy and pass the selected `target` to `loadMap`.
