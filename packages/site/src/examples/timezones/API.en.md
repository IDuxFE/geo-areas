---
index: 1
title: API (English)
---

## Time zone lookup

Import from `/timezones` or the root entry point. Pass a case-insensitive ISO 3166-1 alpha-2 code to get an array of IANA time zone IDs in upstream table order. Each call returns a fresh array. Codes without a mapping return an empty array.

```ts
import { getTimeZones } from '@idux/geo-areas/timezones'

getTimeZones('CN') // ['Asia/Shanghai', 'Asia/Urumqi']
```

The mapping comes from IANA's [`zone1970.tab`](https://data.iana.org/time-zones/tzdb/zone1970.tab). An ID can be shared by multiple regions, and a region can have multiple IDs. To format local time for a given date, pass an ID as the `timeZone` option to `Intl.DateTimeFormat`.

## Get a time zone name

`getTimeZoneName(id, locale?)` returns a display name and defaults to `getLocale()`. Simplified Chinese names use Unicode CLDR exemplar cities and include CLDR time zone aliases. English and missing Chinese names use a formatted IANA ID.

```ts
import { getTimeZoneName } from '@idux/geo-areas/timezones'

getTimeZoneName('Asia/Shanghai', 'zh-CN') // '上海'
getTimeZoneName('Asia/Shanghai', 'en') // 'Asia / Shanghai'
```

## Load time zone boundaries

`loadTimeZoneGeoJSON()` loads simplified global boundaries for land and ocean time zones on demand from the npm package. Each call returns an independent `TimeZoneGeoJSON` object. Each feature has an IANA time zone ID in `properties.tzid`.

Time zone boundaries are simplified for world-scale display and can overlap. Their release, input hashes, and GeoJSON digest are available through `@idux/geo-areas/timezones/manifest`. The IANA region-to-zone mapping and CLDR labels are tracked by `@idux/geo-areas/manifest`.

The site example uses this pattern. Set `nameProperty: 'tzid'` so ECharts identifies regions by their time zone IDs.

```ts
import { loadTimeZoneGeoJSON } from '@idux/geo-areas/timezones'
import * as echarts from 'echarts'

const boundaries = await loadTimeZoneGeoJSON()
echarts.registerMap('timezones', boundaries)
const chart = echarts.init(document.querySelector<HTMLDivElement>('#map')!)
chart.setOption({
  geo: { map: 'timezones', nameProperty: 'tzid', roam: true },
})
chart.on('click', { componentType: 'geo' }, ({ name }) => {
  console.log(name) // e.g. Asia/Shanghai
})
```

The boundaries come from [Timezone Boundary Builder](https://github.com/evansiroky/timezone-boundary-builder) and OpenStreetMap contributors and are distributed under the [ODbL 1.0](https://github.com/evansiroky/timezone-boundary-builder/blob/2026f/DATA_LICENSE).
