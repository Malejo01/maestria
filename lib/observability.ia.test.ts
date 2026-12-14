import { describe, expect, it, vi } from 'vitest'

const { scopes } = vi.hoisted(() => ({ scopes: [] as { tags: Record<string, string>; fingerprint: string[] | null }[] }))
vi.mock('@sentry/nextjs', () => ({
  withScope: (fn: (scope: unknown) => void) => {
    const s = { tags: {} as Record<string, string>, fingerprint: null as string[] | null }
    scopes.push(s)
    fn({
      setLevel: () => {},
      setTag: (k: string, v: string) => (s.tags[k] = v),
      setContext: () => {},
      setFingerprint: (f: string[]) => (s.fingerprint = f),
    })
  },
  captureException: () => {},
}))

import { IaNoDisponibleError } from '@/lib/ia-no-disponible-error'
import { captureAiSchemaFailure, captureRouteFailure, etiquetarErrorDeIa } from './observability'

const caida = (uso: string, proveedor = 'google', modelo = 'gemini-3.1-flash-lite') => new IaNoDisponibleError({ uso, proveedor, modelo, respaldo: 'claude-haiku-5-5' })
const ultimo = () => scopes[scopes.length - 1]

describe('errores de IA agrupados por uso y proveedor (BA4)', () => {
  it('la caída de los dos proveedores lleva uso, proveedor y modelo, y un fingerprint por uso y proveedor', () => {
    captureRouteFailure(caida('pista'), { endpoint: '/api/quiz/pista', status: 500 })
    expect(ultimo().tags).toMatchObject({ uso: 'pista', proveedor: 'google', modelo: 'gemini-3.1-flash-lite', error_kind: 'ai_no_disponible' })
    expect(ultimo().fingerprint).toEqual(['ia-no-disponible', 'pista', 'google', 'sin-status'])
  })

  it('el mismo uso y proveedor da el mismo fingerprint aunque cambie el mensaje; otro uso, otro issue', () => {
    captureRouteFailure(caida('pista'), { endpoint: 'a' })
    const a = ultimo().fingerprint
    captureRouteFailure(Object.assign(caida('pista'), { message: 'otro texto' }), { endpoint: 'b' })
    expect(ultimo().fingerprint).toEqual(a)
    captureRouteFailure(caida('corregir'), { endpoint: 'a' })
    expect(ultimo().fingerprint).not.toEqual(a)
  })

  it('una caída de un solo proveedor (sin tipar) se agrupa con el uso de la ruta', () => {
    captureRouteFailure(Object.assign(new Error('x'), { name: 'AI_APICallError', statusCode: 503 }), { endpoint: 'a', uso: 'corregir_tipos' })
    expect(ultimo().tags).toMatchObject({ uso: 'corregir_tipos', error_kind: 'ai_provider', status_proveedor: '503' })
    expect(ultimo().fingerprint).toEqual(['ia-proveedor', 'corregir_tipos', 'desconocido', '5xx'])
  })

  it('un error que no es de IA no recibe etiquetas de IA', () => {
    captureRouteFailure(new Error('bug'), { endpoint: 'a' })
    expect(ultimo().tags.uso).toBeUndefined()
    expect(ultimo().fingerprint).toBeNull()
  })

  it('el cupo (429) y la caída (5xx) son issues distintos del mismo uso', () => {
    const sdk = (statusCode: number) => Object.assign(new Error('x'), { name: 'AI_APICallError', statusCode })
    captureRouteFailure(sdk(429), { endpoint: 'a', uso: 'pista' })
    const cupo = ultimo().fingerprint
    captureRouteFailure(sdk(503), { endpoint: 'a', uso: 'pista' })
    expect(ultimo().fingerprint).not.toEqual(cupo)
    expect(ultimo().tags.status_proveedor).toBe('503')
  })

  it('un corte de la base (Neon dice «fetch failed») y un 404 de modelo mal configurado no se etiquetan como proveedor', () => {
    captureRouteFailure(Object.assign(new Error('fetch failed'), { name: 'NeonDbError' }), { endpoint: 'a', uso: 'pista' })
    expect(ultimo().tags.error_kind).toBe('route')
    expect(ultimo().fingerprint).toBeNull()
    captureRouteFailure(Object.assign(new Error('model not found'), { name: 'AI_APICallError', statusCode: 404 }), { endpoint: 'a', uso: 'pista' })
    expect(ultimo().tags.error_kind).toBe('route')
    expect(ultimo().fingerprint).toBeNull()
  })

  it('un fallo de esquema con uso se agrupa por uso, sin confundirse con una caída', () => {
    captureAiSchemaFailure(new Error('esquema'), { endpoint: '/api/x', fallback: 'none', uso: 'leer_programa' })
    expect(ultimo().tags).toMatchObject({ uso: 'leer_programa', ai_endpoint: '/api/x' })
    expect(ultimo().fingerprint).toEqual(['ia-esquema', 'leer_programa', 'desconocido'])
  })

  it('etiquetarErrorDeIa no lleva nada que no sea nombre de uso, proveedor o modelo', () => {
    const tags: Record<string, string> = {}
    etiquetarErrorDeIa({ setTag: (k, v) => (tags[k] = String(v)), setFingerprint: () => {} }, caida('ensayo', 'anthropic', 'claude-haiku-5-5'))
    expect(Object.values(tags).join(' ')).not.toMatch(/@|\s{2,}/)
    expect(tags).toMatchObject({ uso: 'ensayo', proveedor: 'anthropic', modelo: 'claude-haiku-5-5' })
  })
})

describe('LS327b · aviso al llegar a la mitad del tope de invitados', () => {
  it('avisa una sola vez por día y solo desde el 50 %', async () => {
    const { avisarMitadDelTopeDeInvitados, olvidarAvisoDeInvitados } = await import('./observability')
    olvidarAvisoDeInvitados()
    const antes = scopes.length
    const dia = Date.parse('2026-12-11T10:00:00Z')
    expect(avisarMitadDelTopeDeInvitados({ spentUsd: 1.4, budgetUsd: 3 }, dia)).toBe(false)
    expect(scopes.length).toBe(antes)
    expect(avisarMitadDelTopeDeInvitados({ spentUsd: 1.5, budgetUsd: 3 }, dia)).toBe(true)
    expect(avisarMitadDelTopeDeInvitados({ spentUsd: 2, budgetUsd: 3 }, dia + 3600_000)).toBe(false)
    expect(scopes.length).toBe(antes + 1)
    expect(ultimo().tags).toMatchObject({ error_kind: 'ai_budget_half', ai_budget_pool: 'guest' })
    expect(avisarMitadDelTopeDeInvitados({ spentUsd: 2, budgetUsd: 3 }, dia + 24 * 3600_000)).toBe(true)
  })
})
