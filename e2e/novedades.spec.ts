import { expect, test } from '@playwright/test'
import { alumnaNueva, borrarAlumnaNueva, capturarSinRecargar, DOCENTE, entrarComo } from './ayudas'
import { carpetaDeCapturas } from './capturas'
import { DIAS_EN_LA_CAMPANITA } from '../lib/novedades'

/**
 * Ronda Y · Y3 — /novedades (pública) y la novedad en la campanita del docente
 * y del alumno, una vez por novedad.
 */
test('Y3 · /novedades se lee sin cuenta', async ({ page }) => {
  await page.goto('/novedades')
  await expect(page.getByRole('heading', { name: 'Novedades de MaestrIA' })).toBeVisible({ timeout: 30_000 })
  const entrada = page.getByRole('link', { name: /Lo nuevo de noviembre/ })
  await expect(entrada).toBeVisible()
  await capturarSinRecargar(page, carpetaDeCapturas('ronda-y/y3'), 'novedades')
  await entrada.click()
  await expect(page.locator('[data-novedad="lo-nuevo-de-noviembre"]')).toContainText('Para docentes')
  await expect(page.getByRole('heading', { name: 'Para alumnos' })).toBeVisible()
  await capturarSinRecargar(page, carpetaDeCapturas('ronda-y/y3'), 'novedad')
})

// CS1 · La alumna entra como recién llegada (`alumnaNueva`): la de prueba del seed acumula más de 30 avisos, la campanita corta
// en 30 y la novedad de noviembre quedaba afuera. El de la docente queda como estaba.
for (const [quien, ruta] of [
  [DOCENTE, '/api/teacher/avisos'],
  ['una alumna recién llegada', '/api/avisos'],
] as const) {
  test(`Y3 · la novedad en la campanita de ${quien}, una sola vez`, async ({ page }) => {
    let alumna: string | null = null
    try {
      if (quien === DOCENTE) await entrarComo(page, DOCENTE)
      else alumna = await alumnaNueva(page, 'nov')
      const { avisos } = (await (await page.request.get(ruta)).json()) as { avisos: { tipo: string; clave: string; titulo: string; href: string }[] }
      const novedades = avisos.filter((a) => a.tipo === 'novedad')
      // La campanita muestra las de los últimos 30 días: la de noviembre (23/11) sale el 23/12 y desde ahí no tiene que estar.
      const vigente = Date.now() <= Date.parse('2026-11-23T03:00:00.000Z') + DIAS_EN_LA_CAMPANITA * 86_400_000
      expect(novedades.filter((a) => a.clave === 'novedad|lo-nuevo-de-noviembre')).toHaveLength(vigente ? 1 : 0)
      if (!vigente) return
      expect(novedades[0]).toMatchObject({ titulo: 'Novedades de MaestrIA: Lo nuevo de noviembre', href: '/novedades/lo-nuevo-de-noviembre' })
    } finally {
      await borrarAlumnaNueva(alumna)
    }
  })
}
