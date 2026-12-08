import type { Handoff, Snapshot } from './types'
import { meta } from './workspace'

/**
 * 导出铺色凭证 JSON。凭证中的 run 就是页面 ResultPanel/Handoff 渲染的同一份
 * Snapshot（含 result.wall 墙位方案与尾数台账），保证「导出凭证与页面一致」。
 */
export function exportHandoff(run: Snapshot, handoff?: Handoff) {
  const voucher = {
    schema: 'hex-wall-voucher/v1',
    workspace: meta.title,
    exportedAt: new Date().toISOString(),
    run,
    handoff: handoff ?? null,
  }
  const text = JSON.stringify(voucher, null, 2)
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }))
  const anchor = Object.assign(document.createElement('a'), {
    href: url,
    download: meta.slug + '-' + run.id.slice(0, 8) + '.json',
  })
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return voucher
}
