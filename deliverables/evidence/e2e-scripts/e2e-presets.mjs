import { chromium } from '/usr/local/lib/node_modules/@playwright/test/node_modules/playwright/index.mjs'
import fs from 'node:fs/promises'

const BASE = 'http://127.0.0.1:18868'
const checks = []
function check(name, cond, detail = '') {
  checks.push({ name, ok: !!cond, detail: String(detail) })
  console.log((cond ? 'PASS' : 'FAIL') + ' · ' + name + (detail ? ' :: ' + detail : ''))
}

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } })
const page = await context.newPage()
const errors = []
page.on('pageerror', e => errors.push(e.message))

try {
  await page.goto(BASE + '/workbench', { waitUntil: 'networkidle' })
  await page.waitForSelector('[data-testid=run-button]')

  // 预设 1：主展墙 36 / min1
  await page.click('[data-testid=preset-1]')
  check('切到主展墙预设参数 36/1', (await page.inputValue('input[name=size]')) === '36' && (await page.inputValue('input[name=minimum]')) === '1')
  await page.click('[data-testid=run-button]')
  await page.waitForSelector('[data-testid=wall-plan]')
  let s = JSON.parse(await page.evaluate(() => localStorage.getItem('xuzhe-84-cartogram-hex-votes:workspace:v1')))
  let run = s.runs[0]
  check('36 格方案总和=36 且六类均显格', run.result.wall.cells.length === 36 && run.result.wall.categories.every(c => c.count >= 1),
    run.result.wall.categories.map(c => `${c.name}=${c.count}`).join(','))
  check('36 格 headline 配平', run.result.headline === '蜂窝格已配平', run.result.headline)

  // 预设 2：小桌签 8 / min2 → 6 类×2=12 > 8，保底不足
  await page.click('[data-testid=preset-2]')
  await page.click('[data-testid=run-button]')
  await page.waitForFunction(() => document.querySelector('[data-testid=result] h2')?.textContent?.includes('格数不足以保底'), null, { timeout: 10000 })
  s = JSON.parse(await page.evaluate(() => localStorage.getItem('xuzhe-84-cartogram-hex-votes:workspace:v1')))
  run = s.runs[0]
  check('8 格 min2 触发保底不足提示', run.result.headline === '格数不足以保底' && run.result.wall.transfers.length === 0, run.result.headline)
  check('不足时保留 LR 原始分配且总和=8', run.result.wall.categories.reduce((a, c) => a + c.count, 0) === 8,
    run.result.wall.categories.map(c => `${c.name}=${c.count}`).join(','))

  // 预设 3：原比例对照 12 / min0
  await page.click('[data-testid=preset-3]')
  await page.click('[data-testid=run-button]')
  await page.waitForFunction(() => {
    const h = document.querySelector('[data-testid=result] h2')?.textContent || ''
    return h.includes('未显格') || h.includes('配平')
  }, null, { timeout: 10000 })
  s = JSON.parse(await page.evaluate(() => localStorage.getItem('xuzhe-84-cartogram-hex-votes:workspace:v1')))
  run = s.runs[0]
  const zeroCats = run.result.wall.categories.filter(c => c.count === 0).map(c => c.name)
  check('12 格严格比例总和=12', run.result.wall.categories.reduce((a, c) => a + c.count, 0) === 12)
  check('12 格 min0 下小类可能消失且页面如实提示', run.result.headline.includes('未显格') && zeroCats.length > 0,
    `headline=${run.result.headline}; zero=[${zeroCats}]`)

  // 回到默认 24 预设再跑一次（不同参数指纹 → 新增一份，符合预期）
  await page.click('[data-testid=preset-0]')
  await page.click('[data-testid=run-button]')
  await page.waitForFunction(() => document.querySelector('[data-testid=result] h2')?.textContent?.includes('蜂窝格已配平'), null, { timeout: 10000 })
  s = JSON.parse(await page.evaluate(() => localStorage.getItem('xuzhe-84-cartogram-hex-votes:workspace:v1')))
  check('切换参数后产生新排样快照（历史多份）', s.runs.length === 4, `runs=${s.runs.length}`)

  // 访客权限：运行按钮禁用；记录页无新增按钮
  await page.selectOption('.switch-role select', 'reader')
  await page.waitForTimeout(300)
  const runDisabled = await page.locator('[data-testid=run-button]').isDisabled()
  check('访客不能运行演算（按钮禁用）', runDisabled)
  await page.goto(BASE + '/records', { waitUntil: 'networkidle' })
  const addBtn = await page.getByRole('button', { name: '新增记录' }).count()
  check('访客在类目人次页无新增入口', addBtn === 0, `add buttons=${addBtn}`)
  await page.goto(BASE + '/handoff', { waitUntil: 'networkidle' })
  const signDisabled = await page.locator('button:has-text("签发铺色凭证")').isDisabled().catch(() => true)
  const exportDisabled = await page.locator('button:has-text("导出凭证")').isDisabled().catch(() => true)
  check('访客不能签发/导出', signDisabled && exportDisabled, `sign=${signDisabled} export=${exportDisabled}`)

  check('全过程无未捕获页面错误', errors.length === 0, errors.slice(0, 3).join(' | '))
  await fs.writeFile('/tmp/wall/presets-report.json', JSON.stringify({ ok: checks.every(c => c.ok), checks, errors }, null, 2))
  console.log('\nPRESETS REPORT ok=', checks.every(c => c.ok))
  if (!checks.every(c => c.ok)) process.exitCode = 1
} catch (err) {
  console.error('PRESETS E2E FATAL', err)
  await fs.writeFile('/tmp/wall/presets-report.json', JSON.stringify({ ok: false, fatal: String(err && err.stack || err), checks, errors }, null, 2))
  process.exitCode = 2
} finally {
  await browser.close()
}
