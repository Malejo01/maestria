// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { PlanillaDeTarea } from './planilla-de-tarea'
import { olvidarLecturas } from '@/lib/pedir-json'
import { MIGAS } from '@/lib/textos'

/** ux73-3 · Qué se le pasa a «Las que más erraron» cuando entregó una sola persona. Datos ficticios. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }), usePathname: () => '/teacher/grupos/4', useSearchParams: () => new URLSearchParams() }))
vi.mock('./en-vivo', () => ({ EnVivo: () => null }))
vi.mock('./preguntas-de-la-tarea', () => ({
  PreguntasDeLaTarea: ({ unicaEntrega }: { unicaEntrega?: { userId: string; nombre: string } }) => <p data-testid="unica">{unicaEntrega ? `${unicaEntrega.userId}|${unicaEntrega.nombre}` : 'ninguna'}</p>,
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  olvidarLecturas()
})

const alumno = (id: number, intentos: number, mejor: number | null) => ({ memberId: id, userId: `u${id}`, nombre: `Alumna ${id}`, verificado: false, intentos, mejor, promedio: mejor, ultimo: null })

async function unica(alumnos: unknown[]) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ alumnos, invitados: [] }))))
  render(<PlanillaDeTarea grupoId={4} tareaId={9} titulo="Tarea" codigo="ABC123" particular />)
  return (await screen.findByTestId('unica')).textContent
}

describe('ux73-3 · una sola entrega', () => {
  it('con una entrega con errores, se le pasa quién', async () => {
    expect(await unica([alumno(1, 1, 4), alumno(2, 0, null)])).toBe('u1|Alumna 1')
  })
  it('con dos entregas, o con un 10, no', async () => {
    expect(await unica([alumno(1, 1, 4), alumno(2, 1, 6)])).toBe('ninguna')
    cleanup()
    olvidarLecturas()
    expect(await unica([alumno(1, 1, 10)])).toBe('ninguna')
  })
  it('la miga del grupo particular lleva a «Alumnos»', () => {
    expect(MIGAS.link).toBe('Alumnos')
  })
})
