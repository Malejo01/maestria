// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { FICHA_PEDAGOGICA, MIS_ALUMNOS, MENSAJES_WHATSAPP, INFORME_FAMILIA } from '@/lib/textos'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/teacher/alumnos/invitacion/7',
}))
vi.mock('@/components/docente/ficha-pedagogica', () => ({ FichaPedagogica: () => null }))
vi.mock('@/components/docente/seccion-diagnostico', () => ({ SeccionDiagnostico: () => null }))
vi.mock('@/components/docente/editor-preparacion', () => ({ EditorPreparacion: () => null }))
vi.mock('@/components/docente/mandar-a-un-alumno', () => ({ MandarAUnAlumno: () => null }))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

import { FichaInvitacion } from './ficha-invitacion'

function ficha(nombre: string) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    String(url).startsWith('/api/teacher/fichas')
      ? new Response(JSON.stringify({
          disponible: true, nombre, ficha: { temasDificiles: [] }, origen: 'ficha',
          materias: [{ id: 31, nombre: 'Física', unidades: [{ id: 1 }] }], grupo: { id: 4, codigo: 'ABC123', materiaId: 31 },
        }), { status: 200 })
      : new Response('{}', { status: 200 })))
}

describe('FICHA_PEDAGOGICA.pasaleElLink (EQB1.4)', () => {
  it('con nombre y sin nombre', () => {
    expect(FICHA_PEDAGOGICA.pasaleElLink('Lucía')).toBe('Cuando Lucía entre con su link, vas a ver acá cómo le va.')
    expect(FICHA_PEDAGOGICA.pasaleElLink('  ')).toBe('Cuando entre con su link, vas a ver acá cómo le va.')
    expect(FICHA_PEDAGOGICA.pasaleElLink(null)).toBe('Cuando entre con su link, vas a ver acá cómo le va.')
  })
})

describe('verLink sin nombre (EQB1.4b)', () => {
  it('cae a un texto sin nombre si está vacío o es solo espacios', () => {
    expect(FICHA_PEDAGOGICA.verLink('')).toBe('Su link (solo suyo)')
    expect(FICHA_PEDAGOGICA.verLink('   ')).toBe('Su link (solo suyo)')
    expect(MIS_ALUMNOS.verLink(null)).toBe('Su link (solo suyo)')
    expect(MIS_ALUMNOS.verLink('Lucía')).toBe('Link de Lucía (solo suyo)')
  })
})

describe('FichaInvitacion (EQB1.4)', () => {
  it('usa el nombre de pila, rotula el link como solo suyo y explica cuándo aparecen los botones del informe', async () => {
    ficha('Lucía Prueba EQB')
    render(<FichaInvitacion invitacionId={7} />)
    expect(await screen.findByText(/Cuando Lucía entre con su link, vas a ver acá cómo le va\./)).toBeTruthy()
    expect(screen.getByText(/Link de Lucía \(solo suyo\)/)).toBeTruthy()
    expect(screen.getByText(FICHA_PEDAGOGICA.aparecenCuando())).toBeTruthy()
    expect(FICHA_PEDAGOGICA.aparecenCuando()).toContain(MENSAJES_WHATSAPP.botones.contarComoLeFue)
    expect(FICHA_PEDAGOGICA.aparecenCuando()).toContain(INFORME_FAMILIA.compartir)
  })
})
