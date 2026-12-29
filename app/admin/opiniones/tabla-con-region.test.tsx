import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { etiquetaDeTabla, OPINIONES_ADMIN as T } from '@/lib/textos'

vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => ({ email: 'a@x' }) }))
vi.mock('@/lib/opiniones-server', () => ({
  leerOpiniones: async () => [
    { materia: 'Materia de prueba', momento: 'durante', puntaje: 4, recomendaria: 'si', comentario: null, cerrada: false, fecha: '2026-12-01T10:00:00Z', alumno: null, alumnoId: 'stg-ls199-a', materiaId: 1 },
  ],
}))
vi.mock('@/lib/progreso-compartido-server', () => ({ decideNombreConsentido: async () => () => false }))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND') } }))

import OpinionesAdminPage from './page'

describe('LS199 · /admin/opiniones: la tabla que se desplaza es una región con nombre', () => {
  it('«Por materia» queda en una región alcanzable con teclado', async () => {
    const html = renderToStaticMarkup(await OpinionesAdminPage())
    const region = html.match(/<div[^>]*role="region"[^>]*>/)?.[0] ?? ''
    expect(region).toContain(`aria-label="${etiquetaDeTabla(T.porMateria)}"`)
    expect(region).toContain('tabindex="0"')
    expect(html.slice(html.indexOf(region))).toContain('<table')
  })
})
