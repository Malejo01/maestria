import { describe, expect, it } from 'vitest'
import { estimarCostoDelBanco, type CostosDelBanco } from '@/lib/programas-compartidos-banco'
import {
  decidirReposicion,
  REGLAS_DE_REPOSICION,
  reposicionActiva,
  TOPES_DE_REPOSICION,
  topesDeReposicion,
  type PedidoDeReposicion,
  type TemaParaReponer,
} from '@/lib/programas-compartidos-banco-reposicion'

const HORA = 60 * 60 * 1000
const AHORA = Date.UTC(2027, 0, 10, 12)
/** Una generación con sus verificaciones: 0,05 USD de p90. Pedir 10 preguntas son 2 generaciones: 0,10. */
const COSTOS: CostosDelBanco = { generacion: { mediana: 0.02, p90: 0.05 }, verificador: { mediana: 0, p90: 0 }, verificacionesPorGeneracion: 0 }
const HOLGADOS = { usdPorCorrida: 100, usdPorDia: 100, preguntasPorCorrida: 1000, preguntasPorDia: 1000 }

/** 15 activas; `servidas` son las ya servidas a cada alumna. Con K = 5, se queda sin nuevas quien tiene 11 o más. */
function tema(temaClave: string, servidas: number[], extra: Partial<TemaParaReponer> = {}): TemaParaReponer {
  return { programaId: 1, temaClave, temaNombre: temaClave, activas: 15, servidasPorAlumna: servidas, alumnasActivas: servidas.length, ultimaReposicionEl: null, ...extra }
}

function decidir(temas: TemaParaReponer[], extra: Partial<PedidoDeReposicion> = {}) {
  return decidirReposicion({ temas, costos: COSTOS, ahora: AHORA, topes: HOLGADOS, gastadoHoyUsd: 0, preguntasHoy: 0, ...extra })
}

const motivos = (r: ReturnType<typeof decidir>) => r.decisiones.map((d) => `${d.temaClave}:${d.motivo}`)

describe('decidirReposicion: el umbral K', () => {
  it('con exactamente K sin servir todavía alcanza; con K - 1 se repone', () => {
    expect(motivos(decidir([tema('a', [10])]))).toEqual(['a:alcanza'])
    expect(motivos(decidir([tema('a', [11])]))).toEqual(['a:reponer'])
  })

  it('K es configurable', () => {
    expect(motivos(decidir([tema('a', [10])], { reglas: { k: 6 } }))).toEqual(['a:reponer'])
  })

  it('más servidas que activas (hubo retiradas) cuenta como cero nuevas, no como negativo', () => {
    const r = decidir([tema('a', [40])])
    expect(r.decisiones[0]).toMatchObject({ motivo: 'reponer', alumnasSinNuevas: 1, pedir: 10 })
  })
})

describe('decidirReposicion: la mayoría', () => {
  it('justo en la proporción repone; una menos no', () => {
    expect(motivos(decidir([tema('a', [11, 11, 11, 0, 0])]))).toEqual(['a:reponer'])
    expect(motivos(decidir([tema('a', [11, 11, 0, 0, 0])]))).toEqual(['a:alcanza'])
  })

  it('la proporción es configurable', () => {
    expect(motivos(decidir([tema('a', [11, 11, 0, 0, 0])], { reglas: { proporcion: 0.4 } }))).toEqual(['a:reponer'])
  })

  it('las activas en la ventana sin nada servido cuentan en el total', () => {
    const r = decidir([tema('a', [11, 11], { alumnasActivas: 4 })])
    expect(r.decisiones[0]).toMatchObject({ motivo: 'alcanza', alumnasSinNuevas: 2, alumnasActivas: 4 })
  })

  it('una proporción imposible (0, negativa o mayor que 1) usa la de por defecto', () => {
    for (const proporcion of [0, -1, 2, Number.NaN]) {
      expect(motivos(decidir([tema('a', [0, 0])], { reglas: { proporcion } }))).toEqual(['a:alcanza'])
    }
  })
})

describe('decidirReposicion: lo que no se repone', () => {
  it('sin alumnas', () => {
    const r = decidir([tema('a', [], { activas: 2 })])
    expect(motivos(r)).toEqual(['a:sin-alumnas'])
    expect(r.pedidos).toEqual([])
    expect(r).toMatchObject({ preguntas: 0, estimadoUsd: 0 })
  })

  it('un tema sin banco: armarlo es del lote del admin', () => {
    expect(motivos(decidir([tema('a', [0], { activas: 0 })]))).toEqual(['a:sin-banco'])
  })

  it('un tema lleno no crece más, y cerca del máximo pide solo lo que entra', () => {
    expect(motivos(decidir([tema('a', [60], { activas: 60 })]))).toEqual(['a:tema-lleno'])
    expect(decidir([tema('a', [53], { activas: 53 })]).decisiones[0]).toMatchObject({ motivo: 'reponer', pedir: 7 })
  })

  it('enfriamiento: dentro de las X horas no; a las X horas justas sí', () => {
    const horas = REGLAS_DE_REPOSICION.enfriamientoHoras
    expect(motivos(decidir([tema('a', [11], { ultimaReposicionEl: AHORA - horas * HORA + 1 })]))).toEqual(['a:enfriamiento'])
    expect(motivos(decidir([tema('a', [11], { ultimaReposicionEl: AHORA - horas * HORA })]))).toEqual(['a:reponer'])
  })

  it('una fecha ilegible de la última reposición se trata como recién hecha', () => {
    expect(motivos(decidir([tema('a', [11], { ultimaReposicionEl: Number.NaN })]))).toEqual(['a:enfriamiento'])
  })

  it('sin un costo válido no se pide nada', () => {
    for (const p90 of [0, -1, Number.NaN]) {
      const r = decidir([tema('a', [11])], { costos: { ...COSTOS, generacion: { mediana: 0, p90 } } })
      expect(motivos(r)).toEqual(['a:sin-costo'])
    }
  })
})

describe('decidirReposicion: orden y topes', () => {
  const temas = [tema('pocas', [11]), tema('muchas', [11, 11, 11]), tema('media', [11, 11])]

  it('primero los temas con más alumnas sin preguntas nuevas', () => {
    expect(decidir(temas).pedidos.map((d) => d.temaClave)).toEqual(['muchas', 'media', 'pocas'])
  })

  it('el estimado sale de estimarCostoDelBanco con el p90', () => {
    const r = decidir([tema('a', [11])])
    expect(r.estimadoUsd).toBeCloseTo(estimarCostoDelBanco({ temas: 1, porTema: 10, costos: COSTOS }).p90Usd, 10)
    // 10 preguntas con 28 % de descarte son 14 generadas: 2 tandas de 10, × 1,5 de reintentos = 3 generaciones de 0,05.
    expect(r.estimadoUsd).toBeCloseTo(0.15, 10)
  })

  it('el tope de USD por corrida prioriza y dice qué quedó afuera', () => {
    const r = decidir(temas, { topes: { ...HOLGADOS, usdPorCorrida: 0.3 } })
    expect(r.pedidos.map((d) => d.temaClave)).toEqual(['muchas', 'media'])
    expect(r.afuera.map((d) => `${d.temaClave}:${d.motivo}`)).toEqual(['pocas:tope-usd-corrida'])
    expect(r.afuera[0]).toMatchObject({ pedir: 0, estimadoUsd: 0 })
    expect(r.estimadoUsd).toBeCloseTo(0.3, 10)
  })

  it('el tope de USD del día descuenta lo ya gastado', () => {
    const r = decidir(temas, { topes: { ...HOLGADOS, usdPorDia: 0.5 }, gastadoHoyUsd: 0.3 })
    expect(r.pedidos.map((d) => d.temaClave)).toEqual(['muchas'])
    expect(r.afuera.map((d) => d.motivo)).toEqual(['tope-usd-dia', 'tope-usd-dia'])
  })

  it('el tope de preguntas por corrida recorta el último pedido si igual llega a K', () => {
    const r = decidir(temas, { topes: { ...HOLGADOS, preguntasPorCorrida: 17 } })
    expect(r.pedidos.map((d) => [d.temaClave, d.pedir])).toEqual([['muchas', 10], ['media', 7]])
    expect(r.afuera.map((d) => `${d.temaClave}:${d.motivo}`)).toEqual(['pocas:tope-preguntas-corrida'])
  })

  it('si lo que queda no llega a K, no se pide', () => {
    const r = decidir(temas, { topes: { ...HOLGADOS, preguntasPorDia: 50 }, preguntasHoy: 36 })
    expect(r.pedidos.map((d) => [d.temaClave, d.pedir])).toEqual([['muchas', 10]])
    expect(r.afuera.map((d) => d.motivo)).toEqual(['tope-preguntas-dia', 'tope-preguntas-dia'])
  })

  it('un gasto del día ilegible cierra todo', () => {
    expect(decidir(temas, { gastadoHoyUsd: Number.NaN }).pedidos).toEqual([])
    expect(decidir(temas, { preguntasHoy: Number.NaN }).pedidos).toEqual([])
  })

  it('con los topes por defecto una corrida no pasa de USD 0,25 ni de 30 preguntas', () => {
    const r = decidir(temas, { topes: TOPES_DE_REPOSICION })
    expect(r.estimadoUsd).toBeLessThanOrEqual(0.25)
    expect(r.preguntas).toBeLessThanOrEqual(30)
    expect(r.afuera.length).toBeGreaterThan(0)
  })
})

describe('la llave', () => {
  const PRENDIDA = { MAESTRIA_BANCO_REPOSICION: '1' }

  it('está apagada por defecto', () => {
    expect(reposicionActiva({})).toBe(false)
  })

  it('solo se prende con 1 exacto', () => {
    expect(reposicionActiva(PRENDIDA)).toBe(true)
    for (const v of ['0', 'true', 'si', ' 1', '1 ', '']) expect(reposicionActiva({ MAESTRIA_BANCO_REPOSICION: v })).toBe(false)
    expect(reposicionActiva({ MAESTRIA_BANCO_REPOSICIÓN: '1' })).toBe(false)
  })

  it('un tope mal escrito la apaga', () => {
    for (const v of ['0,5', 'abc', '-1', '0', '', '1e3', '0x1']) {
      expect(reposicionActiva({ ...PRENDIDA, MAESTRIA_BANCO_REPOSICION_TOPE_USD_DIA: v })).toBe(false)
    }
    expect(reposicionActiva({ ...PRENDIDA, MAESTRIA_BANCO_REPOSICION_TOPE_PREGUNTAS_DIA: '2.5' })).toBe(false)
  })

  it('sin variables de tope usa los de por defecto, y con ellas los que se escriban', () => {
    expect(topesDeReposicion({})).toEqual(TOPES_DE_REPOSICION)
    expect(
      topesDeReposicion({
        MAESTRIA_BANCO_REPOSICION_TOPE_USD_DIA: '1.5',
        MAESTRIA_BANCO_REPOSICION_TOPE_USD_CORRIDA: '0.4',
        MAESTRIA_BANCO_REPOSICION_TOPE_PREGUNTAS_DIA: '100',
        MAESTRIA_BANCO_REPOSICION_TOPE_PREGUNTAS_CORRIDA: '40',
      }),
    ).toEqual({ usdPorDia: 1.5, usdPorCorrida: 0.4, preguntasPorDia: 100, preguntasPorCorrida: 40 })
  })
})
