import { describe, expect, it, vi } from 'vitest'
import type { ReactElement } from 'react'

/** L60-7b · Las páginas del servidor le pasan a la pantalla desde dónde la abren. */
vi.mock('@/lib/app-de-meta-server', () => ({ ingresoEnAppDelPedido: async () => 'con-email' }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => null }))
vi.mock('@/lib/cursos-institucion-server', () => ({
  cursosDisponibles: async () => true,
  cursoDelLink: async () => ({ id: 1, nombre: 'A', programa: 'P', docente: 'D', docenteId: 'x', institucion: 'I', programaId: 2 }),
  cursoAnteriorDe: async () => null,
  materiaEnElCurso: async () => null,
}))
vi.mock('@/lib/curso-cerrado-server', () => ({ cursoCerradoDelLink: async () => null, materiaDelCursoCerrado: async () => null }))
vi.mock('@/lib/portal-institucion-server', () => ({ leerPortal: async () => null }))
vi.mock('@/components/portal/sumarse-al-curso', () => ({ SumarseAlCurso: () => null }))

import Pagina from './page'

describe('/i/<slug>/c/<token>', () => {
  it('pasa el dato', async () => {
    const el = (await Pagina({ params: Promise.resolve({ slug: 'ies', token: 'abc' }) })) as ReactElement<{ ingresoEnApp?: string }>
    expect(el.props.ingresoEnApp).toBe('con-email')
  })
})
