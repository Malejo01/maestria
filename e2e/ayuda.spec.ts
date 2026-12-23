import { readdirSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { DOCENTE, entrarComo, capturaCompleta } from './ayudas'
import { carpetaDeCapturas } from './capturas'

/** Ronda V · V6 — El centro de ayuda: público, con sus 8 guías, y el ícono "¿Cómo funciona esto?" desde la app. */
test('V6 · el centro de ayuda y "¿Cómo funciona esto?"', async ({ page, browser }, info) => {
  // Sin sesión: el índice y una guía.
  const visitante = await browser.newContext()
  const p = await visitante.newPage()
  await p.goto('/ayuda')
  await expect(p.locator('[data-guias] li')).toHaveCount(readdirSync('content/ayuda').filter((f) => f.endsWith('.md')).length)
  await p.getByRole('link', { name: /Exportar a Moodle/ }).click()
  await expect(p.getByRole('heading', { level: 1, name: 'Exportar a Moodle' })).toBeVisible()
  await expect(p.locator('[data-guia="exportar-a-moodle"]')).toContainText('Moodle XML')
  // CP5: desde LS236 la imagen lleva alt vacío y la figura se nombra por su leyenda (figcaption): se busca la figura, no el img.
  await p.goto('/ayuda/grupos-y-alumnos')
  await expect(p.getByRole('figure', { name: 'El grupo, con la planilla de cada alumno' })).toBeVisible()
  await capturaCompleta(p, carpetaDeCapturas(`ronda-v/v6/guia-${info.project.name}.png`))
  expect((await p.goto('/ayuda/no-existe'))?.status()).toBe(404)
  await visitante.close()

  // Desde la app.
  await entrarComo(page, DOCENTE)
  await page.goto('/teacher?seccion=tareas')
  await page.locator('[data-como-funciona="armar-una-tarea"]').click()
  await expect(page).toHaveURL(/\/ayuda\/armar-una-tarea$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Armar una tarea' })).toBeVisible()
})
