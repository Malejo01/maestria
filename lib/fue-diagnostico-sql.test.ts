import { neon } from '@neondatabase/serverless'
import { describe, expect, it } from 'vitest'
import { esDiagnostico, fueDiagnostico } from './fue-diagnostico-sql'

/** Con el driver de verdad (sin conectarse): la condición entra como SQL, no como parámetro. */
const sql = neon('postgres://usuario:clave@servidor.invalid/base')
const armada = (consulta: unknown) => (consulta as { queryData: { toParameterizedQuery?: () => unknown }; parameterizedQuery?: { query: string; params: unknown[] } })

describe('EQD1.4 · la condición compartida', () => {
  it('mira el cuestionario y la marca del intento, y la columna se lee con to_jsonb (anda sin la 084)', () => {
    const consulta = armada(sql`SELECT 1 WHERE ${esDiagnostico('att', 'tq')} AND id = ${7}`)
    const texto = JSON.stringify(consulta.parameterizedQuery ?? consulta.queryData)
    expect(texto).toContain("to_jsonb(tq) ->> 'tipo'")
    expect(texto).toContain("to_jsonb(att) ->> 'fue_diagnostico'")
    expect(texto).not.toContain('att.fue_diagnostico')
  })

  it('la marca sola, para donde no hay cuestionario', () => {
    const consulta = armada(sql`SELECT 1 WHERE NOT ${fueDiagnostico('att')}`)
    expect(JSON.stringify(consulta.parameterizedQuery ?? consulta.queryData)).toContain("to_jsonb(att) ->> 'fue_diagnostico'")
  })
})
