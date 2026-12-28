// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const sesion = vi.hoisted(() => ({ status: 'authenticated' }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: sesion.status }) }))
const viewer = vi.hoisted(() => ({ id: 'alumno-1' }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => viewer.id }))

import { QuizEngine } from './quiz-engine'
import { useAppStore } from '@/lib/store'
import { armarBorrador, guardarBorrador } from '@/lib/borrador-cuestionario'
import { ATAJOS, CUESTIONARIO_ACCESIBLE, CUESTIONARIO_EMPEZADO, VENTANA_DE_EXPLICACION as VE } from '@/lib/textos'
import type { Answer, Question, QuizConfig } from '@/lib/types'
import { dejarPasar } from '@/tests/lib/turnos'

/** EQC1.4 · La explicación que falla se puede volver a pedir, y al salir se dice lo que de verdad pasa. */
const pregunta = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/2 + 1/2?', explanation: 'La explicación propia de la pregunta.', options: ['cero', 'uno', 'dos', 'tres'], correctAnswer: 1 } as Question
const otra = { ...pregunta, id: 'q2', question: '¿Cuánto es 1/4 + 1/4?' } as Question
const practica: QuizConfig = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 2 } as QuizConfig
const tarea: QuizConfig = { ...practica, assignmentId: 12, classroomId: 4, correccionEnServidor: true }

const respuesta = { type: 'multiple_choice', questionId: 'q1', questionText: pregunta.question, isCorrect: true, topic: 't1', topicName: 'Fracciones', explanation: '', options: ['cero', 'uno', 'dos', 'tres'], selectedAnswer: 1, correctAnswer: 1 } as unknown as Answer

beforeEach(() => {
  sesion.status = 'authenticated'
  Element.prototype.scrollIntoView = vi.fn()
  window.localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')))
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

const abrir = (config: QuizConfig, preguntas: Question[] = [pregunta, otra]) => {
  act(() => useAppStore.getState().startQuiz(config, preguntas))
  render(<QuizEngine />)
}
async function responder(opcion: string) {
  act(() => screen.getAllByRole('radio').filter((b) => b.textContent?.includes(opcion))[0].click())
  await act(async () => screen.getByRole('button', { name: 'Verificar' }).click())
}
const corrige = () =>
  vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(String(url).includes('/corregir') ? JSON.stringify({ isCorrect: true, pregunta }) : '{}')))
async function detalleAlSalir() {
  fireEvent.click(screen.getByRole('button', { name: CUESTIONARIO_ACCESIBLE.salir }))
  const dialogo = await screen.findByRole('dialog')
  return document.getElementById(dialogo.getAttribute('aria-describedby')!)!.textContent
}

/** El almacén bloqueado para los borradores (lo demás, como el progreso del store, sigue andando). */
function sinPoderGuardar() {
  const guardar = Storage.prototype.setItem
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, clave: string, valor: string) {
    if (clave.startsWith('maestria:borrador:')) throw new Error('QuotaExceededError')
    guardar.call(this, clave, valor)
  })
}

describe('EQC1.4 · salir del cuestionario dice lo que pasa', () => {
  const S = ATAJOS.salir

  it('en una práctica con respuestas: queda guardado, sin hablar de tareas', async () => {
    abrir(practica)
    await responder('uno')
    expect(await detalleAlSalir()).toBe('Lo que respondiste queda guardado en este dispositivo y podés seguir después.')
  })

  it('en una tarea corregida en el servidor suma que vale la primera respuesta', async () => {
    corrige()
    abrir(tarea)
    await responder('uno')
    expect(await detalleAlSalir()).toBe('Lo que respondiste queda guardado en este dispositivo y podés seguir después. En las tareas vale tu primera respuesta.')
  })

  it('en un diagnóstico de tarea no se promete la primera respuesta', async () => {
    abrir({ ...tarea, devolucion: 'al_final' })
    act(() => screen.getByRole('button', { name: 'Empezar' }).click())
    act(() => screen.getAllByRole('radio')[1].click())
    await act(async () => screen.getByRole('button', { name: 'Siguiente' }).click())
    expect(await detalleAlSalir()).toBe(S.quedaGuardado)
  })

  it('en un simulacro (sin borrador) se pierde', async () => {
    abrir({ ...practica, autodidacta: { programId: 7, tipo: 'simulacro' } })
    await responder('uno')
    expect(await detalleAlSalir()).toBe('Se pierde lo que respondiste hasta ahora.')
  })

  it('si el dispositivo no deja guardar, no promete que quedó', async () => {
    sinPoderGuardar()
    abrir(practica)
    await responder('uno')
    expect(await detalleAlSalir()).toBe(S.detalle)
  })

  it('en una tarea sin almacenamiento, se pierde acá pero la primera respuesta vale igual', async () => {
    sinPoderGuardar()
    corrige()
    abrir(tarea)
    await responder('uno')
    expect(await detalleAlSalir()).toBe(`${S.detalle} ${S.valeLaPrimera}`)
  })

  it('sin respuestas no dice que algo quedó guardado', async () => {
    abrir(tarea)
    expect(await detalleAlSalir()).toBe('Todavía no respondiste ninguna pregunta.')
  })
})

describe('EQC1.4 · quien entró sin cuenta', () => {
  beforeEach(() => {
    sesion.status = 'unauthenticated'
    // EQD6.2: el invitado se reconoce por su id; una cuenta con la sesión vencida también figura sin sesión.
    viewer.id = 'guest_ana'
  })
  afterEach(() => {
    viewer.id = 'alumno-1'
  })

  it('en una práctica no puede volver a ella (/practicar le pide cuenta): se pierde', async () => {
    abrir({ ...practica, practicaDeTarea: 12 } as QuizConfig)
    await responder('uno')
    expect(await detalleAlSalir()).toBe(ATAJOS.salir.detalle)
  })

  it('en una tarea o en su materia sí tiene dónde seguir', async () => {
    abrir({ ...practica, autodidacta: { programId: 7, tipo: 'practica' } })
    await responder('uno')
    expect(await detalleAlSalir()).toBe(ATAJOS.salir.quedaGuardado)
  })
})

describe('EQC1.4 · salir mientras se corrige', () => {
  const colgado = () => vi.stubGlobal('fetch', vi.fn((url: string) => (String(url).includes('/corregir') ? new Promise<Response>(() => {}) : Promise.resolve(new Response('{}')))))

  it('en una tarea: se está corrigiendo y vale la primera', async () => {
    colgado()
    abrir(tarea)
    await responder('uno')
    expect(await detalleAlSalir()).toBe('Estamos corrigiendo tu respuesta. En las tareas vale tu primera respuesta.')
  })

  it('una respuesta corta en la práctica: solo que se está corrigiendo', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    abrir(practica, [{ id: 'c1', type: 'short_answer', topic: 't1', topicName: 'Fracciones', question: '¿Qué es un denominador?', explanation: 'x', acceptedAnswers: ['el número de abajo'] } as unknown as Question])
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'las partes en que se divide el entero' } })
    await act(async () => screen.getByRole('button', { name: 'Verificar' }).click())
    expect(await detalleAlSalir()).toBe(ATAJOS.salir.corrigiendo)
  })
})

describe('EQC1.4 · «Empezar de nuevo»', () => {
  async function confirmacion(config: QuizConfig) {
    const b = armarBorrador({ config, questions: [pregunta, otra], answers: [respuesta], currentIndex: 1, startedAt: '2026-12-26T10:00:00.000Z' }, { ahora: new Date() })!
    guardarBorrador(window.localStorage, 'alumno-1', b)
    abrir(config)
    fireEvent.click(await screen.findByRole('button', { name: CUESTIONARIO_EMPEZADO.empezarDeNuevo }))
    const dialogo = await screen.findByRole('dialog')
    return document.getElementById(dialogo.getAttribute('aria-describedby')!)!.textContent
  }

  it('en una tarea avisa que vale la primera respuesta', async () => {
    expect(await confirmacion(tarea)).toBe('Arrancás desde la primera pregunta, pero en las tareas vale tu primera respuesta.')
  })

  it('donde no vale la primera, queda el texto de siempre', async () => {
    expect(await confirmacion({ ...tarea, devolucion: 'al_final' })).toBe(CUESTIONARIO_EMPEZADO.confirmar.detalle)
  })
})

describe('EQC1.4 · la explicación que falla', () => {
  const pedidos = () => (vi.mocked(fetch).mock.calls as unknown as [string][]).filter(([u]) => String(u).includes('/api/explain-error'))

  function servidor(...respuestas: (() => Response | Promise<Response>)[]) {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).includes('/api/explain-error') ? respuestas.shift()!() : new Response('{}'))))
  }
  const explicacion = () => new Response(JSON.stringify({ explanation: 'La explicación pedida.' }), { headers: { 'content-type': 'application/json' } })
  async function pedir() {
    abrir(practica)
    await responder('dos')
    await act(async () => screen.getByRole('button', { name: /Explicar con IA/ }).click())
  }

  it('ofrece «Probar de nuevo», sin mostrar otra explicación, y el reintento vuelve a pedirla', async () => {
    let soltar: (r: Response) => void = () => {}
    servidor(() => new Response('{}', { status: 500 }), () => new Promise<Response>((r) => { soltar = r }))
    await pedir()
    const dialogo = await screen.findByRole('dialog')
    expect(dialogo.textContent).toContain(VE.noSeCargo)
    expect(dialogo.textContent).not.toContain(pregunta.explanation)

    fireEvent.click(screen.getByRole('button', { name: VE.probarDeNuevo }))
    expect(pedidos()).toHaveLength(2)
    expect(screen.getByRole('dialog').textContent).not.toContain(VE.noSeCargo)
    expect(screen.getByRole('dialog').textContent).not.toContain(pregunta.explanation)

    await act(async () => soltar(explicacion()))
    await waitFor(() => expect(screen.getByRole('dialog').textContent).toContain('La explicación pedida.'))
  })

  it('al cerrar y volver a tocar «Explicar con IA» se vuelve a pedir', async () => {
    servidor(() => new Response('{}', { status: 500 }), explicacion)
    await pedir()
    await screen.findByRole('dialog')
    fireEvent.click(screen.getByRole('button', { name: 'Entendido, seguir' }))
    await act(async () => screen.getByRole('button', { name: /Explicar con IA/ }).click())
    expect(pedidos()).toHaveLength(2)
    expect((await screen.findByRole('dialog')).textContent).toContain('La explicación pedida.')
  })

  it('el corte de cupo muestra su mensaje, sin botón de reintentar, y no queda guardado', async () => {
    const corte = () => new Response(JSON.stringify({ error: 'Volvé en 12 minutos.' }), { status: 429 })
    servidor(corte, explicacion)
    await pedir()
    expect((await screen.findByRole('dialog')).textContent).toContain('Volvé en 12 minutos.')
    expect(screen.queryByRole('button', { name: VE.probarDeNuevo })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Entendido, seguir' }))
    await act(async () => screen.getByRole('button', { name: /Explicar con IA/ }).click())
    expect(pedidos()).toHaveLength(2)
  })

  it('un streaming cortado a la mitad cuenta como fallo', async () => {
    servidor(() => {
      let enviado = false
      const cuerpo = new ReadableStream<Uint8Array>({
        pull(c) {
          if (enviado) return c.error(new Error('cortado'))
          enviado = true
          c.enqueue(new TextEncoder().encode('Empezaba a explicar'))
        },
      })
      return new Response(cuerpo, { headers: { 'content-type': 'text/plain' } })
    })
    await pedir()
    await waitFor(() => expect(screen.getByRole('dialog').textContent).toContain(VE.noSeCargo))
    expect(screen.getByRole('dialog').textContent).not.toContain('Empezaba a explicar')
    expect(screen.getByRole('button', { name: VE.probarDeNuevo })).toBeTruthy()
  })
})

describe('EQC1.4 · el foco al cerrar la explicación', () => {
  const respuestaDe = (cuerpo: object, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } })
  const bien = () => respuestaDe({ explanation: 'La explicación pedida.' })
  const mal = () => respuestaDe({}, 500)
  const corte = () => respuestaDe({ error: 'Volvé en 12 minutos.' }, 429)
  const botonExplicar = () => screen.getByRole('button', { name: /Explicar con IA|Analizando/ })

  async function abrirConTeclado(config: QuizConfig, ...respuestas: (() => Response)[]) {
    let soltar: () => void = () => {}
    const primera = new Promise<void>((r) => { soltar = r })
    let pedidosHechos = 0
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (!String(url).includes('/api/explain-error')) return new Response('{}')
      pedidosHechos += 1
      if (pedidosHechos === 1) await primera
      return respuestas.shift()!()
    }))
    abrir(config)
    await responder('dos')
    const boton = botonExplicar()
    boton.focus()
    act(() => boton.click())
    // Mientras carga sigue enfocable (no `disabled`, que tira el foco al <body>) y otro Enter no vuelve a pedir.
    expect((boton as HTMLButtonElement).disabled).toBe(false)
    expect(boton.getAttribute('aria-disabled')).toBe('true')
    act(() => boton.click())
    expect(pedidosHechos).toBe(1)
    await act(async () => soltar())
    await screen.findByRole('dialog')
    return boton
  }
  async function cerrarConEsc(boton: HTMLElement) {
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(boton))
  }

  it('con la explicación', async () => {
    await cerrarConEsc(await abrirConTeclado(practica, bien))
  })

  it('con el fallo', async () => {
    await cerrarConEsc(await abrirConTeclado(practica, mal))
  })

  it('después de «Probar de nuevo»', async () => {
    const boton = await abrirConTeclado(practica, mal, bien)
    await act(async () => screen.getByRole('button', { name: VE.probarDeNuevo }).click())
    await cerrarConEsc(boton)
  })

  it('con el corte de cupo', async () => {
    await cerrarConEsc(await abrirConTeclado(practica, corte))
  })

  it('en la vista previa del docente', async () => {
    await cerrarConEsc(await abrirConTeclado({ ...practica, previewOnly: true }, bien))
  })

  it('desde «Revancha», vuelve a ese botón', async () => {
    abrir(practica)
    await responder('dos')
    const boton = screen.getByRole('button', { name: 'Revancha' })
    boton.focus()
    await act(async () => boton.click())
    await screen.findByRole('dialog')
    await cerrarConEsc(boton)
  })
})

describe('EQC1.4 · la explicación cerrada no se vuelve a abrir sola', () => {
  it('cerrada con el texto a medias, si después se corta la conexión queda cerrada', async () => {
    let cortar: () => void = () => {}
    const cuerpo = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new TextEncoder().encode('Empezaba a explicar'))
        cortar = () => c.error(new Error('cortado'))
      },
    })
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).includes('/api/explain-error') ? new Response(cuerpo, { headers: { 'content-type': 'text/plain' } }) : new Response('{}'))))
    abrir(practica)
    await responder('dos')
    await act(async () => screen.getByRole('button', { name: /Explicar con IA/ }).click())
    await screen.findByRole('dialog')
    fireEvent.click(screen.getByRole('button', { name: 'Entendido, seguir' }))
    await act(async () => {
      cortar()
      await dejarPasar(10)
    })
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
