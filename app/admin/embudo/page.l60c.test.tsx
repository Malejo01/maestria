// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
/** L60-4 · La página dibuja los dos públicos nuevos; sin esos datos, no. */
/** L42 (C547, C548) · Cohortes sobre «Registro» sin cortar la última columna, y el mail de los trabados como mailto:. */
const m = vi.hoisted(() => ({ docentes: vi.fn(), hitos: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: vi.fn(async () => ({ id: 'admin' })) }))
vi.mock('@/lib/embudo-server', () => ({ embudoDeDocentes: m.docentes }))
vi.mock('@/lib/origen-server', () => ({ personasConOrigen: vi.fn(async () => []) }))
vi.mock('@/lib/criterio-de-verificacion-server', () => ({ docentesParaElCriterio: vi.fn(async () => null) }))
vi.mock('@/lib/embudo-mails-server', () => ({ medirMailsDelEmbudo: vi.fn(async () => undefined) }))
vi.mock('@/lib/gasto-ia-server', () => ({ gastoPorDia: vi.fn(async () => null) }))
vi.mock('@/lib/hitos-server', () => ({ tieneLa067: vi.fn(async () => false) }))
vi.mock('@/lib/embudo-hitos-server', () => ({
  docentesConHitos: m.hitos,
  gastosCargados: vi.fn(async () => []),
  gastosListados: vi.fn(async () => []),
  idsDelFiltro: vi.fn(async () => null),
  opcionesDelFiltro: vi.fn(async () => ({ campanas: null, anuncios: null })),
}))
vi.mock('@/components/admin/gasto-anuncios', () => ({ CargarGasto: () => null }))
vi.mock('@/components/admin/embudo-por-angulo', () => ({ EmbudoPorAngulo: () => null }))
const n = vi.hoisted(() => ({ autodidactas: vi.fn(), curso: vi.fn() }))
import { idsDelFiltro } from '@/lib/embudo-hitos-server'
import { EMBUDO_PUBLICOS } from '@/lib/textos'
vi.mock('@/lib/embudo-publicos-server', () => ({ autodidactasDelEmbudo: n.autodidactas, docentesDeCursoDelEmbudo: n.curso }))

import EmbudoAdminPage from './page'

const dibujar = async () => new DOMParser().parseFromString(renderToStaticMarkup(await EmbudoAdminPage({})), 'text/html')

beforeEach(() => {
  m.docentes.mockResolvedValue([])
  m.hitos.mockResolvedValue([])
  n.autodidactas.mockResolvedValue([{ id: 'x', registro: '2026-12-01T15:00:00Z', canal: null, pasos: { registro: true, diagnostico: true, dosPracticas: true, pase: false } }])
  n.curso.mockResolvedValue([])
})

describe('L60-4 · /admin/embudo', () => {
  it('muestra los dos públicos, también sin docentes en el embudo de siempre', async () => {
    const doc = await dibujar()
    expect(doc.querySelector('[data-publico="autodidacta"] [data-total] [data-paso="dosPracticas"]')!.textContent).toBe('1 (100 %)')
    expect(doc.querySelector('[data-publico="curso"]')).not.toBeNull()
  })

  it('con filtro por campaña, «Me preparo solo» dice que no se puede filtrar en vez de salir vacío', async () => {
    vi.mocked(idsDelFiltro).mockResolvedValueOnce(new Set(['otro']))
    const doc = await dibujar()
    expect(doc.querySelector('[data-publico="autodidacta"] table')).toBeNull()
    expect(doc.querySelector('[data-publico="autodidacta"]')!.textContent).toContain(EMBUDO_PUBLICOS.sinFiltro)
    expect(doc.querySelector('[data-publico="autodidacta"]')!.textContent).not.toContain(EMBUDO_PUBLICOS.vacio)
    expect(doc.querySelector('[data-publico="curso"]')!.textContent).not.toContain(EMBUDO_PUBLICOS.sinFiltro)
  })

  it('sin filtro no dice nada de eso', async () => {
    expect((await dibujar()).body.textContent).not.toContain(EMBUDO_PUBLICOS.sinFiltro)
  })

  it('si una consulta falla, ese cuadro no aparece y la página sigue', async () => {
    n.curso.mockRejectedValue(new Error('caída'))
    const doc = await dibujar()
    expect(doc.querySelector('[data-publico="curso"]')).toBeNull()
    expect(doc.querySelector('[data-publico="autodidacta"]')).not.toBeNull()
  })
})
