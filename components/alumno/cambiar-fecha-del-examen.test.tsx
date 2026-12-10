// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CambiarFechaDelExamen } from './cambiar-fecha-del-examen'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const respuesta = (cuerpo: unknown, status: number) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

describe('BK6 · CambiarFechaDelExamen: el error de la sesión vencida no se pinta dos veces', () => {
  const abrirYGuardar = () => {
    render(<CambiarFechaDelExamen materiaId={7} fechaExamen="2026-12-20" onCambio={() => {}} />)
    fireEvent.click(screen.getAllByRole('button')[0])
    fireEvent.click(screen.getByRole('button', { name: /guardar/i }))
  }

  it('con 401 sesion_vencida no hay alerta propia', async () => {
    const fetchMock = vi.fn(async () => respuesta({ error: 'sesion_vencida' }, 401))
    vi.stubGlobal('fetch', fetchMock)
    abrirYGuardar()
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    // Se vacían las promesas pendientes: comprueba que NO aparece nada.
    await vaciarPromesas()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('con otro error sí lo pinta', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => respuesta({ error: 'La fecha no es válida' }, 400)))
    abrirYGuardar()
    expect((await screen.findByRole('alert')).textContent).toContain('La fecha no es válida')
  })
})
