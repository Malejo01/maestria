import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { costoPorAngulo, decisionN4, leerGasto, pagosPorDiaYPlan, registrosPorUtm, ventanaDelResumen, TOPE_POR_DOCENTE } from '@/lib/resumen-del-lunes'

/** L63-4 · La cuenta de N4: ¿MaestrIA ya se paga la mitad de su anuncio? */
describe('decisionN4', () => {
  const semana = { desde: '2027-01-11', hasta: '2027-01-17' }
  const gasto = { a1: 7000, a2: 7000, a3: 7000 }
  const docente = (monto: number) => ({ plan: 'particular', monto })
  const pase = (monto: number) => ({ plan: 'pase_alumno', monto })
  const n4 = (pagos: { plan: string; monto: number }[] | null, g: Record<string, number> = gasto, ventana = semana) => decisionN4({ ventana, gasto: g, pagos })

  it('la mitad justa alcanza', () => {
    const r = n4([docente(10500)])
    expect(r.estado).toBe('se-suman')
    expect(r.linea).toBe('N4: pagos $10500 (de docentes $10500), gasto de MaestrIA $21000, 50 %. Llega a la mitad: se suman $3000 por día para autodidactas (antes, K1–K4 y /alumnos publicados).')
  })
  it('un peso menos no, y no lo redondea a 50 %', () => {
    const r = n4([docente(10499)])
    expect(r.estado).toBe('no-llega')
    expect(r.linea).toContain('49 %. No llega a la mitad: no se suman. Si quedó muy por debajo, preguntarle a Mauro.')
  })
  it('si solo llega contando los pases de alumno, lo decide Mauro', () => {
    const r = n4([docente(5000), pase(6000)])
    expect(r.estado).toBe('preguntar')
    expect(r.linea).toContain('(de docentes $5000)')
    expect(r.linea).toContain('preguntarle a Mauro')
  })
  it.each<[string, Record<string, number>]>([
    ['falta un ángulo', { a1: 7000, a2: 7000 }],
    ['sin gasto', {}],
    ['todo en cero', { a1: 0, a2: 0, a3: 0 }],
  ])('%s: no decide', (_, g) => {
    const r = n4([docente(99999)], g)
    expect(r.estado).toBe('sin-datos')
    expect(r.linea).toContain('--gasto')
  })
  it('sin la tabla de pagos no decide', () => {
    expect(n4(null).estado).toBe('sin-datos')
  })
  it('otra semana no decide nada', () => {
    const r = n4([docente(99999)], gasto, { desde: '2027-01-18', hasta: '2027-01-24' })
    expect(r.estado).toBe('otra-semana')
    expect(r.linea).toContain('--desde=2027-01-11 --hasta=2027-01-17')
  })
  it('el script la imprime', () => {
    expect(readFileSync('scripts/qa/resumen-del-lunes.ts', 'utf8')).toContain('decisionN4(')
  })
})

/** L62-4 · El resumen de los lunes: lo que se decide sin base. */
describe('leerGasto', () => {
  it('a1=1000,a2=2.500', () => {
    expect(leerGasto('a1=1000,a2=2.500')).toEqual({ a1: 1000, a2: 2500 })
  })
  it('sin gasto, vacío', () => {
    expect(leerGasto(null)).toEqual({})
  })
  it.each(['a4=10', 'a1', 'a1=', 'a1=-5', 'a1=mucho', 'a1=1,5', 'a1=1,a1=2'])('«%s» es un error, no un cero', (texto) => {
    expect(() => leerGasto(texto)).toThrow(/--gasto/)
  })
})

describe('ventanaDelResumen', () => {
  it('por defecto, la semana pasada completa (lunes a domingo, hora de Argentina)', () => {
    expect(ventanaDelResumen(new Date('2027-01-18T12:00:00Z'))).toEqual({ desde: '2027-01-11', hasta: '2027-01-17' })
    // Domingo 23:00 en Argentina todavía es la semana del 11.
    expect(ventanaDelResumen(new Date('2027-01-18T02:00:00Z'))).toEqual({ desde: '2027-01-04', hasta: '2027-01-10' })
  })
  it('con --desde y --hasta', () => {
    expect(ventanaDelResumen(new Date('2027-01-18T12:00:00Z'), '2027-01-11', '2027-01-13')).toEqual({ desde: '2027-01-11', hasta: '2027-01-13' })
    expect(() => ventanaDelResumen(new Date(), '2027-01-13', '2027-01-11')).toThrow()
    expect(() => ventanaDelResumen(new Date(), '13/1', undefined)).toThrow()
  })
})

describe('costoPorAngulo (N5)', () => {
  const docentes = (...utm: (string | null)[]) => utm.map((utmContent) => ({ utmContent }))
  it('el que pasa de $3.000 por docente se pausa y el más barato recibe más', () => {
    expect(TOPE_POR_DOCENTE).toBe(3000)
    const r = costoPorAngulo({ a1: 6000, a2: 7000, a3: 9000 }, docentes('a1-x', 'a1-y', 'a1', 'a2-z', 'a3-a', 'a3-b', 'a3-c', 'a12', null))
    expect(r).toEqual([
      { angulo: 'a1', gasto: 6000, docentes: 3, costo: 2000, accion: 'mas-plata' },
      { angulo: 'a2', gasto: 7000, docentes: 1, costo: 7000, accion: 'pausar' },
      { angulo: 'a3', gasto: 9000, docentes: 3, costo: 3000, accion: 'sigue' },
    ])
  })
  it('sin docentes: se pausa solo si ya gastó más de $3.000', () => {
    expect(costoPorAngulo({ a1: 3001, a2: 3000 }, [])).toEqual([
      { angulo: 'a1', gasto: 3001, docentes: 0, costo: null, accion: 'pausar' },
      { angulo: 'a2', gasto: 3000, docentes: 0, costo: null, accion: 'sigue' },
    ])
  })
  it('sin el gasto de un ángulo no se decide', () => {
    expect(costoPorAngulo({}, docentes('a2-x'))).toEqual([{ angulo: 'a2', gasto: null, docentes: 1, costo: null, accion: 'sin-gasto' }])
  })
})

describe('registros y pagos', () => {
  it('por utm_content, con los que no traen', () => {
    expect(registrosPorUtm([{ utmContent: 'a1-x' }, { utmContent: null }, { utmContent: 'a1-x' }, {}])).toEqual([
      { utm_content: '(sin utm_content)', docentes: 2 },
      { utm_content: 'a1-x', docentes: 2 },
    ])
  })
  it('pagos por día y plan, con el total', () => {
    expect(
      pagosPorDiaYPlan([
        { dia: '2027-01-12', plan: 'aula', monto: 100 },
        { dia: '2027-01-11', plan: 'particular', monto: 50 },
        { dia: '2027-01-12', plan: 'aula', monto: 200 },
      ]),
    ).toEqual({ filas: [{ dia: '2027-01-11', plan: 'particular', pagos: 1, monto: 50 }, { dia: '2027-01-12', plan: 'aula', pagos: 2, monto: 300 }], pagos: 3, monto: 350 })
  })
})

describe('scripts/qa/resumen-del-lunes.ts', () => {
  const s = () => readFileSync('scripts/qa/resumen-del-lunes.ts', 'utf8')
  it('no escribe y va a staging si no se pide otra cosa', () => {
    expect(s()).not.toMatch(/\b(INSERT|UPDATE|DELETE|ALTER|DROP|CREATE|TRUNCATE)\b/)
    expect(s()).toContain("'--env=staging'")
    expect(s()).toContain('resolveDbTarget(')
    expect(s()).not.toContain('--aplicar')
  })
})
