import timeZoneMapSource from '@idux/geo-areas/timezones/manifest' with { type: 'json' }
import { loadMap } from '@idux/geo-areas/geojson'
import { setLocale } from '@idux/geo-areas/locale'
import { getTimeZones, loadTimeZoneGeoJSON } from '@idux/geo-areas/timezones'

if (!getTimeZones('CN').includes('Asia/Shanghai')) {
  throw new Error('Bundled consumer failed to look up time zones')
}
setLocale('en')
const { data: world, targets } = await loadMap('world')
if (!targets.some(({ code }) => code === 'CN')) throw new Error('Missing world navigation')
if (world.features.length < 200) throw new Error('Bundled consumer failed to import world map')
if (
  world.features.find((feature) => feature.properties.code === 'CN')?.properties.name !== 'China'
) {
  throw new Error('Bundled consumer failed to share the configured locale')
}

const timeZones = await loadTimeZoneGeoJSON()
if (!timeZones.features.some(({ properties }) => properties.tzid === 'Asia/Shanghai')) {
  throw new Error('Bundled consumer failed to import global time zone boundaries')
}

if (!timeZoneMapSource.release || !timeZoneMapSource.geojsonSha256) {
  throw new Error('Missing time zone map provenance')
}
