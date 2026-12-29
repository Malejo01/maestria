// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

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

import EmbudoAdminPage from './page'
import { EMBUDO_HITOS } from '@/lib/textos'

const T = '2026-12-01T15:00:00Z'
const docente = (id: string, extra: Record<string, unknown>) => ({ id, nombre: id, email: `${id}@staging.invalid`, paso: 'materia', indice: 1, desde: T, dias: 9, terminado: false, trabado: true, ...extra })
const dibujar = async () => new DOMParser().parseFromString(renderToStaticMarkup(await EmbudoAdminPage({})), 'text/html')

beforeEach(() => {
  m.docentes.mockResolvedValue([docente('trabada', {}), docente('al-dia', { trabado: false, email: 'al-dia@staging.invalid' })])
  // 4 registros, 1 con materia y los 4 con alumno: sobre el hito anterior daría 400 %.
  m.hitos.mockResolvedValue(
    [1, 2, 3, 4].map((n) => ({ id: `d${n}`, registro: T, canal: 'ig', campana: null, hitos: { ...(n === 1 ? { primera_materia: T } : {}), primer_alumno: T } })),
  )
})

describe('C547 · cohortes', () => {
  it('cada porcentaje es sobre «Registro» y ninguno pasa de 100', async () => {
    const doc = await dibujar()
    const celda = (hito: string) => doc.querySelector(`[data-cohorte] [data-hito="${hito}"]`)!.textContent
    expect(celda('primera_materia')).toContain('(25 %)')
    expect(celda('primer_alumno')).toContain('(100 %)')
    expect(doc.querySelector('[data-cohortes]')!.textContent).not.toContain('400 %')
  })

  it('lo dice con la frase nueva', async () => {
    expect(EMBUDO_HITOS.detalle).toContain('qué parte de los que se registraron esa semana')
    expect((await dibujar()).querySelector('[data-cohortes]')!.textContent).toContain(EMBUDO_HITOS.detalle)
  })

  it('la página es ancha (max-w-7xl) para que entre la última columna', async () => {
    expect((await dibujar()).body.firstElementChild!.className).toContain('max-w-7xl')
  })
})

describe('C548 · el mail de los trabados', () => {
  it('es un enlace mailto: de 44 px de alto', async () => {
    const enlace = (await dibujar()).querySelector('a[href="mailto:trabada@staging.invalid"]')!
    expect(enlace).not.toBeNull()
    expect(enlace.textContent).toBe('trabada@staging.invalid')
    expect(enlace.className).toContain('min-h-11')
  })

  it('el de los demás sigue como texto', async () => {
    expect((await dibujar()).querySelector('a[href^="mailto:al-dia"]')).toBeNull()
  })
})
