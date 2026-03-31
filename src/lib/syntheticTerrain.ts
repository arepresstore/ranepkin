import type { ChunkHeightData } from '../types/chunk'

function hash2(x: number, z: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 1442695041)
  n = (n ^ (n >>> 13)) | 0
  n = Math.imul(n, 1274126177)
  return (n ^ (n >>> 16)) >>> 0
}

function noise01(x: number, z: number, seed: number): number {
  return hash2(x, z, seed) / 4294967296
}

function smoothstep(t: number): number {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}

/** Сглаженная высота между узлами крупной сетки (пологие холмы и низины). */
function bilinear(wx: number, wz: number, seed: number, cell: number): number {
  const sx = wx / cell
  const sz = wz / cell
  const x0 = Math.floor(sx)
  const z0 = Math.floor(sz)
  const fx = smoothstep(sx - x0)
  const fz = smoothstep(sz - z0)
  const n00 = noise01(x0, z0, seed)
  const n10 = noise01(x0 + 1, z0, seed)
  const n01 = noise01(x0, z0 + 1, seed)
  const n11 = noise01(x0 + 1, z0 + 1, seed)
  const ix0 = n00 + (n10 - n00) * fx
  const ix1 = n01 + (n11 - n01) * fx
  return ix0 + (ix1 - ix0) * fz
}

/** Крупный плавный рельеф + лёгкая мелочь (как умеренный оверворлд MC). */
function terrain01(wx: number, wz: number, seed: number): number {
  const slow = bilinear(wx, wz, seed, 28)
  const fast = bilinear(wx, wz, seed + 101, 9)
  return slow * 0.82 + fast * 0.18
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
      const n = terrain01(wx, wz, o.seed)
      const h = Math.floor(o.seaLevel + (n - 0.5) * o.verticalScale)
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
