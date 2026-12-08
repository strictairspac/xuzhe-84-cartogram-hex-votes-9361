import { chromium } from '/usr/local/lib/node_modules/@playwright/test/node_modules/playwright/index.mjs'
import fs from 'node:fs/promises'
import path from 'node:path'

const BASE = 'http://127.0.0.1:18868'
const OUT = '/workspace/deliverables'
const REPORT = '/tmp/wall/main-report.json'
const STORAGE_KEY = 'xuzhe-84-cartogram-hex-votes:workspace:v1'

const expectedUnits = [
  { unit: '手作单元', range: '1-15', count: 15, visits: 168 },
  { unit: '街区单元', range: '16-21', count: 6, visits: 77 },
  { unit: '陈列单元', range: '22-24', count: 3, visits: 33 },
]
const expectedCats = [
  { cat: '旧物修补', range: '1-10', count: 10, visits: 116 },
  { cat: '线画练习', range: '11-14', count: 4, visits: 48 },
  { cat: '纸绳绕结', range: '15-15', count: 1, visits: 4 },
  { cat: '手绘地卡', range: '16-21', count: 6, visits: 77 },
  { cat: '展签刻字', range: '22-23', count: 2, visits: 23 },
  { cat: '走廊拼贴', range: '24-24', count: 1, visits: 10 },
]

const checks = []
function check(name, cond, detail = '') {
  checks.push({ name, ok: !!cond, detail: String(detail) })
  console.log((cond ? 'PASS' : 'FAIL') + ' · ' + name + (detail ? ' :: ' + detail : ''))
}

await fs.mkdir(OUT, { recursive: true })
const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({ viewport: { width: 1440, height: 1100 }, acceptDownloads: true })
const page = await context.newPage()
const consoleErrors = []
page.on('console', msg => { if (msg.type() === 'error') consoleErrors.push(msg.text()) })
page.on('pageerror', err => consoleErrors.push('pageerror: ' + err.message))

try {
  await page.goto(BASE + '/workbench', { waitUntil: 'networkidle' })
  await page.waitForSelector('[data-testid=run-button]', { timeout: 15000 })

  // 默认方案应为 24 格 / 保底 1
  const preset0 = await page.getAttribute('[data-testid=preset-0]', 'aria-pressed')
  const preset0Text = (await page.textContent('[data-testid=preset-0]')).replace(/\s+/g, ' ').trim()
  check('默认选中 24格六角展墙 预设', preset0 === 'true' && preset0Text.includes('24格六角展墙'), preset0Text)
  const sizeValue = await page.inputValue('input[name=size]')
  const minValue = await page.inputValue('input[name=minimum]')
  check('参数为 size=24 minimum=1', sizeValue === '24' && minValue === '1', `size=${sizeValue} minimum=${minValue}`)
  const checkedBoxes = await page.$$eval('.checklist input[type=checkbox]', boxes => boxes.filter(b => b.checked).length)
  check('6 条记录全部勾选', checkedBoxes === 6, `checked=${checkedBoxes}`)

  // 第一次演算
  await page.click('[data-testid=run-button]')
  await page.waitForSelector('[data-testid=wall-plan]', { timeout: 15000 })
  await page.waitForFunction(() => document.querySelector('[data-testid=result] h2')?.textContent?.includes('蜂窝格已配平'), null, { timeout: 10000 })

  const headline = (await page.textContent('[data-testid=result] h2')).trim()
  check('结论 headline = 蜂窝格已配平', headline === '蜂窝格已配平', headline)

  const units = await page.$$eval('[data-testid=unit-ruler] .unit-segment', els => els.map(e => ({
    unit: e.dataset.unit, range: e.dataset.range, count: Number(e.dataset.count),
  })))
  check('单元色带范围与题面一致', JSON.stringify(units) === JSON.stringify(expectedUnits.map(({ unit, range, count }) => ({ unit, range, count }))), JSON.stringify(units))

  const rows = await page.$$eval('.wall-table tbody tr', trs => trs.map(tr => ({
    cat: tr.dataset.category, range: tr.dataset.categoryRange, count: Number(tr.dataset.categoryCount),
  })))
  check('类目格号/格数与配平结果一致', JSON.stringify(rows) === JSON.stringify(expectedCats.map(({ cat, range, count }) => ({ cat, range, count }))), JSON.stringify(rows))

  const cellNos = await page.$$eval('svg text.cell-no', ts => ts.map(t => t.textContent))
  check('六角墙图标注 1–24 共 24 个格号', cellNos.length === 24 && cellNos.map(Number).join(',') === Array.from({ length: 24 }, (_, i) => i + 1).join(','), cellNos.join(','))

  const decision = await page.textContent('[data-testid=tail-decision]')
  check('尾数归层裁决写明类目层权威与转移', decision.includes('铺格只认类目层') && decision.includes('手绘地卡') && decision.includes('纸绳绕结') && decision.includes('格 1–15'), decision.slice(0, 120) + '...')

  const ledgerCount = await page.$$eval('[data-testid=tail-ledger] li', lis => lis.length)
  check('尾数台账条目齐全（6 类目+3 单元+口径+转移）', ledgerCount >= 11, `ledger rows=${ledgerCount}`)

  await page.screenshot({ path: '/tmp/wall/shot-workbench.png', fullPage: true })

  // 同批重跑：不新增排样
  const runsBefore = JSON.parse(await page.evaluate(k => localStorage.getItem(k), STORAGE_KEY)).runs.length
  await page.click('[data-testid=run-button]')
  await page.waitForFunction(() => document.querySelector('[data-testid=run-notice]')?.textContent?.includes('沿用上次排样'), null, { timeout: 10000 })
  const notice = (await page.textContent('[data-testid=run-notice]')).trim()
  const stateAfterRerun = JSON.parse(await page.evaluate(k => localStorage.getItem(k), STORAGE_KEY))
  check('同批重跑提示沿用既有排样', notice.includes('沿用上次排样'), notice)
  check('同批重跑 runs 数量不增加', stateAfterRerun.runs.length === runsBefore && runsBefore === 1, `before=${runsBefore} after=${stateAfterRerun.runs.length}`)
  check('重跑后 batchKey 稳定', !!stateAfterRerun.runs[0].batchKey && stateAfterRerun.runs.length === 1)

  // 切换复核员并签发
  await page.selectOption('.switch-role select', 'reviewer')
  await page.goto(BASE + '/handoff', { waitUntil: 'networkidle' })
  await page.waitForSelector('.run-choice', { timeout: 15000 })
  const note = '复核签发：24格六角墙三单元沿讲解路线连片——手作单元格1–15（旧物修补10、线画练习4、纸绳绕结1），街区单元格16–21（手绘地卡6），陈列单元格22–24（展签刻字2、走廊拼贴1）。类目按全墙278人次最大余数配平，纸绳绕结保底1格由手绘地卡最富余格转移；尾数归类目层，单元层仅作对照。'
  await page.fill('textarea', note)
  await page.click('button:has-text("签发铺色凭证")')
  await page.waitForSelector('.signed-note', { timeout: 10000 })
  const signedPillCount = await page.locator('.pill.good', { hasText: '已签发' }).count()
  check('签发后状态为已签发', signedPillCount >= 1, `good pills=${signedPillCount}`)
  await page.screenshot({ path: '/tmp/wall/shot-handoff.png', fullPage: true })

  // 导出凭证（真实下载）
  const downloadPromise = page.waitForEvent('download', { timeout: 15000 })
  await page.click('button:has-text("导出凭证")')
  const download = await downloadPromise
  const suggested = download.suggestedFilename()
  const voucherPath = path.join(OUT, suggested)
  await download.saveAs(voucherPath)
  await fs.copyFile(voucherPath, path.join(OUT, 'hex-wall-voucher.json'))

  const voucher = JSON.parse(await fs.readFile(path.join(OUT, 'hex-wall-voucher.json'), 'utf8'))
  const persisted = JSON.parse(await page.evaluate(k => localStorage.getItem(k), STORAGE_KEY))
  await fs.writeFile(path.join(OUT, 'workspace-state.json'), JSON.stringify(persisted, null, 2))

  check('凭证 schema 与标题', voucher.schema === 'hex-wall-voucher/v1' && voucher.workspace === '六角展板·类目格数配平', voucher.schema)
  check('凭证含签发记录', !!voucher.handoff && voucher.handoff.note === note, voucher.handoff ? voucher.handoff.at : 'null')
  const vUnits = voucher.run.result.wall.units.map(u => ({ unit: u.name, range: `${u.start}-${u.end}`, count: u.count }))
  check('凭证单元范围与页面一致', JSON.stringify(vUnits) === JSON.stringify(expectedUnits.map(({ unit, range, count }) => ({ unit, range, count }))), JSON.stringify(vUnits))
  const vCats = voucher.run.result.wall.categories.map(c => ({ cat: c.name, range: `${c.start}-${c.end}`, count: c.count }))
  check('凭证类目格数与页面一致', JSON.stringify(vCats) === JSON.stringify(expectedCats.map(({ cat, range, count }) => ({ cat, range, count }))), JSON.stringify(vCats))
  check('凭证总格数=24 且 cells 编号完整', voucher.run.result.wall.cells.length === 24 && voucher.run.result.wall.cells.every((c, i) => c.no === i + 1))
  const persistedRun = persisted.runs.find(r => r.id === voucher.run.id)
  check('凭证 run 与浏览器持久化快照同 id 同内容', !!persistedRun && JSON.stringify(persistedRun.result.wall) === JSON.stringify(voucher.run.result.wall), `runId=${voucher.run.id}`)
  check('持久化状态含 1 份签发', persisted.handoffs.length === 1 && persisted.handoffs[0].runId === voucher.run.id)
  check('页面无 console error', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '))

  const report = {
    ok: checks.every(c => c.ok),
    runId: voucher.run.id,
    voucherFile: path.join(OUT, suggested),
    canonicalVoucher: path.join(OUT, 'hex-wall-voucher.json'),
    suggestedFilename: suggested,
    checks,
    plan: { units: vUnits, categories: vCats, tailDecision: voucher.run.result.wall.tailDecision, transfers: voucher.run.result.wall.transfers },
    consoleErrors,
  }
  await fs.writeFile(REPORT, JSON.stringify(report, null, 2))
  console.log('\nREPORT', REPORT, 'ok=', report.ok)
  if (!report.ok) process.exitCode = 1
} catch (err) {
  console.error('E2E FATAL', err)
  await page.screenshot({ path: '/tmp/wall/shot-fatal.png', fullPage: true }).catch(() => {})
  await fs.writeFile(REPORT, JSON.stringify({ ok: false, fatal: String(err && err.stack || err), checks, consoleErrors }, null, 2))
  process.exitCode = 2
} finally {
  await browser.close()
}
