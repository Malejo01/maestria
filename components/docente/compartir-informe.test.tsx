// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CompartirInforme } from './compartir-informe'
import { CONFIRMAR, INFORME_FAMILIA } from '@/lib/textos'

/** AG5: dejar de compartir un informe no se deshace; primero se pregunta. Datos ficticios. */
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function simular(borrado: { ok: boolean }) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'DELETE') return new Response(JSON.stringify(borrado.ok ? {} : { error: 'x' }), { status: borrado.ok ? 200 : 500 })
    return new Response(JSON.stringify({ disponible: true, links: [{ id: 5, venceEl: '2026-12-30T00:00:00Z', vistoEl: null }] }), { status: 200 })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function abrir() {
  const usuario = userEvent.setup()
  render(<CompartirInforme userId="u1" nombre="Julieta Ejemplo" />)
  await usuario.click(await screen.findByRole('button', { name: new RegExp(INFORME_FAMILIA.compartir) }))
  return usuario
}

describe('CompartirInforme · revocar (AG5)', () => {
  it('«Revocar» no borra nada: pregunta qué va a pasar', async () => {
    const f = simular({ ok: true })
    const usuario = await abrir()
    await usuario.click(await screen.findByRole('button', { name: INFORME_FAMILIA.revocar }))
    expect(screen.getByText(CONFIRMAR.revocarInforme.pregunta)).toBeTruthy()
    expect(f.mock.calls.some(([, i]) => (i as RequestInit | undefined)?.method === 'DELETE')).toBe(false)
  })

  it('«No, dejarlo» vuelve atrás sin borrar', async () => {
    const f = simular({ ok: true })
    const usuario = await abrir()
    await usuario.click(await screen.findByRole('button', { name: INFORME_FAMILIA.revocar }))
    await usuario.click(screen.getByRole('button', { name: CONFIRMAR.revocarInforme.no }))
    expect(screen.queryByText(CONFIRMAR.revocarInforme.pregunta)).toBeNull()
    expect(f.mock.calls.some(([, i]) => (i as RequestInit | undefined)?.method === 'DELETE')).toBe(false)
  })

  it('al cancelar el foco vuelve al botón «Revocar»', async () => {
    simular({ ok: true })
    const usuario = await abrir()
    const revocar = await screen.findByRole('button', { name: INFORME_FAMILIA.revocar })
    await usuario.click(revocar)
    await usuario.click(screen.getByRole('button', { name: CONFIRMAR.revocarInforme.no }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: INFORME_FAMILIA.revocar })))
  })

  it('Escape cierra sólo la confirmación: el cuadro sigue abierto', async () => {
    simular({ ok: true })
    const usuario = await abrir()
    await usuario.click(await screen.findByRole('button', { name: INFORME_FAMILIA.revocar }))
    await usuario.keyboard('{Escape}')
    expect(screen.queryByText(CONFIRMAR.revocarInforme.pregunta)).toBeNull()
    expect(screen.getByText(INFORME_FAMILIA.activos)).toBeTruthy()
  })

  it('confirmar borra; si falla, lo dice', async () => {
    const f = simular({ ok: false })
    const usuario = await abrir()
    await usuario.click(await screen.findByRole('button', { name: INFORME_FAMILIA.revocar }))
    await usuario.click(screen.getByRole('button', { name: CONFIRMAR.revocarInforme.si }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(CONFIRMAR.revocarInforme.fallo))
    expect(f.mock.calls.filter(([, i]) => (i as RequestInit | undefined)?.method === 'DELETE')).toHaveLength(1)
  })
})

describe('CompartirInforme · AO7', () => {
  function simularConExamen(examen: { fecha: string; materia: string | null } | null) {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            disponible: true,
            examen,
            links: [{ id: 5, creadoEl: '2026-12-03T15:00:00Z', venceEl: '2026-12-30T00:00:00Z', vistoEl: null, proximosPasos: 'Repasar ecuaciones antes del parcial del viernes' }],
          }),
          { status: 200 },
        ),
      ),
    )
  }

  it('dice de dónde sale el examen que va en el informe', async () => {
    simularConExamen({ fecha: '2026-12-12', materia: 'Lengua' })
    await abrir()
    expect(await screen.findByText('En el informe va el examen: Lengua, 12 de diciembre')).toBeTruthy()
  })

  it('sin examen avisa y enlaza a la ficha', async () => {
    simularConExamen(null)
    await abrir()
    expect(await screen.findByText(new RegExp(INFORME_FAMILIA.sinExamen))).toBeTruthy()
    expect(screen.getByRole('link', { name: INFORME_FAMILIA.cargarExamen }).getAttribute('href')).toBe('#ficha-prepara')
  })

  it('los links activos traen la fecha de creación y las primeras palabras de los próximos pasos', async () => {
    simularConExamen(null)
    await abrir()
    expect(await screen.findByText(/creado el 3\/12 · «Repasar ecuaciones antes del parcial del…»/)).toBeTruthy()
  })
})
