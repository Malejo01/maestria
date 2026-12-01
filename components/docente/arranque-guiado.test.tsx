// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { ArranqueGuiado } from './arranque-guiado'
import { ARRANQUE } from '@/lib/textos'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/components/share-quiz-dialog', () => ({ ShareQuizDialog: () => null }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const arranque = { paso: 0, hechos: { programa: false, aprobado: false, mandado: false }, practicaron: 0, mostrar: 'lista', ultimaTarea: null }

function red(ejemplos: { materiaId: number; materia: string; grupoId: number | null }[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/teacher/arranque') return new Response(JSON.stringify({ arranque, cargamelo: null }))
      if (url === '/api/teacher/ejemplo') return new Response(JSON.stringify({ disponible: true, ejemplos }))
      return new Response('{}', { status: 404 })
    }),
  )
}

const dibujar = () => render(<ArranqueGuiado tareas={[]} onSubirPrograma={() => {}} onArmar={() => {}} refrescarCon={0} />)

describe('ArranqueGuiado — paso 1 y la materia de ejemplo (AG)', () => {
  it('sin ejemplo: «Subir mi programa» y la oferta de probar con una materia de ejemplo', async () => {
    red([])
    dibujar()
    expect(await screen.findByText(ARRANQUE.pasos.programa.detalle)).toBeTruthy()
    expect(screen.getByRole('button', { name: ARRANQUE.pasos.programa.boton })).toBeTruthy()
    expect(await screen.findByRole('button', { name: 'Probar con una materia de ejemplo' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: ARRANQUE.pasos.programa.verEjemplo })).toBeNull()
  })

  it('con el ejemplo creado: primero mirarlo, y subir el programa propio queda como segunda opción', async () => {
    red([{ materiaId: 3, materia: 'Matemática (ejemplo)', grupoId: 9 }])
    dibujar()
    expect(await screen.findByText(ARRANQUE.pasos.programa.detalleConEjemplo)).toBeTruthy()
    expect((await screen.findByRole('link', { name: ARRANQUE.pasos.programa.verEjemplo })).getAttribute('href')).toBe('/teacher/grupos/9')
    expect(screen.getByRole('button', { name: ARRANQUE.pasos.programa.boton })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Probar con una materia de ejemplo' })).toBeNull()
  })
})
