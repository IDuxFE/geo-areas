interface TimeZoneMapAsset {
  readonly url: string
  readonly sha256: string
}

declare const source: {
  readonly schemaVersion: number
  readonly release: string
  readonly archive: TimeZoneMapAsset
  readonly aliases: TimeZoneMapAsset
  readonly timezoneIdsSha256: string
  readonly simplification: {
    readonly tool: string
    readonly method: string
    readonly interval: string
    readonly precision: string
  }
  readonly geojsonSha256: string
}

export default source
