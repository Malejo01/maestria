// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** ux65-c (L60) · El índice de /admin/embudo (unos 9.400 px a 390) lista los cuadros que se dibujan, y solo esos. */
const m = vi.hoisted(() => ({ docentes: vi.fn(), hitos: vi.fn(), criterio: vi.fn(), mails: vi.fn(), gasto: vi.fn(), autodidactas: vi.fn(), curso: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: vi.fn(async () => ({ id: 'admin' })) }))
vi.mock('@/lib/embudo-server', () => ({ embudoDeDocentes: m.docentes }))
vi.mock('@/lib/origen-server', () => ({ personasConOrigen: vi.fn(async () => []) }))
vi.mock('@/lib/criterio-de-verificacion-server', () => ({ docentesParaElCriterio: m.criterio }))
vi.mock('@/lib/embudo-mails-server', () => ({ medirMailsDelEmbudo: m.mails }))
vi.mock('@/lib/gasto-ia-server', () => ({ gastoPorDia: m.gasto }))
vi.mock('@/lib/hitos-server', () => ({ tieneLa067: vi.fn(async () => false) }))
vi.mock('@/lib/embudo-hitos-server', () => ({
  docentesConHitos: m.hitos,
  gastosCargados: vi.fn(async () => []),
  gastosListados: vi.fn(async () => []),
  idsDelFiltro: vi.fn(async () => null),
  opcionesDelFiltro: vi.fn(async () => ({ campanas: null, anuncios: null })),
}))
vi.mock('@/components/admin/gasto-anuncios', () => ({ CargarGasto: () => null }))
vi.mock('@/lib/embudo-publicos-server', () => ({ autodidactasDelEmbudo: m.autodidactas, docentesDeCursoDelEmbudo: m.curso }))

import EmbudoAdminPage from './page'
import { EMBUDO } from '@/lib/textos'

const T = '2026-12-01T15:00:00Z'
const docente = (id: string, trabado: boolean) => ({ id, nombre: id, email: `${id}@staging.invalid`, paso: 'materia', indice: 1, desde: T, dias: 9, terminado: false, trabado })
const dibujar = async () => new DOMParser().parseFromString(renderToStaticMarkup(await EmbudoAdminPage({})), 'text/html')
const enlaces = (doc: Document) => [...doc.querySelectorAll('[data-indice] a')].map((a) => a.getAttribute('href')!.slice(1))
/** Cada cuadro dibujado: la lista de pasos y el título de cada sección (menos el filtro, que está arriba del índice). */
const cuadros = (doc: Document) => [...doc.querySelectorAll('ol[id], h2[id]')].map((e) => e.id).filter((id) => id !== 'embudo-filtro')

beforeEach(() => {
  m.docentes.mockResolvedValue([docente('trabada', true), docente('al-dia', false)])
  m.hitos.mockResolvedValue([])
  m.criterio.mockResolvedValue([])
  m.mails.mockResolvedValue(null)
  m.gasto.mockResolvedValue([])
  m.autodidactas.mockResolvedValue([])
  m.curso.mockResolvedValue([])
})

describe('L60 · el índice de /admin/embudo', () => {
  it('con todo, un link por cuadro, en el orden de la página', async () => {
    const doc = await dibujar()
    expect(enlaces(doc)).toEqual(cuadros(doc))
    expect(enlaces(doc)).toHaveLength(12)
    expect(doc.querySelector('[data-indice]')!.getAttribute('aria-label')).toBe(EMBUDO.indice.titulo)
  })

  it('no lista los que no se dibujan', async () => {
    m.docentes.mockResolvedValue([])
    m.criterio.mockResolvedValue(null)
    m.mails.mockResolvedValue(undefined)
    m.hitos.mockRejectedValue(new Error('caída'))
    m.gasto.mockRejectedValue(new Error('caída'))
    m.curso.mockRejectedValue(new Error('caída'))
    const doc = await dibujar()
    expect(enlaces(doc)).toEqual(['embudo-autodidacta'])
    expect(enlaces(doc)).toEqual(cuadros(doc))
  })

  it('sin trabados ni resto, no hay link a «El resto»', async () => {
    m.docentes.mockResolvedValue([docente('trabada', true)])
    const doc = await dibujar()
    expect(enlaces(doc)).not.toContain('embudo-resto')
    expect(enlaces(doc)).toEqual(cuadros(doc))
  })

  it('cada link mide 44 px de alto', async () => {
    for (const a of (await dibujar()).querySelectorAll('[data-indice] a')) expect(a.className).toContain('min-h-11')
  })
})
