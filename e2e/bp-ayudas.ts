import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import type { sqlDeStaging } from './ayudas'
import { repartirEnLlamadas } from '../lib/reparto-en-llamadas'
import { carpetaDeCapturas } from './capturas'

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
  const dir = carpetaDeCapturas(`bp/${persona}`)
  mkdirSync(dir, { recursive: true })
  writeFileSync(`${dir}/medidas.json`, JSON.stringify(medidas, null, 2))
}

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>

/**
 * LS426 · El gasto de UNA persona de la corrida, de `ai_usage_log` (solo lectura) filtrado por el prefijo de sus usuarios
 * (`stg-bp-<persona>-`) y por los alumnos (invitados) de sus grupos, que son quienes practican. Hay que leerlo ANTES de borrar a la persona: el log cae con ella. Nunca lanza: si la base no
 * contesta, devuelve `{ error }` y la corrida sigue. Va a `docs/capturas/bp/<persona>/gasto.json`.
 */
export async function guardarGasto(sql: Sql, persona: string, prefijoDeUsuarios: string, docenteId: string, topeUsd?: number) {
  try {
    const filas = (await sql`
      SELECT endpoint, model, status, input_tokens, output_tokens, estimated_cost_usd::float AS usd, created_at
      FROM ai_usage_log
      WHERE user_id LIKE ${prefijoDeUsuarios + '%'}
         OR user_id IN (SELECT m.user_id FROM classroom_members m JOIN classrooms c ON c.id = m.classroom_id WHERE c.teacher_id = ${docenteId})
      ORDER BY created_at
    `) as { endpoint: string; model: string; status: string | null; input_tokens: number | null; output_tokens: number | null; usd: number | null; created_at: string }[]
    const redondear = (n: number) => Math.round(n * 10_000) / 10_000
    const porEndpoint: Record<string, { llamadas: number; usd: number }> = {}
    for (const f of filas) {
      const e = (porEndpoint[f.endpoint] ??= { llamadas: 0, usd: 0 })
      e.llamadas++
      e.usd = redondear(e.usd + (f.usd ?? 0))
    }
    const totalUsd = redondear(filas.reduce((a, f) => a + (f.usd ?? 0), 0))
    const dir = carpetaDeCapturas(`bp/${persona}`)
    mkdirSync(dir, { recursive: true })
    const gasto = {
      persona,
      fuente: 'ai_usage_log (estimated_cost_usd), usuarios ' + prefijoDeUsuarios + '% y los alumnos de su grupo',
      totalUsd,
      ...(topeUsd !== undefined ? { topeUsd } : {}),
      llamadas: filas.length,
      pendientes: filas.filter((f) => f.status === 'pending').length,
      sinPrecio: filas.filter((f) => f.usd == null).length,
      soloClaude: !filas.some((f) => /gemini/i.test(f.model)),
      porEndpoint,
      detalle: filas.map((f) => ({ endpoint: f.endpoint, modelo: f.model, estado: f.status, tokensEntrada: f.input_tokens, tokensSalida: f.output_tokens, usd: f.usd, a: f.created_at })),
    }
    writeFileSync(`${dir}/gasto.json`, JSON.stringify(gasto, null, 2))
    return { totalUsd, llamadas: filas.length }
  } catch (error) {
    return { error: error instanceof Error ? error.message.slice(0, 200) : 'no se pudo leer ai_usage_log' }
  }
}

/**
 * LS426 · Cuántas partes tuvo el diagnóstico generado (LS409: más de 12 preguntas se reparten en llamadas parejas) y cuántas
 * preguntas salieron, del cuestionario más nuevo del docente (solo lectura). Las partes no dejan fila propia en el log: se
 * derivan de la cantidad con la misma regla que usa la generación.
 */
export async function partesDelDiagnostico(sql: Sql, docenteId: string): Promise<{ preguntas: number; partes: number } | { error: string }> {
  try {
    const filas = (await sql`
      SELECT jsonb_array_length(questions)::int AS n FROM teacher_quizzes WHERE user_id = ${docenteId} ORDER BY id DESC LIMIT 1
    `) as { n: number }[]
    const preguntas = filas[0]?.n ?? 0
    return { preguntas, partes: preguntas > 0 ? repartirEnLlamadas(preguntas).length : 0 }
  } catch (error) {
    return { error: error instanceof Error ? error.message.slice(0, 200) : 'no se pudo leer el cuestionario' }
  }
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
  await opciones.first().or(campo).first().waitFor({ state: 'visible', timeout: Math.max(30_000, ESPERA) })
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
    const antes = await contador(page).textContent().catch(() => null)
    await siguiente.click({ timeout: ESPERA })
    await esperarOtraPregunta(page, antes)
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
    const antes = await contador(page).textContent().catch(() => null)
    await siguiente.click({ timeout: ESPERA })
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
