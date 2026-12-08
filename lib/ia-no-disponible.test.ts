import { describe, expect, it } from 'vitest'
import { IaNoDisponibleError, esIaNoDisponibleTipado, iaNoDisponibleDe } from '@/lib/ia-no-disponible-error'
import { CODIGO_IA_NO_DISPONIBLE, cuerpoIaNoDisponible, esIaNoDisponible, respuestaIaNoDisponible, respuestaIaNoDisponibleParaAlumno } from '@/lib/ia-no-disponible'

const caido = (status: number) => Object.assign(new Error('boom'), { name: 'AI_APICallError', statusCode: status })
const tipado = () => new IaNoDisponibleError({ uso: 'pista', proveedor: 'google', modelo: 'gemini-3.1-flash-lite', respaldo: 'claude-haiku-5-5', causa: caido(503) })

describe('IaNoDisponibleError (BA3)', () => {
  it('lleva uso, proveedor, modelo y respaldo, y la causa', () => {
    const e = tipado()
    expect(e).toMatchObject({ name: 'IaNoDisponibleError', uso: 'pista', proveedor: 'google', modelo: 'gemini-3.1-flash-lite', respaldo: 'claude-haiku-5-5' })
    expect((e.cause as { statusCode: number }).statusCode).toBe(503)
  })
  it('copia el status y isRetryable de la causa, y sigue siendo un APICallError para el reintento del SDK', () => {
    const causa = Object.assign(caido(503), { isRetryable: true, [Symbol.for('vercel.ai.error.AI_APICallError')]: true })
    const e = new IaNoDisponibleError({ uso: 'pista', proveedor: 'google', modelo: 'm', causa })
    expect(e.statusCode).toBe(503)
    expect(e.isRetryable).toBe(true)
    expect((e as unknown as Record<symbol, unknown>)[Symbol.for('vercel.ai.error.AI_APICallError')]).toBe(true)
    const sinSdk = new IaNoDisponibleError({ uso: 'pista', proveedor: 'google', modelo: 'm', causa: Object.assign(new Error('x'), { statusCode: 429 }) })
    expect(sinSdk.statusCode).toBe(429)
    expect((sinSdk as unknown as Record<symbol, unknown>)[Symbol.for('vercel.ai.error.AI_APICallError')]).toBeUndefined()
  })
  it('se reconoce aunque lo envuelva otro error (el reintento del SDK)', () => {
    const envuelto = Object.assign(new Error('reintentos'), { name: 'AI_RetryError', lastError: tipado() })
    expect(esIaNoDisponibleTipado(envuelto)).toBe(true)
    expect(iaNoDisponibleDe(envuelto)?.uso).toBe('pista')
    expect(esIaNoDisponibleTipado(new Error('otro'))).toBe(false)
  })
})

describe('esIaNoDisponible (BA3)', () => {
  it('el error tipado y las caídas del proveedor sí; los errores nuestros no', () => {
    expect(esIaNoDisponible(tipado())).toBe(true)
    expect(esIaNoDisponible(caido(503))).toBe(true)
    expect(esIaNoDisponible(caido(429))).toBe(true)
    expect(esIaNoDisponible(Object.assign(new Error('fetch failed'), { name: 'AI_APICallError' }))).toBe(true)
    // Un corte de la base y un 404 de modelo mal configurado siguen siendo 500 visibles.
    expect(esIaNoDisponible(Object.assign(new Error('fetch failed'), { name: 'NeonDbError' }))).toBe(false)
    expect(esIaNoDisponible(Object.assign(new Error('x'), { code: 'ECONNRESET' }))).toBe(false)
    expect(esIaNoDisponible(caido(404))).toBe(false)
    expect(esIaNoDisponible(Object.assign(new Error('x'), { name: 'AI_RetryError', lastError: caido(404) }))).toBe(false)
    expect(esIaNoDisponible(Object.assign(new Error('x'), { name: 'AI_RetryError', lastError: caido(503) }))).toBe(true)
    expect(esIaNoDisponible(Object.assign(new Error('no cierra el esquema'), { name: 'AI_NoObjectGeneratedError' }))).toBe(false)
    expect(esIaNoDisponible(caido(401))).toBe(false)
    expect(esIaNoDisponible(new Error('bug nuestro'))).toBe(false)
    expect(esIaNoDisponible(null)).toBe(false)
  })
})

describe('las respuestas (BA3)', () => {
  it('docente con banco: el mensaje pedido y el link al banco', () => {
    expect(cuerpoIaNoDisponible({ banco: true })).toEqual({
      error: 'La IA no responde ahora; probá en unos minutos. Mientras tanto, podés armar la tarea con tu banco.',
      codigo: CODIGO_IA_NO_DISPONIBLE,
      banco: '/teacher/banco',
    })
  })
  it('docente sin banco (las otras rutas de IA): claro, sin prometer el banco', () => {
    const c = cuerpoIaNoDisponible()
    expect(c.error).toBe('La IA no responde ahora; probá en unos minutos.')
    expect(c.banco).toBeUndefined()
  })
  it('503 con Retry-After, no un 500 genérico', async () => {
    const r = respuestaIaNoDisponible({ banco: true })
    expect(r.status).toBe(503)
    expect(r.headers.get('retry-after')).toBe('120')
    expect((await r.json()).codigo).toBe('ia_no_disponible')
  })
  it('alumno: 503 con el motivo para que la pantalla no muestre nada', async () => {
    const r = respuestaIaNoDisponibleParaAlumno()
    expect(r.status).toBe(503)
    const cuerpo = await r.json()
    expect(cuerpo.motivo).toBe('ia_no_disponible')
    expect(cuerpo.banco).toBeUndefined()
  })
})
