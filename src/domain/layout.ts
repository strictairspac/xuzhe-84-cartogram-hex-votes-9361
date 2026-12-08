import type { PlotLayout, PlotPath } from '../core/types'

export const shades: Record<string, string> = {
  墨蓝: '#315775', 陶红: '#a9523c', 芥黄: '#ad7e25',
  苔绿: '#557648', 松灰: '#66717a', 桑紫: '#795371',
}

export function honeycomb(groups: { tiles: number; color: string }[]): PlotLayout | undefined {
  const tiles = groups.flatMap(group => Array.from({ length: group.tiles }, () => group.color))
  if (!tiles.length) return
  const radius = 14
  const inset = 1
  const width = Math.sqrt(3) * radius
  const columns = Math.min(12, Math.ceil(Math.sqrt(tiles.length * 1.6)))
  const rows = Math.ceil(tiles.length / columns)
  const paths = tiles.map((color, index): PlotPath => {
    const row = Math.floor(index / columns)
    const cells = Math.min(columns, tiles.length - row * columns)
    const withinRow = index % columns
    const column = row % 2 ? cells - 1 - withinRow : withinRow
    const x = width * (column + .5 + (row % 2 ? .5 : 0)) + inset
    const y = radius * (1 + 1.5 * row) + inset
    const points = Array.from({ length: 6 }, (_, corner): [number, number] => {
      const angle = (60 * corner - 90) * Math.PI / 180
      return [x + (radius - inset) * Math.cos(angle), y + (radius - inset) * Math.sin(angle)]
    })
    return { points, color: shades[color] ?? '#66717a', filled: true }
  })
  return { width: width * (columns + .5) + inset * 2, height: radius * (2 + 1.5 * (rows - 1)) + inset * 2, paths }
}
