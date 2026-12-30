// @vitest-environment jsdom
/** L63 (ux78) · Admin de institutos: los archivados aparte y sin casilla, y las invitaciones sin explicación cuando no hay. */
import { cleanup, render, screen } from '@testing-library/react'
import type React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DocentesDelInstituto } from './docentes-del-instituto'
import { EditorDeInstitucion } from './editor-de-institucion'
import { INSTITUCION } from '@/lib/textos'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))
afterEach(cleanup)

const INST: React.ComponentProps<typeof EditorDeInstitucion>['institucion'] = { id: 4, nombre: 'Instituto Demo', slug: 'instituto-demo', descripcion: '', portalActivo: false, carreras: [], programaIds: [11] }
const programa = (id: number, nombre: string, estado: 'publicado' | 'archivado', enOtro: string | null = null) => ({ id, clave: String(id), nombre, carrera: '', anio: 1, nivel: 'Superior' as const, estado, enOtro })
const PROGRAMAS = [programa(11, 'Asignado archivado', 'archivado'), programa(12, 'Libre', 'publicado'), programa(13, 'Viejo', 'archivado'), programa(14, 'Viejo de otro', 'archivado', 'Otro instituto')]

describe('1 · «Para sumar» sin los archivados mezclados', () => {
  const montar = (programas = PROGRAMAS) => render(<EditorDeInstitucion institucion={INST} programas={programas} base="https://staging.ejemplo.test" />)
  it('van en «Archivados (N)», cerrado y sin casilla', () => {
    montar()
    const archivados = screen.getByText('Archivados (2)').closest('details')!
    expect(archivados.open).toBe(false)
    expect(archivados.textContent).toContain('Viejo')
    expect(archivados.textContent).toContain('Viejo de otro')
    expect(archivados.querySelector('input')).toBeNull()
    expect(screen.queryByRole('checkbox', { name: /Viejo/ })).toBeNull()
    expect(screen.getByRole('checkbox', { name: /Libre/ })).toBeTruthy()
  })
  it('el que ya está asignado sigue con su casilla, para poder sacarlo', () => {
    montar()
    expect(screen.getByRole('checkbox', { name: /Asignado archivado/ })).toBeTruthy()
  })
  it('sin archivados no hay sección', () => {
    montar([programa(12, 'Libre', 'publicado')])
    expect(screen.queryByText(/^Archivados/)).toBeNull()
  })
})

describe('3 · invitaciones sin usar', () => {
  const g = INSTITUCION.gestion.pendientes
  const montar = (invitaciones: React.ComponentProps<typeof DocentesDelInstituto>['invitaciones']) => render(<DocentesDelInstituto institucionId={4} docentes={[]} invitaciones={invitaciones} />)
  it('sin invitaciones no explica un link que nadie vio', () => {
    const { container } = montar([])
    expect(container.textContent).toContain(g.vacio)
    expect(container.textContent).not.toContain(g.detalle)
  })
  it('con invitaciones sí', () => {
    const { container } = montar([{ id: 1, creada: '1 de enero', vence: '8 de enero', vencida: false }])
    expect(container.textContent).toContain(g.detalle)
  })
})
