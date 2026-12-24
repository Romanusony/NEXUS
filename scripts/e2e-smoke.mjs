#!/usr/bin/env node
import assert from 'node:assert/strict'
import { dockRoutes, goFromDock } from './orbit-navigation.mjs'
import { createServer } from 'node:net'
import { randomUUID } from 'node:crypto'
import { connectAsync } from 'mqtt'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { _electron as electron } from 'playwright'

const require = createRequire(import.meta.url)
const appData = await mkdtemp(join(tmpdir(), 'nexus-e2e-appdata-'))
const packaged = process.argv.includes('--packaged')
const electronPath = packaged
  ? resolve(process.env.NEXUS_E2E_EXECUTABLE || 'dist/win-unpacked/NEXUS.exe')
  : require('electron')
let application

try {
  application = await electron.launch({
    executablePath: electronPath,
    args: [
      ...(packaged ? [] : [resolve('.')]),
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      '--disable-background-timer-throttling'
    ],
    cwd: process.cwd(),
    env: { ...process.env, NEXUS_E2E_USER_DATA: appData, NEXUS_E2E_HIDDEN: '1' }
  })
  const page = await application.firstWindow({ timeout: 45_000 })
  await application.evaluate(({ BrowserWindow }) => {
    for (const win of BrowserWindow.getAllWindows()) win.webContents.setBackgroundThrottling(false)
  })
  const rendererErrors = []
  page.on('pageerror', (error) => rendererErrors.push(error.message))

  await page.getByRole('heading', { name: 'Tableau de bord' }).waitFor({ timeout: 30_000 })
  page.setDefaultTimeout(7000)
  const dock = page.getByRole('navigation', { name: 'Dock Orbite' })
  const system = dock.getByRole('button', { name: 'Système', exact: true })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await system.click()
  const panel = dock.locator('#orbit-panel')
  assert.equal(await panel.evaluate(n => globalThis.getComputedStyle(n).animationDuration), '0.14s')
  await panel.getByLabel('Thème').selectOption('light')
  await page.waitForFunction(() => globalThis.document.documentElement.dataset.theme === 'light')
  await panel.getByLabel('Thème').selectOption('dark')
  await panel.getByRole('button', { name: 'Inverser l’ordre du dock' }).click()
  await page.keyboard.press('Escape')
  assert.ok(await system.evaluate(n => globalThis.document.activeElement === n))
  await page.reload()
  assert.equal(await dock.getByRole('button').first().innerText(), 'Système')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await system.click()
  assert.equal(await panel.evaluate(n => globalThis.getComputedStyle(n).animationName), 'none')
  await panel.getByRole('button', { name: 'Inverser l’ordre du dock' }).click()
  await panel.getByRole('button', { name: 'Fermer le panneau' }).click()
  for (const path of Object.values(dockRoutes).flat()) await goFromDock(page, path)
  await goFromDock(page, 'devices')
  const openUsb = async () => {
    await page.getByRole('button', { name: 'Ajouter un appareil', exact: true }).first().click()
    await page.getByRole('dialog').getByRole('button', { name: 'USB', exact: true }).click()
  }
  await openUsb()
  await page.getByRole('heading', { name: 'Liaison série' }).waitFor()
  await page.getByRole('dialog').getByRole('button', { name: 'Actualiser', exact: true }).click()
  await page.getByText('Macropad · Préparer les profils').click()
  await page.getByPlaceholder('Nom de touche').fill('Lecture')
  await page.getByRole('button', { name: 'Enregistrer le profil' }).click()
  await page.getByText('Profil enregistré localement.').waitFor()
  await page.reload()
  await openUsb()
  await page.getByText('Macropad · Préparer les profils').click()
  assert.equal(await page.getByPlaceholder('Nom de touche').inputValue(), 'Lecture')
  await page.keyboard.press('Escape')
  await goFromDock(page, 'govee')
  await page.getByRole('heading', { name: 'Govee' }).waitFor()
  if (process.argv.includes('--ble')) {
    await page.getByRole('button', { name: 'Rechercher' }).click()
    await page
      .getByRole('button', { name: 'Connecter', exact: true })
      .first()
      .click({ timeout: 15000 })
    await page.getByText('Connecté', { exact: true }).last().waitFor({ timeout: 23000 })
    const links = await page.evaluate(() => globalThis.window.nexus.links.request({ op: 'list' }))
    assert.ok(links.data.some((l) => l.transport === 'ble' && l.status === 'ready' && l.saved))
    await page.getByRole('button', { name: 'Déconnecter', exact: true }).first().click()
    await page.getByText('Déconnecté', { exact: true }).last().waitFor()
    console.log('H613D détecté, connecté et déconnecté. Aucune commande lumineuse envoyée.')
  }
  await goFromDock(page, '')
  await page.getByRole('heading', { name: 'Tableau de bord' }).waitFor()
  async function checkGrid(expectedWidth) {
    // Une fenêtre masquée peut recevoir ResizeObserver bien après le changement de taille.
    if (expectedWidth)
      await page.waitForFunction((w) => Math.abs(globalThis.innerWidth - w) < 4, expectedWidth, {
        timeout: 6000,
        polling: 100
      })
    await page.waitForTimeout(300)
    const read = () =>
      page.locator('[data-widget-id]').evaluateAll((nodes) => {
        const boxes = nodes.map((n) => n.getBoundingClientRect())
        return (
          boxes.length > 0 &&
          boxes.every(
            (b, i) =>
              b.width > 0 &&
              b.height > 0 &&
              b.right <= globalThis.innerWidth &&
              boxes
                .slice(0, i)
                .every(
                  (a) =>
                    a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top
                )
          )
        )
      })
    const deadline = Date.now() + 5000
    while (!(await read()) && Date.now() < deadline) await page.waitForTimeout(100)
    assert.ok(await read(), 'Grille superposée ou hors écran à ' + expectedWidth + ' px')
    console.log(
      'Grille sans chevauchement ·',
      await page.evaluate(() => globalThis.innerWidth),
      'px'
    )
  }
  async function drag(x, y, dx, dy) {
    await page.mouse.move(x, y)
    await page.waitForTimeout(70)
    await page.mouse.down()
    await page.mouse.move(x + dx, y + dy, { steps: 3 })
    await page.waitForTimeout(100)
    await page.mouse.up()
    await page.waitForTimeout(300)
  }
  const fixture = await page.evaluate(async () => {
    const api = globalThis.window.nexus
    const id = (await api.dashboards.list()).data[0].id
    const deviceId = crypto.randomUUID()
    const internal = { source: 'internal', internalKey: 'devices-total' }
    const configs = {
      metric: internal,
      gauge: internal,
      indicator: internal,
      'telemetry-chart': { deviceId, metricKey: 'temperature' },
      table: { deviceId },
      image: { imageUrl: 'http://127.0.0.1:1/test.png' },
      command: { deviceId, command: 'test' },
      'device-status': {},
      'stat-devices': {},
      'stat-mqtt': {},
      'govee-control': { goveeId: '000000000001' },
      'wled-control': { wledTargetId: 'test', wledTargetType: 'strip' }
    }
    return api.dashboards.update(id, {
      layout: Object.entries(configs).map(([type, config], i) => ({
        i: type,
        type,
        config,
        x: 0,
        y: i * 7,
        w: 4,
        h: 4
      }))
    })
  })
  assert.ok(fixture.ok, fixture.error?.message)
  await page.reload()
  await page.getByRole('button', { name: 'Modifier', exact: true }).click()
  await page.evaluate(() => {
    globalThis.dragTrace = []
    for (const name of ['mousedown', 'mousemove', 'mouseup'])
      globalThis.document.addEventListener(
        name,
        (e) => {
          if (name === 'mousedown') globalThis.dragTrace = []
          if (e.buttons || name === 'mouseup')
            globalThis.dragTrace.push([name, e.clientX, e.clientY])
        },
        true
      )
  })
  for (const { type } of fixture.data.layout) {
    const item = page.locator(`[data-widget-id="${type}"]`)
    await item.evaluate((n) => n.scrollIntoView({ block: 'center' }))
    await page.waitForTimeout(200)
    const before = await item.boundingBox()
    const handle = await item.locator('.react-resizable-handle-se').boundingBox()
    await drag(handle.x + handle.width / 2, handle.y + handle.height / 2, 95, 55)
    const after = await item.boundingBox()
    console.log(type, before.width, before.height, '->', after.width, after.height)
    assert.ok(
      after.width > before.width && after.height > before.height,
      type +
        ' resize ' +
        JSON.stringify({ before, after, trace: await page.evaluate(() => globalThis.dragTrace) })
    )
  }
  const last = page.locator('[data-widget-id="wled-control"]')
  const box = await last.boundingBox()
  await drag(box.x + 34, box.y + 55, 190, 0)
  assert.ok((await last.boundingBox()).x > box.x, 'déplacement')
  await last.getByRole('button', { name: /Dupliquer/ }).click()
  await checkGrid()
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await page
    .locator('[data-widget-id="metric"] .react-resizable-handle-se')
    .waitFor({ state: 'hidden' })
  await page.reload()
  await page.locator('[data-widget-id="metric"]').waitFor()
  const restored = await page.evaluate(
    async () => (await globalThis.window.nexus.dashboards.list()).data[0].layout
  )
  assert.equal(restored.length, 13)
  assert.ok(restored.every((item) => item.w > 4 && item.h > 4))
  assert.ok(restored.find((i) => i.type === 'wled-control').x > 0)
  console.log('12 types redimensionnés, déplacement, duplication et restauration validés')
  const load = await page.evaluate(() =>
    globalThis.window.nexus.dashboards.create({
      name: 'Test de charge — 100 widgets',
      projectId: null,
      isDefault: true,
      layout: Array.from({ length: 100 }, (_, index) => ({
        i: `e2e-${index}`,
        x: (index % 4) * 3,
        y: Math.floor(index / 4),
        w: 3,
        h: 3,
        type: 'metric',
        config: { source: 'internal', internalKey: 'devices-total', title: `Mesure ${index + 1}` }
      }))
    })
  )
  assert.equal(load.ok, true, load.ok ? '' : load.error.message)
  const renderStartedAt = Date.now()
  await page.reload()
  await page.getByRole('heading', { name: 'Tableau de bord' }).waitFor({ timeout: 30_000 })
  await page.locator('[data-widget-id="e2e-99"]').waitFor({ timeout: 30_000 })
  const renderedWidgets = await page.locator('[data-widget-id^="e2e-"]').count()
  const renderDurationMs = Date.now() - renderStartedAt
  assert.equal(renderedWidgets, 100, 'les cent widgets doivent être présents dans la grille')
  for (const size of [
    [980, 640],
    [1280, 820],
    [1600, 900]
  ]) {
    await application.evaluate(
      ({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setSize(...size),
      size
    )
    await checkGrid(size[0])
    assert.ok(await dock.evaluate(n => {
      const box = n.getBoundingClientRect()
      return box.bottom <= globalThis.innerHeight && box.top >= globalThis.document.querySelector('main').getBoundingClientRect().bottom
    }), 'le dock doit rester entièrement accessible sous les widgets')
  }
  const windows = await page.evaluate(async (id) => {
    const widgets = globalThis.window.nexus.widgets
    for (let n = 0; n < 3; n++) {
      const result = await widgets.open(id, 'e2e-' + n)
      if (!result.ok) throw new Error(result.error.message)
    }
    return (await widgets.list()).data
  }, load.data.id)
  assert.equal(windows.length, 3)
  for (const [i, a] of windows.entries()) {
    for (const b of windows.slice(0, i)) {
      assert.ok(
        a.x + a.width <= b.x ||
          b.x + b.width <= a.x ||
          a.y + a.height <= b.y ||
          b.y + b.height <= a.y,
        'fenêtres flottantes superposées'
      )
    }
  }
  for (const widget of windows) {
    await page.evaluate((id) => globalThis.window.nexus.widgets.close(id), widget.id)
  }
  console.log('Placement de trois fenêtres flottantes validé')
  const socket = createServer()
  await new Promise((resolve) => socket.listen(0, '127.0.0.1', resolve))
  const { port } = socket.address()
  await new Promise((resolve) => socket.close(resolve))
  const brokerUrl = 'mqtt://127.0.0.1:' + port
  const configured = await page.evaluate((opts) => globalThis.window.nexus.mqtt.configure(opts), {
    brokerUrl,
    username: 'nexus-check',
    password: randomUUID()
  })
  assert.ok(configured.ok, configured.error?.message)
  await page.waitForFunction(
    async () => (await globalThis.window.nexus.mqtt.getStatus()).data.status === 'connected'
  )
  const access = await page.evaluate(() => globalThis.window.nexus.mqtt.getDeviceAccess())
  assert.ok(access.ok, access.error?.message)
  const clientId = 'check-' + process.pid
  const client = await connectAsync(brokerUrl, {
    username: access.data.username,
    password: access.data.password,
    clientId,
    reconnectPeriod: 0,
    connectTimeout: 5000
  })
  try {
    await goFromDock(page, 'devices')
    await page.locator('h1').waitFor()
    await client.publishAsync(
      'nexus/v1/' + clientId + '/telemetry',
      JSON.stringify({ schema: 1, values: { temperature: 22.5 } }),
      { qos: 1 }
    )
    const mqtt = page.locator('section[aria-label="Appareils MQTT"]')
    await mqtt.getByText(clientId, { exact: false }).first().waitFor()
    await mqtt.getByText('En ligne', { exact: true }).waitFor()
    assert.ok(
      !(await page.locator('section[aria-label="Appareils WLED"]').innerText()).includes(clientId)
    )
  } finally {
    await client.endAsync(true)
  }
  await goFromDock(page, 'settings')
  await page.getByText(brokerUrl, { exact: true }).waitFor()
  await page.getByText('nexus-check', { exact: true }).waitFor()
  console.log('Mosquitto, télémétrie, classement MQTT et paramètres du broker validés')
  await page.getByText('Broker MQTT actif', { exact: true }).waitFor()
  await page.getByText('Rappels programmés', { exact: true }).waitFor()
  await page.getByRole('heading', { name: 'Paramètres' }).waitFor()
  await goFromDock(page, 'diagnostics')
  await page.getByRole('heading', { name: 'Diagnostics' }).waitFor()
  await page.getByText('Processus Electron').waitFor()
  assert.deepEqual(rendererErrors, [], 'le renderer ne doit pas produire d’exception')
  console.log(
    `E2E Playwright réussi (${packaged ? 'version empaquetée' : 'build local'}) : démarrage, rendu de 100 widgets en ${renderDurationMs} ms, paramètres et diagnostics.`
  )
} finally {
  if (application) await application.close().catch(() => undefined)
  assert.ok(
    appData.startsWith(`${tmpdir()}${process.platform === 'win32' ? '\\' : '/'}`),
    'nettoyage limité au répertoire temporaire généré'
  )
  await rm(appData, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 }).catch((e) => {
    console.warn('Nettoyage du profil temporaire impossible', e.message)
  })
}
