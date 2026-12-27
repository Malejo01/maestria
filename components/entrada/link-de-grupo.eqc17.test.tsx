// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LinkDeGrupo } from './link-de-grupo'
import type { ResultadoVistaDelGrupo } from '@/lib/vista-del-grupo-server'
import { OTRA_PERSONA, GRUPO } from '@/lib/textos'

const { replace, update, sesion } = vi.hoisted(() => ({
  replace: vi.fn(),
  update: vi.fn(async (): Promise<unknown> => null),
  sesion: { valor: { data: null as unknown, status: 'unauthenticated' } },
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ ...sesion.valor, update }), signIn: vi.fn() }))

const LARGO = 'Maximiliano Bartolomé Fernández de la Concepción'
const vista = (extra: object, modalidad: string | null = null) =>
  ({
    ok: true,
    vista: { classroom: { id: 1, name: '4.º A', subject_name: 'Matemática', nivel: null, grado: null, teacher_name: 'Profe', modalidad }, viewer: null, pendientes: [], yaEsta: false, ...extra },
  }) as unknown as ResultadoVistaDelGrupo
const cuenta = (isOnboarded: boolean) => ({ data: { user: { name: 'Ana Paz', isOnboarded } }, status: 'authenticated' })

beforeEach(() => {
  vi.clearAllMocks()
  sesion.valor = { data: null, status: 'unauthenticated' }
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('LinkDeGrupo · EQC1.7', () => {
  it('quien ya está en el grupo lo lee y va a sus tareas, sin volver a entrar', () => {
    render(<LinkDeGrupo codigo="ABC234" inicial={vista({ yaEsta: true, viewer: { displayName: 'Ana', isGuest: true } })} />)
    expect(screen.getByText(GRUPO.yaEstas.aviso('Ana'))).toBeTruthy()
    expect(screen.getByRole('link', { name: GRUPO.yaEstas.boton }).getAttribute('href')).toBe('/aulas')
    // El único botón es «¿No sos Ana?» (EQC6.1).
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([OTRA_PERSONA.enlace('Ana')])
    expect(screen.queryByText(GRUPO.teInvito('Profe'))).toBeNull()
  })

  it('en un curso dice «curso»', () => {
    render(<LinkDeGrupo codigo="ABC234" inicial={vista({ yaEsta: true, viewer: { displayName: 'Ana', isGuest: true } }, 'curso')} />)
    expect(screen.getByText('Ya estás en el curso, como Ana.')).toBeTruthy()
  })

  it('con un solo nombre pregunta «¿Sos vos?»; con dos, «¿Sos alguno de estos?»', () => {
    render(<LinkDeGrupo codigo="ABC234" inicial={vista({ pendientes: [{ id: 1, nombre: 'Juan' }] })} />)
    expect(screen.getByRole('heading', { name: GRUPO.sosVos })).toBeTruthy()
    cleanup()
    render(<LinkDeGrupo codigo="ABC234" inicial={vista({ pendientes: [{ id: 1, nombre: 'Juan' }, { id: 2, nombre: 'Eva' }] })} />)
    expect(screen.getByRole('heading', { name: GRUPO.sosAlguno })).toBeTruthy()
  })

  it('un nombre largo parte en renglones', () => {
    render(<LinkDeGrupo codigo="ABC234" inicial={vista({ pendientes: [{ id: 1, nombre: LARGO }] })} />)
    expect(screen.getByRole('button', { name: GRUPO.soyYo(LARGO) }).className).toContain('whitespace-normal')
    cleanup()
    render(<LinkDeGrupo codigo="ABC234" inicial={vista({ viewer: { displayName: LARGO, isGuest: true } })} />)
    expect(screen.getByRole('button', { name: GRUPO.entrarComo(LARGO) }).className).toContain('whitespace-normal')
  })

  it('una cuenta sin rol refresca la sesión antes de ir a sus tareas; con rol, no hace falta', async () => {
    sesion.valor = cuenta(false)
    update.mockImplementationOnce(async () => {
      expect(replace).not.toHaveBeenCalled()
      return null
    })
    render(<LinkDeGrupo codigo="ABC234" inicial={vista({})} />)
    await userEvent.click(screen.getByRole('button', { name: GRUPO.entrarComo('Ana') }))
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/aulas'))
    // Con argumento: `update()` a secas hace un GET y el JWT sigue diciendo «sin rol» (hooks/use-refrescar-sesion.ts).
    expect(update).toHaveBeenCalledTimes(1)
    expect(update).toHaveBeenCalledWith({})
    cleanup()
    sesion.valor = cuenta(true)
    render(<LinkDeGrupo codigo="ABC234" inicial={vista({})} />)
    await userEvent.click(screen.getByRole('button', { name: GRUPO.entrarComo('Ana') }))
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(2))
    expect(update).toHaveBeenCalledTimes(1)
  })

  it('quien ya estaba en el grupo sin rol pasa por el servidor para que se lo guarde', async () => {
    sesion.valor = cuenta(false)
    render(<LinkDeGrupo codigo="ABC234" inicial={vista({ yaEsta: true, viewer: { displayName: 'Ana', isGuest: false } })} />)
    await userEvent.click(screen.getByRole('button', { name: GRUPO.yaEstas.boton }))
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/aulas'))
    expect(fetch).toHaveBeenCalledWith('/api/classrooms/join', expect.objectContaining({ method: 'POST' }))
  })

  it('al entrar olvida el rol «alumno» recordado; si eligió docente, lo dice y no lo borra', async () => {
    sesion.valor = cuenta(false)
    const entrar = async (rol: 'alumno' | 'docente') => {
      localStorage.setItem('maestria-rol-elegido', rol)
      render(<LinkDeGrupo codigo="ABC234" inicial={vista({})} />)
      await userEvent.click(screen.getByRole('button', { name: GRUPO.entrarComo('Ana') }))
      await waitFor(() => expect(replace).toHaveBeenCalled())
      const cuerpo = JSON.parse(String(vi.mocked(fetch).mock.calls.at(-1)![1]!.body))
      cleanup()
      replace.mockClear()
      return cuerpo
    }
    expect((await entrar('alumno')).eligioDocente).toBeUndefined()
    expect(localStorage.getItem('maestria-rol-elegido')).toBeNull()
    expect((await entrar('docente')).eligioDocente).toBe(true)
    expect(localStorage.getItem('maestria-rol-elegido')).toBe('docente')
    localStorage.clear()
  })

  it('si la sesión no se puede refrescar, entra igual', async () => {
    sesion.valor = cuenta(false)
    update.mockRejectedValueOnce(new Error('sin red'))
    render(<LinkDeGrupo codigo="ABC234" inicial={vista({})} />)
    await userEvent.click(screen.getByRole('button', { name: GRUPO.entrarComo('Ana') }))
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/aulas'))
  })
})

describe('EQC7.2 · un nombre larguísimo sin espacios', () => {
  it('en «Ya estás en el grupo» parte en renglones', () => {
    const nombre = 'M'.repeat(60)
    render(<LinkDeGrupo codigo="ABC234" inicial={vista({ yaEsta: true, viewer: { displayName: nombre, isGuest: true } })} />)
    expect(screen.getByText(GRUPO.yaEstas.aviso(nombre)).className).toContain('[overflow-wrap:anywhere]')
  })
})
