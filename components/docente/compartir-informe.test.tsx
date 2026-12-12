// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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
  const usuario = userEvent.setup({ delay: null })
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

  it('LS451 · la confirmación es un alertdialog con nombre y descripción', async () => {
    simular({ ok: true })
    const usuario = await abrir()
    await usuario.click(await screen.findByRole('button', { name: INFORME_FAMILIA.revocar }))
    const confirmacion = screen.getByRole('alertdialog', { name: INFORME_FAMILIA.revocar })
    expect(document.getElementById(confirmacion.getAttribute('aria-describedby')!)?.textContent).toBe(CONFIRMAR.revocarInforme.pregunta)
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

  it('LS359 · un doble clic en «Sí, dejar de compartir» manda un solo DELETE', async () => {
    const f = simular({ ok: true })
    const usuario = await abrir()
    await usuario.click(await screen.findByRole('button', { name: INFORME_FAMILIA.revocar }))
    const si = screen.getByRole('button', { name: CONFIRMAR.revocarInforme.si })
    fireEvent.click(si)
    fireEvent.click(si)
    await waitFor(() => expect(screen.queryByText(CONFIRMAR.revocarInforme.pregunta)).toBeNull())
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
    expect(await screen.findByText(/creado el 3\/12 a las 12:00 · «Repasar ecuaciones antes del parcial del…»/)).toBeTruthy()
  })
})

describe('CompartirInforme · cerrar sin haber copiado el link (BM2b)', () => {
  const C = INFORME_FAMILIA.confirmarCierre
  function simularArmado() {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.method === 'POST') return new Response(JSON.stringify({ link: 'https://maestria.example/informe/abc' }), { status: 200 })
        return new Response(JSON.stringify({ disponible: true, links: [] }), { status: 200 })
      }),
    )
  }
  async function conLinkArmado() {
    simularArmado()
    const usuario = await abrir()
    await usuario.click(await screen.findByRole('button', { name: INFORME_FAMILIA.armar }))
    // LS118: el texto está dos veces, en la región viva y en el aviso visible.
    await screen.findAllByText(INFORME_FAMILIA.listo)
    return usuario
  }
  const cerrarConLaX = (usuario: ReturnType<typeof userEvent.setup>) => usuario.click(screen.getAllByRole('button', { name: /close|cerrar/i })[0])

  it('al cerrar sin copiar ni mandar, pregunta y no cierra', async () => {
    const usuario = await conLinkArmado()
    await cerrarConLaX(usuario)
    expect(screen.getByText(C.pregunta)).toBeTruthy()
    expect(screen.getByText('https://maestria.example/informe/abc')).toBeTruthy()
  })

  it('«Cerrar igual» cierra el cuadro', async () => {
    const usuario = await conLinkArmado()
    await cerrarConLaX(usuario)
    await usuario.click(screen.getByRole('button', { name: C.cerrarIgual }))
    await waitFor(() => expect(screen.queryByText(INFORME_FAMILIA.listo)).toBeNull())
  })

  it('«Copiar el link» copia y deja de preguntar: después se cierra sin confirmación', async () => {
    const usuario = await conLinkArmado()
    await cerrarConLaX(usuario)
    await usuario.click(within(document.querySelector('[data-confirmar-cierre]') as HTMLElement).getByRole('button', { name: C.copiar }))
    expect(await navigator.clipboard.readText()).toBe('https://maestria.example/informe/abc')
    expect(screen.queryByText(C.pregunta)).toBeNull()
    await cerrarConLaX(usuario)
    await waitFor(() => expect(screen.queryByText(INFORME_FAMILIA.listo)).toBeNull())
  })

  it('si ya lo copió, cierra sin preguntar', async () => {
    const usuario = await conLinkArmado()
    await usuario.click(screen.getByRole('button', { name: INFORME_FAMILIA.copiar }))
    await cerrarConLaX(usuario)
    expect(screen.queryByText(C.pregunta)).toBeNull()
    await waitFor(() => expect(screen.queryByText(INFORME_FAMILIA.listo)).toBeNull())
  })
})

describe('CompartirInforme · links del mismo día (BM2k)', () => {
  it('cada link lleva su hora, y recién armado marca solo el más nuevo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.method === 'POST') return new Response(JSON.stringify({ link: 'https://maestria.example/informe/z' }), { status: 200 })
        return new Response(
          JSON.stringify({
            disponible: true,
            links: [
              { id: 1, creadoEl: '2026-12-03T13:00:00Z', venceEl: '2026-12-30T00:00:00Z', vistoEl: null },
              { id: 2, creadoEl: '2026-12-03T17:30:00Z', venceEl: '2026-12-30T00:00:00Z', vistoEl: null },
            ],
          }),
          { status: 200 },
        )
      }),
    )
    const usuario = await abrir()
    expect(await screen.findByText(/creado el 3\/12 a las 10:00/)).toBeTruthy()
    expect(screen.getByText(/creado el 3\/12 a las 14:30/)).toBeTruthy()
    expect(screen.queryByText(new RegExp(INFORME_FAMILIA.recienArmado))).toBeNull()
    await usuario.click(screen.getByRole('button', { name: INFORME_FAMILIA.armar }))
    // LS118: el texto está dos veces, en la región viva y en el aviso visible.
    await screen.findAllByText(INFORME_FAMILIA.listo)
    const marcados = screen.getAllByText(new RegExp(INFORME_FAMILIA.recienArmado))
    expect(marcados).toHaveLength(1)
    expect(marcados[0].textContent).toContain('14:30')
  })
})

describe('CompartirInforme · LS118 · «el link está listo» se anuncia en una región que ya estaba', () => {
  it('la región viva existe antes del link y el texto entra en el mismo nodo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.method === 'POST') return new Response(JSON.stringify({ link: 'https://maestria.example/informe/abc' }), { status: 200 })
        return new Response(JSON.stringify({ disponible: true, links: [] }), { status: 200 })
      }),
    )
    const usuario = await abrir()
    const region = document.querySelector('[data-anuncio]') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    expect(region.textContent).toBe('')
    await usuario.click(await screen.findByRole('button', { name: INFORME_FAMILIA.armar }))
    await waitFor(() => expect(region.textContent).toBe(INFORME_FAMILIA.listo))
    expect(document.querySelector('[data-anuncio]')).toBe(region)
  })
})
