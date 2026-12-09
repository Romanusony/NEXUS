#!/usr/bin/env node
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { _electron as electron } from 'playwright'

const require = createRequire(import.meta.url)
const appData = await mkdtemp(join(tmpdir(), 'nexus-e2e-appdata-'))
const packaged = process.argv.includes('--packaged')
const electronPath = packaged
  ? resolve('release/phase12/win-unpacked/NEXUS.exe')
  : require('electron')
let application

try {
  application = await electron.launch({
    executablePath: electronPath,
    args: packaged ? [] : [resolve('out/main/index.js')],
    cwd: process.cwd(),
    env: { ...process.env, NEXUS_E2E_USER_DATA: appData }
  })
  const page = await application.firstWindow({ timeout: 45_000 })
  const rendererErrors = []
  page.on('pageerror', (error) => rendererErrors.push(error.message))

  await page.getByRole('heading', { name: 'Tableau de bord' }).waitFor({ timeout: 30_000 })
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
  await page.getByRole('link', { name: 'Paramètres' }).click()
  await page.getByRole('heading', { name: 'Paramètres' }).waitFor()
  await page.getByRole('link', { name: 'Diagnostics' }).click()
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
  await rm(appData, { recursive: true, force: true })
}
