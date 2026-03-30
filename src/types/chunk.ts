export type ChunkHeightData = {
  chunkX: number
  chunkZ: number
  heights: number[]
  source: 'synthetic'
}

export type ColumnDatum = {
  position: [number, number, number]
  scale: [number, number, number]
  fillColor: [number, number, number, number]
  translucent?: boolean
}
