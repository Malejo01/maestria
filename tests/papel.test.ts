/**
 * LS436 · Lo que sale en papel: títulos que no quedan solos al pie, tablas que repiten su encabezado, filas que no se parten,
 * enlaces que no se imprimen (o muestran su URL) y letra legible en las tablas. Complementa `tests/impresion.test.ts` (LS376/LS387).
 */
import { describe, expect, it } from 'vitest'
import { analizarPapel } from './lib/papel'
import { leerFuente } from './lib/fuente'
import { join } from 'node:path'

const m = (t: string) => analizarPapel(t).map((h) => h.motivo)

describe('LS436 · analizador (autotest)', () => {
  it('título sin break-after-avoid', () => {
    expect(m('const a = <h2 className="titulo-m">x</h2>')).toEqual(['titulo-solo-al-pie'])
    expect(m('const a = <h2 className="titulo-m break-after-avoid">x</h2>')).toEqual([])
  })
  it('thead sin table-header-group', () => {
    expect(m('const a = <table><thead><tr><th>a</th></tr></thead></table>')).toEqual(['tabla-sin-encabezado-repetido'])
    expect(m('const a = <table><thead className="table-header-group"><tr><th>a</th></tr></thead></table>')).toEqual([])
  })
  it('fila del cuerpo sin break-inside-avoid (la del thead no cuenta)', () => {
    expect(m('const a = <table><tbody><tr><td>a</td></tr></tbody></table>')).toEqual(['fila-que-se-parte'])
    expect(m('const a = <table><tbody><tr className="break-inside-avoid"><td>a</td></tr></tbody></table>')).toEqual([])
  })
  it('enlace: oculto en papel pasa; visible sin URL se marca', () => {
    expect(m('const a = <div className="print:hidden"><Link href="/x">y</Link></div>')).toEqual([])
    expect(m('const a = <Link href="/x">y</Link>')).toEqual(['enlace-en-papel'])
    expect(m('const a = <a href="/x" className="print:after:content-[attr(href)]">y</a>')).toEqual([])
  })
  it('letra chica en la tabla', () => {
    expect(m('const a = <table className="nota w-full"></table>')).toEqual(['letra-chica-en-tabla'])
    expect(m('const a = <table className="cuerpo-s w-full"></table>')).toEqual([])
  })
  it('una función ignorada no cuenta', () => {
    expect(analizarPapel('function Carga() { return <Link href="/x">y</Link> }', 'x.tsx', ['Carga'])).toEqual([])
  })
})

const HOJAS = [
  'components/docente/examen-impreso.tsx',
  'components/docente/tarea-impresa.tsx',
  'components/docente/diagnostico-impreso.tsx',
  'components/docente/grupo/informe-para-imprimir.tsx',
]

describe('LS436 · las hojas impresas aplican las reglas de papel', () => {
  it.each(HOJAS)('%s', (rel) => {
    const hallazgos = analizarPapel(leerFuente(join(__dirname, '..', rel)), rel, ['CargarImpreso'])
    expect(hallazgos.map((h) => `${rel}:${h.linea} ${h.motivo} <${h.etiqueta}>`)).toEqual([])
  })
})
