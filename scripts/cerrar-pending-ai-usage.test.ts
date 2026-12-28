import { describe, expect, it } from 'vitest'
import type { Sql } from './lib/db-target'
import {
  conEntornoPorDefecto,
  ejecutar,
  entornoPedido,
  leerArgumentos,
  negativaPorDestino,
  textoDelResumen,
  type FilaDelResumen,
} from './cerrar-pending-ai-usage'

/** `sql` de mentira: anota cada consulta (texto y valores) y contesta según sea SELECT o UPDATE. */
function sqlDeMentira(filas: FilaDelResumen[], cerradas: number[] = []) {
  const consultas: { texto: string; valores: unknown[] }[] = []
  const sql = ((partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join('?').replace(/\s+/g, ' ').trim()
    consultas.push({ texto, valores })
    return Promise.resolve(texto.startsWith('UPDATE') ? cerradas.map((id) => ({ id })) : filas)
  }) as unknown as Sql
  return { sql, consultas }
}

const fila = (endpoint: string, model: string, filas: number, desde: string, hasta: string): FilaDelResumen => ({
  endpoint,
  model,
  filas,
  mas_vieja: new Date(desde),
  mas_nueva: new Date(hasta),
})

const FILAS = [
  fila('quiz_generation', 'modelo-a', 3, '2026-09-02T10:00:00Z', '2026-12-20T11:00:00Z'),
  fila('autodidacta', 'modelo-b', 1, '2026-08-01T09:30:00Z', '2026-08-01T09:30:00Z'),
]

describe('leerArgumentos', () => {
  it('sin flags no escribe y el umbral es de 10 minutos', () => {
    expect(leerArgumentos([])).toEqual({ aplicar: false, minutos: 10 })
  })

  it('--estimar no escribe; --aplicar sí', () => {
    expect(leerArgumentos(['--estimar']).aplicar).toBe(false)
    expect(leerArgumentos(['--aplicar']).aplicar).toBe(true)
  })

  it('--estimar y --aplicar juntos se rechazan', () => {
    expect(() => leerArgumentos(['--estimar', '--aplicar'])).toThrow(/a la vez/)
  })

  it('acepta un umbral mayor', () => {
    expect(leerArgumentos(['--minutos=60']).minutos).toBe(60)
  })

  it.each(['9', '0', '-20', '10.5', 'diez', '', '1e3'])('rechaza --minutos=%s', (valor) => {
    expect(() => leerArgumentos([`--minutos=${valor}`])).toThrow(/--minutos/)
  })

  it.each(['--aplica', '--minutos', '--env', 'production'])('rechaza el argumento desconocido %s', (arg) => {
    expect(() => leerArgumentos([arg])).toThrow(/desconocido/)
  })

  it('--env= lo lee db-target, no es desconocido', () => {
    expect(leerArgumentos(['--env=production'])).toEqual({ aplicar: false, minutos: 10 })
  })
})

describe('destino', () => {
  it('sin --env agrega --env=staging', () => {
    expect(conEntornoPorDefecto(['--aplicar'])).toEqual(['--aplicar', '--env=staging'])
  })

  it('respeta un --env explícito', () => {
    expect(conEntornoPorDefecto(['--env=production'])).toEqual(['--env=production'])
    expect(entornoPedido(['--env=production'])).toBe('production')
  })

  it('producción real solo con --env=production', () => {
    expect(negativaPorDestino('staging', true)).toMatch(/--env=production/)
    expect(negativaPorDestino('local', true)).toMatch(/--env=production/)
    expect(negativaPorDestino('production', true)).toBeNull()
    expect(negativaPorDestino('staging', false)).toBeNull()
  })
})

describe('textoDelResumen', () => {
  it('sin filas lo dice', () => {
    expect(textoDelResumen([], 10)).toMatch(/No hay filas pending de más de 10 minutos/)
  })

  it('suma el total, da el rango de fechas y una línea por bucket y modelo', () => {
    const texto = textoDelResumen(FILAS, 10)
    expect(texto).toContain('4 filas pending de más de 10 minutos')
    expect(texto).toContain('La más vieja: 2026-08-01T09:30:00.000Z')
    expect(texto).toContain('Rango: 2026-08-01T09:30:00.000Z a 2026-12-20T11:00:00.000Z')
    expect(texto).toContain('quiz_generation · modelo-a: 3')
    expect(texto).toContain('autodidacta · modelo-b: 1')
  })
})

describe('ejecutar', () => {
  it('sin --aplicar solo lee', async () => {
    const { sql, consultas } = sqlDeMentira(FILAS)
    const salida: string[] = []
    await ejecutar(sql, { aplicar: false, minutos: 10 }, (l) => salida.push(l))
    expect(consultas).toHaveLength(1)
    expect(consultas[0].texto).toMatch(/^SELECT/)
    expect(consultas[0].texto).toContain("status = 'pending' AND created_at < NOW() - make_interval(mins => ?)")
    expect(consultas[0].valores).toEqual([10])
    expect(salida.join('\n')).toContain('No se escribió nada')
  })

  it('con --aplicar pasa a error solo las pending viejas, sin tocar costo ni tokens', async () => {
    const { sql, consultas } = sqlDeMentira(FILAS, [1, 2, 3, 4])
    const salida: string[] = []
    await ejecutar(sql, { aplicar: true, minutos: 30 }, (l) => salida.push(l))
    const update = consultas[1]
    expect(update.texto).toBe(
      "UPDATE ai_usage_log SET status = 'error' WHERE status = 'pending' AND created_at < NOW() - make_interval(mins => ?) RETURNING id",
    )
    expect(update.valores).toEqual([30])
    expect(salida.join('\n')).toContain('4 filas cerradas como error')
  })

  it('con --aplicar y nada que cerrar no manda el UPDATE (correrlo de nuevo no hace nada)', async () => {
    const { sql, consultas } = sqlDeMentira([])
    await ejecutar(sql, { aplicar: true, minutos: 10 }, () => {})
    expect(consultas).toHaveLength(1)
  })
})
