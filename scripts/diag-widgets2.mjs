import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { _electron as electron } from 'playwright'

const require = createRequire(import.meta.url)
const appData = await mkdtemp(join(tmpdir(), 'nexus-diag2-'))
let application
const rects = async (page) =>
  page.locator('[data-widget-id]').evaluateAll((nodes) =>
    nodes.map((n) => ({ id: n.dataset.widgetId, ...n.getBoundingClientRect().toJSON() }))
  )
const overlaps = (list) => {
  const out = []
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j]
    const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left)
    const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
    if (ox > 1 && oy > 1) out.push(`${a.id} x ${b.id}: ${ox.toFixed(0)}x${oy.toFixed(0)}`)
  }
  return out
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

  // Seed the exact "reglage" layout from user's real database + new items
  const seeded = await page.evaluate(() => {
    const layout = [
      { i: 'w-mxdm8fji-d5z8c', x: 0, y: 0, w: 5, h: 5, minW: 2, minH: 2, type: 'table', config: { source: 'internal', internalKey: 'devices-total', title: 'Tableau' } },
      { i: 'w-mxdm8lgx-07xqx', x: 5, y: 0, w: 3, h: 3, minW: 2, minH: 2, type: 'stat-devices', config: {} },
      { i: 'w-mxdm8p0w-5y3qm', x: 8, y: 0, w: 3, h: 3, minW: 2, minH: 2, type: 'stat-mqtt', config: {} },
      { i: 'w-mxdm8s06-q1uzj', x: 5, y: 3, w: 6, h: 6, minW: 2, minH: 2, type: 'device-status', config: {} }
    ]
    return globalThis.window.nexus.dashboards.update('dummy', { layout })
  })
  console.log('seed (expected err)', seeded)
  const list = await page.evaluate(() => globalThis.window.nexus.dashboards.list())
  const id = list.data[0].id
  const updated = await page.evaluate((id) => globalThis.window.nexus.dashboards.update(id, { layout: [
      { i: 'a', x: 0, y: 0, w: 5, h: 5, minW: 2, minH: 2, type: 'stat-devices', config: {} },
      { i: 'b', x: 5, y: 0, w: 3, h: 3, minW: 2, minH: 2, type: 'stat-mqtt', config: {} },
      { i: 'c', x: 8, y: 0, w: 3, h: 3, minW: 2, minH: 2, type: 'stat-devices', config: {} },
      { i: 'd', x: 5, y: 3, w: 6, h: 6, minW: 3, minH: 3, type: 'device-status', config: {} }
    ]}), id)
  console.log('updated', updated.ok)
  await page.reload()
  await page.getByRole('heading', { name: 'Tableau de bord' }).waitFor()
  await page.getByRole('button', { name: 'Modifier' }).click()
  await page.waitForTimeout(400)
  console.log('BEFORE', overlaps(await rects(page)))
  console.log('HANDLES', await page.locator('.react-resizable-handle').evaluateAll((ns) => ns.map((n) => n.className)))

  // Drag widget b onto widget a
  const b = page.locator('[data-widget-id="b"]')
  const boxB = await b.boundingBox()
  const boxA = await page.locator('[data-widget-id="a"]').boundingBox()
  await page.mouse.move(boxB.x + 30, boxB.y + 30)
  await page.mouse.down()
  await page.mouse.move(boxA.x + 40, boxA.y + 40, { steps: 10 })
  await page.mouse.up()
  await page.waitForTimeout(300)
  console.log('AFTER DRAG ONTO A', overlaps(await rects(page)))
  console.log('LAYOUT AFTER DRAG', JSON.stringify((await page.evaluate(() => globalThis.window.nexus.dashboards.list())).data[0].layout))

  // Resize widget a to the right with handle 'e' or 'se'
  const handle = page.locator('[data-widget-id="a"] .react-resizable-handle').first()
  const hb = await handle.boundingBox()
  console.log('HANDLE BOX', hb)
  await page.mouse.move(hb.x + hb.width/2, hb.y + hb.height/2)
  await page.mouse.down()
  await page.mouse.move(hb.x + 320, hb.y + 200, { steps: 10 })
  await page.mouse.up()
  await page.waitForTimeout(300)
  console.log('AFTER RESIZE', overlaps(await rects(page)))
  console.log('RECTS', JSON.stringify(await rects(page), null, 2))

  // Save and reload
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await page.waitForTimeout(400)
  await page.reload()
  await page.getByRole('heading', { name: 'Tableau de bord' }).waitFor()
  console.log('AFTER RELOAD', overlaps(await rects(page)))
  console.log('SAVED ON DISK', JSON.stringify((await page.evaluate(() => globalThis.window.nexus.dashboards.list())).data[0].layout))
} finally {
  if (application) await application.close().catch(() => undefined)
  await rm(appData, { recursive: true, force: true })
}
