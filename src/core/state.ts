import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { readState, writeState } from './storage'
import { evaluate } from '../domain/analysis'
import { validateFields } from './validation'
import { batchFingerprint } from './batch'
import type { Item, Parameters, Role, Snapshot, State } from './types'

export type RunOutcome = { error: string; run?: Snapshot; reused: boolean }
type PendingCommit = { next: State; label: string; reason: string }

export function createWorkspace() {
  let current: State = readState() ?? { items: structuredClone(seedRecords), runs: [], handoffs: [], role: 'operator' }
  const observers = new Set<() => void>()
  /** 最近一次保存失败、尚未落盘的完整状态；重试时原样写回，接回上次进度 */
  let pending: PendingCommit | null = null

  function notify() {
    for (const refresh of observers) refresh()
  }

  function commit(next: State, label = '保存工作区'): string {
    const error = writeState(next)
    if (!error) {
      current = next
      pending = null
      notify()
      return ''
    }
    pending = { next, label, reason: error }
    notify()
    return error
  }

  return {
    state: () => current,
    pending: () => (pending ? { label: pending.label, reason: pending.reason } : null),
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    /** 保存失败后重试：把上次未写成功的状态原样提交，沿用同一批排样与签发引用 */
    retryPending(): string {
      if (!pending) return ''
      const error = writeState(pending.next)
      if (!error) {
        current = pending.next
        pending = null
        notify()
        return ''
      }
      pending = { ...pending, reason: error }
      notify()
      return error
    },
    role(role: Role) { return commit({ ...current, role }, '切换演示身份') },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      if (!item.id) return commit({ ...current, items: [...current.items, { ...item, id: crypto.randomUUID() }] }, '保存录入记录')
      return commit({ ...current, items: current.items.map(existing => existing.id === item.id ? item : existing) }, '更新录入记录')
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      return commit({ ...current, items: current.items.filter(item => item.id !== id) }, '删除录入记录')
    },
    run(parameters: Parameters, scenario: string, selected: string[]): RunOutcome {
      if (current.role === 'reader') return { error: '访客仅可查看已有结论。', reused: false }
      const items = current.items.filter(item => selected.includes(item.id))
      if (!items.length) return { error: '请至少选择一条记录。', reused: false }
      const error = validateFields(controls, parameters)
      if (error) return { error, reused: false }
      try {
        // 同批记录（含参数、方案与记录内容指纹）重跑：沿用既有排样快照，不新增排样
        const batchKey = batchFingerprint(scenario, parameters, items)
        const existing = current.runs.find(run => run.batchKey === batchKey)
        if (existing) return { error: '', run: existing, reused: true }

        const run: Snapshot = {
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          scenario,
          parameters: { ...parameters },
          inputs: items.map(item => item.name + ' · ' + item.id),
          batchKey,
          result: evaluate(items, parameters),
        }
        const commitError = commit({ ...current, runs: [run, ...current.runs] }, '保存演算排样')
        if (commitError) return { error: commitError, run, reused: false }
        return { error: '', run, reused: false }
      } catch {
        return { error: '演算未完成，请检查当前输入和参数。', reused: false }
      }
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      if (!current.runs.some(run => run.id === runId)) return '这份演算记录已经不存在。'
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...current.handoffs]
      return commit({ ...current, handoffs }, '签发铺色凭证')
    },
  }
}

export const workspace = createWorkspace()
