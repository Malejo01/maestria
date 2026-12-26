// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { PlanillaDeTarea } from './planilla-de-tarea'
import { ONBOARDING_DOCENTE, PAGINA_DEL_GRUPO } from '@/lib/textos'
import { olvidarLecturas } from '@/lib/pedir-json'

/** EQB24.1 · Un solo destinatario sin entregas: se lo nombra y se ofrece el link. Datos ficticios. */
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/teacher/grupos/4',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('./en-vivo', () => ({ EnVivo: () => null }))
vi.mock('./preguntas-de-la-tarea', () => ({ PreguntasDeLaTarea: () => null }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  olvidarLecturas()
})

const alumno = (memberId: number, nombre: string, intentos = 0) => ({ memberId, userId: `u${memberId}`, nombre, verificado: false, intentos, mejor: null, promedio: null, ultimo: null })

function dibujar(datos: { alumnos?: unknown[]; invitados?: unknown[] }, extra: { cerrada?: boolean } = {}) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ alumnos: [], invitados: [], ...datos }))))
  render(<PlanillaDeTarea grupoId={4} tareaId={9} titulo="Tarea" codigo="ABC123" particular {...extra} />)
}

const frase = PAGINA_DEL_GRUPO.tareas.planilla.unoNoLaHizo('Julia')
const botonDelLink = () => screen.queryByRole('link', { name: new RegExp(ONBOARDING_DOCENTE.link.whatsApp) }) ?? screen.queryByRole('button', { name: new RegExp(ONBOARDING_DOCENTE.link.whatsApp) })

describe('PlanillaDeTarea — un solo destinatario sin entregas (EQB24.1)', () => {
  it.each([
    ['invitada que no entró', { invitados: [{ id: 1, nombre: 'Julia Prueba' }] }],
    ['alumna adentro', { alumnos: [alumno(1, 'Julia Prueba')] }],
  ])('%s: dice su nombre y ofrece «Mandarle el link», sin tabla', async (_, datos) => {
    dibujar(datos)
    expect(await screen.findByText(frase)).toBeTruthy()
    expect(botonDelLink()).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('si ya empezó, queda la tabla con por dónde va', async () => {
    dibujar({ alumnos: [{ ...alumno(1, 'Julia Prueba'), estado: 'empezo', respondidas: 3, total: 5 }] })
    expect(await screen.findByRole('table')).toBeTruthy()
    expect(screen.queryByText(frase)).toBeNull()
  })

  it('con varios queda lo de hoy', async () => {
    dibujar({ alumnos: [alumno(1, 'Julia Prueba'), alumno(2, 'Bruno Prueba')] })
    expect(await screen.findByRole('table')).toBeTruthy()
    expect(screen.queryByText(frase)).toBeNull()
  })

  it('con la tarea cerrada no se manda el link', async () => {
    dibujar({ alumnos: [alumno(1, 'Julia Prueba')] }, { cerrada: true })
    expect(await screen.findByRole('table')).toBeTruthy()
    expect(botonDelLink()).toBeNull()
  })
})
