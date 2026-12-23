import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { _electron as electron } from 'playwright'

const require = createRequire(import.meta.url)
const appData = await mkdtemp(join(tmpdir(), 'nexus-diag-'))
let application
const rects = async (page, pattern = '[data-widget-id]') => {
  return page.locator(pattern).evaluateAll((nodes) =>
    nodes.map((n) => ({ id: n.dataset.widgetId, ...n.getBoundingClientRect().toJSON() }))
  )
}
const overlaps = (list) => {
  const result = []
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j]
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left)
      const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
      if (ox > 1 && oy > 1) result.push(`${a.id} x ${b.id}: ${ox.toFixed(0)}x${oy.toFixed(0)}`)
    }
  }
  return result
}

try {
  application = await electron.launch({
    executablePath: require('electron'),
    args: [resolve('out/main/index.js')],
    cwd: process.cwd(),
    env: { ...process.env, NEXUS_E2E_USER_DATA: appData }
  })
  const page = await application.firstWindow({ timeout: 45_000 })
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message))
  await page.getByRole('heading', { name: 'Tableau de bord' }).waitFor({ timeout: 30_000 })
  console.log('initial', await rects(page))

  await page.getByRole('button', { name: 'Modifier' }).click()
  await page.waitForTimeout(400)
  const addBtn = page.getByRole('button', { name: 'Ajouter un widget' })
  for (let i = 0; i < 5; i++) {
    await addBtn.click()
    await page.waitForTimeout(200)
    // Choose "Appareils" (stat-devices) which has no required config
    await page.getByRole('button', { name: /Statut appareils/ }).first().click().catch(() => {})
    const submit = page.getByRole('button', { name: 'Ajouter au tableau' })
    console.log('add attempt', i, 'submit disabled?', await submit.isDisabled())
    if (await submit.isDisabled()) {
      console.log('EDITOR TEXT', (await page.locator('.fixed.inset-0').innerText()).slice(0, 900))
      break
    }
    await submit.click()
    await page.waitForTimeout(300)
    const r = await rects(page)
    console.log(`after add ${i}`, r.length, 'overlaps:', overlaps(r))
  }
  const finalRects = await rects(page)
  console.log('FINAL RECTS', JSON.stringify(finalRects, null, 2))
  console.log('FINAL OVERLAPS', overlaps(finalRects))
  const saved = await page.evaluate(() => globalThis.window.nexus.dashboards.list())
  console.log('SAVED LAYOUT', JSON.stringify(saved, null, 2))
} finally {
  if (application) await application.close().catch(() => undefined)
  await rm(appData, { recursive: true, force: true })
}
