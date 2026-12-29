// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CambiarFechaDelExamen } from './cambiar-fecha-del-examen'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import { AUTODIDACTA as T } from '@/lib/textos'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const respuesta = (cuerpo: unknown, status: number) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

describe('C536 · sin fecha, el enlace pide ponerla', () => {
  it.each([
    [null, 'Poner la fecha del examen'],
    ['2026-12-20', 'Cambiar la fecha'],
  ])('con fecha %s dice «%s»', (fechaExamen, texto) => {
    render(<CambiarFechaDelExamen materiaId={7} fechaExamen={fechaExamen} onCambio={() => {}} />)
    expect(screen.getByRole('button').textContent).toBe(texto)
  })
})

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

describe('LS118 · la frase del cambio se anuncia en una región que ya estaba', () => {
  it('la región viva existe antes del mensaje y el texto entra en el mismo nodo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => respuesta({ fechaExamen: '2026-12-22', pase: null, resultado: 'sin-pase' }, 200)))
    render(<CambiarFechaDelExamen materiaId={7} fechaExamen="2026-12-20" onCambio={() => {}} />)
    const region = screen.getByRole('status')
    expect(region.textContent).toBe('')
    fireEvent.click(screen.getAllByRole('button')[0])
    fireEvent.click(screen.getByRole('button', { name: /guardar/i }))
    await waitFor(() => expect(region.textContent).toBe(T.fechaCambiada))
    expect(screen.getByRole('status')).toBe(region)
  })

  it('LS118a2 · la región va primera: con `space-y` el último hijo no lleva margen, y no puede ser un nodo que no se ve', () => {
    render(<CambiarFechaDelExamen materiaId={7} fechaExamen="2026-12-20" onCambio={() => {}} />)
    const region = screen.getByRole('status')
    expect(region.parentElement?.firstElementChild).toBe(region)
    // El botón de «Cambiar la fecha» es el último hijo visible: no recibe el margen de `space-y`.
    expect(region.parentElement?.lastElementChild).toBe(screen.getAllByRole('button')[0])
  })
})

describe('BR14 · «Cambiar la fecha» se toca bien', () => {
  it('mide 44 px como mínimo de alto y de ancho', () => {
    render(<CambiarFechaDelExamen materiaId={7} fechaExamen="2026-12-20" onCambio={() => {}} />)
    const boton = screen.getByRole('button', { name: T.cambiarFecha })
    expect(boton.className).toMatch(/\bmin-h-11\b/)
    expect(boton.className).toMatch(/\bmin-w-11\b/)
  })
})
