// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ERRORES, FICHA_ALUMNO as T } from '@/lib/textos'
import type { FichaInicial } from '@/lib/ficha-inicial-server'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/teacher/alumnos/alu-1',
}))

const fichas = vi.fn()
beforeEach(() => {
  fichas.mockReset()
  vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).startsWith('/api/teacher/fichas') ? fichas() : new Response('{}', { status: 200 }))))
})
afterEach(cleanup)

import { FichaAlumno } from './ficha-alumno'

// Sin `pedagogica` de entrada: la ficha pide la segunda lectura al abrirse.
const inicial = {
  ficha: {
    userId: 'alu-1', nombre: 'Alumna de Prueba', contexto: '', sinCuenta: false,
    materias: [{ id: 31, nombre: 'Física' }],
    ultimaVez: '2026-12-07T10:00:00.000Z', temas: [], intentos: [], errores: [], grupoParaMarcar: 3, tareaPendiente: null,
    poblaciones: { tareas: { cantidad: 0, entregadas: 0, nota: null }, practica: { ejercicios: 0, aciertos: 0, mejora: null }, diagnosticos: { intentos: 0 } },
    temaQueMejoro: null,
  },
  hayLa051: true,
  grupos: [{ classroomId: 3, materia: 'Física', preparacion: null }],
  ahora: '2026-12-08T10:00:00.000Z',
} as unknown as FichaInicial

const OK = () => new Response(JSON.stringify({ disponible: true, nombre: 'Alumna de Prueba', ficha: {}, origen: 'ficha', materias: [], grupo: null }), { status: 200 })

describe('FichaAlumno · LS392 · la segunda lectura que falla ya no se calla', () => {
  it('con un 500: avisa con role="alert", ofrece reintentar y NO abre el editor de la preparación (su «Guardar» pisaría lo que había)', async () => {
    fichas.mockImplementation(() => new Response('{}', { status: 500 }))
    render(<FichaAlumno userId="alu-1" inicial={inicial} />)
    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toContain(ERRORES.leerPreparacion)
    expect(screen.queryByText(T.cargarPreparacion)).toBeNull()
  })

  it('con un corte de red: el mismo aviso', async () => {
    fichas.mockImplementation(() => {
      throw new TypeError('Failed to fetch')
    })
    render(<FichaAlumno userId="alu-1" inicial={inicial} />)
    expect((await screen.findByRole('alert')).textContent).toContain(ERRORES.leerPreparacion)
  })

  it('«Probar de nuevo» vuelve a pedirla: al llegar, el aviso se va y aparece el editor', async () => {
    fichas.mockImplementationOnce(() => new Response('{}', { status: 500 })).mockImplementation(OK)
    render(<FichaAlumno userId="alu-1" inicial={inicial} />)
    fireEvent.click(await screen.findByRole('button', { name: ERRORES.reintentar }))
    await waitFor(() => expect(screen.queryByText(ERRORES.leerPreparacion)).toBeNull())
    expect(await screen.findByText(T.cargarPreparacion)).toBeTruthy()
  })

  it('un 404 (alumno sin ficha) no es un error: el editor se abre', async () => {
    fichas.mockImplementation(() => new Response('{}', { status: 404 }))
    render(<FichaAlumno userId="alu-1" inicial={inicial} />)
    expect(await screen.findByText(T.cargarPreparacion)).toBeTruthy()
    expect(screen.queryByText(ERRORES.leerPreparacion)).toBeNull()
  })
})
