import type { ChunkHeightData, ColumnDatum } from '../types/chunk'
import {
  computeWorldFloor,
  geoColor,
  materialAtColumn,
  pickTrees,
  makePondSpecs,
  columnPondAt,
  treeVoxelMap,
  type GeoMaterial,
  type PondSpec,
} from './geology'

function heatColor(h: number, lo: number, hi: number): [number, number, number, number] {
  const t = hi === lo ? 0.5 : (h - lo) / (hi - lo)
  return [
    Math.round(40 + 215 * t),
    Math.round(30 + 120 * (1 - Math.abs(t - 0.5) * 2)),
    Math.round(180 * (1 - t)),
    235,
  ]
}

function heightAt(chunks: ChunkHeightData[], wx: number, wz: number, fb: number): number {
  const cx = Math.floor(wx / 16)
  const cz = Math.floor(wz / 16)
  const ch = chunks.find((c) => c.chunkX === cx && c.chunkZ === cz)
  if (!ch) return fb
  const lx = wx - cx * 16
  const lz = wz - cz * 16
  if (lx < 0 || lx > 15 || lz < 0 || lz > 15) return fb
  return ch.heights[lz * 16 + lx]
}

type Pt = { wx: number; wz: number; h: number }

function addTreeColumns(
  pts: Pt[],
  treeMap: Map<string, GeoMaterial>,
  chunks: ChunkHeightData[],
  step: number,
  fb: number
): Pt[] {
  const map = new Map<string, Pt>()
  for (const p of pts) map.set(`${p.wx},${p.wz}`, p)
  const snap = (w: number) => Math.floor(w / step) * step
  for (const tk of treeMap.keys()) {
    const [wx, , wz] = tk.split('|').map(Number)
    const qx = snap(wx)
    const qz = snap(wz)
    const k = `${qx},${qz}`
    if (!map.has(k)) map.set(k, { wx: qx, wz: qz, h: heightAt(chunks, wx, wz, fb) })
  }
  return [...map.values()]
}

function pushColumnRuns(
  out: ColumnDatum[],
  cx: number,
  cz: number,
  worldMin: number,
  yMax: number,
  surfaceH: number,
  bedrockTop: number,
  seaLevel: number,
  treeMap: Map<string, GeoMaterial>,
  seed: number,
  vScale: number,
  bw: number,
  pondSpecs: PondSpec[]
) {
  const wx = Math.round(cx - 0.5)
  const wz = Math.round(cz - 0.5)
  const hx = bw / 2
  const pond = columnPondAt(wx, wz, surfaceH, seaLevel, seed, pondSpecs)
  let y = worldMin
  while (y <= yMax) {
    const mat = materialAtColumn(wx, wz, y, surfaceH, bedrockTop, seaLevel, treeMap, seed, pond)
    if (mat === 'air') {
      y++
      continue
    }
    const y0 = y
    y++
    while (y <= yMax) {
      const m2 = materialAtColumn(wx, wz, y, surfaceH, bedrockTop, seaLevel, treeMap, seed, pond)
      if (m2 !== mat) break
      y++
    }
    const rgba = geoColor(mat)
    if (rgba) {
      const H = Math.max(0.001, (y - y0) * vScale)
      out.push({
        position: [cx, y0 + H / 2, cz],
        scale: [hx, H / 2, hx],
        fillColor: rgba,
        translucent: mat === 'leaves' || mat === 'water',
      })
    }
  }
}

export function chunksToColumns(
  chunks: ChunkHeightData[],
  opt: {
    step: number
    colorMode: 'terrain' | 'heatmap'
    seaLevel: number
    seed: number
    blockWidth: number
    verticalScale: number
  }
): { columns: ColumnDatum[]; baseY: number } {
  const { step, colorMode, seaLevel, seed, blockWidth: bw, verticalScale: vScale } = opt
  const pts: Pt[] = []

  for (const ch of chunks) {
    const bx = ch.chunkX * 16
    const bz = ch.chunkZ * 16
    for (let z = 0; z < 16; z += step) {
      for (let x = 0; x < 16; x += step) {
        pts.push({ wx: bx + x, wz: bz + z, h: ch.heights[z * 16 + x] })
      }
    }
  }

  if (!pts.length) return { columns: [], baseY: 0 }

  let minH = Infinity
  let maxH = -Infinity
  for (const p of pts) {
    minH = Math.min(minH, p.h)
    maxH = Math.max(maxH, p.h)
  }

  const { worldMin, bedrockTop } = computeWorldFloor(minH)
  const treePts = pts.map((p) => ({
    wx: Math.floor(p.wx + step / 2),
    wz: Math.floor(p.wz + step / 2),
    surfaceH: p.h,
  }))
  const treeMap = treeVoxelMap(pickTrees(treePts, seaLevel, seed), seed)
  const pondSpecs = makePondSpecs(seed, seaLevel, (wx, wz) => heightAt(chunks, wx, wz, minH))
  const work =
    colorMode === 'heatmap' ? pts : addTreeColumns(pts, treeMap, chunks, step, minH)

  const columns: ColumnDatum[] = []
  const half = bw / 2

  for (const p of work) {
    const cx = p.wx + step / 2
    const cz = p.wz + step / 2
    const yMax = p.h + 14

    if (colorMode === 'heatmap') {
      const H = Math.max(0.001, (p.h + 1 - worldMin) * vScale)
      columns.push({
        position: [cx, worldMin + H / 2, cz],
        scale: [half, H / 2, half],
        fillColor: heatColor(p.h, minH, maxH),
      })
    } else {
      pushColumnRuns(
        columns,
        cx,
        cz,
        worldMin,
        yMax,
        p.h,
        bedrockTop,
        seaLevel,
        treeMap,
        seed,
        vScale,
        bw,
        pondSpecs
      )
    }
  }

  return { columns, baseY: worldMin }
}

export function chunkOutlinePaths(chunks: ChunkHeightData[], baseY: number) {
  return chunks.map((ch) => {
    const x0 = ch.chunkX * 16
    const z0 = ch.chunkZ * 16
    const x1 = x0 + 16
    const z1 = z0 + 16
    return {
      path: [
        [x0, baseY, z0],
        [x1, baseY, z0],
        [x1, baseY, z1],
        [x0, baseY, z1],
        [x0, baseY, z0],
      ],
    }
  })
}
