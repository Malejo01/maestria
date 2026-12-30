import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  costoPorAngulo,
  decisionN4,
  faltaElGasto,
  leerGasto,
  pagosPorDiaYPlan,
  paraMirar,
  registradosEnLaVentana,
  registrosPorUtm,
  ventanaDelResumen,
  TOPE_POR_DOCENTE,
} from '@/lib/resumen-del-lunes'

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

/** L65-5 · El ensayo del primer informe (18/1): N10 pide avisar si un anuncio gasta sin traer registros. */
describe('paraMirar', () => {
  const lineas = (gasto: Record<string, number>, ...utm: string[]) => paraMirar(costoPorAngulo(gasto, utm.map((utmContent) => ({ utmContent }))))

  it('gastó y no trajo registros, debajo del tope: mirar, y N5 no lo pausa', () => {
    expect(lineas({ a1: 2999, a2: 3000 }, 'a2-x')).toEqual(['Mirar a1: gastó $2999 y no trajo ningún registro.'])
    expect(costoPorAngulo({ a1: 2999 }, [])[0].accion).toBe('sigue')
  })
  it('cero registros en los tres: se avisa cada uno que gastó, también el que además se pausa', () => {
    expect(lineas({ a1: 7000, a2: 500, a3: 0 })).toEqual([
      'Mirar a1: gastó $7000 y no trajo ningún registro.',
      'Mirar a2: gastó $500 y no trajo ningún registro.',
    ])
  })
  it('sin gasto cargado no hay nada que mirar ni que pausar o subir', () => {
    expect(lineas({}, 'a3-x')).toEqual([])
    const sinA3 = costoPorAngulo({ a1: 1000, a2: 2000 }, [{ utmContent: 'a1' }, { utmContent: 'a3' }])
    expect(sinA3.find((f) => f.angulo === 'a3')!.accion).toBe('sin-gasto')
    expect(paraMirar(sinA3)).toEqual(['Mirar a2: gastó $2000 y no trajo ningún registro.'])
  })
})

describe('con un gasto sin cargar no se le sube a nadie', () => {
  const docentes = [{ utmContent: 'a1' }, { utmContent: 'a2' }]

  it('falta a3: nadie recibe «mas-plata»; pausar y «Mirar» siguen', () => {
    const filas = costoPorAngulo({ a1: 1000, a2: 7000 }, docentes)
    expect(filas.map((f) => f.accion)).toEqual(['sigue', 'pausar'])
    expect(faltaElGasto({ a1: 1000, a2: 7000 })).toBe('Falta cargar el gasto de a3: sin eso no se puede decir a cuál subirle.')
    expect(paraMirar(costoPorAngulo({ a1: 1000, a2: 500 }, [{ utmContent: 'a1' }]))).toEqual(['Mirar a2: gastó $500 y no trajo ningún registro.'])
  })
  it('faltan varios, se nombran todos', () => {
    expect(faltaElGasto({ a2: 1 })).toBe('Falta cargar el gasto de a1 y a3: sin eso no se puede decir a cuál subirle.')
    expect(faltaElGasto({})).toBe('Falta cargar el gasto de a1, a2 y a3: sin eso no se puede decir a cuál subirle.')
  })
  it('con los tres cargados (aunque alguno sea cero) no hay línea y el más barato recibe más', () => {
    const gasto = { a1: 1000, a2: 2000, a3: 0 }
    expect(faltaElGasto(gasto)).toBeNull()
    expect(costoPorAngulo(gasto, docentes)[0].accion).toBe('mas-plata')
  })
})

describe('a «mas-plata» solo va un ángulo que gastó', () => {
  it('a3 pausado (gasto 0) con un registro tardío: gana el más barato de los que gastaron', () => {
    const filas = costoPorAngulo({ a1: 7000, a2: 7000, a3: 0 }, ['a1', 'a1', 'a1', 'a2', 'a2', 'a2', 'a3'].map((utmContent) => ({ utmContent })))
    expect(filas.map((f) => [f.angulo, f.accion])).toEqual([['a1', 'mas-plata'], ['a2', 'sigue'], ['a3', 'sigue']])
  })
  it('si ninguno de los que se sostienen gastó, nadie recibe', () => {
    expect(costoPorAngulo({ a1: 0, a2: 0, a3: 0 }, [{ utmContent: 'a1' }]).map((f) => f.accion)).not.toContain('mas-plata')
  })
})

describe('registradosEnLaVentana · el borde del domingo, hora de Argentina', () => {
  const semana = { desde: '2027-01-11', hasta: '2027-01-17' }
  it.each([
    ['domingo 10, 23:59', '2027-01-11T02:59:00Z', false],
    ['lunes 11, 00:00', '2027-01-11T03:00:00Z', true],
    ['domingo 17, 23:59', '2027-01-18T02:59:00Z', true],
    ['lunes 18, 00:00', '2027-01-18T03:00:00Z', false],
  ])('%s', (_, registro, entra) => {
    expect(registradosEnLaVentana([{ registro }], semana)).toHaveLength(entra ? 1 : 0)
    expect(registradosEnLaVentana([{ registro: new Date(registro) }], semana)).toHaveLength(entra ? 1 : 0)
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
    // Sin --env va a staging y un DB_TARGET olvidado en la terminal no cuenta.
    expect(s()).toContain('argumentosConEntorno(process.argv.slice(2), process.env)')
    expect(s()).not.toContain('process.env.DB_TARGET')
    expect(s()).toContain('resolveDbTarget(')
    expect(s()).not.toContain('--aplicar')
    expect(s()).toContain('registradosEnLaVentana(')
    expect(s()).toContain('paraMirar(')
    expect(s()).toContain('faltaElGasto(')
  })
})
