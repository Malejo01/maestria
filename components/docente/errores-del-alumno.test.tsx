// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ErroresDelAlumno, enunciadoCorto } from './errores-del-alumno'
import { A_REFORZAR } from '@/lib/textos'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const errores = [{ id: 7, grupoId: 3, tema: 'Fracciones', diagnostico: 'Suma numeradores y denominadores', detectadoEl: '2026-12-01T10:00:00Z' }]
const ahora = new Date('2026-12-05T10:00:00Z')

describe('AQ4 · «Ya lo superó» en la ficha', () => {
  it('cada error tiene su botón «Ya lo superó», que dice de qué tema es', () => {
    render(<ErroresDelAlumno errores={errores} userId="alu-1" ahora={ahora} />)
    const boton = screen.getByRole('button', { name: /Ya lo superó: Fracciones/ })
    expect(boton.textContent).toBe(A_REFORZAR.marcarSuperado)
  })

  it('marca por la ruta del grupo y deja el error visible como «superado», con «Todavía se repite»', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    render(<ErroresDelAlumno errores={errores} userId="alu-1" ahora={ahora} />)
    await userEvent.click(screen.getByRole('button', { name: /Ya lo superó: Fracciones/ }))
    await waitFor(() => expect(screen.getByRole('button', { name: /Todavía se repite: Fracciones/ })).toBeTruthy())
    expect(fetchMock.mock.calls[0][0]).toBe('/api/teacher/classrooms/3/students/alu-1')
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toEqual({ misconceptionId: 7, superado: true })
    expect(screen.getByText(new RegExp(A_REFORZAR.superado))).toBeTruthy()
  })

  it('si el servidor falla, lo dice y no cambia el estado', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'x' }), { status: 500 })))
    render(<ErroresDelAlumno errores={errores} userId="alu-1" ahora={ahora} />)
    await userEvent.click(screen.getByRole('button', { name: /Ya lo superó: Fracciones/ }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Todavía se repite/ })).toBeNull()
  })

  it('sin grupo donde marcar, muestra la lista sin botones', () => {
    render(<ErroresDelAlumno errores={errores.map((e) => ({ ...e, grupoId: null }))} userId="alu-1" ahora={ahora} />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('Suma numeradores y denominadores')).toBeTruthy()
  })
})

describe('BD15 · grupo de filas duplicadas', () => {
  const duplicados = [
    { id: 7, grupoId: 3, tema: 'Fracciones', diagnostico: 'Suma numeradores', detectadoEl: '2026-12-01T10:00:00Z' },
    { id: 8, grupoId: 3, tema: 'Fracciones', diagnostico: 'Suma numeradores', detectadoEl: '2026-12-02T10:00:00Z' },
  ]
  it('si un PATCH falla y el otro entra, marca el estado igual', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'x' }), { status: 500 }))
    vi.stubGlobal('fetch', fetchMock)
    render(<ErroresDelAlumno errores={duplicados} userId="alu-1" ahora={ahora} />)
    await userEvent.click(screen.getByRole('button', { name: /Ya lo superó: Fracciones/ }))
    await waitFor(() => expect(screen.getByRole('button', { name: /Todavía se repite: Fracciones/ })).toBeTruthy())
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).toBeNull()
  })
  it('si fallan todos, muestra el error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'x' }), { status: 500 })))
    render(<ErroresDelAlumno errores={duplicados} userId="alu-1" ahora={ahora} />)
    await userEvent.click(screen.getByRole('button', { name: /Ya lo superó: Fracciones/ }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Todavía se repite/ })).toBeNull()
  })
})

describe('AR0 · el enunciado del error', () => {
  it('el genérico «Error en la práctica» se dice con el tema', () => {
    expect(enunciadoCorto({ tema: 'Fracciones', diagnostico: 'Error en la práctica' })).toBe('Se equivocó en Fracciones.')
  })
  it('un enunciado largo se corta sin partir una palabra', () => {
    const corto = enunciadoCorto({ tema: 'X', diagnostico: 'Suma los numeradores y los denominadores '.repeat(8) })
    expect(corto.length).toBeLessThanOrEqual(141)
    expect(corto.endsWith('…')).toBe(true)
  })
})

describe('BD1 · lo que lee la docente', () => {
  it('no queda markdown crudo ni emoji, y no se le habla en segunda persona', () => {
    const delAlumno = [{ id: 9, grupoId: 3, tema: 'Verbos', diagnostico: '**Confunde** el tiempo verbal cuando la oración tiene "mañana" 💡', detectadoEl: '2026-12-01T10:00:00Z' }]
    const { container } = render(<ErroresDelAlumno errores={delAlumno} userId="alu-1" ahora={ahora} />)
    const texto = container.textContent ?? ''
    expect(texto).not.toContain('**')
    expect(texto).not.toMatch(/\p{Extended_Pictographic}/u)
    expect(texto).toContain('Confunde el tiempo verbal')
    expect(texto).not.toMatch(/(?<![\p{L}])(preguntate|vos|tu|tus)(?![\p{L}])/iu)
  })
})

describe('BD15 · filas idénticas', () => {
  it('dos errores iguales son una fila con «2 veces» y un solo botón que marca los dos', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const iguales = [
      { id: 1, grupoId: 3, tema: 'Textos', diagnostico: 'Se equivocó en Textos.', detectadoEl: '2026-11-20T10:00:00Z' },
      { id: 2, grupoId: 3, tema: 'Textos', diagnostico: 'Se equivocó en Textos.', detectadoEl: '2026-11-21T10:00:00Z' },
    ]
    const { container } = render(<ErroresDelAlumno errores={iguales} userId="alu-1" ahora={ahora} />)
    expect(container.querySelectorAll('[data-error-del-alumno]')).toHaveLength(1)
    expect(container.textContent).toContain('2 veces')
    await userEvent.click(screen.getByRole('button', { name: /Ya lo superó: Textos/ }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
  })
})

describe('EQC8.4 · el mismo tema en dos materias de la misma docente', () => {
  const dos = [
    { id: 1, grupoId: 3, materia: 'Matemática', tema: 'Vectores', diagnostico: 'Suma módulos', detectadoEl: '2026-12-01T10:00:00Z' },
    { id: 2, grupoId: 4, materia: 'Física', tema: 'Vectores', diagnostico: 'Suma módulos', detectadoEl: '2026-12-02T10:00:00Z' },
  ]

  it('son dos filas con su materia, y marcar una no toca la otra', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    render(<ErroresDelAlumno errores={dos} userId="alu-1" ahora={ahora} />)
    await userEvent.click(screen.getByRole('button', { name: /Ya lo superó: Vectores, Física/ }))
    await waitFor(() => expect(screen.getByRole('button', { name: /Todavía se repite: Vectores, Física/ })).toBeTruthy())
    expect(screen.getByRole('button', { name: /Ya lo superó: Vectores, Matemática/ })).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/teacher/classrooms/4/students/alu-1')
    expect(JSON.parse(String(init.body))).toEqual({ misconceptionId: 2, superado: true })
  })

  it('la de una materia sin grupo no ofrece el botón', () => {
    render(<ErroresDelAlumno errores={[dos[0], { ...dos[1], grupoId: null }]} userId="alu-1" ahora={ahora} />)
    expect(screen.getAllByRole('button')).toHaveLength(1)
    expect(document.querySelectorAll('[data-error-del-alumno]')).toHaveLength(2)
  })
})
