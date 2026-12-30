// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/** L54 (C663, C666) · Cerrar un curso avisa de los totales de la coordinación; el error del nombre se va al escribir. Datos ficticios. */
vi.mock('@/lib/pedir-json', () => ({ pedirJson: vi.fn(async () => ({ error: 'x' })) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

import { CursosDocente } from './cursos-docente'
import { CURSOS_INSTITUTO as T } from '@/lib/textos'

const curso = { id: 4, nombre: 'Curso eqa', programaId: 5, programa: 'Programa eqa', linkVigente: true, venceEl: '2027-03-19T12:00:00.000Z', creadoEl: '2026-12-20T12:00:00.000Z' }
const programas = [{ id: 5, nombre: 'Programa eqa', carrera: 'Carrera eqa' }]
afterEach(cleanup)

describe('C663 · el diálogo de cerrar', () => {
  const abrir = async (coordinacionVeTotales: boolean) => {
    render(<CursosDocente cursosIniciales={[curso]} programas={[]} coordinacionVeTotales={coordinacionVeTotales} />)
    await userEvent.click(screen.getByRole('button', { name: T.docente.cerrar.boton }))
    return screen.getByRole('alertdialog')
  }
  it('si la coordinación ve totales, dice que lo sigue contando (L59, K8)', async () => {
    expect((await abrir(true)).textContent).toContain(`${T.docente.cerrar.detalle} La coordinación lo sigue contando en sus totales, marcado como cerrado.`)
  })
  it('si no los ve, no lo menciona', async () => {
    expect((await abrir(false)).textContent).not.toContain('coordinación')
  })
})

describe('C666 · el error del nombre', () => {
  it('se limpia al escribir', async () => {
    render(<CursosDocente cursosIniciales={[]} programas={programas} />)
    await userEvent.click(screen.getByRole('button', { name: T.docente.crear.boton }))
    const campo = screen.getByLabelText(T.docente.crear.nombre)
    expect(screen.getByRole('alert').textContent).toBe(T.docente.crear.errorNombre)
    await userEvent.type(campo, 'C')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(campo.getAttribute('aria-invalid')).toBe('false')
  })
  it('solo con espacios, sigue', async () => {
    render(<CursosDocente cursosIniciales={[]} programas={programas} />)
    await userEvent.click(screen.getByRole('button', { name: T.docente.crear.boton }))
    await userEvent.type(screen.getByLabelText(T.docente.crear.nombre), '  ')
    expect(screen.getByRole('alert').textContent).toBe(T.docente.crear.errorNombre)
  })
})
