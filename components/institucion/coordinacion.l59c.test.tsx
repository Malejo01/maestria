// @vitest-environment jsdom
/** L59 · K5, K6 y K8 en la pantalla: la invitación y los totales. Datos ficticios. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CURSOS_INSTITUTO, INSTITUCION as T } from '@/lib/textos'
import { AceptarInvitacion } from './aceptar-invitacion'
import { TotalesDeLink } from './totales-de-link'
import { CursosDocente } from './cursos-docente'

const pedirJson = vi.hoisted(() => vi.fn())
vi.mock('@/lib/pedir-json', async (original) => ({ ...(await original<object>()), pedirJson }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))
vi.mock('@/hooks/use-refrescar-sesion', () => ({ useRefrescarSesion: () => async () => {} }))
afterEach(cleanup)

const texto = (nodo: React.ReactElement) => render(nodo).container.textContent ?? ''

describe('K5 · la invitación', () => {
  it('la de coordinación dice qué ve', () => {
    expect(texto(<AceptarInvitacion token="t" nombre="Instituto" coordinacion />)).toContain(T.unirse.coordinacion.detalle)
  })

  it('la de docente suma los cursos con link solo con la llave de totales', () => {
    expect(texto(<AceptarInvitacion token="t" nombre="Instituto" conTotales />)).toContain(`${T.unirse.detalle} ${T.unirse.detalleTotales}`)
    cleanup()
    const sin = texto(<AceptarInvitacion token="t" nombre="Instituto" />)
    expect(sin).toContain(T.unirse.detalle)
    expect(sin).not.toContain(T.unirse.detalleTotales)
  })
})

describe('K6 y K8 · los totales', () => {
  it('sin cursos suficientes, la frase de Mauro y ningún número', () => {
    const t = texto(<TotalesDeLink totales={{ abiertos: 2, alumnos: null, practicas: null, promedio: null }} />)
    expect(t).toContain('Todavía no hay suficientes cursos para mostrar totales.')
    expect(t).not.toContain(T.coordinacion.totalesDeLink.alumnos)
  })

  it('dice cuántos cerrados incluyen, solo si hay', () => {
    expect(texto(<TotalesDeLink totales={{ abiertos: 2, cerrados: 1, alumnos: 15, practicas: 30, promedio: 7 }} />)).toContain('Incluye 1 curso cerrado.')
    cleanup()
    expect(texto(<TotalesDeLink totales={{ abiertos: 3, alumnos: 15, practicas: 30, promedio: 7 }} />)).not.toContain('cerrado')
  })
})

describe('K12 · el diálogo de cerrar un curso que no entra en el plan', () => {
  const C = CURSOS_INSTITUTO.docente.cerrar
  async function abrir(corto: Record<string, unknown>, extra: Record<string, unknown> = {}) {
    pedirJson.mockResolvedValue({ data: { pasan: 6, total: 9, fuera: 4, materia: 'M', corto, ...extra } })
    render(<CursosDocente cursosIniciales={[{ id: 1, nombre: 'Curso', programaId: 5, programa: 'M', creadoEl: new Date().toISOString(), linkVenceEl: null, linkVigente: false, alumnos: 0, sumados: 0 } as never]} programas={[]} />)
    fireEvent.click(screen.getByRole('button', { name: C.boton }))
    const dialogo = screen.getByRole('alertdialog')
    // ux74: en el gratis con un curso dice «… queda afuera»; en los demás, «… fuera del cupo».
    await waitFor(() => expect(dialogo.textContent).toMatch(/fuera del cupo\.|afuera\./))
    return dialogo.textContent
  }

  it('en el gratis, además, que no va a poder mandar tareas', async () => {
    expect(await abrir({ tipo: 'gratis', particulares: 2, porCurso: 35 })).toContain(C.sinTareas)
  })

  it('con otros cursos del instituto abiertos, la frase precisa en lugar de la simple', async () => {
    const texto = await abrir({ tipo: 'gratis', particulares: 2, porCurso: 35 }, { conOtrosCursos: true })
    expect(texto).toContain('Hasta que amplíes el plan no vas a poder mandar tareas nuevas fuera de los cursos del instituto.')
    expect(texto).not.toContain(C.sinTareas)
  })

  it.each([
    [4, 'Esos 4 alumnos no van a recibir tareas nuevas hasta que amplíes el plan. Lo que ya tienen lo siguen viendo.'],
    [1, 'Ese alumno no va a recibir tareas nuevas hasta que amplíes el plan. Lo que ya tiene lo sigue viendo.'],
  ])('en un plan pago (O3), que los %i de afuera no reciben tareas nuevas', async (n, frase) => {
    expect(await abrir({ tipo: 'cupo', cupo: 5 }, { fuera: n })).toContain(frase)
  })

  it('Aula con un curso pasado de 35: dice el tope por curso y lo de las tareas', async () => {
    const texto = await abrir({ tipo: 'porCurso', porCurso: 35 })
    expect(texto).toContain('Tu plan alcanza para 35 alumnos por curso.')
    expect(texto).toContain('no van a recibir tareas nuevas')
  })

  it('en un plan pago no dice que la docente no pueda mandar', async () => {
    expect(await abrir({ tipo: 'cupo', cupo: 5 })).not.toContain(C.sinTareas)
  })
})
