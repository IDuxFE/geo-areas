export interface MapHighlightOverride {
  /** IANA time zone whose hover and selection use the replacement outline. */
  timeZone: string
  /** Country/region codes from properties.countryCode in this demo's world basemap. */
  countryCodes: readonly string[]
}

/**
 * Demo presentation policy: time zone boundaries and country/region outlines serve
 * different purposes. Boundary presentation can involve politically sensitive
 * issues; developers should choose the mapping and basemap appropriate for their
 * target country/region and deployment context.
 *
 * 示例展示策略：时区边界不等同于国家或地区边界，地图展示涉及政治敏感问题。
 * 开发者应根据目标国家或地区的情况，自行调整映射及底图数据。
 * 此配置只替换 hover / 选中的展示轮廓，不修改 IANA 时区、偏移或原始边界数据。
 *
 * Add or replace entries to customize other places, for example:
 * { timeZone: 'Asia/Tokyo', countryCodes: ['JP'] }
 * Multiple codes combine basemap features into one highlight. Use [] to disable
 * all overrides and highlight the original time zone boundaries instead.
 * A whole-country outline may cover multiple time zones; configure deliberately.
 */
export const mapHighlightOverrides: readonly MapHighlightOverride[] = [
  { timeZone: 'Asia/Shanghai', countryCodes: ['CN'] },
]
