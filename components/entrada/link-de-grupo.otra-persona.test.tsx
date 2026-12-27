// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { LinkDeGrupo } from './link-de-grupo'
import type { ResultadoVistaDelGrupo } from '@/lib/vista-del-grupo-server'
import { claveDeBorrador } from '@/lib/borrador-cuestionario'
import { claveDePendiente } from '@/lib/guardado-pendiente'
import { leerRechazos } from '@/lib/entregas-rechazadas'
import { GRUPO, OTRA_PERSONA } from '@/lib/textos'
import { useAppStore } from '@/lib/store'
import { colaDeGuardadoPara } from '@/hooks/use-pendientes-de-guardado'

/** EQC6.1 · Un celular, dos alumnos: quien no es Ana puede entrar con su nombre sin ver ni pisar lo de Ana. */
const m = vi.hoisted(() => ({ sesion: 'unauthenticated', viewer: 'guest_ana' }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: m.sesion }), signIn: vi.fn() }))

const vista = (extra: Record<string, unknown>) =>
  ({
    ok: true,
    vista: { classroom: { id: 1, name: '4.º A', subject_name: 'Matemática', nivel: null, grado: null, teacher_name: 'Profe' }, viewer: { id: m.viewer, displayName: 'Ana', isGuest: true }, pendientes: [], ...extra },
  }) as unknown as ResultadoVistaDelGrupo

const reemplazar = vi.fn()
/** Lo que responde el servidor a cada pedido, en orden de llegada. */
let pedidos: string[] = []
let responde: (url: string) => Promise<Response>
const ok = () => Promise.resolve(new Response('{"ok":true}', { status: 200 }))
beforeEach(() => {
  m.sesion = 'unauthenticated'
  // Un id por test: la cola de guardado vive a nivel de módulo, una por persona.
  m.viewer = `guest_${Math.random().toString(36).slice(2)}`
  pedidos = []
  responde = ok
  reemplazar.mockClear()
  localStorage.clear()
  sessionStorage.clear()
  vi.stubGlobal('location', { replace: reemplazar })
  vi.stubGlobal('fetch', vi.fn((url: string) => (pedidos.push(url), responde(url))))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const enlace = () => screen.queryByRole('button', { name: OTRA_PERSONA.enlace('Ana') })
const abrir = (extra: Record<string, unknown> = {}) => {
  render(<LinkDeGrupo codigo="ABC234" inicial={vista(extra)} />)
  fireEvent.click(enlace()!)
}
const seguir = () => fireEvent.click(screen.getByRole('button', { name: OTRA_PERSONA.seguir }))
const pendiente = (viewer: string) =>
  localStorage.setItem(claveDePendiente(viewer, 'c1'), JSON.stringify({ clientAttemptId: 'c1', cuerpo: { clientAttemptId: 'c1', duenio: viewer }, creadoEl: new Date().toISOString() }))

describe('EQC6.1 · quién ve el enlace', () => {
  it.each([{ yaEsta: true }, { yaEsta: false }])('un invitado reconocido (%o)', (extra) => {
    render(<LinkDeGrupo codigo="ABC234" inicial={vista(extra)} />)
    expect(enlace()).toBeTruthy()
  })
  it('una cuenta de Google, no', () => {
    m.sesion = 'authenticated'
    render(<LinkDeGrupo codigo="ABC234" inicial={vista({ viewer: { displayName: 'Ana', isGuest: false } })} />)
    expect(screen.queryByRole('button', { name: /No sos/ })).toBeNull()
  })
  it('quien no tiene identidad, tampoco', () => {
    render(<LinkDeGrupo codigo="ABC234" inicial={vista({ viewer: null })} />)
    expect(screen.queryByRole('button', { name: /No sos/ })).toBeNull()
  })
})

describe('EQC6.1 · cambiar de persona', () => {
  it('avisa antes de hacerlo y con «Volver» no pasa nada', () => {
    abrir()
    expect(screen.getByRole('alertdialog').textContent).toContain(OTRA_PERSONA.detalle('Ana'))
    fireEvent.click(screen.getByRole('button', { name: OTRA_PERSONA.volver('Ana') }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(pedidos).toEqual([])
  })

  it('«Seguir»: borra la sesión una sola vez (doble toque), olvida lo del aparato y recarga; lo de Ana queda guardado con su id', async () => {
    localStorage.setItem('maestria-rol-elegido', 'alumno')
    localStorage.setItem(useAppStore.persist.getOptions().name!, '{"state":{}}')
    localStorage.setItem(claveDeBorrador(m.viewer, 'tarea-1'), 'de Ana')
    sessionStorage.setItem('maestria:viewer-id', m.viewer)
    sessionStorage.setItem('maestria:avisos-de-reporte:x', '[]')
    abrir()
    const boton = screen.getByRole('button', { name: OTRA_PERSONA.seguir })
    fireEvent.click(boton)
    fireEvent.click(boton)
    await waitFor(() => expect(reemplazar).toHaveBeenCalledWith('/aula/ABC234'))
    expect(pedidos).toEqual(['/api/student/guest/salir'])
    // Solo queda la marca para enfocar el nombre.
    expect(Object.keys(sessionStorage)).toEqual(['maestria:enfocar-nombre'])
    expect(localStorage.getItem('maestria-rol-elegido')).toBeNull()
    expect(JSON.parse(localStorage.getItem(useAppStore.persist.getOptions().name!)!).state.userProgress).toMatchObject({ streak: 0, weakPoints: [], usedQuestionIds: [] })
    expect(localStorage.getItem(claveDeBorrador(m.viewer, 'tarea-1'))).toBe('de Ana')
  })

  it('con un resultado sin enviar, primero lo manda y después cambia', async () => {
    pendiente(m.viewer)
    abrir()
    seguir()
    await waitFor(() => expect(reemplazar).toHaveBeenCalled())
    expect(pedidos).toEqual(['/api/quiz/save-result', '/api/student/guest/salir'])
  })

  it('si no se puede enviar, lo dice y no cambia', async () => {
    pendiente(m.viewer)
    responde = () => Promise.reject(new TypeError('sin red'))
    abrir()
    seguir()
    expect((await screen.findByRole('alert')).textContent).toBe(OTRA_PERSONA.sinEnviar('Ana'))
    expect(pedidos).toEqual(['/api/quiz/save-result'])
    expect(reemplazar).not.toHaveBeenCalled()
    expect(localStorage.getItem(claveDePendiente(m.viewer, 'c1'))).not.toBeNull()
  })

  it('lo pendiente de otra persona no traba ni se manda', async () => {
    pendiente('guest_otra')
    abrir()
    seguir()
    await waitFor(() => expect(reemplazar).toHaveBeenCalled())
    expect(pedidos).toEqual(['/api/student/guest/salir'])
  })

  it.each([
    ['sin conexión', () => Promise.reject(new TypeError('sin red'))],
    ['con un error del servidor', () => Promise.resolve(new Response('', { status: 500 }))],
  ])('%s: lo dice, no borra nada y se puede volver a probar', async (_n, falla) => {
    sessionStorage.setItem('maestria:viewer-id', m.viewer)
    responde = falla as () => Promise<Response>
    abrir()
    seguir()
    expect((await screen.findByRole('alert')).textContent).toBe(OTRA_PERSONA.noSePudo)
    expect(reemplazar).not.toHaveBeenCalled()
    expect(sessionStorage.length).toBe(1)
    responde = ok
    seguir()
    await waitFor(() => expect(reemplazar).toHaveBeenCalled())
  })

  it('manda a salir el id que muestra la pantalla', async () => {
    abrir()
    seguir()
    await waitFor(() => expect(reemplazar).toHaveBeenCalled())
    expect(JSON.parse(vi.mocked(fetch).mock.calls[0][1]!.body as string)).toEqual({ id: m.viewer })
  })

  it('pantalla vieja (ahora hay otra persona): recarga y no borra nada de lo del aparato', async () => {
    localStorage.setItem('maestria-rol-elegido', 'alumno')
    sessionStorage.setItem('maestria:viewer-id', 'guest_beto')
    responde = () => Promise.resolve(new Response('{"ok":false}', { status: 409 }))
    abrir()
    seguir()
    await waitFor(() => expect(reemplazar).toHaveBeenCalledWith('/aula/ABC234'))
    expect(localStorage.getItem('maestria-rol-elegido')).toBe('alumno')
    expect(sessionStorage.length).toBe(1)
  })

  it('pantalla vieja con un pendiente que el servidor dice que es de otra cuenta: recarga, sin pedir salir', async () => {
    pendiente(m.viewer)
    responde = () => Promise.resolve(Response.json({ error: 'x', codigo: 'resultado_de_otra_cuenta' }, { status: 409 }))
    abrir()
    seguir()
    await waitFor(() => expect(reemplazar).toHaveBeenCalled())
    expect(pedidos).toEqual(['/api/quiz/save-result'])
    expect(localStorage.getItem(claveDePendiente(m.viewer, 'c1'))).not.toBeNull()
  })

  it('un resultado que el servidor rechaza del todo se dice antes de cambiar; con otro «Seguir» cambia', async () => {
    pendiente(m.viewer)
    responde = (url) => (url === '/api/quiz/save-result' ? Promise.resolve(Response.json({ error: 'La tarea ya venció.' }, { status: 403 })) : ok())
    abrir()
    seguir()
    expect((await screen.findByRole('alert')).textContent).toBe(OTRA_PERSONA.rechazado('Ana', 'La tarea ya venció.'))
    expect(reemplazar).not.toHaveBeenCalled()
    expect(pedidos).toEqual(['/api/quiz/save-result'])
    seguir()
    await waitFor(() => expect(reemplazar).toHaveBeenCalled())
  })
})

describe('EQC6.1 · lo que promete el aviso', () => {
  it('sin ningún grupo no hay quien le dé un link: se dice que no va a poder volver a entrar', () => {
    abrir({ viewer: { id: m.viewer, displayName: 'Ana', isGuest: true, sinGrupo: true } })
    const texto = screen.getByRole('alertdialog').textContent
    expect(texto).toContain(OTRA_PERSONA.detalleSinGrupo('Ana'))
    expect(texto).not.toContain('link personal')
  })
})

describe('EQC6.2 · el rechazado se avisa antes de cambiar', () => {
  const dos = () => {
    for (const id of ['c1', 'c2']) localStorage.setItem(claveDePendiente(m.viewer, id), JSON.stringify({ clientAttemptId: id, cuerpo: { clientAttemptId: id, duenio: m.viewer }, creadoEl: new Date().toISOString() }))
  }
  const rechaza = () => Promise.resolve(Response.json({ error: 'La tarea ya venció.' }, { status: 403 }))

  it('aunque otro siga sin poder enviarse', async () => {
    dos()
    let n = 0
    responde = () => (n++ === 0 ? rechaza() : Promise.reject(new TypeError('sin red')))
    abrir()
    seguir()
    expect((await screen.findByRole('alert')).textContent).toBe(OTRA_PERSONA.rechazado('Ana', 'La tarea ya venció.'))
    seguir()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(OTRA_PERSONA.sinEnviar('Ana')))
    expect(reemplazar).not.toHaveBeenCalled()
  })

  it('aunque lo haya rechazado un reintento de fondo entre un toque y el otro', async () => {
    pendiente(m.viewer)
    responde = () => Promise.reject(new TypeError('sin red'))
    abrir()
    seguir()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(OTRA_PERSONA.sinEnviar('Ana')))
    responde = (url) => (url === '/api/quiz/save-result' ? rechaza() : ok())
    colaDeGuardadoPara(m.viewer).reintentarTodos()
    await waitFor(() => expect(localStorage.getItem(claveDePendiente(m.viewer, 'c1'))).toBeNull())
    seguir()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(OTRA_PERSONA.rechazado('Ana', 'La tarea ya venció.')))
    expect(reemplazar).not.toHaveBeenCalled()
    seguir()
    await waitFor(() => expect(reemplazar).toHaveBeenCalled())
  })
})

describe('EQC7.3 · los botones dicen qué hacen, y el foco queda listo para el nombre', () => {
  it('«Entrar con otro nombre» y «Soy Ana»', () => {
    abrir()
    expect(screen.getByRole('button', { name: 'Entrar con otro nombre' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Soy Ana' })).toBeTruthy()
    expect(OTRA_PERSONA.rechazado('Ana', 'x')).toContain('«Entrar con otro nombre»')
  })

  it('después de cambiar, al recargar el foco va a «¿Cómo te llamás?», una sola vez', async () => {
    abrir()
    seguir()
    await waitFor(() => expect(reemplazar).toHaveBeenCalled())
    cleanup()
    render(<LinkDeGrupo codigo="ABC234" inicial={vista({ viewer: null })} />)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(GRUPO.nombre.etiqueta)))
    cleanup()
    render(<LinkDeGrupo codigo="ABC234" inicial={vista({ viewer: null })} />)
    expect(document.activeElement).not.toBe(screen.getByLabelText(GRUPO.nombre.etiqueta))
  })
})

describe('EQC6.6 · «No soy X» no tira lo que X no había subido', () => {
  it('conserva los temas con dueño y limpia el resto', async () => {
    const tema = (topic: string, duenio?: string) => ({ topic, topicName: topic, subject: 'Matemática', count: 1, ...(duenio ? { duenio } : {}) })
    useAppStore.setState({
      userProgress: { streak: 5, lastAttemptDate: '2026-12-01', weakPoints: [tema('deAna', 'guest_ana'), tema('viejo')], subjectProgress: {}, subjectAverages: { mat: 9 }, subjectAttemptCounts: { mat: 2 }, usedQuestionIds: ['q1'] },
    })
    abrir()
    seguir()
    await waitFor(() => expect(reemplazar).toHaveBeenCalled())
    const guardado = JSON.parse(localStorage.getItem(useAppStore.persist.getOptions().name!)!).state.userProgress
    expect(guardado).toEqual({ streak: 0, lastAttemptDate: null, weakPoints: [tema('deAna', 'guest_ana')], subjectProgress: {}, subjectAverages: {}, subjectAttemptCounts: {}, usedQuestionIds: [] })
  })

  it('lee lo que hay guardado, aunque otra pestaña lo haya cambiado', async () => {
    const nombre = useAppStore.persist.getOptions().name!
    useAppStore.setState((s) => ({ userProgress: { ...s.userProgress, weakPoints: [] } }))
    localStorage.setItem(nombre, JSON.stringify({ state: { userProgress: { streak: 1, weakPoints: [{ topic: 'otra', topicName: 'otra', subject: 'x', count: 1, duenio: 'guest_ana' }], usedQuestionIds: [] } }, version: 0 }))
    abrir()
    seguir()
    await waitFor(() => expect(reemplazar).toHaveBeenCalled())
    expect(JSON.parse(localStorage.getItem(nombre)!).state.userProgress.weakPoints.map((w: { topic: string }) => w.topic)).toEqual(['otra'])
  })
})

describe('EQC11.1 · el rechazo que ya se dijo acá no se repite en Mis tareas', () => {
  const deUnaTarea = () =>
    localStorage.setItem(claveDePendiente(m.viewer, 'c1'), JSON.stringify({ clientAttemptId: 'c1', cuerpo: { clientAttemptId: 'c1', duenio: m.viewer, assignmentId: 7 }, creadoEl: new Date().toISOString() }))
  async function hastaElRechazo() {
    deUnaTarea()
    responde = (url) => (url === '/api/quiz/save-result' ? Promise.resolve(Response.json({ error: 'Vencida' }, { status: 403 })) : ok())
    abrir()
    seguir()
    await screen.findByRole('alert')
    expect(leerRechazos(localStorage, m.viewer)).toHaveLength(1)
  }

  it('«Volver, soy Ana»: ya lo leyó', async () => {
    await hastaElRechazo()
    fireEvent.click(screen.getByRole('button', { name: OTRA_PERSONA.volver('Ana') }))
    expect(leerRechazos(localStorage, m.viewer)).toEqual([])
  })

  it('entrando con otro nombre, queda para cuando vuelva quien la hizo', async () => {
    await hastaElRechazo()
    seguir()
    await waitFor(() => expect(reemplazar).toHaveBeenCalled())
    expect(leerRechazos(localStorage, m.viewer)).toHaveLength(1)
  })
})

describe('EQC11.1 · solo se olvida lo que el diálogo mostró', () => {
  async function conDosRechazos() {
    for (const id of ['c1', 'c2'])
      localStorage.setItem(claveDePendiente(m.viewer, id), JSON.stringify({ clientAttemptId: id, cuerpo: { clientAttemptId: id, duenio: m.viewer, assignmentId: 7 }, creadoEl: new Date().toISOString() }))
    responde = (url) => (url === '/api/quiz/save-result' ? Promise.resolve(Response.json({ error: 'Vencida' }, { status: 403 })) : ok())
    abrir()
    seguir()
    await screen.findByRole('alert')
    expect(leerRechazos(localStorage, m.viewer)).toHaveLength(2)
  }
  const volver = () => fireEvent.click(screen.getByRole('button', { name: OTRA_PERSONA.volver('Ana') }))

  it('con dos rechazados, queda el que no se dijo', async () => {
    await conDosRechazos()
    volver()
    expect(leerRechazos(localStorage, m.viewer)).toHaveLength(1)
  })

  it('si el almacén tira al mirarlo, el diálogo se cierra igual', async () => {
    await conDosRechazos()
    const roto = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('bloqueado')
    })
    const errores = vi.fn((e: ErrorEvent) => e.preventDefault())
    window.addEventListener('error', errores)
    volver()
    window.removeEventListener('error', errores)
    roto.mockRestore()
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })
})
