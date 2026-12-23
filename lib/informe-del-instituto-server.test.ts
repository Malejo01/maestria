import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, queryMock, transaccionMock } = vi.hoisted(() => {
  const query = vi.fn()
  // Como el driver: recibe una función que arma las consultas con `txn.query` y las manda juntas.
  const transaction = vi.fn(async (armar: (txn: { query: (t: string, p?: unknown[]) => Promise<unknown> }) => Promise<unknown>[], _opciones?: unknown) => Promise.all(armar({ query: (t, p) => query(t, p) })))
  return { sqlMock: Object.assign(vi.fn(), { query, transaction }), queryMock: query, transaccionMock: transaction }
})
vi.mock('@/lib/db', () => ({ sql: sqlMock }))

import { CONSULTA_APROBADOS_DEL_PILOTO, CONSULTA_HAY_078, CONSULTA_HAY_082, CONSULTA_HAY_OPINIONES, CONSULTA_PRACTICAS_POR_ALUMNO, CONSULTA_TEMAS_DEL_PILOTO } from './lectura-del-piloto'
import { consultasDelInforme, leerInformeDelInstituto, turnoDeLaUrl, ventanaDelInforme } from './informe-del-instituto-server'

const fila = (o: Record<string, unknown> = {}) => ({
  programa_id: 3, materias: 20, invitados: 10, cuentas: 10, con_resultado: 15, con_diagnostico: 12, con_practica: 12, con_dos_practicas: 8, con_tp: 0,
  examen_pasado: 0, seg_n: 0, seg_suma: 0, post_n: 0, post_suma: 0, ...o,
})

interface Mundo { hay082?: boolean; aprobados?: Record<string, number>[]; temas?: Record<string, unknown>[]; practicas?: number[]; falla082?: boolean }
function mundo({ hay082 = true, aprobados = [], temas = [], practicas = [], falla082 = false }: Mundo = {}) {
  queryMock.mockImplementation(async (texto: string) => {
    if (texto === CONSULTA_HAY_078 || texto === CONSULTA_HAY_OPINIONES) return [{ hay: true }]
    if (texto === CONSULTA_HAY_082) {
      if (falla082) throw new Error('red caída')
      return [{ hay: hay082 }]
    }
    if (texto === CONSULTA_PRACTICAS_POR_ALUMNO) return practicas.map((p) => ({ programa_id: 3, practicas: p }))
    if (texto === CONSULTA_TEMAS_DEL_PILOTO) return temas
    if (texto === CONSULTA_APROBADOS_DEL_PILOTO) return aprobados
    if (texto.includes('FROM programas_compartidos WHERE institucion_id')) return [{ id: 3, nombre: 'Álgebra I' }]
    return [fila()]
  })
}

beforeEach(() => {
  queryMock.mockReset()
  transaccionMock.mockClear()
})

const ventana = { desde: '2026-10-01', hasta: '2026-12-22', turno: null, indice: null, origen: 'piloto' as const }

describe('COM7 · la ventana', () => {
  const mesa = { tipo: 'mesa' as const, nombre: 'Mesa de febrero', desde: '2027-02-08', hasta: '2027-03-12' }
  const cuatri = { tipo: 'cuatrimestre' as const, nombre: 'Primer cuatrimestre', desde: '2026-08-10', hasta: '2026-11-27' }
  it('sin calendario son los últimos 90 días', () => {
    expect(ventanaDelInforme([], null, '2026-12-22')).toEqual({ desde: '2026-09-23', hasta: '2026-12-22', turno: null, indice: null, origen: 'ultimos_dias' })
  })
  it('con calendario es desde el primer turno hasta hoy', () => {
    expect(ventanaDelInforme([mesa, cuatri], null, '2026-12-22')).toEqual({ desde: '2026-08-10', hasta: '2026-12-22', turno: null, indice: null, origen: 'piloto' })
  })
  it('si el primer turno todavía no empezó, vuelve a los 90 días', () => {
    expect(ventanaDelInforme([mesa], null, '2026-12-22').origen).toBe('ultimos_dias')
  })
  it('un turno elegido es su desde y su hasta, con su nombre', () => {
    expect(ventanaDelInforme([cuatri, mesa], 1, '2026-12-22')).toEqual({ desde: '2027-02-08', hasta: '2027-03-12', turno: 'Mesa de febrero', indice: 1, origen: 'turno' })
  })
  it('un turno que no existe cae al piloto', () => {
    expect(ventanaDelInforme([cuatri], 5, '2026-12-22').origen).toBe('piloto')
  })
  it('turnoDeLaUrl solo acepta enteros chicos', () => {
    expect([turnoDeLaUrl('0'), turnoDeLaUrl('11'), turnoDeLaUrl('x'), turnoDeLaUrl('-1'), turnoDeLaUrl('123'), turnoDeLaUrl(undefined), turnoDeLaUrl(['1'])]).toEqual([0, 11, null, null, null, null, null])
  })
})

describe('COM7 · leerInformeDelInstituto', () => {
  it('pasa el desde, el instituto y el hasta, y arma la fila de la materia', async () => {
    mundo({ practicas: [1, 2, 3, 4, 5, 6, 7, 8], temas: [{ programa_id: 3, tema: 'Límites', correctas: 2, total: 10, personas: 6 }] })
    const r = await leerInformeDelInstituto(9, ventana)
    expect(typeof r).toBe('object')
    const llamada = queryMock.mock.calls.find((c) => String(c[0]).includes('BETWEEN $1::date AND $3::date'))
    expect(llamada?.[1]).toEqual(['2026-10-01', 9, '2026-12-22'])
    if (r === 'sin_migracion') throw new Error('no')
    expect(r.programas).toHaveLength(1)
    expect(r.programas[0]).toMatchObject({ programaId: 3, nombre: 'Álgebra I', entraron: 20, practicasPorAlumno: 4.5, temasFlojos: [{ tema: 'Límites', aciertos: 20, respuestas: 10 }] })
  })

  it('con 6 personas en un tema y 4 en otro, solo el primero sale como flojo', async () => {
    mundo({ temas: [{ programa_id: 3, tema: 'A', correctas: 5, total: 10, personas: 6 }, { programa_id: 3, tema: 'B', correctas: 0, total: 10, personas: 4 }] })
    const r = await leerInformeDelInstituto(9, ventana)
    if (r === 'sin_migracion') throw new Error('no')
    expect(r.programas[0].temasFlojos.map((t) => t.tema)).toEqual(['A'])
  })

  it('prácticas por alumno con 4 que practicaron sale «<5»', async () => {
    mundo({ practicas: [1, 2, 3, 4] })
    const r = await leerInformeDelInstituto(9, ventana)
    if (r === 'sin_migracion') throw new Error('no')
    expect(r.programas[0].practicasPorAlumno).toBe('<5')
  })

  it('aprobados con la 082: 3 y 7 salen «<5», y el turno elegido viaja como $4', async () => {
    mundo({ aprobados: [{ programa_id: 3, aprobe: 3, no_aprobe: 7, no_rendi: 0 }] })
    const r = await leerInformeDelInstituto(9, { ...ventana, turno: 'Mesa de febrero', indice: 1, origen: 'turno' })
    if (r === 'sin_migracion') throw new Error('no')
    expect(r.programas[0].aprobados).toEqual({ aprobe: '<5', noAprobe: '<5', noRendi: 0 })
    expect(queryMock.mock.calls.find((c) => c[0] === CONSULTA_APROBADOS_DEL_PILOTO)?.[1]).toEqual(['2026-10-01', 9, '2026-12-22', 'Mesa de febrero'])
  })

  it('sin la 082: «sin dato (falta la 082)», nunca 0, y no consulta la tabla', async () => {
    mundo({ hay082: false })
    const r = await leerInformeDelInstituto(9, ventana)
    if (r === 'sin_migracion') throw new Error('no')
    expect(r.hay082).toBe(false)
    expect(r.programas[0].aprobados).toBe('sin dato (falta la 082)')
    expect(queryMock.mock.calls.some((c) => c[0] === CONSULTA_APROBADOS_DEL_PILOTO)).toBe(false)
  })

  it('si la pregunta por la 082 falla (base caída), tampoco inventa un 0', async () => {
    mundo({ falla082: true })
    const r = await leerInformeDelInstituto(9, ventana)
    if (r === 'sin_migracion') throw new Error('no')
    expect(r.programas[0].aprobados).toBe('sin dato (falta la 082)')
  })

  it('sin la 071 devuelve sin_migracion', async () => {
    queryMock.mockImplementation(async (texto: string) => {
      if (texto.includes('to_regclass')) return [{ hay: false }]
      throw Object.assign(new Error('no existe'), { code: '42P01' })
    })
    expect(await leerInformeDelInstituto(9, ventana)).toBe('sin_migracion')
  })

  it('con un id que no sirve no consulta nada', async () => {
    expect(await leerInformeDelInstituto(0, ventana)).toMatchObject({ programas: [] })
    expect(queryMock).not.toHaveBeenCalled()
  })

  it('lo devuelto no trae ningún dato de personas', async () => {
    mundo({ aprobados: [{ programa_id: 3, aprobe: 6, no_aprobe: 6, no_rendi: 6 }], practicas: [1, 2, 3, 4, 5] })
    const json = JSON.stringify(await leerInformeDelInstituto(9, ventana))
    for (const clave of ['email', 'user_id', 'userId', 'comentario', 'materia_id']) expect(json).not.toContain(clave)
  })
})

describe('COM7 · una sola transacción de solo lectura', () => {
  it('todas las consultas del informe van en una transacción con readOnly: true', async () => {
    mundo()
    await leerInformeDelInstituto(9, ventana)
    expect(transaccionMock).toHaveBeenCalledTimes(1)
    expect(transaccionMock.mock.calls[0][1]).toEqual({ readOnly: true })
  })
})

describe('COM7 · los parámetros de cada consulta', () => {
  const casos = [
    { nombre: 'sin turno, con todo', tp: true, encuesta: true, hay082: true, ventana },
    { nombre: 'con un turno', tp: true, encuesta: true, hay082: true, ventana: { ...ventana, turno: 'Mesa de febrero', indice: 0, origen: 'turno' as const } },
    { nombre: 'sin 078, sin 072 ni 082', tp: false, encuesta: false, hay082: false, ventana },
  ]
  for (const c of casos) {
    it(`${c.nombre}: el $n más alto es la cantidad de parámetros y no queda ninguno huérfano`, () => {
      for (const q of consultasDelInforme({ ...c, institucionId: 9 })) {
        const usados = new Set([...q.texto.matchAll(/\$(\d+)/g)].map((m) => Number(m[1])))
        const max = Math.max(0, ...usados)
        expect(max, `${q.nombre}: $n máximo`).toBe(q.parametros.length)
        for (let i = 1; i <= max; i++) expect(usados.has(i), `${q.nombre}: falta $${i}`).toBe(true)
      }
    })
  }
  it('sin la 082 no arma la consulta de aprobados', () => {
    expect(consultasDelInforme({ tp: true, encuesta: true, hay082: false, institucionId: 9, ventana }).map((q) => q.nombre)).not.toContain('aprobados')
  })
})

describe('COM7 · dos turnos con el mismo nombre', () => {
  it('el activo se decide por posición', () => {
    const t = (d: string) => ({ tipo: 'mesa' as const, nombre: 'Mesa', desde: d, hasta: d })
    expect(ventanaDelInforme([t('2027-02-01'), t('2027-07-01')], 1, '2027-08-01').indice).toBe(1)
  })
})

describe('COM7 · el informe solo lee', () => {
  it('sin INSERT, UPDATE ni DELETE en la fuente del módulo', () => {
    const fuente = readFileSync(join(__dirname, 'informe-del-instituto-server.ts'), 'utf8')
    expect(fuente).not.toMatch(/\b(insert|update|delete)\b/i)
  })
})

describe('COM7 · lo puro del informe tampoco escribe', () => {
  it('sin INSERT, UPDATE ni DELETE en lib/informe-del-instituto.ts', () => {
    expect(readFileSync(join(__dirname, 'informe-del-instituto.ts'), 'utf8')).not.toMatch(/\b(insert|update|delete)\b/i)
  })
})
