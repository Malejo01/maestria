// @vitest-environment jsdom
/** L50 · C604, C606, C607, C608 y C609: el portal del instituto. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Portada } from './portada'
import { SumarseAlCurso } from './sumarse-al-curso'
import type { PortalDeInstituto } from '@/lib/portal-institucion'
import { PEDIDO_LISTO, PORTAL } from '@/lib/textos'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh: vi.fn(), replace: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ signIn: vi.fn(), getProviders: async () => ({ google: {} }), useSession: () => ({ data: null, status: 'unauthenticated' }) }))

const materia = { slug: 'algebra', nombre: 'Álgebra', unidades: 2, temas: 7 }
const portal: PortalDeInstituto = { id: 1, slug: 'demo', nombre: 'Instituto Demo', descripcion: '', materias: 1, carreras: [{ nombre: 'Profesorado', anios: [{ anio: 1, materias: [materia] }] }] }
const vacio: PortalDeInstituto = { ...portal, materias: 0, carreras: [] }

const invitada = { nombre: 'Ana Pérez', esInvitado: true }
const docente = { nombre: 'Marta', esInvitado: false, rol: 'DOCENTE' }
const empezadas = [{ id: 5, nombre: 'Álgebra' }]

const pedidos: string[] = []
beforeEach(() => {
  pedidos.length = 0
  push.mockClear()
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    pedidos.push(url)
    return new Response(JSON.stringify({ ok: true, id: 9 }), { status: 200 })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const noSoy = () => userEvent.click(screen.getByRole('button', { name: PORTAL.portada.noSoy }))

describe('C604 · «Empezar de nuevo» pide confirmación si hay materias empezadas', () => {
  it('abre el diálogo sin borrar nada, con el foco en «Seguir como»', async () => {
    render(<Portada portal={portal} quien={invitada} empezadas={empezadas} />)
    await noSoy()
    const d = screen.getByRole('alertdialog', { name: '¿Empezar de nuevo y dejar lo que practicó Ana?' })
    expect(d.textContent).toContain('Lo que practicó Ana está guardado solo en este navegador y no vas a poder volver a verlo.')
    expect(document.activeElement).toBe(within(d).getByRole('button', { name: 'Seguir como Ana' }))
    expect(pedidos).toEqual([])
    await userEvent.click(within(d).getByRole('button', { name: 'Seguir como Ana' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(pedidos).toEqual([])
    expect(screen.getByText('Hola, Ana')).toBeTruthy()
  })

  it('«Empezar de nuevo» del diálogo sí borra', async () => {
    render(<Portada portal={portal} quien={invitada} empezadas={empezadas} />)
    await noSoy()
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Empezar de nuevo' }))
    await waitFor(() => expect(screen.queryByText('Hola, Ana')).toBeNull())
    expect(pedidos).toEqual(['/api/i/demo/salir'])
  })

  it('también pregunta si solo practicó en otro instituto', async () => {
    render(<Portada portal={portal} quien={invitada} practicoEnOtro />)
    await noSoy()
    expect(screen.getByRole('alertdialog', { name: '¿Empezar de nuevo y dejar lo que practicó Ana?' })).toBeTruthy()
    expect(pedidos).toEqual([])
  })

  it('sin materias empezadas sale directo', async () => {
    render(<Portada portal={portal} quien={invitada} />)
    await noSoy()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(pedidos).toEqual(['/api/i/demo/salir'])
  })
})

describe('C606 · una docente en el portal', () => {
  it('ve el aviso y cómo volver, y las materias no son botones: no se crea ninguna', () => {
    render(<Portada portal={portal} quien={docente} pedidas={['algebra']} paso={{ carrera: null, anio: '1' }} />)
    expect(screen.getByText('Así lo ven tus alumnos.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Volver a mi panel' }).getAttribute('href')).toBe('/teacher')
    expect(screen.getByText('Álgebra').closest('button')).toBeNull()
    expect(screen.queryByRole('button', { name: PEDIDO_LISTO.practicarMateria('Álgebra') })).toBeNull()
  })

  it('una alumna y una invitada no ven el aviso y siguen con su botón', () => {
    for (const quien of [{ nombre: 'Leo', esInvitado: false, rol: 'ALUMNO' }, invitada, null]) {
      render(<Portada portal={portal} quien={quien} />)
      expect(screen.queryByText('Así lo ven tus alumnos.')).toBeNull()
      expect(screen.getByRole('button', { name: /Álgebra/ })).toBeTruthy()
      cleanup()
    }
  })
})

describe('C607 · portal sin materias', () => {
  it('un solo texto y el botón para pedirla', () => {
    render(<Portada portal={vacio} quien={null} />)
    expect(screen.getByText('Este instituto todavía no cargó materias. Mandanos el programa de la tuya y la subimos.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Pedí tu materia' }).getAttribute('href')).toBe('/i/demo/pedir')
    expect(screen.queryByText(PORTAL.portada.sinCuenta)).toBeNull()
  })
})

describe('C609 · la portada dice qué se hace', () => {
  it('con materias', () => {
    render(<Portada portal={portal} quien={null} />)
    expect(screen.getByText('Elegí tu materia y respondé preguntas de su programa, con la explicación de cada una. No hace falta cuenta.')).toBeTruthy()
  })
})

describe('C608 · el link de un curso sin cuenta', () => {
  const curso = (estado: 'sin_cuenta' | 'con_cuenta', conPortal: boolean) =>
    render(<SumarseAlCurso slug="demo" token="t" curso="1.º A" docente="" instituto="Instituto Demo" estado={estado} conPortal={conPortal} />)

  it('con el portal activo ofrece ver las materias sin sumarse', () => {
    curso('sin_cuenta', true)
    expect(screen.getByRole('link', { name: 'Ver las materias sin sumarte' }).getAttribute('href')).toBe('/i/demo')
  })

  it('sin portal, o con cuenta, no', () => {
    curso('sin_cuenta', false)
    expect(screen.queryByRole('link', { name: 'Ver las materias sin sumarte' })).toBeNull()
    cleanup()
    curso('con_cuenta', true)
    expect(screen.queryByRole('link', { name: 'Ver las materias sin sumarte' })).toBeNull()
  })
})
