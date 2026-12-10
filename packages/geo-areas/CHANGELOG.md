# @idux/geo-areas

## 0.2.0

### Minor Changes

- fabe691: Add shared setLocale/getLocale configuration and localized country and phone options grouped by continent, backed by generated CLDR data, with Antarctica handled as a separate continent. Localized APIs now read the shared locale instead of accepting a locale argument; getChinaAreaOptions accepts depth as its only argument.

### Patch Changes

- fabe691: Lower the supported Node.js version to 20.19.0 and clarify that browser consumers do not require a Node.js runtime or a specific package manager.

## 0.1.0

Initial development snapshot: geographic data, calling codes, administrative divisions and ECharts-ready GeoJSON.

Subsequent release notes are generated from Changesets when maintainers prepare a release PR.
