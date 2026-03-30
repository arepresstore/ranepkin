import { useMemo, useState } from 'react'
import { ChunkDeck } from './components/ChunkDeck'
import { chunksToColumns } from './lib/columns'
import { buildSyntheticRegion } from './lib/syntheticTerrain'

function Slider(props: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  onChange: (v: number) => void
}) {
  const { label, value, min, max, step = 1, onChange } = props
  return (
    <label className="row">
      <span className="row-top">
        {label}
        <span className="val">{value % 1 ? value.toFixed(2) : value}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} />
    </label>
  )
}

export default function App() {
  const [seed, setSeed] = useState(42)
  const [radius, setRadius] = useState(2)
  const [amp, setAmp] = useState(48)
  const [sea, setSea] = useState(64)
  const [step, setStep] = useState(1)
  const [heat, setHeat] = useState(false)
  const [fill, setFill] = useState(0.96)
  const [yScale, setYscale] = useState(1)
  const [lines, setLines] = useState(true)

  const chunks = useMemo(
    () =>
      buildSyntheticRegion({
        centerChunkX: 0,
        centerChunkZ: 0,
        radius,
        seed,
        verticalScale: amp,
        seaLevel: sea,
      }),
    [radius, seed, amp, sea]
  )

  const { columns, baseY } = useMemo(
    () =>
      chunksToColumns(chunks, {
        step,
        colorMode: heat ? 'heatmap' : 'terrain',
        seaLevel: sea,
        seed,
        blockWidth: fill * step,
        verticalScale: yScale,
      }),
    [chunks, step, heat, sea, seed, fill, yScale]
  )

  return (
    <div className="layout">
      <aside className="panel">
        <h1>Chunk viewer</h1>
        <p className="muted">Демо: чанк 16×16, высота в массиве z·16+x</p>

        <Slider label="Сид" value={seed} min={0} max={99999} onChange={setSeed} />
        <Slider label="Радиус чанков" value={radius} min={0} max={6} step={1} onChange={setRadius} />
        <Slider label="Рельеф" value={amp} min={8} max={96} onChange={setAmp} />
        <Slider label="Уровень моря" value={sea} min={16} max={120} onChange={setSea} />

        <hr />
        <Slider label="Шаг сетки" value={step} min={1} max={4} step={1} onChange={setStep} />
        <Slider label="Ширина блока" value={fill} min={0.88} max={1} step={0.02} onChange={setFill} />
        <Slider label="Масштаб Y" value={yScale} min={0.25} max={2} step={0.05} onChange={setYscale} />
        <label className="check">
          <input type="checkbox" checked={lines} onChange={(e) => setLines(e.target.checked)} />
          Границы чанков
        </label>
        <label className="check">
          <input type="checkbox" checked={heat} onChange={(e) => setHeat(e.target.checked)} />
          Тепловая карта
        </label>
      </aside>
      <div className="canvas">
        <ChunkDeck
          remountKey={`${seed}-${radius}-${amp}-${sea}`}
          columns={columns}
          chunks={chunks}
          baseY={baseY}
          showOutlines={lines}
        />
      </div>
    </div>
  )
}
