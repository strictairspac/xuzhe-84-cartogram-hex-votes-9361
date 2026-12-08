import type { Item, Parameters, Result } from '../core/types'
import { honeycomb } from './layout'

export function evaluate(items: Item[], parameters: Parameters): Result {
  const size = Math.trunc(Number(parameters.size))
  const minimum = Math.trunc(Number(parameters.minimum))
  const inputs = items.map(item => ({ item, weight: Math.max(0, Math.trunc(Number(item.values.visits))) }))
  const total = inputs.reduce((sum, entry) => sum + entry.weight, 0)
  const allocations = inputs.map(({ item, weight }, order) => {
    const weighted = weight * size
    const quota = total ? weighted / total : 0
    const remainder = total ? weighted % total : 0
    return { item, weight, order, quota, remainder, tiles: Math.floor(quota) }
  })
  const positive = allocations.filter(entry => entry.weight > 0)
  const byRemainder = [...positive].sort((a, b) => b.remainder - a.remainder || b.weight - a.weight || a.order - b.order)
  const remaining = size - positive.reduce((sum, entry) => sum + entry.tiles, 0)
  for (const entry of byRemainder.slice(0, remaining)) entry.tiles++

  const impossible = minimum * positive.length > size
  let transferred = 0
  if (!impossible) {
    for (const entry of positive) {
      while (entry.tiles < minimum) {
        const donor = positive.filter(candidate => candidate.tiles > minimum)
          .sort((a, b) => (b.tiles - b.quota) - (a.tiles - a.quota) || a.order - b.order)[0]
        if (!donor) break
        donor.tiles--
        entry.tiles++
        transferred++
      }
    }
  }

  const hidden = positive.filter(({ tiles }) => !tiles).length
  const colors = new Set(positive.map(entry => entry.item.values.tone))
  const duplicateTone = colors.size < positive.length
  const numbered = (n: number) => n.toFixed(2)
  const headline = !positive.length ? '等待读取类目人次'
    : impossible ? '格数不足以保底'
    : hidden ? `${hidden} 个有参与记录的类目未显格`
    : duplicateTone ? '各类已落格，需区分同色类目'
    : '蜂窝格已配平'
  return {
    headline,
    summary: `非空类目 ${positive.length} 个。正值人次按权重分摊，保底调整后总格数不变。蜂窝图按记录顺序蛇形铺色。${duplicateTone ? '相同颜色的类目请在展签上分别标明。' : ''}`,
    metrics: [
      { label: '已铺格数', value: `${positive.length ? size : 0} / ${size}`, detail: `总人次 ${total}` },
      { label: '保底转移', value: `${transferred} 格`, detail: impossible ? `保底至少需 ${minimum * positive.length} 格` : `非空类目下限 ${minimum} 格` },
      { label: '未显格类目', value: `${hidden} 个`, detail: '参与人次大于零、占格为零' },
    ],
    findings: allocations.map(({ item, weight, quota, tiles }) => ({
      id: item.id, title: item.name,
      detail: `${item.values.tone} · ${weight} 人次 · 理论 ${numbered(quota)} 格 · 偏差 ${numbered(tiles - quota)} 格`,
      value: `${tiles} 格`, tone: !weight ? 'neutral' : tiles && tiles >= minimum ? 'good' : 'warn',
    })),
    plot: {
      title: '展墙铺色与理论格', unit: '格', variant: 'matrix',
      marks: allocations.map(({ item, quota, tiles }) => ({ label: item.name, value: tiles, limit: quota })),
      layout: honeycomb(positive.map(({ item, tiles }) => ({ tiles, color: String(item.values.tone) }))),
    },
  }
}
