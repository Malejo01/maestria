import { expect, test } from '@playwright/test'

/**
 * Ronda V · V5 — La portada pública: el titular, los tres caminos con su
 * captura y su botón, la entrada de siempre, y lo de los buscadores. El video
 * y los testimonios no se muestran sin contenido.
 */
test('V5 · la portada para los tres públicos', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Tu alumno llega a la mesa sabiendo qué le falta' })).toBeVisible()
  for (const [camino, boton] of [
    ['Doy clases particulares', 'Empezar con mis alumnos'],
    ['Doy clases en un curso', 'Empezar con mi curso'],
    ['Me preparo solo para un examen', 'Armar mi plan'],
  ]) {
    const tarjeta = page.locator('li').filter({ has: page.getByRole('heading', { name: camino }) })
    await expect(tarjeta.getByRole('img')).toBeVisible()
    await expect(tarjeta.getByRole('link', { name: boton })).toHaveAttribute('href', /^\/sign-in\?rol=/)
  }
  // EQF9: abajo entra quien ya tiene un código o una cuenta; empezar se ofrece arriba y en cada caso.
  const entrar = page.getByRole('region', { name: 'Entrar' })
  await expect(entrar.getByRole('textbox', { name: 'Tu profe te pasó un código' })).toBeVisible()
  await expect(entrar.getByRole('link', { name: 'Entrar como docente' })).toHaveAttribute('href', '/sign-in?rol=docente')
  await expect(entrar.getByRole('link', { name: 'Entrar como alumno' })).toHaveAttribute('href', '/sign-in?rol=alumno')
  await expect(page.getByRole('heading', { name: '¿Cómo entrás?' })).toHaveCount(0)
  // Sin contenido, ni video ni testimonios.
  await expect(page.locator('[data-video-demo]')).toHaveCount(0)
  await expect(page.locator('[data-testimonios]')).toHaveCount(0)
  // Lo de los buscadores, sin pasar por el ingreso.
  expect((await page.request.get('/robots.txt')).status()).toBe(200)
  expect(await (await page.request.get('/sitemap.xml')).text()).toContain('<loc>')
  // BF1: las tarjetas de /, /profes y /precios, sin pasar por el ingreso.
  // LS129: las de /profes y /precios están en un grupo de rutas anidado y Next les pone un sufijo con hash
  // (`/profes/opengraph-image-hjc4o2`): la ruta se toma de las metaetiquetas de cada página, no de memoria.
  for (const pagina of ['/', '/profes', '/precios']) {
    const html = await (await page.request.get(pagina)).text()
    for (const etiqueta of ['og:image', 'twitter:image']) {
      const contenido = html.match(new RegExp(`<meta[^>]*(?:property|name)="${etiqueta}"[^>]*content="([^"]+)"`))?.[1]
      expect(contenido, `${pagina} declara ${etiqueta}`).toBeTruthy()
      const { pathname, search } = new URL(contenido!)
      const respuesta = await page.request.get(`${pathname}${search}`)
      expect(respuesta.status(), `${pagina} · ${etiqueta} → ${pathname}`).toBe(200)
      expect(respuesta.headers()['content-type'], `${pagina} · ${etiqueta}`).toContain('image/png')
    }
  }
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /sabiendo qué le falta/)
})
