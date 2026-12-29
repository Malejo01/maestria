// @vitest-environment jsdom
/** L57 · C686: el nombre de la docente enlaza a su ficha del admin, y la lista de institutos dice «Editar». */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ADMIN_INSTITUCIONES } from '@/lib/textos'
import { DocentesDelInstituto } from './docentes-del-instituto'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

afterEach(cleanup)

describe('C686', () => {
  it('el nombre enlaza a /admin/docentes/{id}', () => {
    render(<DocentesDelInstituto institucionId={3} invitaciones={[]} docentes={[{ id: 'doc 1', nombre: 'Docente Ficticia', esCoordinacion: false }]} />)
    expect(screen.getByRole('link', { name: 'Docente Ficticia' }).getAttribute('href')).toBe('/admin/docentes/doc%201')
  })

  it('el botón de la lista dice «Editar»', () => {
    expect(ADMIN_INSTITUCIONES.lista.abrir).toBe('Editar')
  })
})
