// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

/** L42 (C549) · /admin/docentes y la ficha. Datos ficticios. */
const m = vi.hoisted(() => ({ listar: vi.fn(), ficha: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: vi.fn(async () => ({ id: 'admin' })) }))
vi.mock('@/lib/admin/docentes-server', () => ({ listarDocentes: m.listar, fichaDeDocente: m.ficha }))

import DocentesAdminPage from './page'
import DocenteAdminPage from './[id]/page'
import { PLANES_ADMIN } from '@/lib/textos'

const docente = (id: string, nombre: string, plan: string) => ({ id, nombre, email: `${id}@ejemplo.test`, altaEl: null, plan, materias: 0, grupos: 0, alumnos: 0, ultimaActividad: null, fundadora: false, origen: null })
const lista = [docente('a', 'María Gómez', 'vencido'), docente('b', 'Juan Pérez', 'prueba'), docente('c', 'Ana Ruiz', 'prueba'), docente('d', 'Luis Paz', 'activo')]

afterEach(cleanup)

describe('C549 · la lista', () => {
  it('arriba dice cuántos hay que atender', async () => {
    m.listar.mockResolvedValue(lista)
    render(await DocentesAdminPage())
    expect(screen.getByText('1 vencido · 2 en prueba')).toBeTruthy()
  })

  it('el buscador de Planes filtra en el navegador, sin tocar la URL', async () => {
    m.listar.mockResolvedValue(lista)
    render(await DocentesAdminPage())
    fireEvent.change(screen.getByRole('searchbox', { name: PLANES_ADMIN.buscar }), { target: { value: 'gomez' } })
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByRole('link').getAttribute('href')).toBe('/admin/docentes/a')
    expect(window.location.search).toBe('')
  })
})

describe('C549 · la ficha', () => {
  it('el mail se puede tocar y hay un enlace a Planes', async () => {
    m.ficha.mockResolvedValue({ docente: lista[0], materias: [], grupos: [] })
    render(await DocenteAdminPage({ params: Promise.resolve({ id: 'a' }) }))
    const mail = screen.getByRole('link', { name: 'a@ejemplo.test' })
    expect(mail.getAttribute('href')).toBe('mailto:a@ejemplo.test')
    expect(mail.className).toContain('min-h-11')
    const planes = screen.getByRole('link', { name: 'Ver en Planes' })
    expect(planes.getAttribute('href')).toBe('/admin/planes')
    expect(planes.className).toContain('min-h-11')
  })
})
