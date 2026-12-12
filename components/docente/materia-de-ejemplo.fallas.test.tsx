// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
import { AvisoDeEjemplo } from './materia-de-ejemplo'
import { olvidarLecturas } from '@/lib/pedir-json'
import { MATERIA_DE_EJEMPLO as T } from '@/lib/textos'

/** LS336 · Borrar el ejemplo: si el servidor falla, la docente lo ve y puede volver a intentar (antes se cerraba como si se hubiera borrado). */
beforeEach(() => olvidarLecturas())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('AvisoDeEjemplo · borrar', () => {
  it('un 500 al borrar deja un aviso (role=alert), no cierra la confirmación y el botón vuelve a quedar usable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.method === 'DELETE') return new Response(JSON.stringify({ error: 'boom' }), { status: 500 })
        return new Response(JSON.stringify({ disponible: true, ejemplos: [{ materiaId: 1, materia: 'Matemática', grupoId: 2 }] }), { status: 200 })
      }),
    )
    render(<AvisoDeEjemplo />)
    fireEvent.click(await screen.findByRole('button', { name: T.borrar }))
    fireEvent.click(await screen.findByRole('button', { name: T.borrar }))
    const aviso = await screen.findByRole('alert')
    expect(aviso.textContent).toContain(T.noSeBorro)
    await waitFor(() => expect((screen.getByRole('button', { name: T.borrar }) as HTMLButtonElement).disabled).toBe(false))
    expect(screen.getByText(T.confirmar)).toBeTruthy()
  })
})
