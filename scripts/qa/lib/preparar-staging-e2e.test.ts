import { describe, expect, it, vi } from 'vitest'
import {
  ALUMNA_DE_PRUEBA,
  conteosInformativos,
  correrPreparacion,
  DOCENTES_DE_E2E,
  exigirStaging,
  opcionesDe,
  pasosDePreparacion,
} from './preparar-staging-e2e'

const pasos = pasosDePreparacion()
const renovar = pasos.find((p) => p.clave === 'renovar_prueba')!
const podar = pasos.find((p) => p.clave === 'podar_repaso')!

describe('preparar-staging-e2e · renovar la prueba', () => {
  it('solo los ids de DOCENTES_DE_E2E', () => {
    expect(DOCENTES_DE_E2E).toEqual(['stg-user-0008'])
    expect(renovar.parametros).toEqual([['stg-user-0008']])
    expect(renovar.aplicar).toMatch(/WHERE id = ANY\(\$1\)/)
  })
  it('solo con plan_nivel = 0 y menos de 7 días (8 días no entra; 6 días o vencida sí)', () => {
    expect(renovar.aplicar).toMatch(/plan_nivel = 0/)
    expect(renovar.aplicar).toMatch(/plan_vence_el < NOW\(\) \+ make_interval\(days => 7\)/)
    expect(renovar.contar).toMatch(/plan_vence_el < NOW\(\) \+ make_interval\(days => 7\)/)
  })
  it('deja 30 días desde ahora y reinicia prueba_iniciada_el', () => {
    expect(renovar.aplicar).toMatch(/^UPDATE users SET prueba_iniciada_el = NOW\(\), plan_vence_el = NOW\(\) \+ make_interval\(days => 30\)/)
  })
  it('no toca ningún otro campo del plan', () => {
    expect(renovar.aplicar).not.toMatch(/plan_nivel\s*=\s*[1-9]|plan_tipo|aula_cursos|fundadora/)
  })
})

describe('preparar-staging-e2e · podar el repaso', () => {
  it('solo la alumna de prueba y los dos marcadores «E2E»', () => {
    expect(podar.parametros).toEqual([ALUMNA_DE_PRUEBA, 'e2e-repaso', 'E2E · %'])
    expect(podar.aplicar).toMatch(/^DELETE FROM quiz_attempts WHERE user_id = \$1 AND completed_at < now\(\) - interval '1 hour' AND id IN \(SELECT quiz_attempt_id FROM quiz_answers WHERE question_id = \$2 OR question_text LIKE \$3\)$/)
  })
  it('no toca un repaso de menos de 1 h (un e2e en curso)', () => {
    expect(podar.aplicar).toContain("completed_at < now() - interval '1 hour'")
  })
  it('el conteo usa la misma condición que el cambio', () => {
    for (const p of pasos) expect(p.contar.split(' WHERE ')[1]).toBe(p.aplicar.split(' WHERE ')[1])
  })
})

describe('preparar-staging-e2e · ningún paso sin prefijo stg-', () => {
  it('todo id que se nombra empieza con stg-', () => {
    const ids = [...DOCENTES_DE_E2E, ALUMNA_DE_PRUEBA, ...pasos.flatMap((p) => p.parametros).filter((x) => typeof x === 'string' && /^stg|^[a-z]+-\d/.test(x as string))]
    for (const id of ids) expect(id).toMatch(/^stg-/)
    for (const c of conteosInformativos()) expect(c.parametros).toEqual([ALUMNA_DE_PRUEBA].concat(c.parametros.slice(1) as string[]))
  })
  it('los conteos informativos son solo SELECT', () => {
    for (const c of conteosInformativos()) expect(c.contar).toMatch(/^SELECT /)
  })
})

describe('preparar-staging-e2e · las compuertas del script', () => {
  it('se niega sin --env=staging (y con otro entorno)', () => {
    expect(() => exigirStaging(['--aplicar'])).toThrow(/--env=staging/)
    expect(() => exigirStaging([])).toThrow()
    expect(() => exigirStaging(['--env=production'])).toThrow()
    expect(() => exigirStaging(['--env=staging'])).not.toThrow()
  })
  it('por defecto es en seco; --dry-run le gana a --aplicar', () => {
    expect(opcionesDe(['--env=staging']).aplicar).toBe(false)
    expect(opcionesDe(['--env=staging', '--aplicar']).aplicar).toBe(true)
    expect(opcionesDe(['--env=staging', '--aplicar', '--dry-run']).aplicar).toBe(false)
  })
})

describe('preparar-staging-e2e · correrPreparacion con un destino falso', () => {
  const destino = (o: { environment?: string; originHost?: string | null; isRealProduction?: boolean; pendiente?: number } = {}) => {
    const { environment = 'staging', originHost = 'ep-x.neon.tech', isRealProduction = false, pendiente = 1 } = o
    const query = vi.fn(async (texto: string) => {
      if (/FROM deployment_env/.test(texto)) return [{ origin_host: originHost }]
      return [{ n: /FROM quiz_answers a JOIN|FROM teacher_programs|FROM classroom_members/.test(texto) ? 5 : pendiente }]
    })
    const transaction = vi.fn(async () => [])
    return { sql: { query, transaction }, environment, host: 'ep-x-pooler.neon.tech', isRealProduction, query, transaction }
  }
  const sinLog = () => {}
  const escrituras = (d: ReturnType<typeof destino>) => d.query.mock.calls.map(([t]) => t).filter((t) => /^(UPDATE|DELETE|INSERT)/.test(t))

  it('con el marcador en production no se llama a query ni a la transacción', async () => {
    const d = destino({ environment: 'production' })
    await expect(correrPreparacion(d, true, sinLog)).rejects.toThrow(/no se limpia nada/)
    expect(d.query).not.toHaveBeenCalled()
    expect(d.transaction).not.toHaveBeenCalled()
  })
  it('con otro origin_host solo se lee el marcador', async () => {
    const d = destino({ originHost: 'ep-otro.neon.tech' })
    await expect(correrPreparacion(d, true, sinLog)).rejects.toThrow(/origin_host/)
    expect(d.query).toHaveBeenCalledTimes(1)
    expect(d.transaction).not.toHaveBeenCalled()
  })
  it('producción real se niega', async () => {
    const d = destino({ isRealProduction: true })
    await expect(correrPreparacion(d, true, sinLog)).rejects.toThrow(/producción real/)
    expect(d.query).not.toHaveBeenCalled()
  })
  it('en seco: cuenta lo que haría y no recibe ningún UPDATE ni DELETE ni transacción', async () => {
    const d = destino()
    const r = await correrPreparacion(d, false, sinLog)
    expect(escrituras(d)).toEqual([])
    expect(d.transaction).not.toHaveBeenCalled()
    expect(r.aplicado).toBe(false)
    expect(r.pendientes).toEqual([{ clave: 'renovar_prueba', n: 1 }, { clave: 'podar_repaso', n: 1 }])
  })
  it('aplicado: una transacción con los dos pasos', async () => {
    const d = destino()
    const r = await correrPreparacion(d, true, sinLog)
    expect(r.aplicado).toBe(true)
    expect(d.transaction).toHaveBeenCalledTimes(1)
    const e = escrituras(d)
    expect(e).toHaveLength(2)
    expect(e[0]).toMatch(/^UPDATE users/)
    expect(e[1]).toMatch(/^DELETE FROM quiz_attempts/)
  })
  it('idempotente: sin nada pendiente no hay transacción ni escritura', async () => {
    const d = destino({ pendiente: 0 })
    const r = await correrPreparacion(d, true, sinLog)
    expect(r.aplicado).toBe(false)
    expect(d.transaction).not.toHaveBeenCalled()
    expect(escrituras(d)).toEqual([])
  })
  it('no imprime nombres ni correos', async () => {
    const d = destino()
    const lineas: string[] = []
    await correrPreparacion(d, false, (t) => lineas.push(t))
    expect(lineas.join('\n')).not.toMatch(/@|stg-/)
  })
})
