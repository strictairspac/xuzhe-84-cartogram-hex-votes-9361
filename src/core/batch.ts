import type { Item, Parameters } from './types'

/**
 * 同批记录指纹：方案名 + 演算参数 + 入选记录的标识与内容。
 * 同一批数据（含人次、配色、分组）重复演算时指纹一致，
 * 工作区据此复用既有排样快照，保证「重跑不新增排样」。
 */
export function batchFingerprint(scenario: string, parameters: Parameters, items: Item[]): string {
  const normalizedParameters = Object.fromEntries(
    Object.entries(parameters)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => [key, typeof value === 'number' ? Math.trunc(value) : String(value).trim()]),
  )
  const payload = JSON.stringify({
    scenario: scenario.trim(),
    parameters: normalizedParameters,
    records: items.map(item => [
      item.id,
      item.name.trim(),
      item.group.trim(),
      item.values.visits,
      item.values.tone,
    ]),
  })
  // FNV-1a 32 位稳定哈希
  let hash = 0x811c9dc5
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  const digest = (hash >>> 0).toString(16).padStart(8, '0')
  return `batch-${digest}-${items.map(item => item.id).join('+')}`
}
