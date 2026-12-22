import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  CONSULTA_APROBADOS_DEL_PILOTO, CONSULTA_HAY_082, CONSULTA_PRACTICAS_POR_ALUMNO, CONSULTA_TEMAS_DEL_PILOTO, SIN_DATO_APROBADOS, SUPRIMIDO,
  aprobadosDelPiloto, consultaDelPiloto, esSoloLectura, practicasPorAlumno, temasMasFlojos,
} from './lectura-del-piloto'

describe('COM7 · la ventana en fechas no cambia la de CU1', () => {
  it('por defecto sigue siendo «los últimos $1 días» y sin $3', () => {
    for (const tp of [true, false]) for (const encuesta of [true, false]) {
      const q = consultaDelPiloto({ tp, encuesta })
      expect(q).toContain('AND tp.created_at > NOW() - make_interval(days => $1::int)')
      expect(q).not.toContain('$3')
      expect(q).not.toContain('__')
    }
  })
  it('con fechas usa $1 y $3 en día argentino y sigue siendo de solo lectura', () => {
    const q = consultaDelPiloto({ tp: true, encuesta: true, fechas: true })
    expect(q).toContain('BETWEEN $1::date AND $3::date')
    expect(q).toContain('America/Argentina/Buenos_Aires')
    expect(q).not.toContain('make_interval')
    expect(esSoloLectura(q)).toBe(true)
  })
  it('las consultas nuevas son de solo lectura y no leen datos de personas', () => {
    for (const q of [CONSULTA_PRACTICAS_POR_ALUMNO, CONSULTA_TEMAS_DEL_PILOTO, CONSULTA_APROBADOS_DEL_PILOTO, CONSULTA_HAY_082]) {
      expect(esSoloLectura(q)).toBe(true)
      for (const prohibido of ['email', 'comentario', 'u.name', 'nombre', '__']) expect(q.toLowerCase()).not.toContain(prohibido)
    }
    for (const q of [CONSULTA_PRACTICAS_POR_ALUMNO, CONSULTA_TEMAS_DEL_PILOTO, CONSULTA_APROBADOS_DEL_PILOTO]) expect(q).toContain('$3::date')
    expect(CONSULTA_HAY_082).toContain("to_regclass('public.resultados_de_examen')")
  })
  it('el SELECT final de las consultas nuevas no trae ids de materia', () => {
    for (const q of [CONSULTA_PRACTICAS_POR_ALUMNO, CONSULTA_TEMAS_DEL_PILOTO, CONSULTA_APROBADOS_DEL_PILOTO]) {
      const final = q.slice(q.toLowerCase().lastIndexOf('select'), q.toLowerCase().indexOf('from', q.toLowerCase().lastIndexOf('select')))
      expect(final.replace(/COUNT\([^)]*\)/g, '')).not.toMatch(/materia_id|\bm\.materia\b/)
    }
  })
})

describe('COM7 · temas más flojos', () => {
  const t = (tema: string, correctas: number, total: number, personas: number) => ({ tema, correctas, total, personas })
  it('con 6 personas en un tema y 4 en otro, solo el primero puede salir como flojo', () => {
    const r = temasMasFlojos([t('Funciones', 1, 10, 6), t('Límites', 0, 10, 4)])
    expect(r.map((x) => x.tema)).toEqual(['Funciones'])
  })
  it('son 3 como mucho, de menos a más aciertos', () => {
    const r = temasMasFlojos([t('A', 9, 10, 8), t('B', 2, 10, 8), t('C', 5, 10, 8), t('D', 1, 10, 8), t('E', 7, 10, 8)])
    expect(r.map((x) => x.tema)).toEqual(['D', 'B', 'C'])
    expect(r[0]).toEqual({ tema: 'D', aciertos: 10, respuestas: 10 })
  })
  it('un tema con exactamente 5 personas entra', () => {
    expect(temasMasFlojos([t('A', 1, 5, 5)])).toHaveLength(1)
  })
  it('acepta números como texto y descarta temas sin respuestas o sin nombre', () => {
    expect(temasMasFlojos([{ tema: 'A', correctas: '1', total: '4', personas: '6' }, t('', 0, 4, 9), t('B', 0, 0, 9)]).map((x) => x.tema)).toEqual(['A'])
  })
})

describe('COM7 · prácticas por alumno', () => {
  it('con 4 que practicaron sale «<5»', () => expect(practicasPorAlumno([1, 2, 3, 4])).toBe(SUPRIMIDO))
  it('con 5, la mediana', () => expect(practicasPorAlumno([1, 2, 3, 4, 10])).toBe(3))
  it('con cantidad par promedia los dos del medio', () => expect(practicasPorAlumno([1, 2, 3, 4, 5, 6])).toBe(3.5))
  it('los que no practicaron no cuentan; con ninguno es null', () => {
    expect(practicasPorAlumno([0, 0, 2, 2, 2, 2, 2])).toBe(2)
    expect(practicasPorAlumno([])).toBeNull()
  })
})

describe('COM7 · aprobados', () => {
  const f = (aprobe: number, no_aprobe: number, no_rendi = 0) => ({ aprobe, no_aprobe, no_rendi })
  it('con 3 aprobé y 7 no aprobé, los dos salen «<5» (complementaria)', () => {
    expect(aprobadosDelPiloto(f(3, 7), true)).toEqual({ aprobe: SUPRIMIDO, noAprobe: SUPRIMIDO, noRendi: 0 })
  })
  it('con 0 y 10, salen los dos', () => {
    expect(aprobadosDelPiloto(f(0, 10), true)).toEqual({ aprobe: 0, noAprobe: 10, noRendi: 0 })
  })
  it('con 6, 5 y 0 se muestran tal cual', () => {
    expect(aprobadosDelPiloto(f(6, 5), true)).toEqual({ aprobe: 6, noAprobe: 5, noRendi: 0 })
  })
  it('sin la 082 dice «sin dato (falta la 082)», nunca 0', () => {
    expect(aprobadosDelPiloto(null, false)).toBe(SIN_DATO_APROBADOS)
    expect(SIN_DATO_APROBADOS).toBe('sin dato (falta la 082)')
  })
  it('con la 082 y sin filas es 0 en los tres', () => {
    expect(aprobadosDelPiloto(undefined, true)).toEqual({ aprobe: 0, noAprobe: 0, noRendi: 0 })
  })
})

describe('COM7 · el módulo de la lectura solo lee', () => {
  it('sin INSERT, UPDATE ni DELETE en la fuente', () => {
    const fuente = readFileSync(join(__dirname, 'lectura-del-piloto.ts'), 'utf8')
    expect(fuente).not.toMatch(/\b(insert|update|delete)\b/i)
  })
})
