import { describe, expect, it } from 'vitest'
import { paraImprimir, clasificarGrafico, resumir, SIN_FUNCION_DESCONOCIDA } from './contar-graficos-del-banco'

const g = (expresiones: string[], puntos: unknown[] = []) => ({ expresiones, dominio: [-4, 4], puntos })

describe('clasificar un gráfico guardado', () => {
  it('1 · expresiones que no se dibujan: la función desconocida, o que son conocidas', () => {
    expect(clasificarGrafico(g(['foo(x)', 'x^2'])).noSeDibuja).toEqual(['foo'])
    expect(clasificarGrafico(g(['sqrt(x-3)'])).noSeDibuja).toEqual([SIN_FUNCION_DESCONOCIDA])
    expect(clasificarGrafico(g(['x^2', 'sin(x)'])).noSeDibuja).toEqual([])
  })
  it('2 · puntos sin rótulo, y si alguno tiene una coordenada no entera', () => {
    expect(clasificarGrafico(g(['x'], [{ x: 1, y: 1 }, { x: 1.5, y: 1.5, etiqueta: 'A' }]))).toMatchObject({ sinEtiqueta: true, sinEtiquetaNoEntera: false })
    expect(clasificarGrafico(g(['x'], [{ x: 1.5, y: 1.5, etiqueta: '' }]))).toMatchObject({ sinEtiqueta: true, sinEtiquetaNoEntera: true })
    expect(clasificarGrafico(g(['x'], [{ x: 1, y: 1, etiqueta: 'A' }])).sinEtiqueta).toBe(false)
  })
  it('3 · las palabras que se borran; un nombre no cuenta', () => {
    expect(clasificarGrafico(g(['x'], [{ x: 1, y: 1, etiqueta: 'raíz' }, { x: 2, y: 2, etiqueta: 'A' }])).palabrasBorradas).toEqual(['raíz'])
  })
  it('algo roto no rompe', () => {
    expect(clasificarGrafico(null)).toEqual({ noSeDibuja: [], sinEtiqueta: false, sinEtiquetaNoEntera: false, palabrasBorradas: [] })
  })
  it('el resumen cuenta gráficos, no puntos, y no repite palabras', () => {
    const r = resumir([g(['x'], [{ x: 1, y: 1, etiqueta: 'inicio' }, { x: 2, y: 2, etiqueta: 'inicio' }]), g(['foo(x)'], [{ x: 0.5, y: 0 }])])
    expect(r).toEqual({
      graficos: 2, conExpresionQueNoSeDibuja: 1, conPuntosSinEtiqueta: 1, deEsosConCoordenadaNoEntera: 1, conPalabraQueSeBorra: 1,
      porFuncion: { foo: 1 }, palabrasDistintas: ['inicio'],
    })
  })
})

describe('lo que se imprime', () => {
  const r = { bancoDelPrograma: resumir([{ expresiones: ['x'], dominio: [-1, 1], puntos: [{ x: 0, y: 0, etiqueta: 'inicio' }] }]), cuestionarios: null }

  it('en staging van las palabras; en cualquier otro destino, solo cuántas', () => {
    expect(paraImprimir(r, 'staging').bancoDelPrograma?.palabrasDistintas).toEqual(['inicio'])
    for (const entorno of ['production', 'local', '']) {
      const salida = paraImprimir(r, entorno)
      expect(salida.bancoDelPrograma?.palabrasDistintas).toBe(1)
      expect(JSON.stringify(salida)).not.toContain('inicio')
      expect(salida.cuestionarios).toBeNull()
    }
  })
})
