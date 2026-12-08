import type {
  Item, Parameters, Result, WallCategory, WallPlan, WallUnit, LedgerRow, TailTransfer,
} from '../core/types'
import { wallHexLayout, toneColor } from './layout'

type Entry = {
  item: Item
  order: number
  weight: number
  quota: number
  remainder: number
  tiles: number
  lrTiles: number
  tailRank: number | null
  tailAwarded: boolean
  guaranteeIn: number
  guaranteeOut: number
  counterpart?: string
}

const round2 = (n: number) => n.toFixed(2)

/**
 * 六角展墙配平。
 *
 * 两层口径（题目约定）：
 * - 类目层：每个有记录的类目按「全墙人次」（分母为全部入选类目人次之和）算理论格数，
 *   最大余数法补足，再执行小类保底转移。类目层的终稿是物理格号的唯一权威分配。
 * - 单元层：单元格数按单元人次（同一全墙分母）做最大余数法，只产出连续片区的对照
 *   参照与尾数台账，不二次切格；单元格号范围由类目终稿沿讲解路线连续归并得到。
 *
 * 并列规则：余数（整数余数等价于小数余数）降序；同余时较高权重优先；再沿录入顺序。
 */
export function evaluate(items: Item[], parameters: Parameters): Result {
  const size = Math.trunc(Number(parameters.size))
  const minimum = Math.trunc(Number(parameters.minimum))
  const weights = items.map(item => Math.max(0, Math.trunc(Number(item.values.visits))))
  const total = weights.reduce((sum, weight) => sum + weight, 0)

  const entries: Entry[] = items.map((item, order) => {
    const weight = weights[order]
    const weighted = weight * size
    const quota = total ? weighted / total : 0
    const remainder = total ? weighted % total : 0
    return {
      item, order, weight, quota, remainder,
      tiles: Math.floor(quota),
      lrTiles: Math.floor(quota),
      tailRank: null,
      tailAwarded: false,
      guaranteeIn: 0,
      guaranteeOut: 0,
    }
  })

  const positive = entries.filter(entry => entry.weight > 0)
  const floorSum = entries.reduce((sum, entry) => sum + entry.tiles, 0)
  const categoryPool = Math.max(0, size - floorSum)

  // 类目层最大余数补足
  const byRemainder = [...positive].sort(
    (a, b) => b.remainder - a.remainder || b.weight - a.weight || a.order - b.order,
  )
  byRemainder.forEach((entry, index) => {
    if (index < categoryPool) {
      entry.tiles++
      entry.lrTiles = entry.tiles
      entry.tailAwarded = true
      entry.tailRank = index + 1
    }
  })

  // 小类保底：从超过下限、且相对理论份额最富余的类目逐格转移
  const impossible = minimum * positive.length > size
  const transfers: TailTransfer[] = []
  let transferred = 0
  if (!impossible) {
    for (const entry of positive) {
      while (entry.tiles < minimum) {
        const donor = positive
          .filter(candidate => candidate.tiles > minimum)
          .sort((a, b) => (b.tiles - b.quota) - (a.tiles - a.quota) || a.order - b.order)[0]
        if (!donor) break
        donor.tiles--
        entry.tiles++
        transferred++
        entry.guaranteeIn++
        donor.guaranteeOut++
        entry.counterpart = donor.item.name
        donor.counterpart = entry.item.name
        transfers.push({
          fromCategory: donor.item.name,
          fromUnit: donor.item.group,
          toCategory: entry.item.name,
          toUnit: entry.item.group,
          cells: 1,
          donorDeviation: donor.tiles + 1 - donor.quota,
          reason: `${entry.item.name} 理论仅 ${round2(entry.quota)} 格、取整 ${Math.floor(entry.quota)} 格，低于保底 ${minimum} 格；${donor.item.name} 终补前相对理论份额最富余（偏差 ${(donor.tiles + 1 - donor.quota).toFixed(3)} 格），逐格转出。`,
        })
      }
    }
  }

  // 讲解路线：单元按其类目在录入顺序中的首次出现排序（种子数据即 手作→街区→陈列）
  const route: string[] = []
  for (const entry of entries) {
    if (!route.includes(entry.item.group)) route.push(entry.item.group)
  }

  // 单元层参照分配（同一全墙分母，仅用于尾数对照，不参与切格）
  const unitRefs = route.map((name, order) => {
    const visits = entries.filter(entry => entry.item.group === name).reduce((sum, entry) => sum + entry.weight, 0)
    const weighted = visits * size
    const quota = total ? weighted / total : 0
    return { name, order, visits, quota, floor: Math.floor(quota), remainder: total ? weighted % total : 0, remainderFraction: total ? (weighted % total) / total : 0, lrCount: Math.floor(quota) }
  })
  const unitPool = Math.max(0, size - unitRefs.reduce((sum, unit) => sum + unit.floor, 0))
  const unitByRemainder = [...unitRefs].sort(
    (a, b) => b.remainder - a.remainder || b.visits - a.visits || a.order - b.order,
  )
  unitByRemainder.slice(0, unitPool).forEach(unit => { unit.lrCount = unit.floor + 1 })

  // 按路线顺序分配格号（蛇形序号 1..size），构建类目台账、单元片区与实际格位
  const wallCategories: WallCategory[] = []
  const wallUnits: WallUnit[] = []
  const cells = [] as WallPlan['cells']
  let cellNo = 0
  let routeOrder = 0

  for (const unitName of route) {
    const unitEntries = entries.filter(entry => entry.item.group === unitName)
    const ref = unitRefs.find(unit => unit.name === unitName)!
    const categories: WallCategory[] = []
    for (const entry of unitEntries) {
      routeOrder++
      const count = Math.max(0, entry.tiles)
      const start = count > 0 ? cellNo + 1 : 0
      for (let k = 0; k < count; k++) {
        cellNo++
        cells.push({
          no: cellNo,
          unitName,
          categoryId: entry.item.id,
          categoryName: entry.item.name,
          tone: String(entry.item.values.tone),
          color: toneColor(String(entry.item.values.tone)),
        })
      }
      const end = count > 0 ? cellNo : 0
      const deviation = count - entry.quota
      const note = buildCategoryNote(entry, minimum, categoryPool, total)
      const category: WallCategory = {
        id: entry.item.id,
        name: entry.item.name,
        unitName,
        routeOrder,
        visits: entry.weight,
        tone: String(entry.item.values.tone),
        color: toneColor(String(entry.item.values.tone)),
        quota: entry.quota,
        floor: Math.floor(entry.quota),
        remainder: entry.remainder,
        remainderFraction: total ? entry.remainder / total : 0,
        lrCount: entry.lrTiles,
        count,
        start,
        end,
        tailRank: entry.tailRank,
        tailAwarded: entry.tailAwarded,
        guaranteeIn: entry.guaranteeIn,
        guaranteeOut: entry.guaranteeOut,
        transferCounterpart: entry.counterpart,
        deviation,
        note,
      }
      categories.push(category)
      wallCategories.push(category)
    }
    const assigned = categories.filter(category => category.count > 0)
    const unit: WallUnit = {
      name: unitName,
      order: ref.order,
      visits: ref.visits,
      color: categories.find(category => category.count > 0)?.color ?? '#66717a',
      quota: ref.quota,
      floor: ref.floor,
      remainderFraction: ref.remainderFraction,
      lrCount: ref.lrCount,
      start: assigned.length ? Math.min(...assigned.map(category => category.start)) : 0,
      end: assigned.length ? Math.max(...assigned.map(category => category.end)) : 0,
      count: categories.reduce((sum, category) => sum + category.count, 0),
      categories,
    }
    wallUnits.push(unit)
  }

  const hidden = positive.filter(entry => !entry.tiles).length
  const tones = new Set(positive.map(entry => String(entry.item.values.tone)))
  const duplicateTone = tones.size < positive.length

  const tailDecision = buildTailDecision({
    size, total, minimum, categoryPool, unitPool,
    byRemainder: byRemainder.map(entry => ({ name: entry.item.name, rank: entry.tailRank, fraction: total ? entry.remainder / total : 0, awarded: entry.tailAwarded })),
    transfers, units: wallUnits, unitRefs, impossible,
  })
  const ledger = buildLedger(wallCategories, wallUnits, unitRefs, transfers, categoryPool, unitPool, minimum)

  const wall: WallPlan = {
    size,
    totalVisits: total,
    minimum,
    denominatorBasis: `全墙 ${total} 人次`,
    route,
    units: wallUnits,
    categories: wallCategories,
    cells,
    categoryPool,
    unitPool,
    unitReference: unitRefs.map(unit => ({
      name: unit.name, visits: unit.visits, quota: unit.quota, floor: unit.floor,
      remainderFraction: unit.remainderFraction, lrCount: unit.lrCount,
    })),
    transfers,
    tailDecision,
    ledger,
  }

  const rangeLine = wallUnits
    .filter(unit => unit.count > 0)
    .map(unit => `${unit.name} 格 ${unit.start}–${unit.end}（${unit.count} 格）`)
    .join('；')

  const headline = !positive.length ? '等待读取类目人次'
    : impossible ? '格数不足以保底'
    : hidden ? `${hidden} 个有参与记录的类目未显格`
    : duplicateTone ? '各类已落格，需区分同色类目'
    : '蜂窝格已配平'

  const summary = !positive.length
    ? '请先在「类目人次」中准备记录，或在工作台勾选输入记录。'
    : impossible
      ? `保底需要 ${minimum * positive.length} 格，超过墙面 ${size} 格，已保留最大余数原始分配，请调大格数或下调保底。`
      : `非空类目 ${positive.length} 个、全墙 ${total} 人次，${size} 格铺满且总和刚好。格号沿讲解路线蛇形连排：${rangeLine}。尾数裁决见下方「尾数归层台账」，凭证与本页同源。${duplicateTone ? '相同颜色的类目请在展签上分别标明。' : ''}`

  return {
    headline,
    summary,
    metrics: [
      { label: '已铺格数', value: `${positive.length ? cellNo : 0} / ${size}`, detail: `总人次 ${total} · ${positive.length} 个非空类目` },
      { label: '单元连排', value: `${wallUnits.filter(unit => unit.count > 0).length} 片连续`, detail: rangeLine || '暂无单元落格' },
      { label: '保底转移', value: `${transferred} 格`, detail: impossible ? `保底至少需 ${minimum * positive.length} 格` : `每类下限 ${minimum} 格` },
      { label: '未显格类目', value: `${hidden} 个`, detail: '参与人次大于零、占格为零' },
    ],
    findings: wallCategories.map(category => ({
      id: category.id,
      title: category.name,
      detail: `${category.tone} · ${category.visits} 人次 · 全墙理论 ${round2(category.quota)} 格 · 实得 ${category.count} 格 · 格 ${category.start || '—'}–${category.end || '—'}`,
      value: `${category.count} 格`,
      tone: !category.visits ? 'neutral' : category.count && category.count >= minimum ? 'good' : 'warn',
    })),
    plot: {
      title: '展墙铺色与格号（蛇形路线）',
      unit: '格',
      variant: 'matrix',
      marks: wallCategories.map(category => ({ label: category.name, value: category.count, limit: category.quota, group: category.unitName })),
      layout: wallHexLayout(cells),
    },
    wall,
  }
}

function buildCategoryNote(entry: Entry, minimum: number, pool: number, total: number): string {
  const parts: string[] = []
  parts.push(`理论 ${entry.quota.toFixed(2)} 格，向下取整 ${Math.floor(entry.quota)}`)
  if (entry.tailAwarded && entry.tailRank !== null) {
    parts.push(`小数余数第 ${entry.tailRank} 位，补余 +1（余格池 ${pool}）`)
  } else if (entry.weight > 0 && total > 0) {
    parts.push(`余数占比 ${(entry.remainder / total).toFixed(4)}，未获补余`)
  }
  if (entry.guaranteeIn > 0) parts.push(`保底受助 +${entry.guaranteeIn}（由 ${entry.counterpart} 转入）`)
  if (entry.guaranteeOut > 0) parts.push(`保底捐助 -${entry.guaranteeOut}（转给 ${entry.counterpart}）`)
  if (entry.tiles === 0 && minimum > 0) parts.push('终稿为 0，未显格')
  return parts.join('；')
}

function buildTailDecision(args: {
  size: number; total: number; minimum: number; categoryPool: number; unitPool: number
  byRemainder: { name: string; rank: number | null; fraction: number; awarded: boolean }[]
  transfers: TailTransfer[]; units: WallUnit[]; unitRefs: WallPlan['unitReference']; impossible: boolean
}): string {
  const { size, total, minimum, categoryPool, unitPool, byRemainder, transfers, units, unitRefs, impossible } = args
  if (!total) return '当前没有可分配的人次记录。'
  if (impossible) {
    return `格数不足以保底：${byRemainder.length} 个非空类目各需 ${minimum} 格，至少 ${minimum * byRemainder.length} 格，而墙面只有 ${size} 格。本次保留类目层最大余数的原始分配，尾数暂不做保底转移，请调大格数或下调保底后重算。`
  }
  const awardNames = byRemainder.filter(row => row.awarded).map(row => `${row.name}（余数 ${row.fraction.toFixed(4)}）`)
  const rankText = awardNames.length ? awardNames.join('、') : '无余格'
  const unitText = unitRefs.map(unit => `${unit.name} ${unit.lrCount} 格（理论 ${unit.quota.toFixed(2)}）`).join('、')
  const rangeText = units.filter(unit => unit.count > 0).map(unit => `${unit.name} 格 ${unit.start}–${unit.end} 共 ${unit.count} 格`).join('；')
  const transferText = transfers.length
    ? transfers.map(move => `${move.fromUnit}·${move.fromCategory} 转出 ${move.cells} 格给 ${move.toUnit}·${move.toCategory}`).join('；')
    : '无需跨类目转移'
  return [
    `尾数归层裁决：本题同时存在类目层与单元层两套比例尾数，铺格只认类目层。`,
    `类目格数按全墙 ${total} 人次计算（${size} 格），向下取整后余 ${categoryPool} 格，按小数余数从大到小补足（同余时高权重优先、再按录入顺序），余格归属依次为：${rankText}。`,
    `小类保底要求每个有记录类目至少 ${minimum} 格；保底调整为：${transferText}。保底转移不改变总格数。`,
    `单元层按单元人次独立做最大余数对照（余 ${unitPool} 格），参照结果为 ${unitText}；单元层尾数只用于解释片区大小，不二次切格。`,
    `最终物理格号由类目终稿沿讲解路线连续归并，单元互不穿插：${rangeText}。`,
    `因此跨层差异（如单元层参照与实际片区相差 1 格）全部来自类目层余格的保底再分配，去向已在台账逐格写明。`,
  ].join('')
}

function buildLedger(
  categories: WallCategory[],
  units: WallUnit[],
  unitRefs: WallPlan['unitReference'],
  transfers: TailTransfer[],
  categoryPool: number,
  unitPool: number,
  minimum: number,
): LedgerRow[] {
  const rows: LedgerRow[] = []
  rows.push({
    label: '口径',
    detail: `墙面 ${units.reduce((sum, unit) => sum + unit.count, 0)} 格铺满；类目分母＝全墙 ${categories.reduce((sum, category) => sum + category.visits, 0)} 人次；单元分母同为全墙总人次；每类保底 ${minimum} 格。`,
    tone: 'neutral',
  })
  for (const category of categories) {
    const tail = category.tailAwarded && category.tailRank !== null
      ? `类目余格第 ${category.tailRank} 位补入`
      : `余数 ${category.remainderFraction.toFixed(4)} 未进入前 ${categoryPool} 名`
    const guarantee = category.guaranteeIn ? `；保底受助 ${category.guaranteeIn} 格（${category.transferCounterpart} 转出）`
      : category.guaranteeOut ? `；保底捐助 ${category.guaranteeOut} 格（转给 ${category.transferCounterpart}）` : ''
    rows.push({
      label: `类目层 · ${category.name}（${category.unitName}）`,
      detail: `${category.visits} 人次 → 理论 ${category.quota.toFixed(4)} 格，取整 ${category.floor}；${tail}；LR ${category.lrCount} → 终稿 ${category.count} 格；格号 ${category.start || '—'}–${category.end || '—'}；偏差 ${category.deviation.toFixed(3)}${guarantee}。`,
      tone: category.count >= minimum ? 'good' : 'warn',
    })
  }
  for (const unit of units) {
    const ref = unitRefs.find(item => item.name === unit.name)!
    rows.push({
      label: `单元层参照 · ${unit.name}`,
      detail: `${unit.visits} 人次 → 理论 ${unit.quota.toFixed(4)} 格，取整 ${unit.floor}，余数 ${unit.remainderFraction.toFixed(4)}（单元余格池 ${unitPool}）；LR 参照 ${ref.lrCount} 格。实际连排片区 格 ${unit.start || '—'}–${unit.end || '—'} 共 ${unit.count} 格（由类目终稿归并，不按单元层二次切格）。`,
      tone: 'neutral',
    })
  }
  for (const move of transfers) {
    rows.push({
      label: `保底转移 · ${move.fromCategory} → ${move.toCategory}`,
      detail: move.reason,
      tone: 'warn',
    })
  }
  return rows
}
