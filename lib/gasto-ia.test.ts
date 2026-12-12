import { describe, expect, it } from 'vitest'
import {
  alertaDeGastoPrendida, formatearUsd, armarMailDeAlerta, armarPanelDeGasto, diasHacia, docentesQuePasaronElTope, superaElUmbral, topDeDocentes,
  topeDeObservacion, umbralDeAlerta, type DocenteDelDia, type GastoDelDia,
} from './gasto-ia'

const d = (id: string, nombre: string | null, usd: number): DocenteDelDia => ({ id, nombre, usd, llamadas: 1 })

describe('el umbral y las válvulas', () => {
  it('US$ 2 por defecto, configurable; lo inválido vuelve al defecto', () => {
    expect(umbralDeAlerta({})).toBe(2)
    expect(umbralDeAlerta({ MAESTRIA_ALERTA_GASTO_USD: '5.5' })).toBe(5.5)
    for (const malo of ['', 'x', '0', '-1']) expect(umbralDeAlerta({ MAESTRIA_ALERTA_GASTO_USD: malo })).toBe(2)
  })
  it('el tope de observación es US$ 0,50 por defecto', () => {
    expect(topeDeObservacion({})).toBe(0.5)
    expect(topeDeObservacion({ MAESTRIA_TOPE_OBSERVACION_USD: '1' })).toBe(1)
  })
  it('sólo se prende con las dos variables en 1', () => {
    expect(alertaDeGastoPrendida({})).toBe(false)
    expect(alertaDeGastoPrendida({ MAESTRIA_MAILS_ACTIVOS: '1' })).toBe(false)
    expect(alertaDeGastoPrendida({ MAESTRIA_MAIL_ALERTA_GASTO: '1' })).toBe(false)
    expect(alertaDeGastoPrendida({ MAESTRIA_MAILS_ACTIVOS: '1', MAESTRIA_MAIL_ALERTA_GASTO: '1' })).toBe(true)
  })
  it('avisa sólo si pasa el umbral (justo en el umbral, no)', () => {
    expect(superaElUmbral(2, 2)).toBe(false)
    expect(superaElUmbral(2.01, 2)).toBe(true)
  })
})

describe('los 5 docentes del mail', () => {
  it('de mayor a menor, empates por nombre, sin los que no gastaron, máximo 5', () => {
    const lista = [d('1', 'Zoe', 1), d('2', 'Ana', 1), d('3', 'Beto', 3), d('4', 'Cris', 0), d('5', 'D', 0.2), d('6', 'E', 0.3), d('7', 'F', 0.1), d('8', 'G', 0.05)]
    expect(topDeDocentes(lista).map((x) => x.nombre)).toEqual(['Beto', 'Ana', 'Zoe', 'E', 'D'])
  })
})

describe('el mail de la alerta', () => {
  const g: GastoDelDia = {
    dia: '2026-12-07', total: 3.5,
    porUso: [{ uso: 'hint', usd: 0.5, llamadas: 20 }, { uso: 'quiz_generation', usd: 3, llamadas: 10 }],
    docentes: [d('1', 'Laura <b> Pérez', 2), d('2', null, 0.4)],
  }
  const m = armarMailDeAlerta(g, 2, 'https://x.test/admin/embudo')
  it('lleva total, usos (el más caro primero), docentes y lo de alumnos como resto', () => {
    expect(m.asunto).toContain('ayer')
    expect(m.texto).toContain('Ayer (2026-12-07)')
    expect(m.texto).toContain('US$ 3,50')
    expect(m.texto.indexOf('quiz_generation')).toBeLessThan(m.texto.indexOf('hint'))
    expect(m.texto).toContain('Laura: US$ 2,00') // sólo el nombre de pila
    expect(m.texto).not.toContain('Pérez')
    expect(m.texto).toContain('Sin nombre: US$ 0,40')
    expect(m.texto).toContain('Alumnos, invitados y otros: US$ 1,10')
    expect(m.texto).toContain('https://x.test/admin/embudo')
  })
  it('el html escapa el nombre y no trae datos de alumnos', () => {
    d('9', '<i>Ana', 1)
    const h = armarMailDeAlerta({ ...g, docentes: [d('9', '<i>Ana', 1)] }, 2, 'u').html
    expect(h).toContain('&lt;i&gt;Ana')
    expect(h).not.toContain('<i>')
  })
  it('sin docentes que gastaron lo dice', () => {
    expect(armarMailDeAlerta({ ...g, docentes: [] }, 2, 'u').texto).toContain('Ningún docente gastó ayer.')
  })
})

describe('el panel de 14 días', () => {
  it('completa con ceros los días sin gasto, el más reciente primero, y calcula por docente', () => {
    expect(diasHacia('2026-12-07', 3)).toEqual(['2026-12-07', '2026-12-06', '2026-12-05'])
    const p = armarPanelDeGasto([{ dia: '2026-12-06', usd: 3, llamadas: 9, usdDeDocentes: 2, docentesActivos: 4 }], '2026-12-07')
    expect(p).toHaveLength(14)
    expect(p[0]).toMatchObject({ dia: '2026-12-07', usd: 0, porDocente: null, deAlumnos: 0 })
    expect(p[1]).toMatchObject({ dia: '2026-12-06', porDocente: 0.5, deAlumnos: 1 })
  })
})

describe('BA2: quienes pasan el tope', () => {
  it('estrictamente mayor, el día más reciente y el que más gastó primero', () => {
    const f = (id: string, dia: string, usd: number) => ({ id, nombre: id, dia, usd, llamadas: 1, planNivel: null })
    const r = docentesQuePasaronElTope([f('a', '2026-12-05', 0.6), f('b', '2026-12-06', 0.5), f('c', '2026-12-06', 0.7), f('d', '2026-12-06', 0.9)], 0.5)
    expect(r.map((x) => x.id)).toEqual(['d', 'c', 'a'])
  })
})

describe('LS362 · formatearUsd, una sola forma de mostrar dólares', () => {
  it('coma decimal y punto de miles, con dos decimales', () => {
    expect(formatearUsd(0)).toBe('US$ 0,00')
    expect(formatearUsd(1234.5)).toBe('US$ 1.234,50')
    expect(formatearUsd(12345.678)).toBe('US$ 12.345,68')
  })
  it('un importe chico puede pedir hasta 4 decimales (salud de admin)', () => {
    expect(formatearUsd(0.00123, 4)).toBe('US$ 0,0012')
    expect(formatearUsd(1.5, 4)).toBe('US$ 1,50')
  })
  it('un importe negativo lleva el signo adelante', () => {
    expect(formatearUsd(-3.2)).toBe('-US$ 3,20')
  })
})
