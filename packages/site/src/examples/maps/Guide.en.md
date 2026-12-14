---
index: 2
title: Guide
---

## Load maps on demand with ECharts

```ts
import { setLocale } from '@idux/geo-areas/locale'
import { hasGeoJSON, loadGeoJSON } from '@idux/geo-areas/geojson'
import { registerMap } from 'echarts/core'

setLocale('en')
const id: string = 'CN-provinces'
if (hasGeoJSON(id)) {
  const map = await loadGeoJSON(id)
  registerMap('china', map)
}
```

Install ECharts separately and register the chart types, components and renderer you need. This package provides data and does not include chart instances.

### Match business data by code

ECharts matches features by name by default. Set `nameProperty: 'code'` so language changes do not affect data associations:

```ts
const series = {
  type: 'map',
  map: 'china',
  nameProperty: 'code',
  data: [{ name: '370000', value: 100 }],
}
```

When using a `geo` base map, also set `nameProperty: 'code'` on `geo` and use those codes for region configuration names. Build a code-to-label mapping from each feature's `properties.name` for `geo.label.formatter` and `geo.tooltip.formatter`. Geo tooltips do not inherit the global `tooltip.formatter`; configure `geo.tooltip` explicitly. Rebuild the name mapping from the reloaded map after switching languages.

### Basic drill-down

The basic example only loads the current map. Match the clicked code to a target and pass that target directly to the loader:

```ts
import { loadMap } from '@idux/geo-areas/geojson'

const clickedCode = 'CN'
const current = await loadMap('world')
const target = current.targets.find(({ code }) => code === clickedCode)
if (target) {
  const next = await loadMap(target)
  // Register next.data and render its next.targets.
}
```

Keep map IDs or targets in a path stack to navigate back. Empty `targets` means the selected region is terminal. The loader handles terminal outline filtering; there is no private cache or complete navigation index on this path. Prefer `loadGeoJSON` when only displaying geometry without navigation.

### Complete region search

The separate search example imports `loadMapNavigation` from `@idux/geo-areas/geojson/navigation`. It loads the full bilingual navigation tree asynchronously, uses node labels and codes for search, and passes the selected `node.target` to `loadMap`. Do not build the complete tree by loading every geometry.

Search includes standalone countries or territories absent from the world overview. The search example also demonstrates status colors and markers; those values are demo business data, independent of the navigation API.

### Loading and lifecycle

Provide loading, error and retry states. When maps or languages change rapidly, use a request sequence or stale flag to prevent an older request from overwriting the latest result. Reload or call `localizeGeoJSON` after changing languages, then register the map again.

Call the chart's `resize()` method when its container changes size. Disconnect observers and call `dispose()` when the component unmounts. Status values and colors in the examples are demo data; provide your own business data.

## Examples on this page

- Asynchronous loading, drill-down, back navigation and status markers.
- Select from `availableMaps` or enter a dynamic ID to check it with `hasGeoJSON`. IDs are case-sensitive; try `us` or an unknown code for an unavailable result.
- Import `china.json` directly and compare its raw bilingual properties with a `localizeGeoJSON` copy. Switching the page language localizes it again without reloading geometry or modifying the source JSON.
- Inspect the bundled manifest’s generation time, fingerprint, map asset count and sources. `availableMaps` also includes the `china` alias, so its length differs from the manifest’s source asset count.

ID checks and JSON localization are independent: this example always uses the directly imported China province JSON for localization. Choosing another ID only changes the availability result. A direct import loads the JSON with the example module; use `loadGeoJSON` when the application needs on-demand loading.
