import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  { key: 'visits', label: '参与人次', type: 'number', min: 0, max: 100000, step: 1, unit: '人次' },
  { key: 'tone', label: '绘图色', type: 'select', options: ['墨蓝', '陶红', '芥黄', '苔绿', '松灰', '桑紫'] },
]

export const seedRecords: Item[] = [
  { id: 'G01', name: '旧物修补', group: '手作单元', values: { visits: 116, tone: '墨蓝' }, note: '四场报名后的实到数。' },
  { id: 'G02', name: '手绘地卡', group: '街区单元', values: { visits: 77, tone: '陶红' }, note: '含周六步行小组。' },
  { id: 'G03', name: '线画练习', group: '手作单元', values: { visits: 48, tone: '芥黄' }, note: '使用现场登记表。' },
  { id: 'G04', name: '展签刻字', group: '陈列单元', values: { visits: 23, tone: '苔绿' }, note: '体验工作坊。' },
  { id: 'G05', name: '走廊拼贴', group: '陈列单元', values: { visits: 10, tone: '松灰' }, note: '小桌联展资料。' },
  { id: 'G06', name: '纸绳绕结', group: '手作单元', values: { visits: 4, tone: '桑紫' }, note: '本次仅开放单场。' },
]
