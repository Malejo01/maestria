import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'

/**
 * BP2 · Ayudas de los recorridos con IA real (`BP_IA_REAL=1`). Mide lo que pide la tanda BP: errores de consola, 5xx
 * y tiempos. Plan y costos: docs/tandas/tanda-bp-2026-12-10.md.
 */

/** Con IA real, cada paso que espera la verificación de una pregunta puede tardar más de 2 minutos. */
const ESPERA = process.env.BP_IA_REAL === '1' ? 150_000 : 20_000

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

/** Pregunta con la IA real: no se sabe de qué tipo es. Elige la primera opción o escribe «1». */
export async function contestar(page: Page) {
  const opciones = page.getByRole('radio')
  const campo = page.locator('input[inputmode="decimal"], input[inputmode="text"], textarea').first()
  await opciones.first().or(campo).first().waitFor({ state: 'visible', timeout: Math.max(30_000, ESPERA) })
  if (await opciones.first().isVisible().catch(() => false)) await opciones.first().click()
  else await campo.fill('1')
}

/** Lo que se vio cuando el campo quedó vacío después de escribir (LS445): para decidir si es del spec o de la app. */
export const campoVacio: { pregunta: number; campos: number; foco: string; dialogos: number; mismoNodo: boolean }[] = []

/**
 * Diagnóstico y simulacro: sin devolución hasta el final. Termina cuando aprieta «Terminar». Devuelve cuántas respondió.
 * LS445: «contestar» y que el botón se habilite van juntos en un `toPass`: si el campo quedó vacío (la pregunta se montó de
 * nuevo o se escribió sobre la anterior mientras se corregía), vuelve a escribir en vez de esperar a un botón que no se habilita.
 */
export async function responderSinDevolucion(page: Page, tope = 25): Promise<number> {
  for (let i = 1; i <= tope; i++) {
    const terminar = page.getByRole('button', { name: 'Terminar', exact: true })
    const siguiente = page.getByRole('button', { name: 'Siguiente', exact: true })
    let intento = 0
    await expect(async () => {
      intento++
      await contestar(page)
      try {
        await expect(terminar.or(siguiente).first()).toBeEnabled({ timeout: 4_000 })
      } catch (e) {
        campoVacio.push(await page.evaluate((n) => {
          const campos = document.querySelectorAll('input[inputmode="decimal"], input[inputmode="text"], textarea')
          const a = document.activeElement
          return { pregunta: n, campos: campos.length, foco: a ? `${a.tagName}${a.getAttribute('aria-label') ? `[${a.getAttribute('aria-label')}]` : ''}` : 'ninguno', dialogos: document.querySelectorAll('[role="dialog"]').length, mismoNodo: false }
        }, i))
        throw e
      }
    }).toPass({ timeout: ESPERA, intervals: [500, 1_000, 2_000] })
    if (await terminar.isVisible().catch(() => false)) {
      await terminar.click({ timeout: ESPERA })
      return i
    }
    await siguiente.click({ timeout: ESPERA })
    void intento
  }
  throw new Error(`No apareció «Terminar» en ${tope} preguntas`)
}

/** Práctica: devolución en cada pregunta. Termina al ver «Ver resultados». Devuelve cuántas respondió. */
export async function responderConDevolucion(page: Page, tope = 25): Promise<number> {
  for (let i = 1; i <= tope; i++) {
    await contestar(page)
    await page.getByRole('button', { name: /^(Verificar|Siguiente|Terminar)/ }).first().click({ timeout: ESPERA })
    const resultados = page.getByRole('button', { name: 'Ver resultados', exact: true })
    const siguiente = page.getByRole('button', { name: 'Siguiente', exact: true })
    await resultados.or(siguiente).first().waitFor({ state: 'visible', timeout: Math.max(90_000, ESPERA) })
    if (await resultados.isVisible().catch(() => false)) {
      await resultados.click({ timeout: ESPERA })
      return i
    }
    await siguiente.click({ timeout: ESPERA })
  }
  throw new Error(`No apareció «Ver resultados» en ${tope} preguntas`)
}

/** Segundos (con un decimal) desde `desde`. */
export const segundos = (desde: number) => Math.round((Date.now() - desde) / 100) / 10

/** Espera a que se vea la primera pregunta y devuelve cuánto tardó. */
export async function hastaLaPrimeraPregunta(page: Page, desde: number): Promise<number> {
  const opcion = page.getByRole('radio').first()
  const campo = page.locator('input[inputmode="decimal"], input[inputmode="text"], textarea').first()
  await expect(opcion.or(campo).first()).toBeVisible({ timeout: 180_000 })
  return segundos(desde)
}
