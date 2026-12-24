import assert from 'node:assert/strict'
import { goFromDock } from './orbit-navigation.mjs'
import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { _electron as electron } from 'playwright'
const require = createRequire(import.meta.url)
const packaged = process.argv.includes('--packaged')
const profile = await mkdtemp(join(tmpdir(), 'nexus-preview-smoke-'))
let app
try {
  app = await electron.launch({
    executablePath: packaged ? resolve('dist/win-unpacked/NEXUS.exe') : require('electron'),
    args: packaged ? [] : [resolve('.')],
    env: { ...process.env, NEXUS_E2E_USER_DATA: profile }
  })
  const p = await app.firstWindow()
  const errors = []
  p.on('pageerror', (e) => errors.push(String(e)))
  p.setDefaultTimeout(16000)
  await p.locator('h1').first().waitFor()
  console.log('Profil isolé', await app.evaluate(({ app }) => [app.getName(), app.getVersion()]))
  const go = async (path) => {
    await goFromDock(p, path)
    const titles = {
      home: 'Plan de maison',
      parts: 'Composants',
      sensors: 'Capteurs & réseau',
      usb: 'Série & GPIO',
      flash: 'Firmware ESP32',
      remote: 'NEXUS Remote',
      rules: 'Automatisations',
      weather: 'NEXUS Weather',
      drone: 'NEXUS Drone',
      bmx: 'BMX Race',
      devices: 'Appareils',
      settings: 'Paramètres'
    }
    await p.getByRole('heading', { name: titles[path], exact: true, level: 1 }).waitFor()
    console.log(path, await p.locator('main h1').first().innerText())
  }
  await go('home')
  await p.getByText('Ajouter une pièce').click()
  await p.locator('.room input').fill('Atelier')
  await go('parts')
  await p.getByPlaceholder('Référence ou caractéristique').fill('BME280')
  assert.equal(await p.locator('.tiles article').count(), 1)
  await p.locator('.tiles button').click()
  await go('home')
  assert.equal(await p.locator('.room input').inputValue(), 'Atelier')
  await go('sensors')
  const history = await p.evaluate(() =>
    globalThis.window.nexus.studio({
      op: 'history',
      hours: 6,
      ids: ['COM999', 'test'],
      interval: 5
    })
  )
  assert.equal(history.ok, true, JSON.stringify(history))
  assert.equal(history.data.interval, 5)
  await go('usb')
  await go('flash')
  await go('remote')
  assert.equal(
    (await p.evaluate(() => globalThis.window.nexus.studio({ op: 'remote', cmd: 'status' }))).data
      .url,
    undefined
  )
  await go('rules')
  await go('weather')
  await p.locator('.weather-hero,[role=alert]').first().waitFor()
  console.log('Météo', await p.locator('.weather-hero,[role=alert]').first().innerText())
  if (await p.locator('.weather-hero').count()) {
    await p.getByText('Échantillonner autour du point').click()
    await p.waitForTimeout(3000)
    console.log('Grille', await p.locator('.wind-label').count())
    await p.screenshot({ path: 'weather-review.png' })
    await p.getByLabel('Couche météo').selectOption('radar')
    await p.waitForTimeout(2400)
    console.log('Radar', await p.locator('.map-panel').innerText())
    await p.getByText('Consulter', { exact: true }).click()
    await p.waitForTimeout(2500)
    console.log('Archive', (await p.locator('main article').last().innerText()).slice(0, 200))
  }
  await go('drone')
  await p.waitForTimeout(1200)
  await p.screenshot({ path: 'drone-review.png' })
  await go('bmx')
  await p.waitForTimeout(700)
  await go('devices')
  await go('settings')
  // Page mobile isolée, commandes simulées, aucune interface réseau ouverte.
  const source = await readFile('src/main/services/mobile.ts', 'utf8')
  const html = source.slice(
    source.indexOf('<!doctype'),
    source.lastIndexOf(String.fromCharCode(96))
  )
  let sent
  await p.context().route('https://mobile.invalid/**', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/')
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html })
    if (url.pathname === '/control') sent = route.request().postDataJSON()
    return route.fulfill({
      json:
        url.pathname === '/pair'
          ? { token: 'simulation' }
          : {
              weather: 'Simulation',
              devices: [
                {
                  name: 'Govee simulé',
                  id: 'fixture',
                  status: 'ready',
                  control: 'ble',
                  values: { temperature: 22 }
                }
              ]
            }
    })
  })
  const created = app.waitForEvent('window')
  await app.evaluate(({ BrowserWindow }) => {
    const phone = new BrowserWindow({
      width: 390,
      height: 844,
      useContentSize: true,
      show: false,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false }
    })
    void phone.loadURL('https://mobile.invalid/#test')
  })
  const phone = await created
  await phone.getByText('Govee simulé').waitFor({ timeout: 8000 })
  assert.ok(
    await phone.evaluate(
      () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth
    )
  )
  await phone.getByText('Allumer').click()
  await phone.getByText('Commande envoyée').waitFor({ timeout: 4000 })
  assert.deepEqual(sent, { id: 'fixture', value: true })
  await phone.screenshot({ path: 'mobile-review.png' })
  console.log('Interface mobile simulée à 390 px validée')
  assert.deepEqual(errors, [])
  console.log('Navigation réussie')
} finally {
  await app?.close()
  await rm(profile, { recursive: true, force: true, maxRetries: 4 })
}
