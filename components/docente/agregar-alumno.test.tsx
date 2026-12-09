// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AgregarAlumno } from './agregar-alumno'

afterEach(async () => {
  cleanup()
  vi.unstubAllGlobals()
  await new Promise<void>((resolver) => setTimeout(resolver, 0))
})

const MATERIAS = [{ id: 7, nombre: 'Análisis I', nivel: 'Superior', grado: '1° año' }]

const pinta = (props: Partial<Parameters<typeof AgregarAlumno>[0]> = {}) =>
  render(<AgregarAlumno abierto onCambiar={vi.fn()} materias={MATERIAS} alAgregar={vi.fn()} hayLa051 {...props} />)

describe('Agregar alumno (LS2)', () => {
  it('lo opcional está plegado: ni «Qué prepara» ni «Para cuándo» a la vista, ni nivel y año', () => {
    pinta()
    expect(screen.getByLabelText('Nombre y apellido')).toBeTruthy()
    expect(screen.queryByLabelText('Qué prepara')).toBeNull()
    expect(screen.queryByLabelText('Para cuándo')).toBeNull()
    expect(screen.queryByText('Nivel')).toBeNull()
    expect(screen.queryByLabelText('Año')).toBeNull()
    const boton = screen.getByRole('button', { name: /Más datos \(opcional\)/ })
    expect(boton.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(boton)
    expect(screen.getByLabelText('Qué prepara')).toBeTruthy()
    expect(screen.getByLabelText('Para cuándo')).toBeTruthy()
  })

  it('con una sola materia, alcanza con el nombre para enviar', async () => {
    const fetchFalso = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ grupo: { codigo: 'ABC123' } }) })
    vi.stubGlobal('fetch', fetchFalso)
    const alAgregar = vi.fn()
    pinta({ alAgregar })
    fireEvent.change(screen.getByLabelText('Nombre y apellido'), { target: { value: 'Sofía Ramírez' } })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar alumno' }))
    await waitFor(() => expect(fetchFalso).toHaveBeenCalledTimes(1))
    const cuerpo = JSON.parse(fetchFalso.mock.calls[0][1].body)
    expect(cuerpo.nombre).toBe('Sofía Ramírez')
    expect(cuerpo.materia).toEqual({ tipo: 'existente', id: 7 })
    expect(cuerpo.preparacion).toBeUndefined()
    await waitFor(() => expect(alAgregar).toHaveBeenCalled())
  })

  it('sin materias (con la 051): pide el nombre de la materia, su nivel y año', () => {
    pinta({ materias: [] })
    expect(screen.getByLabelText('Nombre de la materia')).toBeTruthy()
    expect(screen.getByLabelText('Año')).toBeTruthy()
  })
})
