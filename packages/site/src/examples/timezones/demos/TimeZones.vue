<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { IxDesc, IxDescItem } from '@idux/components/desc'
import { IxCol, IxRow } from '@idux/components/grid'
import { IxSpace } from '@idux/components/space'
import { IxSelect, type SelectSearchFn } from '@idux/components/select'
import { countries, getCountryOptions } from '@idux/geo-areas/countries'
import { getTimeZoneName, getTimeZones } from '@idux/geo-areas/timezones'
import { t } from '@/shared/i18n'
import { locale, useLocalizedData } from '@/shared/locale'
import TimeZoneMap from '../components/TimeZoneMap.vue'

const allRegions = 'all'
const country = ref(allRegions)
const selected = ref<string | undefined>('America/New_York')
const now = ref(new Date())
// Etc/GMT uses reversed signs. List these IDs in order of their displayed UTC offsets.
const fixedOffsetIds = [
  ...Array.from({ length: 12 }, (_, index) => `Etc/GMT+${12 - index}`),
  'Etc/UTC',
  'Etc/GMT',
  ...Array.from({ length: 12 }, (_, index) => `Etc/GMT-${index + 1}`),
]
const locationIds = [...new Set(countries.flatMap(({ code }) => getTimeZones(code)))].sort()
const fixedOffsets = new Set(fixedOffsetIds)
const globalIds = [...locationIds.filter((id) => !fixedOffsets.has(id)), ...fixedOffsetIds]
/**
 * Get the zone's offset at the given instant. Intl applies time zone rules such
 * as daylight saving time and accounts for the reversed signs in Etc/GMT IDs.
 * Return “UTC” for a zero offset and undefined if the browser cannot format it.
 */
function timeZoneOffset(id: string, date: Date): string | undefined {
  try {
    return (
      new Intl.DateTimeFormat('en', { timeZone: id, timeZoneName: 'longOffset' })
        .formatToParts(date)
        .find(({ type }) => type === 'timeZoneName')
        // Intl's English long offset uses “GMT”. The picker displays “UTC”.
        ?.value.replace('GMT', 'UTC')
    )
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
  }
}

// UTC offsets can change at a daylight saving transition. Refresh them per minute.
const offsetMinute = computed(() => Math.floor(now.value.getTime() / 60_000))
const offsets = computed(() => {
  const date = new Date(offsetMinute.value * 60_000)
  return new Map(globalIds.map((id) => [id, timeZoneOffset(id, date)]))
})

/**
 * Format the label used by the time zone picker and map tooltip.
 * In Chinese, numbered Etc/GMT zones use “固定偏移” because they have no city.
 * When available, append the offset for the displayed time, e.g. “上海 · UTC+08:00”.
 */
function timeZoneLabel(id: string): string {
  const language = locale.value
  const offset = offsets.value.get(id)
  const name =
    language === 'zh-CN' && /^Etc\/GMT[+-]\d+$/.test(id)
      ? '固定偏移'
      : getTimeZoneName(id, language)
  return offset ? `${name} · ${offset}` : name
}

const countryOptions = useLocalizedData(() => [
  { value: allRegions, label: t('全部国家或地区') },
  ...getCountryOptions(),
])
const options = computed(() => {
  const ids = country.value === allRegions ? globalIds : getTimeZones(country.value)
  return ids.map((id) => ({ value: id, label: timeZoneLabel(id) }))
})

const normalizeSearch = (text: string) =>
  text.trim().toLowerCase().replaceAll('−', '-').replaceAll('_', ' ')
const searchTimeZone: SelectSearchFn = (item, query) => {
  const text = normalizeSearch(query)
  const id = String(item.value)
  return (
    normalizeSearch(id).includes(text) ||
    normalizeSearch(getTimeZoneName(id, 'en')).includes(text) ||
    normalizeSearch(String(item.label ?? '')).includes(text)
  )
}

const localTime = computed(() => {
  if (!selected.value) return
  try {
    return new Intl.DateTimeFormat(locale.value, {
      timeZone: selected.value,
      timeStyle: 'medium',
      dateStyle: 'medium',
    }).format(now.value)
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
  }
})
const offset = computed(() => selected.value && offsets.value.get(selected.value))

function filterByCountry(code: string) {
  country.value = code
  if (!options.value.some(({ value }) => value === selected.value)) selected.value = undefined
}

function selectOnMap(id: string) {
  if (id === selected.value) {
    selected.value = undefined
    return
  }
  if (!options.value.some(({ value }) => value === id)) country.value = allRegions
  selected.value = id
}

let timer: ReturnType<typeof setInterval>
onMounted(() => {
  now.value = new Date()
  timer = setInterval(() => (now.value = new Date()), 1000)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <IxSpace class="geo-demo" vertical block align="stretch" :size="16">
    <IxRow class="time-zone-fields" :gutter="[12, 12]">
      <IxCol :xs="24" :sm="9">
        <label>
          <IxSpace vertical block align="stretch" :size="4">
            <span>{{ t('国家或地区') }}</span>
            <IxSelect
              get-key="value"
              searchable
              :value="country"
              :data-source="countryOptions"
              :aria-label="t('国家或地区')"
              :placeholder="t('国家或地区')"
              @update:value="filterByCountry($event ?? allRegions)"
            />
          </IxSpace>
        </label>
      </IxCol>
      <IxCol class="time-zone-picker" :xs="24" :sm="15">
        <label>
          <IxSpace vertical block align="stretch" :size="4">
            <span>{{ t('IANA 时区') }}</span>
            <IxSelect
              get-key="value"
              searchable
              :value="selected"
              @update:value="selected = $event"
              :data-source="options"
              :disabled="!options.length"
              :search-fn="searchTimeZone"
              :search-placeholder="t('搜索城市、IANA ID 或 UTC 偏移')"
              :aria-label="t('IANA 时区')"
              :placeholder="
                options.length ? t('搜索城市、IANA ID 或 UTC 偏移') : t('该地区暂无时区数据')
              "
            />
          </IxSpace>
        </label>
      </IxCol>
    </IxRow>
    <IxDesc
      class="selected-zone"
      layout="vertical"
      :col="{ xs: 1, sm: 2, md: 3, lg: 3, xl: 3 }"
      size="sm"
      colonless
    >
      <IxDescItem label="IANA ID"><code>{{ selected ?? '—' }}</code></IxDescItem>
      <IxDescItem :label="t('当地时间')">
        {{ localTime ?? (selected ? t('当前浏览器无法计算此时区的时间') : '—') }}
      </IxDescItem>
      <IxDescItem :label="t('当前 UTC 偏移')">{{ offset ?? '—' }}</IxDescItem>
    </IxDesc>
    <section>
      <h4 class="map-title">{{ t('全球时区地图') }}</h4>
      <p class="detail">{{ t('点击区域选择时区，或用下拉框高亮区域。') }}</p>
      <TimeZoneMap
        :time-zone="selected"
        :offsets="offsets"
        :label-for-zone="timeZoneLabel"
        @select="selectOnMap"
      />
    </section>
  </IxSpace>
</template>

<style scoped>
.selected-zone :deep(.ix-desc-content) {
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
}
.map-title {
  margin: 0;
}
</style>

<archive-meta lang="json">
{
  "title": "全球时区选择器",
  "description": "按城市、IANA ID 或 UTC 偏移搜索，也可以直接点选地图。",
  "index": 0,
  "dependencies": ["../components/TimeZoneMap.vue", "./mapHighlightOverrides.ts"]
}
</archive-meta>
