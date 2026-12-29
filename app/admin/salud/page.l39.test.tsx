import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { SALUD as T } from '@/lib/textos'

/** L39-a · /admin/salud: sin generaciones (C526) y los lotes que no terminaron (C525). */
const m = vi.hoisted(() => ({ roto: {} as Record<string, unknown>, dia: {} as Record<string, unknown>, lotes: { cuantos: 0, programas: [] as { clave: string; nombre: string }[] } as unknown }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => ({ email: 'a@x' }) }))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND') } }))
vi.mock('@/lib/salud-server', () => ({
  leerSalud: async () => ({
    dia: m.dia,
    hora: { total: 0, fallidas: 0, crudas: null, descartadas: null },
    ia: { hoyUsd: 0, mesUsd: 0, porEndpoint: [] },
    pagos: [],
    paraDevolver: [],
    sinPagar: 0,
    sentry: { errores: null, link: 'https://sentry.io/issues/' },
    respaldo: { faltan: [], ultimo: null, cantidad: 0 },
    lotes: m.lotes,
    ...m.roto,
  }),
}))

import SaludPage from './page'

const dibujar = async () => renderToStaticMarkup(await SaludPage())

beforeEach(() => {
  m.roto = {}
  m.dia = { total: 0, fallidas: 0, crudas: null, descartadas: null }
  m.lotes = { cuantos: 0, programas: [] }
})

describe('C526 · sin generaciones', () => {
  it('lo dice y no nombra la 049', async () => {
    const html = await dibujar()
    expect(html).toContain('No hubo generaciones en las últimas 24 h.')
    expect(html).not.toContain('049')
  })

  it('con generaciones sin preguntas anotadas tampoco la nombra', async () => {
    m.dia = { total: 3, fallidas: 0, crudas: null, descartadas: null }
    const html = await dibujar()
    expect(html).not.toContain(T.generaciones.sinGeneraciones)
    expect(html).not.toContain('049')
  })

  it('si faltan las columnas, sí', async () => {
    m.dia = { total: 3, fallidas: 0, crudas: null, descartadas: null, sin049: true }
    expect(await dibujar()).toContain(T.generaciones.sinDescarte)
  })
})

describe('C525 · lotes del banco que no terminaron', () => {
  it('el número, con atención, y un enlace por programa', async () => {
    m.lotes = { cuantos: 2, programas: [{ clave: 'abc', nombre: 'Álgebra' }] }
    const html = await dibujar()
    expect(html).toContain(T.lotes.titulo)
    expect(html).toContain('data-lotes-sin-terminar="2"')
    expect(html).toContain('href="/admin/programas/abc#banco-de-preguntas"')
    expect(html).toContain(T.lotes.ayuda)
  })

  it('en cero no pide nada; sin lectura muestra «sin dato»', async () => {
    expect(await dibujar()).not.toContain(T.lotes.ayuda)
    m.lotes = null
    expect(await dibujar()).toContain('data-lotes-sin-terminar="sin-dato"')
  })
})

describe('L39-d · una lectura que falla no tira la página', () => {
  it.each([
    ['dia', T.sinDato],
    ['hora', T.generaciones.sinUltimaHora],
    ['ia', T.sinDato],
    ['pagos', T.sinDato],
    ['paraDevolver', T.pagos.paraDevolverFallo],
    ['sinPagar', T.pagos.sinPagarSinDato],
    ['sentry', T.sinDato],
    ['respaldo', T.sinDato],
  ])('sin «%s» lo dice y sigue', async (cual, texto) => {
    m.dia = { total: 3, fallidas: 0, crudas: null, descartadas: null }
    m.roto = { [cual]: undefined }
    const html = await dibujar()
    expect(html).toContain(texto)
    expect(html).toContain(T.errores.titulo)
  })
})
