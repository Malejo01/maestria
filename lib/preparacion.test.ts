import { describe, expect, it } from 'vitest'
import {
  LARGO_MAXIMO_OTRO,
  PREPARACION_VACIA,
  DIAS_MAXIMOS_ADELANTE,
  DIAS_MAXIMOS_ATRAS,
  esFechaDeExamenRazonable,
  esFechaValida,
  etiquetaDePreparacion,
  diasHasta,
  fechaCorta,
  fraseDeExamenCercano,
  ordenarPorExamen,
  leerPreparacion,
  type Preparacion,
} from '@/lib/preparacion'

const p = (tipo: Preparacion['tipo'], fecha: string | null = null, otro = ''): Preparacion => ({ tipo, otro, fecha })

describe('etiquetaDePreparacion (AE1)', () => {
  it('mesa con fecha: «Mesa · 12/12»', () => {
    expect(etiquetaDePreparacion(p('mesa', '2026-12-12'))).toBe('Mesa · 12/12')
  })

  it('mesa sin fecha: solo «Mesa»', () => {
    expect(etiquetaDePreparacion(p('mesa'))).toBe('Mesa')
  })

  it('ingreso sin fecha: «Ingreso»', () => {
    expect(etiquetaDePreparacion(p('ingreso'))).toBe('Ingreso')
  })

  it('apoyo sin fecha: «Apoyo durante el año»', () => {
    expect(etiquetaDePreparacion(p('apoyo'))).toBe('Apoyo durante el año')
  })

  it('parcial o final con y sin fecha', () => {
    expect(etiquetaDePreparacion(p('parcial_final'))).toBe('Parcial o final')
    expect(etiquetaDePreparacion(p('parcial_final', '2026-03-05'))).toBe('Parcial o final · 5/3')
  })

  it('ingreso y apoyo con fecha', () => {
    expect(etiquetaDePreparacion(p('ingreso', '2027-02-01'))).toBe('Ingreso · 1/2')
    expect(etiquetaDePreparacion(p('apoyo', '2026-10-30'))).toBe('Apoyo durante el año · 30/10')
  })

  it('otro usa su texto, con y sin fecha', () => {
    expect(etiquetaDePreparacion(p('otro', null, 'Recuperatorio de julio'))).toBe('Recuperatorio de julio')
    expect(etiquetaDePreparacion(p('otro', '2026-07-09', 'Recuperatorio'))).toBe('Recuperatorio · 9/7')
  })

  it('otro sin texto cae a «Otro»', () => {
    expect(etiquetaDePreparacion(p('otro'))).toBe('Otro')
    expect(etiquetaDePreparacion(p('otro', '2026-12-12'))).toBe('Otro · 12/12')
  })

  it('solo fecha, sin tipo: muestra la fecha', () => {
    expect(etiquetaDePreparacion(p(null, '2026-12-12'))).toBe('12/12')
  })

  it('datos viejos: sin preparación y con solo contexto, devuelve el contexto', () => {
    expect(etiquetaDePreparacion(null, 'Análisis I · rinde el 12/12')).toBe('Análisis I · rinde el 12/12')
    expect(etiquetaDePreparacion(undefined, 'Algo')).toBe('Algo')
    expect(etiquetaDePreparacion(PREPARACION_VACIA, '  Algo  ')).toBe('Algo')
  })

  it('la preparación nueva gana sobre el contexto viejo', () => {
    expect(etiquetaDePreparacion(p('mesa', '2026-12-12'), 'texto viejo')).toBe('Mesa · 12/12')
  })

  it('sin nada: null', () => {
    expect(etiquetaDePreparacion(null)).toBeNull()
    expect(etiquetaDePreparacion(undefined, null)).toBeNull()
    expect(etiquetaDePreparacion(PREPARACION_VACIA, '')).toBeNull()
    expect(etiquetaDePreparacion(PREPARACION_VACIA, '   ')).toBeNull()
  })
})

describe('leerPreparacion (AE1)', () => {
  it('lee una preparación válida', () => {
    expect(leerPreparacion({ tipo: 'mesa', otro: 'ignorado', fecha: '2026-12-12' })).toEqual({
      tipo: 'mesa',
      otro: '',
      fecha: '2026-12-12',
    })
  })

  it('tipo inválido pasa a null', () => {
    expect(leerPreparacion({ tipo: 'examen_libre', fecha: '2026-12-12' }).tipo).toBeNull()
    expect(leerPreparacion({ tipo: 5 }).tipo).toBeNull()
    expect(leerPreparacion({ tipo: '' }).tipo).toBeNull()
  })

  it('fecha inválida pasa a null', () => {
    for (const mala of ['2026-02-30', '2026-13-01', '12/12/2026', '2026-1-1', 'mañana', '', 20261212, {}]) {
      expect(leerPreparacion({ tipo: 'mesa', fecha: mala }).fecha).toBeNull()
    }
  })

  it('«otro» se recorta y se corta al largo máximo', () => {
    const largo = 'x'.repeat(LARGO_MAXIMO_OTRO + 40)
    expect(leerPreparacion({ tipo: 'otro', otro: largo }).otro).toHaveLength(LARGO_MAXIMO_OTRO)
    expect(leerPreparacion({ tipo: 'otro', otro: '  Recuperatorio  ' }).otro).toBe('Recuperatorio')
  })

  it('«otro» que no es texto queda vacío', () => {
    expect(leerPreparacion({ tipo: 'otro', otro: 42 }).otro).toBe('')
    expect(leerPreparacion({ tipo: 'otro' }).otro).toBe('')
  })

  it('una fecha Date (columna DATE de Postgres) se pasa a AAAA-MM-DD', () => {
    expect(leerPreparacion({ tipo: 'mesa', fecha: new Date('2026-12-12T00:00:00.000Z') }).fecha).toBe('2026-12-12')
  })

  it('un Date inválido da fecha null y no lanza', () => {
    expect(() => leerPreparacion({ tipo: 'mesa', fecha: new Date('no es una fecha') })).not.toThrow()
    expect(leerPreparacion({ tipo: 'mesa', fecha: new Date('no es una fecha') }).fecha).toBeNull()
  })

  it('nunca lanza con null, undefined o vacío', () => {
    expect(leerPreparacion(null)).toEqual(PREPARACION_VACIA)
    expect(leerPreparacion(undefined)).toEqual(PREPARACION_VACIA)
    expect(leerPreparacion({})).toEqual(PREPARACION_VACIA)
  })
})

describe('esFechaValida (AE1)', () => {
  it('acepta días reales, incluido el 29/2 de año bisiesto', () => {
    expect(esFechaValida('2026-12-12')).toBe(true)
    expect(esFechaValida('2028-02-29')).toBe(true)
  })

  it('rechaza días inexistentes, formatos distintos y no-textos', () => {
    expect(esFechaValida('2027-02-29')).toBe(false)
    expect(esFechaValida('2026-04-31')).toBe(false)
    expect(esFechaValida('2026-00-10')).toBe(false)
    expect(esFechaValida('2026-12-12T00:00:00Z')).toBe(false)
    expect(esFechaValida('')).toBe(false)
    expect(esFechaValida(null)).toBe(false)
    expect(esFechaValida(undefined)).toBe(false)
    expect(esFechaValida(20261212)).toBe(false)
  })
})

describe('fechaCorta (AE1)', () => {
  it('día/mes sin ceros a la izquierda', () => {
    expect(fechaCorta('2026-12-12')).toBe('12/12')
    expect(fechaCorta('2026-03-05')).toBe('5/3')
    expect(fechaCorta('2027-01-01')).toBe('1/1')
  })
})

// 29/11/2026, mediodía en Argentina (15:00 UTC): hoy = 2026-11-29.
const AHORA = new Date('2026-11-29T15:00:00Z')

describe('diasHasta (AE4)', () => {
  it('cuenta días de calendario argentino, también de noche', () => {
    expect(diasHasta('2026-11-29', AHORA)).toBe(0)
    expect(diasHasta('2026-12-08', AHORA)).toBe(9)
    expect(diasHasta('2026-11-28', AHORA)).toBe(-1)
    // 01:00 UTC del 30/11 sigue siendo 29/11 en Argentina (UTC-3).
    expect(diasHasta('2026-11-29', new Date('2026-11-30T01:00:00Z'))).toBe(0)
  })
})

describe('fraseDeExamenCercano (AE4)', () => {
  const frase = (fecha: string | null, tipo: Preparacion['tipo'] = 'mesa') =>
    fraseDeExamenCercano({ nombre: 'Juan Pérez', materia: 'Física', preparacion: fecha || tipo ? p(tipo, fecha) : null }, AHORA)

  it('a 9 días: «A Juan le quedan 9 días para la mesa de Física»', () => {
    expect(frase('2026-12-08')).toContain('A Juan le quedan 9 días para la mesa de Física')
  })

  it('a 0 días (hoy): nombra a Juan, la mesa y la materia, sin «0 días»', () => {
    const f = frase('2026-11-29')
    expect(f).not.toBeNull()
    expect(f).toContain('Juan')
    expect(f).toContain('mesa')
    expect(f).toContain('Física')
    expect(f).not.toMatch(/0 días/)
  })

  it('a 20 días: fuera de la vista, null', () => {
    expect(frase('2026-12-19')).toBeNull()
  })

  it('en el borde, 14 días entra y 15 no', () => {
    expect(frase('2026-12-13')).toContain('14 días')
    expect(frase('2026-12-14')).toBeNull()
  })

  it('sin fecha, o con la fecha ya pasada: null', () => {
    expect(frase(null)).toBeNull()
    expect(fraseDeExamenCercano({ nombre: 'Juan', materia: 'Física', preparacion: null }, AHORA)).toBeNull()
    expect(frase('2026-11-20')).toBeNull()
  })

  it('usa solo el primer nombre', () => {
    expect(frase('2026-12-08')).not.toContain('Pérez')
  })
})

describe('ordenarPorExamen (AE4)', () => {
  const f = (id: string, fechaExamen: string | null) => ({ id, fechaExamen })

  it('primero la fecha más cercana por venir, después los demás en su orden', () => {
    const filas = [f('a', null), f('b', '2026-12-20'), f('c', '2026-12-02'), f('d', null), f('e', '2026-11-01')]
    expect(ordenarPorExamen(filas, AHORA).map((x) => x.id)).toEqual(['c', 'b', 'a', 'd', 'e'])
  })

  it('hoy cuenta como por venir; vacío y uno no rompen; no muta la entrada', () => {
    expect(ordenarPorExamen([], AHORA)).toEqual([])
    expect(ordenarPorExamen([f('a', null)], AHORA)).toEqual([f('a', null)])
    const filas = [f('a', '2026-12-05'), f('b', '2026-11-29')]
    expect(ordenarPorExamen(filas, AHORA).map((x) => x.id)).toEqual(['b', 'a'])
    expect(filas.map((x) => x.id)).toEqual(['a', 'b'])
  })

  it('fechas iguales mantienen el orden original', () => {
    const filas = [f('a', '2026-12-05'), f('b', '2026-12-05')]
    expect(ordenarPorExamen(filas, AHORA).map((x) => x.id)).toEqual(['a', 'b'])
  })
})

describe('esFechaDeExamenRazonable (AE4)', () => {
  // Hoy (Argentina) = 2026-11-29. Una fecha a N días de hoy, en AAAA-MM-DD.
  const en = (dias: number) => new Date(Date.UTC(2026, 10, 29 + dias)).toISOString().slice(0, 10)

  it('los límites son 730 días adelante y 365 atrás', () => {
    expect(DIAS_MAXIMOS_ADELANTE).toBe(730)
    expect(DIAS_MAXIMOS_ATRAS).toBe(365)
  })

  it('hoy y ayer valen', () => {
    expect(esFechaDeExamenRazonable(en(0), AHORA)).toBe(true)
    expect(esFechaDeExamenRazonable(en(-1), AHORA)).toBe(true)
  })

  it('borde adelante: 730 días vale, 731 no', () => {
    expect(esFechaDeExamenRazonable(en(730), AHORA)).toBe(true)
    expect(esFechaDeExamenRazonable(en(731), AHORA)).toBe(false)
  })

  it('borde atrás: 365 días vale, 366 no', () => {
    expect(esFechaDeExamenRazonable(en(-365), AHORA)).toBe(true)
    expect(esFechaDeExamenRazonable(en(-366), AHORA)).toBe(false)
  })

  it('fechas mal escritas: 2099 y 2020 no valen', () => {
    expect(esFechaDeExamenRazonable('2099-01-01', AHORA)).toBe(false)
    expect(esFechaDeExamenRazonable('2020-01-01', AHORA)).toBe(false)
  })

  it('una fecha inválida no vale (ni lanza)', () => {
    for (const f of ['2026-02-30', '12/12/2026', '', 'mañana']) {
      expect(esFechaDeExamenRazonable(f, AHORA)).toBe(false)
    }
  })

  it('cuenta en hora argentina: a la 01:00 UTC del 30/11 todavía es 29/11', () => {
    const tarde = new Date('2026-11-30T01:00:00Z')
    expect(esFechaDeExamenRazonable(en(730), tarde)).toBe(true)
    expect(esFechaDeExamenRazonable(en(731), tarde)).toBe(false)
  })
})
