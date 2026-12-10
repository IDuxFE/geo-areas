<script setup lang="ts">
import { onBeforeUnmount, onMounted, computed, ref, watch } from 'vue'
import { IxBadge } from '@idux/components/badge'
import { IxButton } from '@idux/components/button'
import { IxSpace } from '@idux/components/space'
import { IxSpin } from '@idux/components/spin'
import { getAlphaColor } from '@idux/components/theme'
import { GeoComponent, TooltipComponent, type GeoComponentOption } from 'echarts/components'
import { init, registerMap, use, type EChartsType } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { loadGeoJSON } from '@idux/geo-areas/geojson'
import { loadTimeZoneGeoJSON } from '@idux/geo-areas/timezones'
import { isDark, themeTokens } from '@/theme'
import { t } from '@/shared/i18n'

use([GeoComponent, TooltipComponent, CanvasRenderer])

const props = defineProps<{
  timeZone: string | undefined
  offsets: ReadonlyMap<string, string | undefined>
  labelForZone: (id: string) => string
}>()
const emit = defineEmits<{ select: [id: string] }>()
const worldBase = 'time-zone-world-basemap'
const chinaHighlight = 'time-zone-china-highlight'
const chinaStandardTime = 'Asia/Shanghai'
const groups = [{ name: 'world-time-zones-ocean' }, { name: 'world-time-zones-land' }]
const isOceanZone = (id: string) => id.startsWith('Etc/GMT')
const palette = computed(() => {
  const {
    colorWarning,
    colorSuccess,
    colorPrimary,
    colorPrimaryActive,
    colorText,
    colorBg,
    colorContainerBg,
    colorBorder,
    colorBorderSecondary,
  } = themeTokens.value
  const tint = (color: string, opacity: number) => getAlphaColor(color, opacity, colorContainerBg)
  const dark = isDark.value
  const landBg = dark ? tint(colorText, 0.22) : colorContainerBg
  return {
    negative: getAlphaColor(colorWarning, dark ? 0.46 : 0.32, landBg),
    zero: tint(colorText, 0.32),
    positive: getAlphaColor(colorSuccess, dark ? 0.3 : 0.18, landBg),
    selected: getAlphaColor(colorPrimary, dark ? 0.75 : 0.48, dark ? colorText : colorContainerBg),
    selectedBorder: colorPrimaryActive,
    hoverBorder: colorPrimary,
    area: tint(colorText, 0.12),
    border: colorBg,
    oceanBorder: colorBorderSecondary,
    emphasis: tint(colorPrimary, 0.38),
    tooltipBg: colorContainerBg,
    tooltipBorder: colorBorder,
    text: colorText,
  }
})
const legend = computed(() => [
  { label: t('负偏移'), color: palette.value.negative },
  { label: 'UTC±0', color: palette.value.zero },
  { label: t('正偏移'), color: palette.value.positive },
  { label: t('已选时区'), color: palette.value.selected },
])
/**
 * Convert the formatted offset to signed hours for the map's color legend.
 * For example, UTC+05:30 becomes 5.5, while UTC becomes 0.
 */
function offsetHour(offset: string | undefined): number | undefined {
  if (offset === 'UTC') return 0
  const match = offset?.match(/UTC([+-])(\d{2}):(\d{2})/)
  if (match) return (Number(match[2]) + Number(match[3]) / 60) * (match[1] === '+' ? 1 : -1)
}

function zoneColor(id: string) {
  if (isOceanZone(id)) return 'transparent'
  const hour = offsetHour(props.offsets.get(id))
  const colors = palette.value
  if (hour === undefined) return colors.area
  if (hour === 0) return colors.zero
  return hour < 0 ? colors.negative : colors.positive
}
const canvas = ref<HTMLDivElement>()
const status = ref<'loading' | 'ready' | 'error'>('loading')
const groupsOfIds: string[][] = groups.map(() => [])
let chart: EChartsType | undefined
let observer: ResizeObserver | undefined
let loadVersion = 0
let hasChinaOutline = false

function draw() {
  if (!chart || status.value !== 'ready') return
  const width = chart.getWidth()
  const height = chart.getHeight()
  const colors = palette.value
  // Keep the China selection aligned with the world basemap while leaving zone hit testing intact.
  const showChinaOutline = hasChinaOutline && props.timeZone === chinaStandardTime
  const selectedZone = showChinaOutline ? undefined : props.timeZone
  const selectedStyle = {
    areaColor: colors.selected,
    borderColor: colors.selectedBorder,
    borderWidth: 1,
  }
  const worldLayout: GeoComponentOption = {
    layoutCenter: ['50%', '50%'],
    layoutSize: Math.min(width * 0.98, height * 1.5),
    aspectScale: 0.75,
    boundingCoords: [
      [-180, 90],
      [180, -90],
    ],
    clip: true,
  }
  chart.setOption({
    tooltip: {
      trigger: 'item',
      renderMode: 'richText',
      backgroundColor: colors.tooltipBg,
      borderColor: colors.tooltipBorder,
      textStyle: { color: colors.text },
    },
    geo: [
      {
        ...worldLayout,
        id: worldBase,
        map: worldBase,
        silent: true,
        z: 1,
        itemStyle: { areaColor: colors.area, borderColor: colors.border, borderWidth: 1 },
      },
      ...groups.map(({ name }, index): GeoComponentOption => ({
        ...worldLayout,
        id: name,
        map: name,
        nameProperty: 'tzid',
        z: index === 0 ? 0 : 2,
        roam: false,
        tooltip: {
          show: true,
          formatter: ({ name }) => props.labelForZone(name),
        },
        itemStyle: { borderColor: colors.border, borderWidth: 1 },
        emphasis: {
          label: { show: false },
          itemStyle: {
            areaColor: colors.emphasis,
            borderColor: colors.hoverBorder,
            borderWidth: 1,
          },
        },
        select: { label: { show: false }, itemStyle: selectedStyle },
        selectedMap: Object.fromEntries(groupsOfIds[index].map((id) => [id, id === selectedZone])),
        regions: groupsOfIds[index].map((id) => ({
          name: id,
          itemStyle: {
            areaColor: zoneColor(id),
            ...(isOceanZone(id) ? { borderColor: colors.oceanBorder, borderWidth: 1 } : {}),
          },
          emphasis: id === selectedZone ? { itemStyle: selectedStyle } : undefined,
        })),
      })),
      ...(hasChinaOutline
        ? [
            {
              ...worldLayout,
              id: chinaHighlight,
              map: chinaHighlight,
              nameProperty: 'countryCode',
              show: showChinaOutline,
              silent: true,
              z: 3,
              itemStyle: selectedStyle,
            },
          ]
        : []),
    ],
  })
}

async function loadWorldBasemap() {
  const world = await loadGeoJSON('world')
  if (!world.features.some(({ properties }) => properties.countryCode === 'AQ')) {
    const antarctica = await loadGeoJSON('AQ')
    world.features.push(...antarctica.features)
  }
  return world
}

async function load() {
  const version = ++loadVersion
  status.value = 'loading'
  try {
    const [data, basemap] = await Promise.all([loadTimeZoneGeoJSON(), loadWorldBasemap()])
    if (version !== loadVersion) return
    registerMap(worldBase, basemap)
    const china = basemap.features.find(({ properties }) => properties.countryCode === 'CN')
    hasChinaOutline = !!china
    if (china) registerMap(chinaHighlight, { type: 'FeatureCollection', features: [china] })
    for (const [index, { name }] of groups.entries()) {
      const features = data.features.filter(
        ({ properties: { tzid } }) => isOceanZone(tzid) === (index === 0),
      )
      groupsOfIds[index] = features.map(({ properties }) => properties.tzid).sort()
      registerMap(name, { type: 'FeatureCollection', features })
    }
    status.value = 'ready'
    draw()
  } catch {
    if (version === loadVersion) status.value = 'error'
  }
}

watch([() => props.timeZone, () => props.offsets, palette], draw)
onMounted(() => {
  const element = canvas.value!
  chart = init(element)
  chart.on('click', { componentType: 'geo' }, ({ name }) => {
    if (groupsOfIds.some((ids) => ids.includes(name))) emit('select', name)
  })
  observer = new ResizeObserver(() => {
    chart?.resize()
    draw()
  })
  observer.observe(element)
  void load()
})
onBeforeUnmount(() => {
  loadVersion++
  observer?.disconnect()
  chart?.dispose()
})
</script>

<template>
  <div class="zone-map">
    <div ref="canvas" class="zone-map-canvas" role="img" :aria-label="t('全球时区边界')" />
    <div v-if="status !== 'ready'" class="map-status" role="status">
      <IxButton v-if="status === 'error'" @click="load">{{ t('地图加载失败，重试') }}</IxButton>
      <IxSpin v-else spinning size="sm" :tip="t('正在加载地图…')" />
    </div>
    <IxSpace
      v-if="status === 'ready'"
      class="offset-legend"
      block
      wrap
      justify="center"
      :size="[6, 20]"
      role="list"
      :aria-label="t('地图图例')"
    >
      <IxBadge
        v-for="{ label, color } in legend"
        :key="label"
        dot="inline"
        :style="{ '--ix-badge-background-color': color, '--ix-badge-dot-size': '9px' }"
        role="listitem"
        >{{ label }}</IxBadge
      >
    </IxSpace>
  </div>
  <IxSpace class="detail" wrap separator="·" :size="[4, 8]">
    <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>
    <a href="https://github.com/evansiroky/timezone-boundary-builder">Timezone Boundary Builder</a>
    <a href="https://www.naturalearthdata.com/about/terms-of-use/">Natural Earth</a>
    <a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL 1.0</a>
  </IxSpace>
</template>

<style scoped>
.zone-map {
  position: relative;
  margin-top: 12px;
  border: 1px solid var(--site-color-border);
  border-radius: 2px;
}
.zone-map-canvas {
  width: 100%;
  aspect-ratio: 2;
  height: auto;
  min-height: 185px;
  max-height: 470px;
}
.offset-legend {
  padding: 10px 12px;
  border-top: 1px solid var(--site-color-border);
}
.map-status {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
}
</style>
