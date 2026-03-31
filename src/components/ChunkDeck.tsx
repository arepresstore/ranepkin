import { useMemo, useRef } from 'react'
import { CubeGeometry } from '@luma.gl/engine'
import DeckGL from '@deck.gl/react'
import { COORDINATE_SYSTEM, OrbitView, type Layer } from '@deck.gl/core'
import { SimpleMeshLayer } from '@deck.gl/mesh-layers'
import { PathLayer } from '@deck.gl/layers'

import type { ChunkHeightData, ColumnDatum } from '../types/chunk'
import { chunkOutlinePaths } from '../lib/columns'

const view = new OrbitView({ orbitAxis: 'Y', fovy: 50 })
const cube = new CubeGeometry()

const mat = {
  ambient: 0.96,
  diffuse: 0.04,
  shininess: 0,
  specularColor: [0, 0, 0] as [number, number, number],
}

const DEFAULT_ORBIT = {
  target: [8, 32, 8] as [number, number, number],
  zoom: -1.2,
  rotationOrbit: 30,
  rotationX: 40,
}

function fitColumns(columns: ColumnDatum[]) {
  if (!columns.length) return DEFAULT_ORBIT
  let sx = 0
  let sz = 0
  let ymin = Infinity
  let ymax = -Infinity
  let xz = 0
  for (const c of columns) {
    sx += c.position[0]
    sz += c.position[2]
    ymin = Math.min(ymin, c.position[1] - c.scale[1])
    ymax = Math.max(ymax, c.position[1] + c.scale[1])
    xz = Math.max(xz, c.scale[0] * 2, c.scale[2] * 2)
  }
  const n = columns.length
  const span = Math.max(48, xz * 6, Math.cbrt(n) * 14)
  return {
    target: [sx / n, (ymin + ymax) / 2, sz / n] as [number, number, number],
    zoom: -Math.log2(span / 90),
    rotationOrbit: 35,
    rotationX: 35,
  }
}

type Props = {
  columns: ColumnDatum[]
  chunks: ChunkHeightData[]
  baseY: number
  showOutlines: boolean
}

export function ChunkDeck({ columns, chunks, baseY, showOutlines }: Props) {
  const outlines = useMemo(
    () => (showOutlines ? chunkOutlinePaths(chunks, baseY) : []),
    [showOutlines, chunks, baseY]
  )

  // Один раз подогнать камеру под данные; дальше OrbitController сам хранит target/zoom/поворот.
  const initialSaved = useRef<typeof DEFAULT_ORBIT | null>(null)
  if (columns.length && initialSaved.current === null) {
    initialSaved.current = fitColumns(columns)
  }

  const layers = useMemo((): Layer[] => {
    const solid = columns.filter((d) => !d.translucent)
    const leaves = columns.filter((d) => d.translucent)
    const list: Layer[] = [
      new SimpleMeshLayer<ColumnDatum>({
        id: 'solid',
        coordinateSystem: COORDINATE_SYSTEM.CARTESIAN,
        mesh: cube,
        data: solid,
        getPosition: (d) => d.position,
        getScale: (d) => d.scale,
        getOrientation: [0, 0, 0],
        getColor: (d) => d.fillColor,
        material: mat,
      }),
    ]
    if (leaves.length) {
      list.push(
        new SimpleMeshLayer<ColumnDatum>({
          id: 'leaves',
          coordinateSystem: COORDINATE_SYSTEM.CARTESIAN,
          mesh: cube,
          data: leaves,
          getPosition: (d) => d.position,
          getScale: (d) => d.scale,
          getOrientation: [0, 0, 0],
          getColor: (d) => d.fillColor,
          material: mat,
          parameters: {
            depthWriteEnabled: false,
            blend: true,
            blendColorSrcFactor: 'src-alpha',
            blendColorDstFactor: 'one-minus-src-alpha',
            blendAlphaSrcFactor: 'one',
            blendAlphaDstFactor: 'one-minus-src-alpha',
          },
        })
      )
    }
    if (outlines.length) {
      list.push(
        new PathLayer({
          id: 'outline',
          coordinateSystem: COORDINATE_SYSTEM.CARTESIAN,
          data: outlines,
          getPath: (d) => d.path,
          getColor: [120, 185, 255, 160],
          getWidth: 2,
          widthUnits: 'pixels',
        })
      )
    }
    return list
  }, [columns, outlines])

  return (
    <DeckGL
      views={view}
      controller={true}
      initialViewState={initialSaved.current ?? DEFAULT_ORBIT}
      layers={layers}
    />
  )
}
