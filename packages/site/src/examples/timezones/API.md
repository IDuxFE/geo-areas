---
index: 1
title: API
---

## 时区查询

从 `/timezones` 或主入口导入。传入 ISO 3166-1 两位代码（忽略大小写），返回 IANA 时区 ID 数组。时区按上游表中的顺序返回；没有记录时返回空数组。每次调用返回独立数组。

```ts
import { getTimeZones } from '@idux/geo-areas/timezones'

getTimeZones('CN') // ['Asia/Shanghai', 'Asia/Urumqi']
```

映射来自 IANA 的 [`zone1970.tab`](https://data.iana.org/time-zones/tzdb/zone1970.tab)。多个地区可以共用一个 ID，同一地区也可以对应多个 ID。需要计算给定日期的本地时间时，可将 ID 传给 `Intl.DateTimeFormat` 的 `timeZone` 选项。

## 获取时区名称

`getTimeZoneName(id, locale?)` 返回时区的显示名称，默认读取 `getLocale()`。简体中文使用随包发布的 Unicode CLDR 代表城市名，支持 CLDR 记录的时区别名。英文和缺少中文名称的 ID 直接按 IANA ID 格式化。

```ts
import { getTimeZoneName } from '@idux/geo-areas/timezones'

getTimeZoneName('Asia/Shanghai', 'zh-CN') // '上海'
getTimeZoneName('Asia/Shanghai', 'en') // 'Asia / Shanghai'
```

## 加载时区边界

`loadTimeZoneGeoJSON()` 从 npm 包按需加载简化后的全球时区边界，涵盖陆地和海洋。每次调用返回独立的 `TimeZoneGeoJSON` 对象。每个要素的 `properties.tzid` 是 IANA 时区 ID。

时区边界为全球展示而简化，部分区域可重叠。发布版本、输入哈希和 GeoJSON 哈希可通过 `@idux/geo-areas/timezones/manifest` 查询。IANA 地区到时区的映射及 CLDR 名称由 `@idux/geo-areas/manifest` 追踪。

以下是站点示例所用的核心写法。用 `nameProperty: 'tzid'` 让 ECharts 通过时区 ID 标识地理区域。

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
  console.log(name) // 例如 Asia/Shanghai
})
```

边界数据来自 [Timezone Boundary Builder](https://github.com/evansiroky/timezone-boundary-builder) 和 OpenStreetMap 贡献者，按 [ODbL 1.0](https://github.com/evansiroky/timezone-boundary-builder/blob/2026f/DATA_LICENSE) 分发。
