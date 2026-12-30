// @vitest-environment jsdom
/** L58 · C688 y C692: la bienvenida de quien llega con un programa, y «Me preparo solo» en el primer paso. Datos ficticios. */
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ replace: vi.fn(), pedidos: [] as string[], cuerpos: [] as unknown[] }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: m.replace, refresh: vi.fn(), push: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ getSession: async () => null }))
vi.mock('@/hooks/use-refrescar-sesion', () => ({ useRefrescarSesion: () => async () => {} }))

import { Bienvenida } from './bienvenida'

const CON_PROGRAMA = 'Ya tenés el temario: poné la fecha y hacé el diagnóstico.'
const SIN_PROGRAMA = 'Subí el programa de tu materia y practicá hasta el día del examen.'

beforeEach(() => {
  m.pedidos.length = 0
  m.cuerpos.length = 0
  localStorage.setItem('maestria-rol-elegido', 'alumno')
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    m.pedidos.push(String(url))
    if (init?.method === 'PATCH') m.cuerpos.push(JSON.parse(String(init.body)))
    return { ok: true, status: 200, json: async () => ({ id: 'u-1' }) }
  }))
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  sessionStorage.clear()
  window.history.replaceState(null, '', '/')
  m.replace.mockReset()
  vi.unstubAllGlobals()
})

// ux67: con «alumno» ya elegido no se muestra la pantalla (se va directo); sin rol elegido, sí.
const preparar = () => {
  localStorage.removeItem('maestria-rol-elegido')
  localStorage.setItem('maestria:viene-de-preparar', String(Date.now() + 100000))
}

describe('C688 · la bienvenida de quien viene de /preparar', () => {
  it('con un programa del link, el temario ya está', async () => {
    preparar()
    localStorage.setItem('maestria:programa-del-link', JSON.stringify({ slug: 'abcdefg', vence: Date.now() + 100000 }))
    render(<Bienvenida />)
    expect(await screen.findByText(CON_PROGRAMA)).toBeTruthy()
    expect(screen.queryByText(SIN_PROGRAMA)).toBeNull()
  })

  it('sin programa, como antes', async () => {
    preparar()
    render(<Bienvenida />)
    expect(await screen.findByText(SIN_PROGRAMA)).toBeTruthy()
  })
})

describe('C692 · el primer paso del alumno', () => {
  it('ofrece «Tengo un código» y «Me preparo solo» al mismo nivel', async () => {
    render(<Bienvenida />)
    const codigo = await screen.findByRole('button', { name: 'Tengo un código' })
    const solo = screen.getByRole('button', { name: 'Me preparo solo' })
    expect(solo.className).toBe(codigo.className.replace(/ ?mt-2/, '') + ' mt-2')
    await userEvent.click(codigo)
    expect(await screen.findByRole('heading', { name: '¿Tu profe te pasó un código?' })).toBeTruthy()
  })

  it('«Me preparo solo» pasa lo del invitado, guarda el rol y va a /autodidacta', async () => {
    render(<Bienvenida />)
    await userEvent.click(await screen.findByRole('button', { name: 'Me preparo solo' }))
    await waitFor(() => expect(m.replace).toHaveBeenCalledWith('/autodidacta'))
    expect(m.cuerpos).toContainEqual({ role: 'ALUMNO' })
    expect(m.pedidos.indexOf('/api/student/guest/claim')).toBeGreaterThanOrEqual(0)
    expect(m.pedidos.indexOf('/api/student/guest/claim')).toBeLessThan(m.pedidos.indexOf('/api/user/profile'))
  })

  it('con el código de un link guardado sigue como antes: «Seguir»', async () => {
    sessionStorage.setItem('maestria:codigo-del-link', 'INST-27')
    render(<Bienvenida />)
    expect(await screen.findByRole('button', { name: 'Seguir' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Me preparo solo' })).toBeNull()
  })
})

/** Los dos cuidados de B sobre C692. */
function servidor({ grupos = 0, claim }: { grupos?: number; claim?: Promise<Response> } = {}) {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    m.pedidos.push(String(url))
    if (init?.method === 'PATCH') m.cuerpos.push(JSON.parse(String(init.body)))
    if (url === '/api/student/guest/claim') return claim ?? Response.json({ claimed: false, reason: 'sin_invitado' })
    if (url === '/api/student/classrooms') return Response.json({ classrooms: Array.from({ length: grupos }, (_, id) => ({ id })) })
    return Response.json({ id: 'u-1' })
  }))
}

describe('C692 · el invitado que hizo tareas y elige «Me preparo solo» en el primer paso', () => {
  it('el traspaso arranca en el paso 1 y el rol no se guarda hasta que sus notas pasaron a la cuenta', async () => {
    let responder!: (r: Response) => void
    servidor({ grupos: 1, claim: new Promise<Response>((ok) => { responder = ok }) })
    render(<Bienvenida />)
    const solo = await screen.findByRole('button', { name: 'Me preparo solo' })
    await waitFor(() => expect(m.pedidos).toContain('/api/student/guest/claim'))
    await userEvent.click(solo)
    expect(m.cuerpos).toEqual([])
    responder(Response.json({ claimed: true, movedAttempts: 2, movedMemberships: 1 }))
    await waitFor(() => expect(m.replace).toHaveBeenCalledWith('/autodidacta'))
    expect(m.cuerpos).toContainEqual({ role: 'ALUMNO' })
    expect(m.pedidos.filter((p) => p === '/api/student/guest/claim')).toHaveLength(1)
  })
})

describe('C692 · las salidas del primer paso', () => {
  it('quien tiene profe y no el código: el enlace suave, también en el paso 1', async () => {
    servidor()
    render(<Bienvenida />)
    await userEvent.click(await screen.findByRole('button', { name: 'Tengo profe, pero todavía no el código' }))
    expect(await screen.findByRole('heading', { name: 'Todo lo que te manden aparece en Mis tareas' })).toBeTruthy()
    expect(m.cuerpos).toEqual([])
  })

  it('quien ya está en un grupo sigue con «Seguir», sin que se le hable de códigos', async () => {
    servidor({ grupos: 1 })
    render(<Bienvenida />)
    const seguir = await screen.findByRole('button', { name: 'Seguir' })
    expect(screen.queryByRole('button', { name: 'Tengo un código' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Tengo profe, pero todavía no el código' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Me preparo solo' })).toBeTruthy()
    // La respuesta de los grupos no le roba el foco al que recién abrió la pantalla.
    await waitFor(() => expect(document.activeElement).toBe(document.body))
    await userEvent.click(seguir)
    expect(await screen.findByRole('heading', { name: 'Ya estás en el grupo de tu profe' })).toBeTruthy()
  })
})
