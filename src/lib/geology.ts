export type GeoMaterial =
  | 'air'
  | 'bedrock'
  | 'stone'
  | 'ore_diamond'
  | 'ore_coal'
  | 'lava'
  | 'dirt'
  | 'grass'
  | 'sand'
  | 'water'
  | 'log'
  | 'leaves'

const COLORS: Record<GeoMaterial, [number, number, number, number] | null> = {
  air: null,
  bedrock: [22, 22, 28, 255],
  stone: [118, 118, 126, 255],
  ore_diamond: [198, 92, 168, 255],
  ore_coal: [52, 52, 58, 255],
  lava: [248, 118, 38, 255],
  dirt: [130, 86, 52, 255],
  grass: [92, 154, 72, 255],
  sand: [206, 188, 122, 255],
  water: [64, 148, 232, 165],
  log: [98, 78, 48, 255],
  leaves: [72, 178, 76, 175],
}

export function geoColor(m: GeoMaterial): [number, number, number, number] | null {
  return COLORS[m]
}

function hash3(x: number, y: number, z: number, s: number): number {
  let n =
    Math.imul(x, 374761393) ^
    Math.imul(y, 668265263) ^
    Math.imul(z, 1442695041) ^
    Math.imul(s, 1442960791)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

function triLinear(tx: number, ty: number, tz: number, seed: number): number {
  const x0 = Math.floor(tx)
  const y0 = Math.floor(ty)
  const z0 = Math.floor(tz)
  const fx = tx - x0
  const fy = ty - y0
  const fz = tz - z0
  const mix = (a: number, b: number, t: number) => a + (b - a) * t
  const h = (ix: number, iy: number, iz: number) => hash3(ix, iy, iz, seed)
  const x00 = mix(h(x0, y0, z0), h(x0 + 1, y0, z0), fx)
  const x01 = mix(h(x0, y0 + 1, z0), h(x0 + 1, y0 + 1, z0), fx)
  const x10 = mix(h(x0, y0, z0 + 1), h(x0 + 1, y0, z0 + 1), fx)
  const x11 = mix(h(x0, y0 + 1, z0 + 1), h(x0 + 1, y0 + 1, z0 + 1), fx)
  return mix(mix(x00, x01, fy), mix(x10, x11, fy), fz)
}

function veinField(wx: number, y: number, wz: number, seed: number, scale: number): number {
  const a = triLinear(wx / scale, y / scale, wz / scale, seed)
  const b = triLinear(
    wx / (scale * 0.42) + 19.2,
    y / (scale * 0.48) + 7.1,
    wz / (scale * 0.42) + 11.7,
    seed + 101
  )
  return a * 0.62 + b * 0.38
}

const BEDROCK_LAYERS = 4
// блоков земли под поверхностью (трава/песок — отдельно один y)
const DIRT_DEPTH = 14
const DIG_DOWN = 56
const MIN_TREE_SURFACE = 63
const TREES_MIN = 3
const TREES_MAX = 5

export type TreeSpec = { wx: number; wz: number; trunkH: number; baseY: number }

function treeHash(wx: number, wz: number, seed: number): number {
  return hash3(wx, 0, wz, seed + 9023)
}

export function pickTrees(
  pts: { wx: number; wz: number; surfaceH: number }[],
  seaLevel: number,
  seed: number
): TreeSpec[] {
  const eligible = pts.filter(
    (p) => p.surfaceH >= MIN_TREE_SURFACE && p.surfaceH > seaLevel + 1
  )
  if (!eligible.length) return []

  const roll = hash3(seed & 0xffff, 0, (seed >>> 16) & 0xffff, seed + 4242)
  const want = TREES_MIN + Math.floor(roll * (TREES_MAX - TREES_MIN + 1))
  const count = Math.min(want, eligible.length)

  const scored = eligible.map((p) => ({
    p,
    s: treeHash(p.wx, p.wz, seed + 1337),
  }))
  scored.sort((a, b) => a.s - b.s)

  const trees: TreeSpec[] = []
  for (let i = 0; i < count; i++) {
    const p = scored[i].p
    const t = treeHash(p.wx, p.wz, seed)
    trees.push({ wx: p.wx, wz: p.wz, baseY: p.surfaceH, trunkH: 4 + Math.floor((t * 1007) % 3) })
  }
  return trees
}

export function treeVoxelMap(trees: TreeSpec[], seed: number): Map<string, GeoMaterial> {
  const m = new Map<string, GeoMaterial>()
  const key = (x: number, y: number, z: number) => `${x}|${y}|${z}`

  for (const t of trees) {
    for (let dy = 1; dy <= t.trunkH; dy++) {
      m.set(key(t.wx, t.baseY + dy, t.wz), 'log')
    }
    const top = t.baseY + t.trunkH
    const spread = 2 + Math.floor(hash3(t.wx, top, t.wz, seed + 311) * 2)
    for (let dy = 1; dy <= 4; dy++) {
      const r = Math.max(1, spread - Math.max(0, dy - 2))
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          if (dx === 0 && dz === 0 && dy <= 2) continue
          if (Math.abs(dx) + Math.abs(dz) + dy > spread + 2) continue
          const lx = t.wx + dx
          const ly = top + dy
          const lz = t.wz + dz
          if (hash3(lx, ly, lz, seed + 77) < 0.06) continue
          const k = key(lx, ly, lz)
          if (!m.has(k)) m.set(k, 'leaves')
        }
      }
    }
  }
  return m
}

function stoneVariant(wx: number, y: number, wz: number, surfaceH: number, seed: number): GeoMaterial {
  const coalN = veinField(wx, y, wz, seed + 511, 5.0)
  const gemN = veinField(wx, y, wz, seed + 907, 7.5)
  const lavaBlob = triLinear(wx / 10.5, y / 6.2, wz / 10.5, seed + 1201)
  const lavaMask = triLinear(wx / 14.0, y * 0.35 / 4.5, wz / 14.0, seed + 1303)
  const deep = y < surfaceH - 10
  const veryDeep = y < surfaceH - 24
  if (veryDeep && lavaBlob > 0.78 && lavaMask > 0.72) return 'lava'
  if (gemN > 0.84 && deep) return 'ore_diamond'
  if (coalN > 0.775) return 'ore_coal'
  return 'stone'
}

export type PondSpec = {
  cx: number
  cz: number
  rx: number
  rz: number
  rot: number
  depth: number
  /** Уровень зеркала воды (Y); ниже вершины столба в центре лужи */
  waterY: number
}

function inPondEllipse(wx: number, wz: number, p: PondSpec, seed: number, i: number): boolean {
  const dx = wx - p.cx
  const dz = wz - p.cz
  const c = Math.cos(p.rot)
  const s = Math.sin(p.rot)
  const lx = dx * c + dz * s
  const lz = -dx * s + dz * c
  const warp = triLinear(wx / 7, 0, wz / 7, seed + 1200 + i) * 0.14
  return (lx * lx) / (p.rx * p.rx) + (lz * lz) / (p.rz * p.rz) <= 1 + warp
}

/** 0, 1 или 2 лужи по сиду; уровень воды берётся от высоты в центре лужи минус «заглубление». */
export function makePondSpecs(
  seed: number,
  seaLevel: number,
  sampleH: (wx: number, wz: number) => number
): PondSpec[] {
  const n = Math.floor(hash3(seed, 0, 0, 888) * 3)
  const specs: PondSpec[] = []
  for (let i = 0; i < n; i++) {
    const k = i * 17
    const cx = (hash3(seed, k, 10, 711) - 0.5) * 92
    const cz = (hash3(seed, k, 11, 711) - 0.5) * 92
    const scx = Math.round(cx)
    const scz = Math.round(cz)
    const baseH = sampleH(scx, scz)
    if (baseH <= seaLevel + 2) continue
    const rx = 18 + hash3(seed, k, 12, 711) * 28
    const rz = 14 + hash3(seed, k, 13, 711) * 26
    const rot = hash3(seed, k, 14, 711) * Math.PI * 2
    const deep = hash3(seed, k, 15, 711) > 0.36
    const depth = deep
      ? 5 + Math.floor(hash3(seed, k, 16, 711) * 14)
      : 1 + Math.floor(hash3(seed, k, 17, 711) * 2)
    const sink = 2 + Math.floor(hash3(seed, k, 18, 711) * 6)
    const waterY = baseH - sink
    specs.push({ cx, cz, rx, rz, rot, depth, waterY })
  }
  return specs
}

export function columnPondAt(
  wx: number,
  wz: number,
  surfaceH: number,
  seaLevel: number,
  seed: number,
  specs: PondSpec[]
): { depth: number; waterY: number } | null {
  if (surfaceH <= seaLevel + 2 || specs.length === 0) return null
  let maxD = 0
  let minWy = Infinity
  for (let i = 0; i < specs.length; i++) {
    const p = specs[i]
    if (!inPondEllipse(wx, wz, p, seed, i)) continue
    maxD = Math.max(maxD, p.depth)
    minWy = Math.min(minWy, Math.min(p.waterY, surfaceH))
  }
  if (minWy === Infinity || maxD < 1) return null
  return { depth: maxD, waterY: minWy }
}

export function materialAtColumn(
  wx: number,
  wz: number,
  y: number,
  surfaceH: number,
  bedrockTop: number,
  seaLevel: number,
  treeMap: Map<string, GeoMaterial>,
  seed: number,
  pond: { depth: number; waterY: number } | null
): GeoMaterial {
  const tv = treeMap.get(`${wx}|${y}|${wz}`)
  if (tv) return tv
  if (y > surfaceH) return 'air'
  if (y <= bedrockTop) return 'bedrock'
  if (pond) {
    const yLo = Math.max(bedrockTop + 1, pond.waterY - pond.depth + 1)
    if (y >= yLo && y <= pond.waterY) return 'water'
  }
  if (y === surfaceH) return surfaceH <= seaLevel + 1 ? 'sand' : 'grass'
  if (y < surfaceH && y >= surfaceH - DIRT_DEPTH) return 'dirt'
  if (y > bedrockTop && y < surfaceH - DIRT_DEPTH)
    return stoneVariant(wx, y, wz, surfaceH, seed)
  return 'stone'
}

export function computeWorldFloor(minSurfaceH: number): { worldMin: number; bedrockTop: number } {
  const worldMin = Math.min(-48, minSurfaceH - DIG_DOWN)
  return { worldMin, bedrockTop: worldMin + BEDROCK_LAYERS - 1 }
}
