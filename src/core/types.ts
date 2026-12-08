export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string }
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type PlotBlock = { x: number; y: number; width: number; height: number; label?: string; tone?: Tone }
export type PlotPath = { points: [number, number][]; tone?: Tone; color?: string; filled?: boolean; stroke?: string; strokeWidth?: number; label?: string; labelX?: number; labelY?: number; labelSize?: number }
export type PlotLabel = { x: number; y: number; text: string; size?: number; color?: string }
export type PlotLayout = { width: number; height: number; blocks?: PlotBlock[]; paths?: PlotPath[]; labels?: PlotLabel[] }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack'; layout?: PlotLayout }
export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot; wall?: WallPlan }
export type Parameters = Record<string, InputValue>

/** 类目在两层配平中的逐项台账（类目层为物理格号权威层） */
export type WallCategory = {
  id: string
  name: string
  unitName: string
  /** 沿讲解路线的铺格序号（1 起，仅用于稳定排序） */
  routeOrder: number
  visits: number
  tone: string
  color: string
  /** 按全墙人次计算的理论格数 = visits * size / total */
  quota: number
  floor: number
  /** 最大余数法使用的整数余数（visits * size % total） */
  remainder: number
  remainderFraction: number
  /** 向下取整后参与余格补足的名次（1 起；未获补为 null） */
  tailRank: number | null
  tailAwarded: boolean
  /** 最大余数补足后的格数 */
  lrCount: number
  /** 小类保底转移后的终稿格数 */
  count: number
  /** 终稿对应的墙格号范围（含端点；0 表示未铺格） */
  start: number
  end: number
  /** 保底阶段转入/转出格数 */
  guaranteeIn: number
  guaranteeOut: number
  transferCounterpart?: string
  /** 终稿相对理论份额的偏差 */
  deviation: number
  note: string
}

/** 单元片区：连续、不穿插，格号范围由类目终稿沿路线归并 */
export type WallUnit = {
  name: string
  order: number
  visits: number
  color: string
  /** 单元层按单元人次（分母同为全墙总人次）的理论格数 */
  quota: number
  floor: number
  remainderFraction: number
  /** 单元层最大余数法参照分配（不直接切格） */
  lrCount: number
  start: number
  end: number
  count: number
  categories: WallCategory[]
}

/** 墙上的一个实际格位（蛇形路线序号即格号） */
export type WallCell = {
  no: number
  unitName: string
  categoryId: string
  categoryName: string
  tone: string
  color: string
}

export type TailTransfer = {
  fromCategory: string
  fromUnit: string
  toCategory: string
  toUnit: string
  cells: number
  donorDeviation: number
  reason: string
}

export type LedgerRow = { label: string; detail: string; tone: Tone }

/** 一面墙的完整排样：页面、快照与导出凭证共用同一份数据 */
export type WallPlan = {
  size: number
  totalVisits: number
  minimum: number
  /** 类目格数的分母口径，题目规定为全墙人次 */
  denominatorBasis: string
  /** 单元沿讲解路线的顺序 */
  route: string[]
  units: WallUnit[]
  /** 按路线顺序排列的类目台账 */
  categories: WallCategory[]
  cells: WallCell[]
  /** 类目层向下取整后待补的余格数 */
  categoryPool: number
  /** 单元层参照分配的余格数 */
  unitPool: number
  unitReference: { name: string; visits: number; quota: number; floor: number; remainderFraction: number; lrCount: number }[]
  transfers: TailTransfer[]
  /** 尾数归层裁决的完整文字说明 */
  tailDecision: string
  ledger: LedgerRow[]
}

export type Role = 'operator' | 'reviewer' | 'reader'
export type Snapshot = { id: string; at: string; scenario: string; parameters: Parameters; inputs: string[]; batchKey?: string; result: Result }
export type Handoff = { runId: string; at: string; note: string }
export type State = { items: Item[]; runs: Snapshot[]; handoffs: Handoff[]; role: Role }
