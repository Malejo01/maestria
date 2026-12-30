// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }))

import { DocentesDelInstituto } from './docentes-del-instituto'
import { ADMIN_EL_PILOTO as P, INSTITUCION as T } from '@/lib/textos'

const DOCENTES = [
  { nombre: 'Docente Uno', esCoordinacion: false },
  { nombre: 'Docente Dos', esCoordinacion: true },
]
const INVITACIONES = [{ id: 7, creada: '20 de diciembre', vence: '27 de diciembre', vencida: false }]
const fetchSim = vi.fn()

beforeEach(() => {
  refresh.mockClear()
  fetchSim.mockReset()
  fetchSim.mockResolvedValue(new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', fetchSim)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const montar = (invitaciones = INVITACIONES) => render(<DocentesDelInstituto institucionId={4} invitaciones={invitaciones} docentes={DOCENTES} />)

describe('DocentesDelInstituto', () => {
  it('lista las docentes, marca la coordinación y, sin id de cuenta, no ofrece «Quitar»', () => {
    montar()
    expect(screen.getByText('Docente Uno')).toBeTruthy()
    expect(screen.getByText(T.gestion.docentes.coordinacion)).toBeTruthy()
    expect(screen.queryByRole('button', { name: new RegExp(T.gestion.docentes.quitar) })).toBeNull()
  })

  it('«Generar link» pide a la ruta del admin de ese instituto', async () => {
    fetchSim.mockResolvedValue(new Response(JSON.stringify({ token: 'abc', venceEl: '2026-12-28T12:00:00.000Z' }), { status: 200 }))
    montar()
    fireEvent.click(screen.getByRole('button', { name: T.invitar.boton }))
    await screen.findByText(T.invitar.listo)
    expect(fetchSim).toHaveBeenCalledWith('/api/admin/instituciones/portal/4/invitaciones', { method: 'POST' })
  })

  it('revocar pide confirmación, llama a DELETE de ese instituto y recarga', async () => {
    montar()
    fireEvent.click(screen.getByRole('button', { name: T.gestion.pendientes.revocar }))
    expect(fetchSim).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByRole('button', { name: T.gestion.pendientes.revocarDialogo.si }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(fetchSim).toHaveBeenCalledWith('/api/admin/instituciones/portal/4/invitaciones/7', { method: 'DELETE' })
  })

  it('«No revocar» no llama a nada', async () => {
    montar()
    fireEvent.click(screen.getByRole('button', { name: T.gestion.pendientes.revocar }))
    fireEvent.click(await screen.findByRole('button', { name: T.gestion.pendientes.revocarDialogo.no }))
    expect(fetchSim).not.toHaveBeenCalled()
  })

  it('sin invitaciones dice que no hay, y un fallo de revocar muestra el aviso', async () => {
    const { unmount } = montar([])
    expect(screen.getByText(T.gestion.pendientes.vacio)).toBeTruthy()
    unmount()
    fetchSim.mockResolvedValue(new Response(null, { status: 500 }))
    montar()
    fireEvent.click(screen.getByRole('button', { name: T.gestion.pendientes.revocar }))
    fireEvent.click(await screen.findByRole('button', { name: T.gestion.pendientes.revocarDialogo.si }))
    expect(await screen.findByText(T.gestion.pendientes.error)).toBeTruthy()
  })

  it('CW7 · con un link nuevo a la vista no dice «No hay invitaciones sin usar» y recarga la lista', async () => {
    fetchSim.mockResolvedValue(new Response(JSON.stringify({ token: 'abc', venceEl: '2026-12-28T12:00:00.000Z' }), { status: 200 }))
    montar([])
    expect(screen.getByText(T.gestion.pendientes.vacio)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: T.invitar.boton }))
    await screen.findByText(T.invitar.listo)
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(screen.queryByText(T.gestion.pendientes.vacio)).toBeNull()
    expect(screen.getByDisplayValue(/\/teacher\/institucion\/unirse\/abc$/)).toBeTruthy()
  })

  it('CW7 · si generar el link falla, no recarga y el vacío sigue', async () => {
    fetchSim.mockResolvedValue(new Response(null, { status: 500 }))
    montar([])
    fireEvent.click(screen.getByRole('button', { name: T.invitar.boton }))
    await screen.findByText(T.invitar.error)
    expect(refresh).not.toHaveBeenCalled()
    expect(screen.getByText(T.gestion.pendientes.vacio)).toBeTruthy()
  })

  it('CW7 · al revocar con éxito se reinicia: sin invitaciones vuelve a decir que no hay', async () => {
    fetchSim.mockResolvedValueOnce(new Response(JSON.stringify({ token: 'abc', venceEl: '2026-12-28T12:00:00.000Z' }), { status: 200 }))
    const { rerender } = montar()
    fireEvent.click(screen.getByRole('button', { name: T.invitar.boton }))
    await screen.findByText(T.invitar.listo)
    fireEvent.click(screen.getByRole('button', { name: T.gestion.pendientes.revocar }))
    fireEvent.click(await screen.findByRole('button', { name: T.gestion.pendientes.revocarDialogo.si }))
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(2))
    rerender(<DocentesDelInstituto institucionId={4} invitaciones={[]} docentes={DOCENTES} />)
    expect(screen.getByText(T.gestion.pendientes.vacio)).toBeTruthy()
  })
})

describe('DocentesDelInstituto · cursos (CY2)', () => {
  const con = (cursos: { abiertos: number; conLinkVigente: number; seSumaron: number; comparten: number } | undefined, esCoordinacion = false) =>
    render(<DocentesDelInstituto institucionId={4} invitaciones={[]} docentes={[{ nombre: 'Docente Uno', esCoordinacion, cursos }]} />)

  it('con cursos: cuántos abiertos, cuántas se sumaron y cuántas comparten', () => {
    con({ abiertos: 2, conLinkVigente: 1, seSumaron: 5, comparten: 3 })
    expect(screen.getByText(P.cursos.resumen(2, 5, 3))).toBeTruthy()
    expect(screen.queryByText(P.cursos.sinLinkVigente)).toBeNull()
  })
  it('con cursos pero ninguno con link vigente: lo dice', () => {
    con({ abiertos: 1, conLinkVigente: 0, seSumaron: 0, comparten: 0 })
    expect(screen.getByText(P.cursos.resumen(1, 0, 0))).toBeTruthy()
    expect(screen.getByText(P.cursos.sinLinkVigente)).toBeTruthy()
  })
  it('CY6 · sin cursos y sin link van en el recuadro «flojo», con el mismo texto', () => {
    const { container } = con({ abiertos: 0, conLinkVigente: 0, seSumaron: 0, comparten: 0 })
    const sinCursos = container.querySelector('[data-docente-cursos="sin-cursos"]')!
    for (const clase of ['border-flojo', 'bg-flojo-fondo', 'text-flojo']) expect(sinCursos.className).toContain(clase)
    expect(sinCursos.textContent).toBe(P.cursos.sinCursos)
    cleanup()
    const r2 = con({ abiertos: 1, conLinkVigente: 0, seSumaron: 0, comparten: 0 })
    const sinLink = r2.container.querySelector('[data-docente-cursos="sin-link"]')!
    for (const clase of ['border-flojo', 'bg-flojo-fondo', 'text-flojo']) expect(sinLink.className).toContain(clase)
    expect(sinLink.textContent).toBe(P.cursos.sinLinkVigente)
    expect(r2.container.querySelector('[data-docente-cursos="resumen"]')!.className).not.toContain('flojo')
  })
  it('sin cursos: que todavía no armó ninguno', () => {
    con({ abiertos: 0, conLinkVigente: 0, seSumaron: 0, comparten: 0 })
    expect(screen.getByText(P.cursos.sinCursos)).toBeTruthy()
  })
  it('la coordinación no lleva la línea; sin la prop, tampoco', () => {
    const { unmount } = con({ abiertos: 0, conLinkVigente: 0, seSumaron: 0, comparten: 0 }, true)
    expect(screen.queryByText(P.cursos.sinCursos)).toBeNull()
    unmount()
    con(undefined)
    expect(screen.queryByText(P.cursos.sinCursos)).toBeNull()
  })
})


describe('DocentesDelInstituto · DE3', () => {
  const DOS = [
    { id: 7, creada: '20 de diciembre', vence: '27 de diciembre', vencida: false },
    { id: 8, creada: '21 de diciembre', vence: '28 de diciembre', vencida: false },
  ]
  const textoDeEstado = () => Array.from(document.querySelectorAll('[data-anuncio]')).map((n) => n.textContent).join('')

  it('dos revocaciones seguidas: la región de estado pasa por vacío y vuelve a «listo» las dos veces', async () => {
    montar(DOS)
    const vistos: string[] = []
    const mirar = new MutationObserver(() => {
      const ahora = textoDeEstado()
      if (vistos[vistos.length - 1] !== ahora) vistos.push(ahora)
    })
    mirar.observe(document.body, { childList: true, subtree: true, characterData: true })
    const listo = T.gestion.pendientes.revocarDialogo.listo
    for (let vez = 1; vez <= 2; vez++) {
      fireEvent.click(screen.getAllByRole('button', { name: T.gestion.pendientes.revocar })[0])
      fireEvent.click(await screen.findByRole('button', { name: T.gestion.pendientes.revocarDialogo.si }))
      await waitFor(() => expect(vistos.filter((v) => v === listo).length).toBe(vez))
    }
    mirar.disconnect()
    // Cada «listo» llegó después de un vacío: el lector lo oyó las dos veces.
    expect(vistos.filter((v, i) => v === listo && vistos[i - 1] === '').length).toBe(2)
  })

  it('un DELETE que da 500 deja el diálogo abierto con el error adentro, sin otro aviso afuera', async () => {
    fetchSim.mockResolvedValue(new Response(null, { status: 500 }))
    montar()
    fireEvent.click(screen.getByRole('button', { name: T.gestion.pendientes.revocar }))
    fireEvent.click(await screen.findByRole('button', { name: T.gestion.pendientes.revocarDialogo.si }))
    const dialogo = await screen.findByRole('alertdialog')
    await waitFor(() => expect(dialogo.textContent).toContain(T.gestion.pendientes.error))
    expect(screen.getAllByText(T.gestion.pendientes.error)).toHaveLength(1)
    expect(screen.getAllByRole('alert').filter((a) => !dialogo.contains(a))).toHaveLength(0)
    expect(refresh).not.toHaveBeenCalled()
  })

  it('un 404 cierra el diálogo y recarga, como siempre', async () => {
    fetchSim.mockResolvedValue(new Response(null, { status: 404 }))
    montar()
    fireEvent.click(screen.getByRole('button', { name: T.gestion.pendientes.revocar }))
    fireEvent.click(await screen.findByRole('button', { name: T.gestion.pendientes.revocarDialogo.si }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(screen.queryByText(T.gestion.pendientes.error)).toBeNull()
  })

  it('con `origen`, el link de la invitación sale con ese origen', async () => {
    fetchSim.mockResolvedValue(new Response(JSON.stringify({ token: 'abc', venceEl: '2026-12-28T12:00:00.000Z' }), { status: 200 }))
    render(<DocentesDelInstituto institucionId={4} invitaciones={[]} docentes={DOCENTES} origen="https://ejemplo.test" />)
    fireEvent.click(screen.getByRole('button', { name: T.invitar.boton }))
    await screen.findByText(T.invitar.listo)
    expect(screen.getByDisplayValue('https://ejemplo.test/teacher/institucion/unirse/abc')).toBeTruthy()
  })
})

describe('DocentesDelInstituto · DE3 · el foco', () => {
  const TRES = [7, 8, 9].map((id) => ({ id, creada: '20 de diciembre', vence: '27 de diciembre', vencida: false }))
  const revocarLa = async (indice: number) => {
    fireEvent.click(screen.getAllByRole('button', { name: T.gestion.pendientes.revocar })[indice])
    fireEvent.click(await screen.findByRole('button', { name: T.gestion.pendientes.revocarDialogo.si }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
  }
  const con = (invitaciones: typeof TRES) => <DocentesDelInstituto institucionId={4} invitaciones={invitaciones} docentes={DOCENTES} />

  it('después de revocar, el foco va al «Revocar» de la fila siguiente', async () => {
    const { rerender } = render(con(TRES))
    await revocarLa(0)
    rerender(con(TRES.slice(1)))
    await waitFor(() => expect(document.activeElement).toBe(document.querySelector('[data-invitacion="8"] button')))
  })

  it('si era la última, al de la anterior', async () => {
    const { rerender } = render(con(TRES))
    await revocarLa(2)
    rerender(con(TRES.slice(0, 2)))
    await waitFor(() => expect(document.activeElement).toBe(document.querySelector('[data-invitacion="8"] button')))
  })

  it('si la lista quedó vacía, al título «Invitaciones sin usar»', async () => {
    const { rerender } = render(con([TRES[0]]))
    await revocarLa(0)
    rerender(con([]))
    await waitFor(() => expect(document.activeElement?.textContent).toBe(T.gestion.pendientes.titulo))
    expect(document.activeElement?.getAttribute('tabindex')).toBe('-1')
  })

  it('con el 500, el foco vuelve a «Sí, revocarla» ya habilitado', async () => {
    fetchSim.mockResolvedValue(new Response(null, { status: 500 }))
    montar()
    fireEvent.click(screen.getByRole('button', { name: T.gestion.pendientes.revocar }))
    fireEvent.click(await screen.findByRole('button', { name: T.gestion.pendientes.revocarDialogo.si }))
    await screen.findByText(T.gestion.pendientes.error)
    await waitFor(() => expect(document.activeElement?.textContent).toBe(T.gestion.pendientes.revocarDialogo.si))
    expect((document.activeElement as HTMLButtonElement).disabled).toBe(false)
  })
})
