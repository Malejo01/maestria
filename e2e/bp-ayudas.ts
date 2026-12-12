import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'

/**
 * BP2 · Ayudas de los recorridos con IA real (`BP_IA_REAL=1`). Mide lo que pide la tanda BP: errores de consola, 5xx
 * y tiempos. Plan y costos: docs/tandas/tanda-bp-2026-12-10.md.
 */

/** Anota los errores de consola y las respuestas 5xx de la página. */
export function vigilar(page: Page) {
  const consola: string[] = []
  const cincoXX: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') consola.push(`${m.text().slice(0, 200)} @ ${new URL(page.url()).pathname}`)
  })
  page.on('response', (r) => {
    if (r.status() >= 500) cincoXX.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`)
  })
  return { consola, cincoXX }
}

/** Los tiempos y hallazgos de la corrida, a `docs/capturas/bp/<persona>/medidas.json`. */
export function guardarMedidas(persona: string, medidas: Record<string, unknown>) {
  const dir = `docs/capturas/bp/${persona}`
  mkdirSync(dir, { recursive: true })
  writeFileSync(`${dir}/medidas.json`, JSON.stringify(medidas, null, 2))
}

/** «2/5»: la pregunta en la que está. Después de «Siguiente» se espera a que cambie: si no, `contestar` actúa sobre la pregunta que se está yendo. */
const contador = (page: Page) => page.getByText(/^\d+\/\d+$/).first()
async function esperarOtraPregunta(page: Page, antes: string | null) {
  if (antes) await expect(contador(page)).not.toHaveText(antes, { timeout: 30_000 })
}

/** Pregunta con la IA real: no se sabe de qué tipo es. Elige la primera opción o escribe «1». */
export async function contestar(page: Page) {
  const opciones = page.getByRole('radio')
  const respuestaCorta = page.getByRole('textbox', { name: /Escribí tu respuesta/ })
  const campo = respuestaCorta.or(page.locator('input[inputmode="decimal"], input[inputmode="text"], textarea')).first()
  await opciones.first().or(campo).first().waitFor({ state: 'visible', timeout: 30_000 })
  if (await opciones.first().isVisible().catch(() => false)) await opciones.first().click()
  else {
    // El campo se vuelve a montar un instante después de aparecer la pregunta y puede perder lo escrito: se reintenta hasta que «Siguiente» quede habilitado.
    const avanzar = page.getByRole('button', { name: /^(Siguiente|Verificar|Terminar)/ }).first()
    await expect(async () => {
      if (await respuestaCorta.isVisible().catch(() => false)) {
        await respuestaCorta.click()
        await respuestaCorta.pressSequentially('1', { delay: 50 })
      } else await campo.fill('1')
      await expect(avanzar).toBeEnabled({ timeout: 2_000 })
    }).toPass({ timeout: 30_000 })
  }
}

/** Diagnóstico y simulacro: sin devolución hasta el final. Termina cuando aprieta «Terminar». Devuelve cuántas respondió. */
export async function responderSinDevolucion(page: Page, tope = 25): Promise<number> {
  for (let i = 1; i <= tope; i++) {
    await contestar(page)
    const terminar = page.getByRole('button', { name: 'Terminar', exact: true })
    if (await terminar.isVisible().catch(() => false)) {
      await terminar.click()
      return i
    }
    const antes = await contador(page).textContent().catch(() => null)
    await page.getByRole('button', { name: 'Siguiente', exact: true }).click()
    await esperarOtraPregunta(page, antes)
  }
  throw new Error(`No apareció «Terminar» en ${tope} preguntas`)
}

/** Práctica: devolución en cada pregunta. Termina al ver «Ver resultados». Devuelve cuántas respondió. */
export async function responderConDevolucion(page: Page, tope = 25): Promise<number> {
  for (let i = 1; i <= tope; i++) {
    await contestar(page)
    await page.getByRole('button', { name: /^(Verificar|Siguiente|Terminar)/ }).first().click()
    const resultados = page.getByRole('button', { name: 'Ver resultados', exact: true })
    const siguiente = page.getByRole('button', { name: 'Siguiente', exact: true })
    await resultados.or(siguiente).first().waitFor({ state: 'visible', timeout: 90_000 })
    if (await resultados.isVisible().catch(() => false)) {
      await resultados.click()
      return i
    }
    const antes = await contador(page).textContent().catch(() => null)
    await siguiente.click()
    await esperarOtraPregunta(page, antes)
  }
  throw new Error(`No apareció «Ver resultados» en ${tope} preguntas`)
}

/** Segundos (con un decimal) desde `desde`. */
export const segundos = (desde: number) => Math.round((Date.now() - desde) / 100) / 10

/** Espera a que se vea la primera pregunta y devuelve cuánto tardó. */
export async function hastaLaPrimeraPregunta(page: Page, desde: number): Promise<number> {
  const opcion = page.getByRole('radio').first()
  const respuestaCorta = page.getByRole('textbox', { name: /Escribí tu respuesta/ })
  const campo = respuestaCorta.or(page.locator('input[inputmode="decimal"], input[inputmode="text"], textarea')).first()
  await expect(opcion.or(campo).first()).toBeVisible({ timeout: 180_000 })
  return segundos(desde)
}
