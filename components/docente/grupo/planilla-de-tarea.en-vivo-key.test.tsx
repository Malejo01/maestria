// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import { PlanillaDeTarea } from './planilla-de-tarea'
import { PAGINA_DEL_GRUPO } from '@/lib/textos'
import { dejarPasar } from '@/tests/lib/turnos'

/**
 * Pensado para el árbol con LS481 (el anuncio de quién terminó) y LS487 (`key` de `EnVivo`): ahí es rojo sin el `key`. Sin LS481 no hay
 * región de anuncio y el test pasa vacío.
 */
/** LS492 · Al cambiar de tarea, «En vivo» se monta de cero: no compara el listado de una tarea con el de otra ni anuncia a nadie de la otra. */
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/teacher/grupos/1',
  useSearchParams: () => new URLSearchParams(),
}))

const T = PAGINA_DEL_GRUPO.tareas.enVivo

const enVivo = (estado: 'rindiendo' | 'termino') => ({
  tipo: 'tarea',
  conProgreso: true,
  preguntas: [{ numero: 1, id: 'q1', enunciado: 'Uno' }],
  alumnos: [
    {
      userId: 'ana',
      nombre: 'Ana',
      estado,
      intento: 1,
      casillas: [{ numero: 1, id: 'q1', estado: 'respondida', acierto: true, respuesta: 'A', correcta: null, pidioPista: false }],
      abierta: null,
      ultimaActividad: new Date().toISOString(),
    },
  ],
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('PlanillaDeTarea · LS492 · «En vivo» se remonta al cambiar de tarea', () => {
  it('Ana rinde en la tarea 9 y terminó en la 10: al cambiar de tarea no se anuncia «Ana terminó»', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const u = String(url)
        if (u.includes('/en-vivo')) return new Response(JSON.stringify(enVivo(u.includes('/assignments/10/') ? 'termino' : 'rindiendo')), { status: 200, headers: { ETag: `"${u}"` } })
        return new Response(JSON.stringify({ tarea: { id: 9, titulo: 'T', materia: null }, alumnos: [], invitados: [] }), { status: 200 })
      }),
    )
    const props = { grupoId: 1, titulo: 'T', mensaje: { tarea: 'T', hasta: null, link: 'https://x/aula/ABC' } }
    const { rerender, container } = render(<PlanillaDeTarea tareaId={9} {...props} />)
    const anuncio = () => container.querySelector('[data-en-vivo-anuncio]') as HTMLElement | null
    const resumen = () => container.querySelector('[data-en-vivo] p[role="status"]:not([data-en-vivo-anuncio])')?.textContent ?? ''
    // La primera tarea ya cargó sus datos (ya no dice «Mirando…»).
    await waitFor(() => expect(resumen()).not.toBe(''))
    await waitFor(() => expect(resumen()).not.toBe(T.cargando))
    expect(anuncio()?.textContent ?? '').toBe('')
    rerender(<PlanillaDeTarea tareaId={10} {...props} />)
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([u]) => String(u).includes('/assignments/10/'))).toBe(true))
    await waitFor(() => expect(resumen()).not.toBe(T.cargando))
    await dejarPasar(50)
    expect(anuncio()?.textContent ?? '').toBe('')
    expect(container.textContent).not.toMatch(/Ana terminó/)
  })
})
