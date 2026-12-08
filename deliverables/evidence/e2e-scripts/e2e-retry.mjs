import { chromium } from '/usr/local/lib/node_modules/@playwright/test/node_modules/playwright/index.mjs'
import fs from 'node:fs/promises'

const BASE = 'http://127.0.0.1:18868'
const KEY = 'xuzhe-84-cartogram-hex-votes:workspace:v1'
const checks = []
function check(name, cond, detail = '') {
  checks.push({ name, ok: !!cond, detail: String(detail) })
  console.log((cond ? 'PASS' : 'FAIL') + ' · ' + name + (detail ? ' :: ' + detail : ''))
}

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } })
// 注入：第一次写工作区存储时抛错，模拟保存失败；之后恢复正常
await context.addInitScript((storageKey) => {
  const origSet = Storage.prototype.setItem
  let armed = true
  Storage.prototype.setItem = function (key, value) {
    if (armed && String(key).includes(storageKey)) {
      armed = false
      throw new DOMException('模拟 localStorage 写入失败', 'QuotaExceededError')
    }
    return origSet.call(this, key, value)
  }
}, KEY)
const page = await context.newPage()
const errors = []
page.on('pageerror', e => errors.push(e.message))

try {
  await page.goto(BASE + '/workbench', { waitUntil: 'networkidle' })
  await page.waitForSelector('[data-testid=run-button]')

  await page.click('[data-testid=run-button]')
  await page.waitForSelector('[data-testid=save-retry]', { timeout: 10000 })
  const errText = (await page.textContent('[data-testid=run-error]')).replace(/\s+/g, ' ').trim()
  check('保存失败时显示错误与重试条', errText.includes('浏览器无法保存') && (await page.locator('[data-testid=save-retry]').isVisible()), errText.slice(0, 80))

  const storedDuringFailure = await page.evaluate(k => localStorage.getItem(k), KEY)
  check('失败时未落盘（进度只在待重试队列）', storedDuringFailure === null, String(storedDuringFailure).slice(0, 40))
  check('失败后页面仍保留本次排样数据对象（按钮区可重试）', await page.locator('[data-testid=save-retry] button', { hasText: '重试保存' }).count() === 1)

  // 点击全局重试条：原样写回上次状态
  await page.click('[data-testid=save-retry] button:has-text("重试保存")')
  await page.waitForSelector('[data-testid=wall-plan]', { timeout: 10000 })
  await page.waitForFunction(() => !document.querySelector('[data-testid=save-retry]'), null, { timeout: 10000 })
  const state1 = JSON.parse(await page.evaluate(k => localStorage.getItem(k), KEY))
  check('重试后落盘且只有 1 份排样', state1.runs.length === 1, `runs=${state1.runs.length}`)
  const units = state1.runs[0].result.wall.units.map(u => `${u.name}:${u.start}-${u.end}/${u.count}`).join(' ')
  check('接回的进度就是 24 格目标方案', units === '手作单元:1-15/15 街区单元:16-21/6 陈列单元:22-24/3', units)

  // 重试成功后再点一次运行：同批去重
  await page.click('[data-testid=run-button]')
  await page.waitForFunction(() => document.querySelector('[data-testid=run-notice]')?.textContent?.includes('沿用上次排样'), null, { timeout: 10000 })
  const state2 = JSON.parse(await page.evaluate(k => localStorage.getItem(k), KEY))
  check('重试接回后同批重跑仍不新增', state2.runs.length === 1 && state2.runs[0].id === state1.runs[0].id, `sameId=${state2.runs[0].id === state1.runs[0].id}`)

  // 刷新页面：从浏览器存储恢复，排样仍在
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('[data-testid=wall-plan]', { timeout: 15000 })
  const reloadRanges = await page.$$eval('[data-testid=unit-ruler] .unit-segment', els => els.map(e => `${e.dataset.unit}:${e.dataset.range}`).join(' '))
  check('刷新后保留上次进度与格号范围', reloadRanges === '手作单元:1-15 街区单元:16-21 陈列单元:22-24', reloadRanges)

  // 交接页历史只有一份演算
  await page.goto(BASE + '/handoff', { waitUntil: 'networkidle' })
  await page.waitForSelector('.run-choice', { timeout: 15000 })
  const historyCount = await page.locator('.run-choice').count()
  check('交接页演算历史仅 1 条（重跑未新增排样）', historyCount === 1, `history=${historyCount}`)

  check('全过程无未捕获页面错误', errors.length === 0, errors.slice(0, 3).join(' | '))
  await page.screenshot({ path: '/tmp/wall/shot-retry-recovered.png', fullPage: false })

  const report = { ok: checks.every(c => c.ok), checks, errors }
  await fs.writeFile('/tmp/wall/retry-report.json', JSON.stringify(report, null, 2))
  console.log('\nRETRY REPORT ok=', report.ok)
  if (!report.ok) process.exitCode = 1
} catch (err) {
  console.error('RETRY E2E FATAL', err)
  await page.screenshot({ path: '/tmp/wall/shot-retry-fatal.png', fullPage: true }).catch(() => {})
  await fs.writeFile('/tmp/wall/retry-report.json', JSON.stringify({ ok: false, fatal: String(err && err.stack || err), checks, errors }, null, 2))
  process.exitCode = 2
} finally {
  await browser.close()
}
