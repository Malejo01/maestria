// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { FICHA_PEDAGOGICA, MENSAJES_WHATSAPP, INFORME_FAMILIA } from '@/lib/textos'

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

function ficha(nombre: string, assignments: object[] = []) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    String(url).startsWith('/api/teacher/fichas')
      ? new Response(JSON.stringify({
          disponible: true, nombre, ficha: { temasDificiles: [] }, origen: 'ficha',
          materias: [{ id: 31, nombre: 'Física', unidades: [{ id: 1 }] }], grupo: { id: 4, codigo: 'ABC123', materiaId: 31 },
        }), { status: 200 })
      : new Response(JSON.stringify(String(url).endsWith('/assignments') ? { assignments } : {}), { status: 200 })))
}

describe('FICHA_PEDAGOGICA.pasaleElLink (EQB1.4)', () => {
  it('con nombre y sin nombre', () => {
    expect(FICHA_PEDAGOGICA.pasaleElLink('Lucía')).toBe('Cuando Lucía entre con su link, vas a ver acá cómo le va.')
    expect(FICHA_PEDAGOGICA.pasaleElLink('  ')).toBe('Cuando entre con su link, vas a ver acá cómo le va.')
    expect(FICHA_PEDAGOGICA.pasaleElLink(null)).toBe('Cuando entre con su link, vas a ver acá cómo le va.')
  })
})

describe('FichaInvitacion (EQB1.4)', () => {
  it('usa el nombre de pila y explica cuándo aparecen los botones del informe', async () => {
    ficha('Lucía Prueba EQB')
    render(<FichaInvitacion invitacionId={7} />)
    expect(await screen.findByText(/Cuando Lucía entre con su link, vas a ver acá cómo le va\./)).toBeTruthy()
    expect(screen.getByText(FICHA_PEDAGOGICA.aparecenCuando())).toBeTruthy()
    expect(FICHA_PEDAGOGICA.aparecenCuando()).toContain(MENSAJES_WHATSAPP.botones.contarComoLeFue)
    expect(FICHA_PEDAGOGICA.aparecenCuando()).toContain(INFORME_FAMILIA.compartir)
  })
})

describe('FichaInvitacion (EQB23.1)', () => {
  it('ofrece mandarle o copiar el link, sin un link que abra su pantalla', async () => {
    ficha('Lucía Prueba EQB')
    const escribir = vi.fn(async () => {})
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: escribir } })
    const { container } = render(<FichaInvitacion invitacionId={7} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Copiar el link: Lucía Prueba EQB' }))
    expect(escribir).toHaveBeenCalledWith(`${window.location.origin}/aula/ABC123`)
    expect(screen.getByRole('link', { name: /Mandarle el link/ }).getAttribute('href')).toContain('wa.me')
    expect([...container.querySelectorAll('a')].filter((a) => a.getAttribute('href')?.startsWith('/aula/'))).toEqual([])
  })

  it.each([
    [[{ teacher_quiz_id: 1 }], 'Ya le mandaste 1 tarea. La va a ver cuando entre.'],
    [
      [{ teacher_quiz_id: 1 }, { teacher_quiz_id: 2, solo_invitacion_id: 7 }, { teacher_quiz_id: 3, solo_invitacion_id: 99 }, { teacher_quiz_id: 4, due_at: '2000-01-01T00:00:00Z' }],
      'Ya le mandaste 2 tareas. Las va a ver cuando entre.',
    ],
  ])('dice cuántas tareas le esperan', async (assignments, texto) => {
    ficha('Lucía', assignments)
    render(<FichaInvitacion invitacionId={7} />)
    // EQB40.2c · Con la suite completa en paralelo, el render y sus tres lecturas pasaban los 5 s por falta de CPU (acá no hay
    // nada que reintente ni demore: sin carga tarda menos de 2 s). La espera es más larga sólo en este test.
    expect(await screen.findByText(texto, {}, { timeout: 20_000 })).toBeTruthy()
  }, 30_000)
})
