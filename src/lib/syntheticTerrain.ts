import type { ChunkHeightData } from '../types/chunk'

function hash2(x: number, z: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 1442695041)
  n = (n ^ (n >>> 13)) | 0
  n = Math.imul(n, 1274126177)
  return (n ^ (n >>> 16)) >>> 0
}

function noise(x: number, z: number, seed: number): number {
  return hash2(x, z, seed) / 4294967296
}

function fbm(x: number, z: number, seed: number): number {
  let v = 0
  let a = 0.5
  let f = 1
  for (let i = 0; i < 4; i++) {
    v += noise(Math.floor(x * f), Math.floor(z * f), seed + i) * a
    a *= 0.5
    f *= 2
  }
  return v
}

export function buildSyntheticChunk(o: {
  chunkX: number
  chunkZ: number
  seed: number
  verticalScale: number
  seaLevel: number
}): ChunkHeightData {
  const heights: number[] = []
  for (let z = 0; z < 16; z++) {
    for (let x = 0; x < 16; x++) {
      const wx = o.chunkX * 16 + x
      const wz = o.chunkZ * 16 + z
      const n = fbm(wx * 0.08, wz * 0.08, o.seed)
      const h = Math.floor(o.seaLevel + (n - 0.35) * o.verticalScale)
      heights.push(Math.max(-64, Math.min(320, h)))
    }
  }
  return { chunkX: o.chunkX, chunkZ: o.chunkZ, heights, source: 'synthetic' }
}

export function buildSyntheticRegion(o: {
  centerChunkX: number
  centerChunkZ: number
  radius: number
  seed: number
  verticalScale: number
  seaLevel: number
}): ChunkHeightData[] {
  const res: ChunkHeightData[] = []
  const r = o.radius
  for (let cz = -r; cz <= r; cz++) {
    for (let cx = -r; cx <= r; cx++) {
      res.push(
        buildSyntheticChunk({
          chunkX: o.centerChunkX + cx,
          chunkZ: o.centerChunkZ + cz,
          seed: o.seed,
          verticalScale: o.verticalScale,
          seaLevel: o.seaLevel,
        })
      )
    }
  }
  return res
}
