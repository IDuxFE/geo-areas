import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson'
import regions from './data/timezone-regions.json' with { type: 'json' }
import { timeZoneNamesZh } from './generated/timezone-names.js'
import { getLocale } from './locale.js'
import type { Locale } from './types.js'

const timeZoneData: Readonly<Record<string, readonly string[]>> = regions

export type TimeZoneGeoJSON = FeatureCollection<Polygon | MultiPolygon, { tzid: string }>

/** Look up IANA time zone IDs for an ISO 3166-1 alpha-2 country or territory code. */
export function getTimeZones(countryCode: string): string[] {
  const code = countryCode.toUpperCase()
  return Object.hasOwn(timeZoneData, code) ? [...timeZoneData[code]] : []
}

/** Return a display name for an IANA time zone ID, defaulting to the shared locale. */
export function getTimeZoneName(id: string, locale: Locale = getLocale()): string {
  const name =
    locale === 'zh-CN' && Object.hasOwn(timeZoneNamesZh, id) ? timeZoneNamesZh[id] : undefined
  return name ?? id.replaceAll('_', ' ').replaceAll('/', ' / ')
}

/** Load an independent copy of the simplified global time zone boundaries. */
export async function loadTimeZoneGeoJSON(): Promise<TimeZoneGeoJSON> {
  const { default: data } = await import('./data/timezone-maps/world-timezones.geo.js')
  return structuredClone(data)
}
