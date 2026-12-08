import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  { key: 'size', label: '可印展板格数', type: 'number', min: 4, max: 120, step: 1, unit: '格' },
  { key: 'minimum', label: '每个非空类目至少占', type: 'number', min: 0, max: 10, step: 1, unit: '格' },
]
export const scenarios: Scenario[] = [
  {
    name: '24格六角展墙',
    description: '本次三单元共用墙面：24 格铺满，按全墙人次配平，每类至少 1 格，单元沿路线连片。',
    values: { size: 24, minimum: 1 },
  },
  { name: '主展墙', description: '采用 36 格，各非空类目至少有一格。', values: { size: 36, minimum: 1 } },
  { name: '小桌签', description: '仅有 8 格，仍尝试为每类保留两格。', values: { size: 8, minimum: 2 } },
  { name: '原比例对照', description: '观察 12 格里会消失的小类。', values: { size: 12, minimum: 0 } },
]
