import type { PlotLayout, PlotPath, WallCell } from '../core/types'

export const shades: Record<string, string> = {
  墨蓝: '#315775', 陶红: '#a9523c', 芥黄: '#ad7e25',
  苔绿: '#557648', 松灰: '#66717a', 桑紫: '#795371',
}

export function toneColor(tone: string) {
  return shades[tone] ?? '#66717a'
}

/** 蛇形铺格的几何参数：序号即讲解路线上的格号，奇数行反向折返 */
function cellGeometry(index: number, total: number) {
  const radius = 14
  const inset = 1
  const width = Math.sqrt(3) * radius
  const columns = Math.min(12, Math.ceil(Math.sqrt(total * 1.6)))
  const row = Math.floor(index / columns)
  const rowCount = Math.min(columns, total - row * columns)
  const withinRow = index % columns
  // 奇数行反向：完整行自然折返；末尾不完整行锚定到网格右侧，
  // 使蛇形路线从上一行右端连续接入（而不是压缩到左侧产生跳格）。
  const column = row % 2 ? columns - 1 - withinRow : withinRow
  const x = width * (column + .5 + (row % 2 ? .5 : 0)) + inset
  const y = radius * (1 + 1.5 * row) + inset
  return { radius, inset, width, columns, rows: Math.ceil(total / columns), rowCount, x, y }
}

function hexPoints(x: number, y: number, radius: number, inset: number): [number, number][] {
  return Array.from({ length: 6 }, (_, corner): [number, number] => {
    const angle = (60 * corner - 90) * Math.PI / 180
    return [x + (radius - inset) * Math.cos(angle), y + (radius - inset) * Math.sin(angle)]
  })
}

export function honeycomb(groups: { tiles: number; color: string }[]): PlotLayout | undefined {
  const tiles = groups.flatMap(group => Array.from({ length: group.tiles }, () => group.color))
  if (!tiles.length) return
  const geo = cellGeometry(0, tiles.length)
  const paths = tiles.map((color, index): PlotPath => {
    const { x, y, radius, inset } = cellGeometry(index, tiles.length)
    return { points: hexPoints(x, y, radius, inset), color: shades[color] ?? color ?? '#66717a', filled: true }
  })
  return { width: geo.width * (geo.columns + .5) + geo.inset * 2, height: geo.radius * (2 + 1.5 * (geo.rows - 1)) + geo.inset * 2, paths }
}

/** 以真实格位（含格号、单元、类目）生成六角墙图，每格一个多边形并标注格号 */
export function wallHexLayout(cells: WallCell[]): PlotLayout | undefined {
  if (!cells.length) return
  const total = cells.length
  const first = cellGeometry(0, total)
  const paths: PlotPath[] = cells.map((cell, index) => {
    const { x, y, radius, inset } = cellGeometry(index, total)
    return {
      points: hexPoints(x, y, radius, inset),
      color: cell.color,
      filled: true,
      stroke: 'rgba(255,252,244,0.92)',
      strokeWidth: 1.1,
      label: String(cell.no),
      labelX: x,
      labelY: y + 0.4,
      labelSize: 8.6,
    }
  })
  const labels = paths.map(path => ({
    x: path.labelX ?? 0,
    y: path.labelY ?? 0,
    text: path.label ?? '',
    size: path.labelSize ?? 9,
    color: '#fffaf0',
  }))
  return {
    width: first.width * (first.columns + .5) + first.inset * 2,
    height: first.radius * (2 + 1.5 * (first.rows - 1)) + first.inset * 2,
    paths,
    labels,
  }
}
