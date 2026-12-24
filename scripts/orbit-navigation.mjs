export const dockRoutes = {
  Tableaux: ['', 'projects'],
  Équipements: ['devices', 'sensors', 'govee', 'wled'],
  Atelier: ['usb', 'parts', 'firmware', 'flash', 'rules'],
  Espaces: ['home', 'weather', 'drone', 'bmx'],
  Système: ['settings', 'diagnostics', 'remote']
}

export async function goFromDock(page, path) {
  const [section] = Object.entries(dockRoutes).find(([, routes]) => routes.includes(path))
  const dock = page.getByRole('navigation', { name: 'Dock Orbite' })
  await dock.getByRole('button', { name: section, exact: true }).press('Enter')
  await dock.locator(`a[href="#/${path}"]`).press('Enter')
  await page.waitForURL((url) => url.hash === '#/' + path)
  await page.locator('main h1').first().waitFor()
  if ((await page.locator('main').count()) !== 1)
    throw new Error('Plusieurs vues après navigation vers /' + path)
}
