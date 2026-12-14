<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { IxButton } from '@idux/components/button'
import { init, registerMap, use, type EChartsType } from 'echarts/core'
import { GeoComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { loadMap, type LoadedMap, type MapId, type MapTarget } from '@idux/geo-areas/geojson'
import { t } from '@/shared/i18n'
import { locale } from '@/shared/locale'
import { mapPalette } from '@/theme'

use([GeoComponent, TooltipComponent, CanvasRenderer])
const trail = ref<(MapId | MapTarget)[]>(['world'])
const active = computed(() => trail.value[trail.value.length - 1])
const loaded = shallowRef<LoadedMap>()
const error = ref(false)
const retry = ref(0)
const chartElement = ref<HTMLDivElement>()
let chart: EChartsType | undefined
let observer: ResizeObserver | undefined

function render() {
  if (!chart || !loaded.value) return
  const input = active.value
  const mapId = typeof input === 'string' ? input : input.mapId
  const key = mapId === 'CN-provinces' ? 'china' : 'basic-drill-down'
  registerMap(key, loaded.value.data)
  const names = new Map(
    loaded.value.data.features.map(({ properties }) => [properties.code, properties.name]),
  )
  const formatName = ({ name }: { name: string }) => names.get(name) ?? name
  chart.setOption(
    {
      tooltip: {
        trigger: 'item',
        renderMode: 'richText',
        textStyle: { color: mapPalette.value.text },
        backgroundColor: mapPalette.value.area,
        borderColor: mapPalette.value.border,
      },
      geo: {
        map: key,
        nameProperty: 'code',
        roam: true,
        tooltip: { formatter: formatName },
        label: { show: false, formatter: formatName },
        itemStyle: { areaColor: mapPalette.value.area, borderColor: mapPalette.value.border },
        emphasis: {
          label: { show: true, color: mapPalette.value.text },
          itemStyle: { areaColor: mapPalette.value.emphasis },
        },
      },
    },
    true,
  )
}
watch(
  [active, () => locale.value, retry],
  async ([input], _, onCleanup) => {
    let stale = false
    onCleanup(() => {
      stale = true
    })
    loaded.value = undefined
    error.value = false
    try {
      const next = await loadMap(input)
      if (!stale) {
        loaded.value = next
        render()
      }
    } catch {
      if (!stale) error.value = true
    }
  },
  { immediate: true },
)
watch(mapPalette, render)
onMounted(() => {
  chart = init(chartElement.value!)
  chart.on('click', ({ name }) => {
    const target = loaded.value?.targets.find(({ code }) => code === name)
    if (target) trail.value = [...trail.value, target]
  })
  observer = new ResizeObserver(() => chart?.resize())
  observer.observe(chartElement.value!)
  render()
})
onBeforeUnmount(() => {
  observer?.disconnect()
  chart?.dispose()
})
</script>

<template>
  <div class="geo-demo">
    <p class="demo-apis"><code>loadMap(idOrTarget)</code></p>
    <IxButton :disabled="trail.length <= 1" @click="trail = trail.slice(0, -1)">{{
      t('返回上一级')
    }}</IxButton>
    <p class="detail">{{ typeof active === 'string' ? t('世界') : active.names[locale] }}</p>
    <p v-if="loaded && !loaded.targets.length" class="detail">
      {{ t('当前地图没有可下钻的区域') }}
    </p>
    <div class="basic-map">
      <div ref="chartElement" class="map-canvas" role="img" :aria-label="t('点击地图查看下一级')" />
      <div v-if="!loaded" class="map-status" role="status">
        <IxButton v-if="error" @click="retry++">{{ t('地图加载失败，重试') }}</IxButton>
        <span v-else>{{ t('正在加载地图…') }}</span>
      </div>
    </div>
  </div>
</template>
<style scoped>
.basic-map {
  position: relative;
}
.map-canvas {
  height: 440px;
}
.map-status {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: var(--geo-demo-bg);
}
</style>
<archive-meta lang="json">
{
  "title": "点击地图查看下一级",
  "description": "只加载当前地图，点击区域继续下钻，用路径栈返回上一级。",
  "index": 1
}
</archive-meta>
