// @vitest-environment jsdom
/** L59 · O1: el admin puede quitar a un docente desde la ficha; el diálogo dice cuántos cursos se cierran. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { INSTITUCION } from '@/lib/textos'
import { DocentesDelInstituto, type DocenteDelInstitutoVista } from './docentes-del-instituto'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const g = INSTITUCION.gestion
const una = (abiertos?: number): DocenteDelInstitutoVista[] => [
  { id: 'doc-1', nombre: 'Docente Ficticia', esCoordinacion: false, ...(abiertos === undefined ? {} : { cursos: { abiertos, conLinkVigente: 0, seSumaron: 0, comparten: 0 } }) },
  { id: 'coo-1', nombre: 'Coordinación Ficticia', esCoordinacion: true },
]
function abrir(docentes: DocenteDelInstitutoVista[], conTotales = false) {
  render(<DocentesDelInstituto institucionId={3} invitaciones={[]} docentes={docentes} conTotales={conTotales} />)
  fireEvent.click(screen.getByRole('button', { name: g.docentes.quitarA('Docente Ficticia') }))
  return screen.getByRole('alertdialog').textContent
}

describe('O1', () => {
  it('a la coordinación no se la puede quitar, y ya no está la frase del link', () => {
    const { container } = render(<DocentesDelInstituto institucionId={3} invitaciones={[]} docentes={una(0)} puedeInvitarCoordinacion />)
    expect(screen.queryByRole('button', { name: g.docentes.quitarA('Coordinación Ficticia') })).toBeNull()
    expect(container.textContent).not.toContain('desde acá no se lo puede quitar')
  })

  it.each([
    [2, 'Se cierran 2 cursos del instituto para siempre'],
    [1, 'Se cierra 1 curso del instituto para siempre'],
    [0, 'No tiene cursos abiertos en el instituto'],
    [undefined, 'Sus cursos del instituto se cierran para siempre'],
  ])('con %s cursos abiertos lo dice antes de quitar', (n, frase) => {
    expect(abrir(una(n))).toContain(frase)
  })

  it('con la llave de totales suma el aviso de C679', () => {
    expect(abrir(una(2), true)).toContain(g.confirmar.detalle(2, true))
  })

  it('al confirmar pega en la ruta de admin y recarga', async () => {
    const pedido = vi.fn().mockResolvedValue({ ok: true, status: 204 })
    vi.stubGlobal('fetch', pedido)
    abrir(una(2))
    fireEvent.click(screen.getByRole('button', { name: g.confirmar.confirmar }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(pedido).toHaveBeenCalledWith('/api/admin/instituciones/portal/3/docentes/doc-1', { method: 'DELETE' })
  })
})
