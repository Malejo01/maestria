// @vitest-environment jsdom
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { Subject } from '@/lib/types'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'

const { tienda, revision, vivo } = vi.hoisted(() => ({
  // L14-a: null = el tema de siempre ya elegido.
  vivo: { generar: vi.fn(async () => {}), agregar: vi.fn(), cancelar: vi.fn(), reemplazar: vi.fn(), quitar: vi.fn(), completarFaltantes: vi.fn(), estado: 'inactivo', total: 0, preguntas: [], avisos: [], error: null, bloqueo: null },
  tienda: { temas: null as null | { id: string; name: string }[], query: '', rol: 'DOCENTE' as 'DOCENTE' | 'ALUMNO', para: null as null | { userId: string; nombre: string; materiaId: number }, startQuiz: vi.fn(), setActiveView: vi.fn(), oyentes: new Set<(estado: { activeView: string }) => void>() },
  revision: vi.fn(),
}))

vi.mock('@/lib/store', () => ({
  // EQC1.6: la espera del cuestionario también lee el store por fuera del hook.
  useAppStore: Object.assign(() => ({
    selectedTopics: tienda.temas ?? [{ id: 't1', name: 'Tema 1' }],
    toggleTopic: vi.fn(),
    setActiveView: tienda.setActiveView,
    startQuiz: tienda.startQuiz,
    getUsedQuestionIds: () => [],
    addTeacherQuiz: vi.fn(),
    updateTeacherQuiz: vi.fn(),
    userProfile: { role: tienda.rol },
    currentQuiz: null,
    tareaParaAlumno: tienda.para,
  }), { getState: () => ({ setActiveView: tienda.setActiveView }),
    subscribe: (avisar: (estado: { activeView: string }) => void) => {
      tienda.oyentes.add(avisar)
      return () => void tienda.oyentes.delete(avisar)
    },
  }),
}))
// L63: el id para recordar lo elegido no cuenta como pedido de la generación.
vi.mock('@/lib/viewer-cliente', () => ({ viewerIdConocido: () => 'ana', obtenerViewerId: () => Promise.resolve('ana') }))
vi.mock('@/hooks/use-generar-en-vivo', () => ({ useGenerarEnVivo: () => vivo }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('./quiz-mode-dialog-perezoso', () => ({
  QuizModeDialog: ({ open, enfoqueDeLaMateria, onSelectMode, repasoLlegaron, questionCountValue, minQuestionCount, isQuestionCountValid, onQuestionCountValueChange, onOpenChange, fuente }: { enfoqueDeLaMateria?: string | null; onOpenChange: (v: boolean) => void; fuente?: { bloque: import('react').ReactNode; sinEnfoque?: boolean; textoDelBoton?: string; motivo?: string; motivoYaAnunciado?: boolean; tituloDelEnfoque?: string }; open: boolean; repasoLlegaron?: number; onSelectMode: (m: 'teorico' | 'practico' | 'mixto') => void; questionCountValue?: string; minQuestionCount?: number; isQuestionCountValid?: boolean; onQuestionCountValueChange?: (v: string) => void }) =>
    open ? (
      <div>
        <output data-enfoque={enfoqueDeLaMateria ?? ''} data-repaso-llegaron={repasoLlegaron ?? ''} data-cantidad data-minimo={minQuestionCount} data-valida={String(isQuestionCountValid)}>{questionCountValue}</output>
        <button onClick={() => onQuestionCountValueChange?.('4')}>cantidad 4</button>
        <button onClick={() => onQuestionCountValueChange?.('3')}>cantidad 3</button>
        <button onClick={() => onSelectMode('teorico')}>modo teórico</button>
        <button onClick={() => onSelectMode('mixto')}>modo mixto</button>
        <button onClick={() => onQuestionCountValueChange?.('6')}>cantidad 6</button>
        <button onClick={() => onQuestionCountValueChange?.('20')}>cantidad 20</button>
        <button onClick={() => onQuestionCountValueChange?.('')}>borrar cantidad</button>
        <button onClick={() => onOpenChange(false)}>cerrar</button>
        {fuente && (
          <div data-fuente data-sin-enfoque={String(Boolean(fuente.sinEnfoque))} data-boton={fuente.textoDelBoton ?? ''} data-motivo={fuente.motivo ?? ''} data-anunciado={String(Boolean(fuente.motivoYaAnunciado))} data-titulo={fuente.tituloDelEnfoque ?? ''}>
            {fuente.bloque}
          </div>
        )}
      </div>
    ) : null,
}))
vi.mock('@/components/docente/revision-en-vivo', () => ({
  RevisionEnVivo: (p: unknown) => {
    revision(p)
    return <p>revisión abierta</p>
  },
}))
vi.mock('@/components/docente/banco-de-preguntas', () => ({
  ElegirDelBanco: ({ elegidas, onCambiar }: { elegidas: Map<string, unknown>; onCambiar: (m: Map<string, unknown>) => void }) => (
    <>
      <button data-sumar-del-banco>{elegidas.size === 0 ? 'Sumar del banco' : `Del banco: ${elegidas.size}`}</button>
      <button onClick={() => onCambiar(new Map([...elegidas].slice(1)))}>destildar una</button>
      <button onClick={() => onCambiar(new Map([['huecos', { clave: 'huecos', pregunta: { type: 'cloze', question: 'Completá.', text: 'El [[1]] ' + 'x'.repeat(6000) } }]]))}>tildar con huecos</button>
      <button onClick={() => onCambiar(new Map([...elegidas, ['a-mano', { clave: 'a-mano', pregunta: { type: 'multiple_choice', question: 'x', options: ['a', 'b'], correctAnswer: 0 } }]]))}>tildar a mano</button>
    </>
  ),
}))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(tienda.query) }))
vi.mock('./share-quiz-dialog', () => ({ ShareQuizDialog: () => null }))
vi.mock('@/components/docente/pantalla-de-limite', () => ({
  DialogoDeLimite: ({ bloqueo, onCerrar, armarConElegidas }: { bloqueo: { plan: { motivo: string } } | null; onCerrar: () => void; armarConElegidas?: { n: number } }) =>
    bloqueo ? (
      <>
        <p>límite {bloqueo.plan.motivo}</p>
        {armarConElegidas && <p>ofrece armar con {armarConElegidas.n}</p>}
        <button onClick={onCerrar}>cerrar límite</button>
      </>
    ) : null,
}))

import { SubjectContent } from './subject-content'
import { olvidarLectura } from '@/lib/pedir-json'
import { dejarPasar } from '@/tests/lib/turnos'

const subject = {
  id: 'fisica',
  name: 'Física',
  source: 'teacher',
  programId: 5,
  units: [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema 1' }] }],
} as unknown as Subject

const fetchMock = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  window.sessionStorage.clear()
  tienda.rol = 'DOCENTE'
  tienda.para = null
  fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ questions: [] }) })
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('SubjectContent · AM5 parte 2', () => {
  it('EQB6.3b · el título de la materia es un h2 por defecto y respeta `nivelDelTitulo`', () => {
    const { unmount } = render(<SubjectContent subject={subject} />)
    expect(screen.getAllByRole('heading', { level: 2, name: subject.name }).length).toBe(1)
    unmount()
    render(<SubjectContent subject={subject} nivelDelTitulo={4} />)
    expect(screen.getAllByRole('heading', { level: 4, name: subject.name }).length).toBe(1)
  })

  it('EQB9.4b · el botón y el título de temas dicen «tarea» con docente y «cuestionario» con alumno', () => {
    tienda.rol = 'ALUMNO'
    const { unmount } = render(<SubjectContent subject={subject} />)
    expect(screen.getByRole('button', { name: /Generar cuestionario/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Generar la tarea/ })).toBeNull()
    expect(screen.getByText('Elegir temas para el cuestionario')).toBeTruthy()
    unmount()
    tienda.rol = 'DOCENTE'
    render(<SubjectContent subject={subject} />)
    expect(screen.getByRole('button', { name: /Generar la tarea/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Generar cuestionario/ })).toBeNull()
    expect(screen.getByText('Elegir temas para la tarea')).toBeTruthy()
  })

  it('docente: «Generar» abre la revisión, con el mismo cuerpo de siempre y sin pedir nada antes', async () => {
    render(<SubjectContent subject={subject} />)
    fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))
    fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))

    await waitFor(() => expect(screen.getByText('revisión abierta')).toBeTruthy())
    expect(fetchMock).not.toHaveBeenCalled()
    expect(vivo.generar).toHaveBeenCalledTimes(1)
    const { fuente, cuerpoParaAgregar } = revision.mock.calls[0][0] as { fuente: { tipo: string; cuerpo: Record<string, unknown> }; cuerpoParaAgregar: unknown }
    expect(fuente.tipo).toBe('generar')
    expect(fuente.cuerpo).toMatchObject({ subject: 'Física', mode: 'teorico', questionCount: 10, teacherProgramId: 5 })
    expect(cuerpoParaAgregar).toBeTruthy()
    // Ya no hay «realizar, guardar o compartir» de entrada.
    expect(screen.queryByText('¿Qué querés hacer?')).toBeNull()
  })

  it('EQB15.2 · avisa cuando se abre la revisión, y que se cerró al desmontarse', async () => {
    const alRevisar = vi.fn()
    const { unmount } = render(<SubjectContent subject={subject} alRevisar={alRevisar} />)
    expect(alRevisar).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))
    fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
    await waitFor(() => expect(alRevisar).toHaveBeenLastCalledWith(true))
    unmount()
    expect(alRevisar).toHaveBeenLastCalledWith(false)
  })

  it('docente: el mixto va en UNA llamada, con mode tal cual', async () => {
    render(<SubjectContent subject={subject} />)
    fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))
    fireEvent.click(screen.getByRole('button', { name: 'modo mixto' }))
    await waitFor(() => expect(revision).toHaveBeenCalled())
    const { fuente } = revision.mock.calls[0][0] as { fuente: { cuerpo: Record<string, unknown> } }
    expect(fuente.cuerpo.mode).toBe('mixto')
    expect(fuente.cuerpo.questionCount).toBe(10)
  })

  it('alumno: sigue con el camino de siempre (JSON) y no abre la revisión', async () => {
    tienda.rol = 'ALUMNO'
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ questions: Array.from({ length: 10 }, (_, i) => ({ id: `q${i}`, question: `P${i}` })) }) })
    render(<SubjectContent subject={subject} />)
    fireEvent.click(screen.getByRole('button', { name: /Generar cuestionario/ }))
    fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))

    await waitFor(() => expect(tienda.startQuiz).toHaveBeenCalled())
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/generate-quiz')
    expect((fetchMock.mock.calls[0][1] as RequestInit).headers).toEqual({ 'Content-Type': 'application/json' })
    expect(revision).not.toHaveBeenCalled()
  })

  it('EQC1.6: si sale con «Salir» mientras el pedido sigue, elegir un modo vuelve a pedir', async () => {
    tienda.rol = 'ALUMNO'
    fetchMock.mockReturnValue(new Promise(() => {}))
    render(<SubjectContent subject={subject} />)
    const pedir = () => {
      fireEvent.click(screen.getByRole('button', { name: /Generar cuestionario/ }))
      fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
    }
    pedir()
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    act(() => tienda.oyentes.forEach((avisar) => avisar({ activeView: 'dashboard' })))
    pedir()
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
  })

  it('con StrictMode, la generación se pide una sola vez', async () => {
    render(
      <StrictMode>
        <SubjectContent subject={subject} />
      </StrictMode>,
    )
    fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))
    fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
    await waitFor(() => expect(screen.getByText('revisión abierta')).toBeTruthy())
    expect(vivo.generar).toHaveBeenCalledTimes(1)
    expect(vivo.agregar).not.toHaveBeenCalled()
  })
})

describe('SubjectContent · BD8', () => {
  it('docente: el encabezado dice cuántos temas hay elegidos, sin «% completado»', () => {
    render(<SubjectContent subject={subject} />)
    expect(screen.getByText('1 tema elegido')).toBeTruthy()
    expect(screen.queryByText('completado')).toBeNull()
  })

  it('alumno: conserva el avance', () => {
    tienda.rol = 'ALUMNO'
    render(<SubjectContent subject={subject} />)
    expect(screen.getByText('completado')).toBeTruthy()
  })

  it('el título de la unidad no lleva punto suelto', () => {
    const s = { ...subject, units: [{ id: 'u1', name: '· Números racionales', topics: [{ id: 't1', name: 'Tema 1' }] }] } as unknown as Subject
    render(<SubjectContent subject={s} />)
    expect(screen.getByText('Unidad 1: Números racionales')).toBeTruthy()
  })
})

describe('SubjectContent · BD8, perfil sin cargar', () => {
  it('sin rol todavía no muestra ni el avance del alumno ni el resumen del docente', () => {
    tienda.rol = undefined as unknown as 'DOCENTE'
    render(<SubjectContent subject={subject} />)
    expect(screen.queryByText('completado')).toBeNull()
    expect(screen.queryByText('1 tema elegido')).toBeNull()
  })
})

describe('SubjectContent · BM2k, «Sumar del banco» desde el banco', () => {
  afterEach(() => {
    tienda.query = ''
  })
  it('con banco=1: la línea y el botón van arriba (uno solo), sin tener que elegir un tema antes', () => {
    tienda.query = 'armar=1&banco=1'
    const { container } = render(<SubjectContent subject={subject} />)
    expect(screen.getByText('¿Querés usar preguntas de tu banco?')).toBeTruthy()
    expect(container.querySelectorAll('[data-sumar-del-banco]')).toHaveLength(1)
    expect(container.querySelector('[data-armar-con-banco] [data-sumar-del-banco]')).not.toBeNull()
  })
  it('sin banco=1: no hay línea, y el botón sigue abajo de la lista de temas', () => {
    const { container } = render(<SubjectContent subject={subject} />)
    expect(screen.queryByText('¿Querés usar preguntas de tu banco?')).toBeNull()
    expect(container.querySelector('[data-armar-con-banco]')).toBeNull()
    expect(container.querySelectorAll('[data-sumar-del-banco]')).toHaveLength(1)
  })
  it('un alumno no ve la línea aunque llegue con banco=1', () => {
    tienda.rol = 'ALUMNO'
    tienda.query = 'banco=1'
    render(<SubjectContent subject={subject} />)
    expect(screen.queryByText('¿Querés usar preguntas de tu banco?')).toBeNull()
    tienda.rol = 'DOCENTE'
  })
})

describe('SubjectContent · LS76 · buscar la materia antes de crearla', () => {
  const deEjemplo = { ...subject, source: 'example', programId: undefined } as unknown as Subject

  async function resolver() {
    render(<SubjectContent subject={deEjemplo} />)
    fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))
    fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
    await waitFor(() => expect(revision).toHaveBeenCalled())
    return (revision.mock.calls[0][0] as { resolverMateria: () => Promise<number> }).resolverMateria
  }
  const respuesta = (ok: boolean, cuerpo: unknown) => ({ ok, status: ok ? 200 : 500, json: async () => cuerpo })

  it('si la búsqueda falla (500), no crea una materia nueva a ciegas: avisa', async () => {
    const resolverMateria = await resolver()
    fetchMock.mockReset()
    fetchMock.mockResolvedValue(respuesta(false, { error: 'Error al obtener programas' }))
    await expect(resolverMateria()).rejects.toThrow()
    expect(fetchMock.mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === 'POST')).toBe(false)
  })

  it('si la búsqueda anda y no hay una materia con ese nombre, la crea', async () => {
    const resolverMateria = await resolver()
    fetchMock.mockReset()
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) =>
      init?.method === 'POST' ? respuesta(true, { program: { id: 77 } }) : respuesta(true, { programs: [] }),
    )
    await expect(resolverMateria()).resolves.toBe(77)
  })

  it('si ya existe con ese nombre, usa esa y no crea otra', async () => {
    const resolverMateria = await resolver()
    fetchMock.mockReset()
    fetchMock.mockResolvedValue(respuesta(true, { programs: [{ id: 9, subjectName: 'física' }] }))
    await expect(resolverMateria()).resolves.toBe(9)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('SubjectContent · BO5, las preguntas que llegan del Banco', () => {
  const delBanco = (clave: string, texto: string) => ({ clave, quizId: 1, indice: 0, materiaId: 5, materia: 'Física', tema: 'Tema 1', tipo: 'multiple_choice', pregunta: { type: 'multiple_choice', question: texto, options: ['a', 'b'], correctAnswer: 0 } })
  afterEach(() => {
    tienda.query = ''
  })
  it('con banco=1 y preguntas=, las pide al servidor (de esa materia, con esas claves) y quedan elegidas', async () => {
    tienda.query = 'armar=1&banco=1&preguntas=1:0&preguntas=g:5'
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ preguntas: [delBanco('1:0', 'Una'), delBanco('g:5', 'Otra')] }) })
    render(<SubjectContent subject={subject} />)
    await waitFor(() => expect(screen.getByText('Del banco: 2')).toBeTruthy())
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/teacher/banco?materia=5&claves=1%3A0%2Cg%3A5')
    expect(screen.getByText('Cargamos las 2 preguntas de tu banco. La tarea se arma con ellas, sin IA. Si querés más, sumá del Banco.')).toBeTruthy()
    // ux73: ya están cargadas, no se pregunta si quiere usar el banco.
    expect(screen.queryByText('¿Querés usar preguntas de tu banco?')).toBeNull()
  })
  it('EQB3.4 · con las del Banco enteras: «Armar la tarea» va a Revisá y aprobá sin llamar a la generación', async () => {
    tienda.query = 'armar=1&banco=1&preguntas=1:0&preguntas=g:5'
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ preguntas: [delBanco('1:0', 'Una'), delBanco('g:5', 'Otra')] }) })
    render(<SubjectContent subject={subject} />)
    await screen.findByText('Del banco: 2')
    expect(screen.queryByText(/lleva al menos/)).toBeNull()
    expect(screen.queryByRole('button', { name: /Generar la tarea/ })).toBeNull()
    const llamadasAntes = fetchMock.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: /Armar la tarea/ }))
    await waitFor(() => expect(screen.getByText('revisión abierta')).toBeTruthy())
    expect(vivo.generar).not.toHaveBeenCalled()
    expect(fetchMock.mock.calls.length).toBe(llamadasAntes)
    const { fuente } = revision.mock.calls[0][0] as { fuente: { cuerpo: unknown; delBanco: unknown[] } }
    expect(fuente.cuerpo).toBeNull()
    expect(fuente.delBanco).toHaveLength(2)
  })
  it('EQB3.4b · dos clics seguidos en «Armar la tarea» no duplican nada ni generan', async () => {
    tienda.query = 'armar=1&banco=1&preguntas=1:0&preguntas=g:5'
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ preguntas: [delBanco('1:0', 'Una'), delBanco('g:5', 'Otra')] }) })
    render(<SubjectContent subject={subject} />)
    await screen.findByText('Del banco: 2')
    const boton = screen.getByRole('button', { name: /Armar la tarea/ })
    fireEvent.click(boton)
    fireEvent.click(boton)
    await waitFor(() => expect(screen.getByText('revisión abierta')).toBeTruthy())
    expect(vivo.generar).not.toHaveBeenCalled()
    for (const [props] of revision.mock.calls) expect((props as { fuente: { delBanco: unknown[] } }).fuente.delBanco).toHaveLength(2)
  })
  it('EQB3.4b · con más elegidas que el tope de una tarea, la revisión lleva solo hasta el tope y no genera', async () => {
    const claves = Array.from({ length: 50 }, (_, i) => `${i + 1}:0`)
    tienda.query = `armar=1&banco=1&${claves.map((c) => `preguntas=${c}`).join('&')}`
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ preguntas: claves.map((c) => delBanco(c, `P ${c}`)) }) })
    render(<SubjectContent subject={subject} />)
    await screen.findByText('Del banco: 50')
    fireEvent.click(screen.getByRole('button', { name: 'tildar a mano' }))
    await screen.findByText('Del banco: 51')
    fireEvent.click(screen.getByRole('button', { name: /Armar la tarea/ }))
    await waitFor(() => expect(screen.getByText('revisión abierta')).toBeTruthy())
    expect(vivo.generar).not.toHaveBeenCalled()
    expect((revision.mock.calls[0][0] as { fuente: { delBanco: unknown[] } }).fuente.delBanco).toHaveLength(50)
  })
  it('EQB3.4b · si cambian las claves de la URL, lo que había llegado no vale: vuelve «Generar la tarea» hasta que responda la nueva', async () => {
    tienda.query = 'armar=1&banco=1&preguntas=1:0&preguntas=g:5'
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ preguntas: [delBanco('1:0', 'Una'), delBanco('g:5', 'Otra')] }) })
    const { rerender } = render(<SubjectContent subject={subject} />)
    await screen.findByRole('button', { name: /Armar la tarea/ })
    fetchMock.mockImplementation(() => new Promise(() => {}))
    tienda.query = 'armar=1&banco=1&preguntas=1:0&preguntas=g:5'.replace('g:5', 'g:6')
    rerender(<SubjectContent subject={subject} />)
    await waitFor(() => expect(screen.getByRole('button', { name: /Generar la tarea/ })).toBeTruthy())
    expect(screen.queryByRole('button', { name: /Armar la tarea/ })).toBeNull()
  })
  it('EQB3.4 · si faltan, el botón queda como siempre y completa la IA', async () => {
    tienda.query = 'armar=1&banco=1&preguntas=1:0&preguntas=2:2'
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ preguntas: [delBanco('1:0', 'Una')] }) })
    render(<SubjectContent subject={subject} />)
    await screen.findByText('Del banco: 1')
    expect(screen.getByRole('button', { name: /Generar la tarea/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Armar la tarea/ })).toBeNull()
  })
  it('LS395 · si cambian las preguntas pedidas, la respuesta lenta de las anteriores no pisa a la nueva', async () => {
    tienda.query = 'armar=1&banco=1&preguntas=1:0'
    let soltarLaVieja: (r: unknown) => void = () => {}
    fetchMock.mockImplementationOnce(() => new Promise((resolver) => (soltarLaVieja = resolver)))
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ preguntas: [delBanco('g:5', 'Otra')] }) })
    const { rerender } = render(<SubjectContent subject={subject} />)
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    tienda.query = 'armar=1&banco=1&preguntas=g:5'
    rerender(<SubjectContent subject={subject} />)
    await screen.findByText('Del banco: 1')
    // Llega tarde la de la primera: no se suma ni cambia el aviso.
    await act(async () => {
      soltarLaVieja({ ok: true, status: 200, json: async () => ({ preguntas: [delBanco('1:0', 'Una')] }) })
      await new Promise((r) => setTimeout(r, 10))
    })
    expect(screen.getByText('Del banco: 1')).toBeTruthy()
    expect(screen.queryByText('Del banco: 2')).toBeNull()
  })
  it('al generar, las elegidas van tal cual en la tarea', async () => {
    tienda.query = 'armar=1&banco=1&preguntas=1:0&preguntas=g:5'
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ preguntas: [delBanco('1:0', 'Una'), delBanco('g:5', 'Otra')] }) })
    render(<SubjectContent subject={subject} />)
    await screen.findByText('Del banco: 2')
    // Con las dos enteras el botón arma sin IA; para generar hay que pedir más: se usa el repaso con más, o sin llegar enteras.
    fireEvent.click(screen.getByRole('button', { name: /Armar la tarea/ }))
    await waitFor(() => expect(screen.getByText('revisión abierta')).toBeTruthy())
    expect(vivo.generar).not.toHaveBeenCalled()
  })
  it('al generar con faltantes, las elegidas van tal cual en la tarea', async () => {
    tienda.query = 'armar=1&banco=1&preguntas=1:0&preguntas=g:5&preguntas=2:2'
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ preguntas: [delBanco('1:0', 'Una'), delBanco('g:5', 'Otra')] }) })
    render(<SubjectContent subject={subject} />)
    await screen.findByText('Del banco: 2')
    fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))
    fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
    await waitFor(() => expect(screen.getByText('revisión abierta')).toBeTruthy())
    const { fuente } = revision.mock.calls[0][0] as { fuente: { cuerpo: Record<string, unknown> } }
    expect((fuente.cuerpo as { questionCount?: number }).questionCount).toBe(3)
    expect(String((fuente.cuerpo.previousQuestions as { question: string }[])?.[0]?.question)).toBe('Una')
  })
  it('si llegan menos de las pedidas, lo dice', async () => {
    tienda.query = 'armar=1&banco=1&preguntas=1:0&preguntas=2:2'
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ preguntas: [delBanco('1:0', 'Una')] }) })
    render(<SubjectContent subject={subject} />)
    await screen.findByText('Cargamos 1 de las 2 preguntas que elegiste: las otras ya no están en tu banco. Una tarea lleva al menos 5: MaestrIA arma las que faltan.')
  })
  it('si el pedido falla, avisa con un alerta y no deja nada elegido', async () => {
    tienda.query = 'armar=1&banco=1&preguntas=1:0'
    fetchMock.mockResolvedValue({ ok: false, status: 500, json: async () => ({ error: 'x' }) })
    render(<SubjectContent subject={subject} />)
    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toContain('No pudimos traer las preguntas de tu banco')
    expect(screen.queryByText(/^Del banco: \d/)).toBeNull()
  })
  it('sin banco=1, con claves inválidas o un alumno: no pide nada', async () => {
    tienda.query = 'armar=1&preguntas=1:0'
    render(<SubjectContent subject={subject} />)
    cleanup()
    tienda.query = 'armar=1&banco=1&preguntas=%27%3BDROP&preguntas=x'
    render(<SubjectContent subject={subject} />)
    cleanup()
    tienda.rol = 'ALUMNO'
    tienda.query = 'armar=1&banco=1&preguntas=1:0'
    render(<SubjectContent subject={subject} />)
    await new Promise((r) => setTimeout(r, 30))
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('BO5b · con faltantes y menos de 5 no dice «mandarlas así»: avisa que la IA arma las que faltan', async () => {
    tienda.query = 'armar=1&banco=1&preguntas=1:0&preguntas=g:5&preguntas=2:2'
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ preguntas: [delBanco('1:0', 'Una'), delBanco('g:5', 'Otra')] }) })
    render(<SubjectContent subject={subject} />)
    const aviso = await screen.findByText(/^Cargamos 2 de las 3 preguntas que elegiste.*Una tarea lleva al menos 5/)
    expect(aviso.textContent).not.toMatch(/mandarlas así|mandarla así/)
  })
  it('CQ6 · del repaso con menos de 5: «Cargamos las 2…», se puede mandar así y la IA no completa', async () => {
    tienda.query = 'armar=1&banco=1&origen=repaso&preguntas=1:0&preguntas=g:5'
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ preguntas: [delBanco('1:0', 'Una'), delBanco('g:5', 'Otra')] }) })
    render(<SubjectContent subject={subject} />)
    const aviso = await screen.findByText('Cargamos las 2 preguntas que más erró el grupo. Se pueden mandar así. Si querés más, sumá del Banco o subí la cantidad para que MaestrIA arme las que falten.')
    expect(aviso.textContent).not.toMatch(/lleva al menos|arma las que faltan/)
  })
  it.each([
    ['curso', 'Cargamos las 2 preguntas que más erró el curso.'],
    ['particular', 'Cargamos las 2 preguntas que más erraron tus alumnos.'],
    [null, 'Cargamos las 2 preguntas que más erró el grupo.'],
  ])('EQB19.1b · el aviso del repaso con modalidad %s', async (modalidad, primera) => {
    olvidarLectura('/api/teacher/plan')
    tienda.query = 'armar=1&banco=1&origen=repaso&preguntas=1:0&preguntas=g:5'
    fetchMock.mockImplementation(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () => (String(url) === '/api/teacher/plan' ? { plan: { modalidad }, renovar: null } : { preguntas: [delBanco('1:0', 'Una'), delBanco('g:5', 'Otra')] }),
    }))
    render(<SubjectContent subject={subject} />)
    expect(await screen.findByText((_, el) => el?.tagName === 'P' && Boolean(el.textContent?.startsWith(primera)))).toBeTruthy()
    fetchMock.mockReset()
  })
  it('CO6b · del repaso de un alumno: nombra al alumno, no al grupo', async () => {
    tienda.para = { userId: 'u1', nombre: 'Bruno', materiaId: 5 }
    tienda.query = 'armar=1&banco=1&origen=repaso&preguntas=1:0&preguntas=g:5'
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ preguntas: [delBanco('1:0', 'Una'), delBanco('g:5', 'Otra')] }) })
    render(<SubjectContent subject={subject} />)
    const aviso = await screen.findByText(/^Cargamos las 2 preguntas que erró Bruno\./)
    expect(aviso.textContent).toBe('Cargamos las 2 preguntas que erró Bruno. Se pueden mandar así.\nSi querés más, sumá del Banco o subí la cantidad para que MaestrIA arme las que falten.')
    expect(aviso.textContent).not.toMatch(/grupo/)
  })
  it('CO6b · del repaso de un alumno con una sola: singular', async () => {
    tienda.para = { userId: 'u1', nombre: 'Bruno', materiaId: 5 }
    tienda.query = 'armar=1&banco=1&origen=repaso&preguntas=1:0'
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ preguntas: [delBanco('1:0', 'Una')] }) })
    render(<SubjectContent subject={subject} />)
    expect(await screen.findByText(/^Cargamos la pregunta que erró Bruno\. Se puede mandar así\./)).toBeTruthy()
  })
  /** L66 · Con el tope de tareas la IA no completa: ni se promete, ni se ofrece «armar con las 2». */
  describe('del repaso con menos de 5 y el tope de tareas', () => {
    const llegar = async () => {
      olvidarLectura('/api/teacher/plan')
      tienda.query = 'armar=1&banco=1&origen=repaso&preguntas=1:0&preguntas=g:5'
      fetchMock.mockImplementation(async (url: string) => ({
        ok: true,
        status: 200,
        json: async () =>
          String(url) === '/api/teacher/plan'
            ? { plan: { estado: 'gratis', nivel: 0, cupo: 2, alumnos: 1, cupoGratis: 2, tipo: 'particular', cuestionarios: 10, topeCuestionarios: 10 }, renovar: null }
            : { preguntas: [delBanco('1:0', 'Una'), delBanco('g:5', 'Otra')] },
      }))
      render(<SubjectContent subject={subject} />)
    }
    afterEach(() => {
      olvidarLectura('/api/teacher/plan')
      fetchMock.mockReset()
    })

    it('la segunda línea no promete la IA', async () => {
      await llegar()
      const aviso = await screen.findByText((_, el) => el?.tagName === 'P' && Boolean(el.textContent?.endsWith('Si querés más, sumá del Banco.')))
      expect(aviso.textContent).toContain('Se pueden mandar así.')
      expect(aviso.textContent).not.toMatch(/MaestrIA arme/)
    })

    it('al pedir más de las que llegaron, el límite no ofrece armar con 2', async () => {
      await llegar()
      await screen.findByText((_, el) => el?.tagName === 'P' && Boolean(el.textContent?.endsWith('Si querés más, sumá del Banco.')))
      fireEvent.click(screen.getByRole('button', { name: /(Armar|Generar) la tarea/ }))
      fireEvent.click(await screen.findByRole('button', { name: 'cantidad 6' }))
      fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
      expect(screen.getByText('límite tope_cuestionarios')).toBeTruthy()
      expect(screen.queryByText(/^ofrece armar con/)).toBeNull()
    })
  })

  it('CM6a · del repaso con 5 o más: no dice que falte nada, dice que se puede sumar más', async () => {
    const claves = ['1:0', '1:1', '1:2', '1:3', '1:4']
    tienda.query = `armar=1&banco=1&origen=repaso&${claves.map((c) => `preguntas=${c}`).join('&')}`
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ preguntas: claves.map((c) => delBanco(c, `P${c}`)) }) })
    render(<SubjectContent subject={subject} />)
    const aviso = await screen.findByText(/^Cargamos las 5 preguntas que más erró el grupo\./)
    expect(aviso.textContent).toBe('Cargamos las 5 preguntas que más erró el grupo.\nPodés sumar más del Banco antes de generar.')
  })
  describe('CQ6 · el repaso se manda desde 1 pregunta, sin completar con IA', () => {
    const repaso = (n: number) => Array.from({ length: n }, (_, i) => `1:${i}`)
    const abrir = async (claves: string[], extra = 'origen=repaso&') => {
      tienda.query = `armar=1&banco=1&${extra}${claves.map((c) => `preguntas=${c}`).join('&')}`
      fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ preguntas: claves.map((c) => delBanco(c, `P${c}`)) }) })
      render(<SubjectContent subject={subject} />)
      await screen.findByText(`Del banco: ${claves.length}`)
    }
    /** Del Banco con faltantes: se piden 3 y llegan 2 (no es «entero»). */
    const abrirConFaltantes = async () => {
      tienda.query = 'armar=1&banco=1&preguntas=1:0&preguntas=1:1&preguntas=1:2'
      fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ preguntas: [delBanco('1:0', 'Una'), delBanco('1:1', 'Otra')] }) })
      render(<SubjectContent subject={subject} />)
      await screen.findByText('Del banco: 2')
    }
    const generar = (boton = /Armar la tarea/) => {
      fireEvent.click(screen.getByRole('button', { name: boton }))
      fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
    }

    it('con un repaso de 2 la cantidad es 2, generar no llama a la IA y la revisión trae las 2 del Banco', async () => {
      await abrir(repaso(2))
      generar()
      await waitFor(() => expect(screen.getByText('revisión abierta')).toBeTruthy())
      const { fuente } = revision.mock.calls[0][0] as { fuente: { cuerpo: unknown; delBanco: unknown[] } }
      expect(fuente.cuerpo).toBeNull()
      expect(fuente.delBanco).toHaveLength(2)
      expect(vivo.generar).not.toHaveBeenCalled()
    })

    it('CQ7b · el aviso del repaso va en dos líneas y el diálogo sabe cuántas llegaron', async () => {
      await abrir(repaso(2))
      const aviso = document.querySelector('[data-aviso-del-banco]') as HTMLElement
      // EQB19.1b · El texto entra cuando llega el plan (la modalidad).
      await waitFor(() => expect(aviso.textContent?.split('\n')).toHaveLength(2))
      expect(aviso.className).toContain('whitespace-pre-line')
      fireEvent.click(screen.getByRole('button', { name: /Armar la tarea/ }))
      expect((document.querySelector('[data-cantidad]') as HTMLElement).getAttribute('data-repaso-llegaron')).toBe('2')
    })

    it('CQ7b · del Banco con faltantes el diálogo no recibe «llegaron»', async () => {
      await abrirConFaltantes()
      fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))
      expect((document.querySelector('[data-cantidad]') as HTMLElement).getAttribute('data-repaso-llegaron')).toBe('')
    })

    it('CQ7b · si la docente destilda una, «llegaron» sigue a lo elegido y con «solo lo cargado» no se llama a la IA', async () => {
      await abrir(repaso(3))
      fireEvent.click(screen.getByRole('button', { name: 'destildar una' }))
      fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))
      expect((document.querySelector('[data-cantidad]') as HTMLElement).getAttribute('data-repaso-llegaron')).toBe('2')
      // cantidad original (3) ya no es «solo lo cargado»: se arma 1 con IA, a pedido explícito del diálogo.
      fireEvent.click(screen.getByRole('button', { name: 'cantidad 3' }))
      fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
      await waitFor(() => expect(screen.getByText('revisión abierta')).toBeTruthy())
      expect(vivo.generar).toHaveBeenCalledTimes(1)
      expect((vivo.generar.mock.calls[0] as unknown as [{ questionCount: number }])[0].questionCount).toBe(1)
    })

    it('CQ7b · con 4 llegadas y una destildada, cantidad 3 = lo elegido: 0 llamadas a la IA', async () => {
      await abrir(repaso(4))
      fireEvent.click(screen.getByRole('button', { name: 'destildar una' }))
      fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))
      fireEvent.click(screen.getByRole('button', { name: 'cantidad 3' }))
      fireEvent.click(screen.getByRole('button', { name: 'modo mixto' }))
      await waitFor(() => expect(screen.getByText('revisión abierta')).toBeTruthy())
      expect(vivo.generar).not.toHaveBeenCalled()
      expect((revision.mock.calls[0][0] as { fuente: { cuerpo: unknown; delBanco: unknown[] } }).fuente.cuerpo).toBeNull()
    })

    it('con un repaso de 1 también', async () => {
      await abrir(repaso(1))
      generar()
      await waitFor(() => expect(screen.getByText('revisión abierta')).toBeTruthy())
      expect((revision.mock.calls[0][0] as { fuente: { cuerpo: unknown } }).fuente.cuerpo).toBeNull()
      expect(vivo.generar).not.toHaveBeenCalled()
    })

    it('la cantidad arranca en lo que llegó (2), el mínimo del diálogo es 1 y es válida', async () => {
      await abrir(repaso(2))
      fireEvent.click(screen.getByRole('button', { name: /Armar la tarea/ }))
      const cantidad = document.querySelector('[data-cantidad]') as HTMLElement
      expect(cantidad.textContent).toBe('2')
      expect(cantidad.getAttribute('data-minimo')).toBe('1')
      expect(cantidad.getAttribute('data-valida')).toBe('true')
    })

    it('si la docente sube la cantidad a 4, la IA completa las 2 que faltan (su elección explícita)', async () => {
      await abrir(repaso(2))
      fireEvent.click(screen.getByRole('button', { name: /Armar la tarea/ }))
      fireEvent.click(screen.getByRole('button', { name: 'cantidad 4' }))
      fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
      await waitFor(() => expect(screen.getByText('revisión abierta')).toBeTruthy())
      expect(vivo.generar).toHaveBeenCalledTimes(1)
      expect((vivo.generar.mock.calls[0] as unknown as [{ questionCount: number }])[0].questionCount).toBe(2)
    })

    it('del Banco con faltantes el mínimo sigue siendo 5: la cantidad 3 es inválida y no arranca', async () => {
      await abrirConFaltantes()
      fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))
      expect(document.querySelector('[data-cantidad]')?.getAttribute('data-minimo')).toBe('5')
      fireEvent.click(screen.getByRole('button', { name: 'cantidad 3' }))
      expect(document.querySelector('[data-cantidad]')?.getAttribute('data-valida')).toBe('false')
      fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
      await vaciarPromesas()
      expect(screen.queryByText('revisión abierta')).toBeNull()
      expect(vivo.generar).not.toHaveBeenCalled()
    })

    it('del Banco con faltantes, no se mandan solas: la IA completa hasta 5', async () => {
      await abrirConFaltantes()
      generar(/Generar la tarea/)
      await waitFor(() => expect(screen.getByText('revisión abierta')).toBeTruthy())
      expect(vivo.generar).toHaveBeenCalledTimes(1)
      expect((vivo.generar.mock.calls[0] as unknown as [{ questionCount: number }])[0].questionCount).toBe(3)
    })

    it('un repaso al que le llegaron menos de las pedidas no es el repaso entero: sigue pidiendo 5', async () => {
      tienda.query = 'armar=1&banco=1&origen=repaso&preguntas=1:0&preguntas=1:1&preguntas=1:2'
      fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ preguntas: [delBanco('1:0', 'Una'), delBanco('1:1', 'Otra')] }) })
      render(<SubjectContent subject={subject} />)
      await screen.findByText('Del banco: 2')
      generar(/Generar la tarea/)
      await waitFor(() => expect(screen.getByText('revisión abierta')).toBeTruthy())
      expect(vivo.generar).toHaveBeenCalledTimes(1)
    })

    it('L27 (C443) · con lo que llegó dice «Armar la tarea»; si la cantidad sube, «Generar la tarea», y al cerrar vuelve', async () => {
      await abrir(repaso(2))
      expect(screen.queryByRole('button', { name: /Generar la tarea/ })).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: /Armar la tarea/ }))
      fireEvent.click(screen.getByRole('button', { name: 'cantidad 4' }))
      expect(screen.getByRole('button', { name: /Generar la tarea/ })).toBeTruthy()
      expect(screen.queryByRole('button', { name: /Armar la tarea/ })).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'cantidad 3' }))
      expect(screen.getByRole('button', { name: /Generar la tarea/ })).toBeTruthy()
    })

    it('L27 (C443) · con el campo de cantidad vacío no dice «Armar la tarea» mientras se tipea', async () => {
      await abrir(repaso(2))
      fireEvent.click(screen.getByRole('button', { name: /Armar la tarea/ }))
      fireEvent.click(screen.getByRole('button', { name: 'borrar cantidad' }))
      expect(screen.queryByRole('button', { name: /Armar la tarea/ })).toBeNull()
      expect(screen.getByRole('button', { name: /Generar la tarea/ })).toBeTruthy()
    })

    it('L27 (C443) · si destilda una y la cantidad queda arriba de lo elegido, va a hacer falta IA: «Generar la tarea»', async () => {
      await abrir(repaso(3))
      fireEvent.click(screen.getByRole('button', { name: 'destildar una' }))
      expect(screen.getByRole('button', { name: /Generar la tarea/ })).toBeTruthy()
      expect(screen.queryByRole('button', { name: /Armar la tarea/ })).toBeNull()
    })

    it('L27 (C443) · si suma una a mano sin subir la cantidad, no hace falta IA: sigue «Armar la tarea»', async () => {
      await abrir(repaso(2))
      fireEvent.click(screen.getByRole('button', { name: 'tildar a mano' }))
      expect(screen.getByRole('button', { name: /Armar la tarea/ })).toBeTruthy()
    })
  })
  it('BO5b · la URL con más de 50: pide sólo 50 y lo dice (no «Cargamos 60»)', async () => {
    const muchas = Array.from({ length: 60 }, (_, i) => `${i + 1}:0`)
    tienda.query = `armar=1&banco=1&${muchas.map((c) => `preguntas=${c}`).join('&')}`
    fetchMock.mockImplementation(async (url: string) => {
      const claves = decodeURIComponent(new URL(url, 'http://x').searchParams.get('claves') ?? '').split(',')
      return { ok: true, status: 200, json: async () => ({ preguntas: claves.map((c) => delBanco(c, `P ${c}`)) }) }
    })
    render(<SubjectContent subject={subject} />)
    await screen.findByText('Del banco: 50')
    expect(decodeURIComponent(String(fetchMock.mock.calls[0][0])).split('claves=')[1].split(',')).toHaveLength(50)
    expect(screen.getByText(/Elegiste 60 preguntas y una tarea lleva hasta 50: cargamos las primeras 50\./)).toBeTruthy()
    expect(screen.queryByText(/Cargamos 60/)).toBeNull()
  })
  it('BO5b · lo que la docente tildó a mano mientras llegaba la respuesta no se pisa', async () => {
    tienda.query = 'armar=1&banco=1&preguntas=1:0&preguntas=g:5'
    let responder!: (r: unknown) => void
    fetchMock.mockImplementation(() => new Promise((resolver) => (responder = resolver)))
    render(<SubjectContent subject={subject} />)
    fireEvent.click(await screen.findByRole('button', { name: 'tildar a mano' }))
    expect(screen.getByText('Del banco: 1')).toBeTruthy()
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    responder({ ok: true, status: 200, json: async () => ({ preguntas: [delBanco('1:0', 'Una'), delBanco('g:5', 'Otra')] }) })
    await screen.findByText('Del banco: 3')
  })
  it('BO5b · si falla se puede reintentar', async () => {
    tienda.query = 'armar=1&banco=1&preguntas=1:0'
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({ error: 'x' }) })
    render(<SubjectContent subject={subject} />)
    await screen.findByRole('alert')
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ preguntas: [delBanco('1:0', 'Una')] }) })
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    await screen.findByText('Del banco: 1')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('SubjectContent · BO5b, con 5 o más el aviso sigue invitando a mandarlas', () => {
  afterEach(() => {
    tienda.query = ''
  })
  it('con 6 cargadas: «Podés generar más o mandarlas así»', async () => {
    const seis = Array.from({ length: 6 }, (_, i) => ({ clave: `${i + 1}:0`, quizId: i + 1, indice: 0, materiaId: 5, materia: 'Física', tema: 'Tema 1', tipo: 'multiple_choice', pregunta: { type: 'multiple_choice', question: `P${i}`, options: ['a', 'b'], correctAnswer: 0 } }))
    tienda.query = `armar=1&banco=1&${seis.map((p) => `preguntas=${p.clave}`).join('&')}`
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ preguntas: seis }) })
    render(<SubjectContent subject={subject} />)
    await screen.findByText('Cargamos las 6 preguntas de tu banco. La tarea se arma con ellas, sin IA. Si querés más, sumá del Banco.')
  })
})

describe('SubjectContent · CE2: el cartel «Para <alumno>»', () => {
  it('muestra los temas que siguen tildados (no los de la URL), dentro de una región viva siempre montada', () => {
    tienda.para = { userId: 'u1', nombre: 'Bruno', materiaId: 5 }
    render(<SubjectContent subject={subject} />)
    const cartel = document.querySelector('[data-tarea-para-alumno]') as HTMLElement
    expect(cartel.textContent).toContain('Para Bruno · para repasar Tema 1')
    expect(cartel.closest('[role="status"]')).toBeTruthy()
  })
  it('sin alumno, o de otra materia, no hay cartel; la región queda vacía', () => {
    render(<SubjectContent subject={subject} />)
    expect(document.querySelector('[data-tarea-para-alumno]')).toBeNull()
    cleanup()
    tienda.para = { userId: 'u1', nombre: 'Bruno', materiaId: 99 }
    render(<SubjectContent subject={subject} />)
    expect(document.querySelector('[data-tarea-para-alumno]')).toBeNull()
  })
})

describe('SubjectContent · L11-2, el banco del programa al armar', () => {
  const delPrograma = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `q${i + 1}`, type: 'multiple_choice', question: `Del programa ${i + 1}`, options: ['a', 'b'], correctAnswer: 0 }))
  function conBanco(cuantas: number | 'falla' | 'apagado') {
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url !== '/api/teacher/banco-del-programa') return { ok: true, status: 200, json: async () => ({ questions: [] }) }
      if (cuantas === 'falla') return { ok: false, status: 503, json: async () => ({ error: 'x' }) }
      if (cuantas === 'apagado') return { ok: true, status: 200, json: async () => ({ disponible: false }) }
      const pedidas = (JSON.parse(String(init?.body)) as { cantidad: number }).cantidad
      const preguntas = delPrograma(Math.min(cuantas, pedidas))
      return { ok: true, status: 200, json: async () => ({ disponible: true, preguntas, cuantas: preguntas.length }) }
    })
  }
  const abrir = () => fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))
  const fuente = () => document.querySelector('[data-fuente]') as HTMLElement | null
  const esperarLaCuenta = () => waitFor(() => expect(fuente()?.querySelector('[role="status"]')?.textContent).toMatch(/del banco|La IA|leer|tiene/))
  const elegir = (nombre: RegExp) => fireEvent.click(screen.getByRole('radio', { name: nombre }))
  const revisionAbierta = () => waitFor(() => expect(screen.getByText('revisión abierta')).toBeTruthy())
  const fuenteDeLaRevision = () => (revision.mock.calls[0][0] as { fuente: { cuerpo: Record<string, unknown> | null; delBanco: { id?: string; question: string }[] } }).fuente
  const enunciados = (n: number) => delPrograma(n).map((p) => ({ question: p.question }))
  const llamadas = () => fetchMock.mock.calls.map((c) => String(c[0]))

  beforeEach(() => {
    tienda.query = ''
  })

  it('pide con la materia, los temas, los tipos, la cantidad y las elegidas a mano', async () => {
    conBanco(10)
    render(<SubjectContent subject={subject} />)
    fireEvent.click(screen.getByRole('button', { name: 'tildar a mano' }))
    abrir()
    await esperarLaCuenta()
    expect(JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body))).toEqual({
      materiaId: 5, temas: [{ id: 't1', name: 'Tema 1' }], tipos: ['multiple_choice'], cantidad: 10, previas: [{ question: 'x' }],
    })
  })

  it('«Mezcla» con banco que alcanza: «Generar» abre la revisión sin llamar a la generación', async () => {
    conBanco(10)
    render(<SubjectContent subject={subject} />)
    abrir()
    await esperarLaCuenta()
    expect(screen.getByRole('radio', { name: /^Mezcla/ }).getAttribute('aria-checked')).toBe('true')
    expect(fuente()!.dataset.sinEnfoque).toBe('true')
    expect(fuente()!.dataset.boton).toBe('Revisar las 10 preguntas')
    fireEvent.click(screen.getByRole('button', { name: 'modo mixto' }))
    await revisionAbierta()
    expect(vivo.generar).not.toHaveBeenCalled()
    expect(llamadas()).not.toContain('/api/generate-quiz')
    expect(fuenteDeLaRevision().cuerpo).toBeNull()
    expect(fuenteDeLaRevision().delBanco.map((q) => q.question)).toEqual(enunciados(10).map((q) => q.question))
    // Los `q1…qN` de la respuesta no viajan: los numera la revisión.
    expect(fuenteDeLaRevision().delBanco.every((q) => q.id === undefined)).toBe(true)
  })

  it('con faltantes: una sola generación con las que faltan y las del banco en `previousQuestions`', async () => {
    conBanco(3)
    render(<SubjectContent subject={subject} />)
    fireEvent.click(screen.getByRole('button', { name: 'tildar a mano' }))
    abrir()
    await esperarLaCuenta()
    expect(fuente()!.dataset.sinEnfoque).toBe('false')
    expect(fuente()!.dataset.titulo).toBe('Enfoque de las que arma la IA')
    fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
    await revisionAbierta()
    expect(vivo.generar).toHaveBeenCalledTimes(1)
    const { cuerpo, delBanco } = fuenteDeLaRevision()
    expect(cuerpo).toMatchObject({ questionCount: 6, mode: 'teorico', previousQuestions: [{ question: 'x' }, ...enunciados(3)] })
    expect(delBanco.map((q) => q.question)).toEqual(['x', ...enunciados(3).map((q) => q.question)])
    expect(vivo.agregar).toHaveBeenCalledTimes(4)
  })

  it('«Con IA» no suma nada del banco del programa', async () => {
    conBanco(10)
    render(<SubjectContent subject={subject} />)
    abrir()
    await esperarLaCuenta()
    elegir(/^Con IA/)
    expect(fuente()!.dataset.sinEnfoque).toBe('false')
    fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
    await revisionAbierta()
    expect(fuenteDeLaRevision().cuerpo).toMatchObject({ questionCount: 10 })
    expect(fuenteDeLaRevision().delBanco).toEqual([])
  })

  it('«Solo» sin alcanzar: motivo que bloquea; «Bajar a 6» ajusta y arma sin IA', async () => {
    conBanco(6)
    render(<SubjectContent subject={subject} />)
    abrir()
    await esperarLaCuenta()
    elegir(/^Solo/)
    expect(fuente()!.dataset.motivo).toBe('Bajá la cantidad o pasá a Mezcla para seguir')
    fireEvent.click(screen.getByRole('button', { name: 'Bajar a 6' }))
    expect(document.querySelector('[data-cantidad]')!.textContent).toBe('6')
    // Mientras vuelve a leer, tampoco se puede generar.
    expect(fuente()!.dataset.motivo).toBe('Buscando en el banco del programa…')
    await waitFor(() => expect(fuente()!.dataset.motivo).toBe(''))
    expect(fuente()!.dataset.boton).toBe('Revisar las 6 preguntas')
    fireEvent.click(screen.getByRole('button', { name: 'modo mixto' }))
    await revisionAbierta()
    expect(vivo.generar).not.toHaveBeenCalled()
    expect(fuenteDeLaRevision().cuerpo).toBeNull()
    expect(fuenteDeLaRevision().delBanco).toHaveLength(6)
  })

  it('L27 (C446) · «Solo» con 8 en el banco y 20 pedidas: el botón dice las 8 que va a haber', async () => {
    conBanco(8)
    render(<SubjectContent subject={subject} />)
    abrir()
    await esperarLaCuenta()
    fireEvent.click(screen.getByRole('button', { name: 'cantidad 20' }))
    await waitFor(() => expect(fuente()!.dataset.motivo).toBe(''))
    elegir(/^Solo/)
    expect(fuente()!.dataset.motivo).toBe('Bajá la cantidad o pasá a Mezcla para seguir')
    expect(fuente()!.dataset.boton).toBe('Revisar las 8 preguntas')
  })

  it('L27 (C446) · las elegidas a mano cuentan: 1 a mano y 6 del banco son 7', async () => {
    conBanco(6)
    render(<SubjectContent subject={subject} />)
    fireEvent.click(screen.getByRole('button', { name: 'tildar a mano' }))
    abrir()
    await esperarLaCuenta()
    elegir(/^Solo/)
    expect(fuente()!.dataset.boton).toBe('Revisar las 7 preguntas')
  })

  it('L27 (C446) · «Solo» sin ninguna en el banco no dice «las 0» ni la cantidad pedida', async () => {
    conBanco(0)
    render(<SubjectContent subject={subject} />)
    abrir()
    await esperarLaCuenta()
    elegir(/^Solo/)
    expect(fuente()!.dataset.boton).toBe('Revisar las preguntas')
  })

  it('L13.4 · «Solo» debajo del mínimo: el pie no manda a bajar la cantidad', async () => {
    conBanco(2)
    render(<SubjectContent subject={subject} />)
    abrir()
    await esperarLaCuenta()
    elegir(/^Solo/)
    expect(screen.queryByRole('button', { name: /^Bajar a/ })).toBeNull()
    expect(fuente()!.dataset.motivo).toBe('Pasá a Mezcla para seguir')
  })

  it('L13.4 · con el banco conocido, si la relectura falla «Reintentar» vuelve a pedirla', async () => {
    conBanco(10)
    render(<SubjectContent subject={subject} />)
    abrir()
    await esperarLaCuenta()
    conBanco('falla')
    fireEvent.click(screen.getByRole('button', { name: 'cantidad 6' }))
    const boton = await screen.findByRole('button', { name: 'Reintentar' })
    conBanco(10)
    fireEvent.click(boton)
    await waitFor(() => expect(fuente()!.dataset.boton).toBe('Revisar las 6 preguntas'))
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
  })

  it('«Solo» sin alcanzar: «Pasar a Mezcla» desbloquea', async () => {
    conBanco(2)
    render(<SubjectContent subject={subject} />)
    abrir()
    await esperarLaCuenta()
    elegir(/^Solo/)
    fireEvent.click(screen.getByRole('button', { name: 'Pasar a Mezcla' }))
    expect(fuente()!.dataset.motivo).toBe('')
    expect(screen.getByRole('radio', { name: /^Mezcla/ }).getAttribute('aria-checked')).toBe('true')
  })

  it('sin banco conocido, un error no muestra nada y «Mezcla» genera todo como siempre', async () => {
    conBanco('falla')
    render(<SubjectContent subject={subject} />)
    abrir()
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    await act(async () => { await dejarPasar(10) })
    expect(fuente()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
    await revisionAbierta()
    expect(fuenteDeLaRevision().cuerpo).toMatchObject({ questionCount: 10 })
  })

  it('las elegidas a mano van a la ruta del banco con todo su contenido, hasta 5000 letras', async () => {
    conBanco(10)
    render(<SubjectContent subject={subject} />)
    fireEvent.click(screen.getByRole('button', { name: 'tildar con huecos' }))
    abrir()
    await esperarLaCuenta()
    const { previas } = JSON.parse(String((fetchMock.mock.calls.at(-1)![1] as RequestInit).body)) as { previas: { question: string }[] }
    expect(previas[0].question.startsWith('Completá. — El [[1]] ')).toBe(true)
    expect(previas[0].question).toHaveLength(5000)
  })

  it('al abrir ya está el bloque (se leyó antes) y el motivo lo anuncia el bloque', async () => {
    conBanco(10)
    render(<SubjectContent subject={subject} />)
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    await act(async () => { await dejarPasar(10) })
    abrir()
    expect(fuente()!.dataset.motivo).toBe('Buscando en el banco del programa…')
    expect(fuente()!.dataset.anunciado).toBe('true')
    await waitFor(() => expect(fuente()!.dataset.motivo).toBe(''))
  })

  it('al reabrir, hasta la respuesta nueva no se puede revisar con las de antes', async () => {
    conBanco(10)
    render(<SubjectContent subject={subject} />)
    abrir()
    await esperarLaCuenta()
    fireEvent.click(screen.getByRole('button', { name: 'cerrar' }))
    abrir()
    expect(fuente()!.dataset.motivo).toBe('Buscando en el banco del programa…')
    await waitFor(() => expect(fuente()!.dataset.motivo).toBe(''))
  })

  it('si la lectura falla después de haber leído el banco: «Mezcla» genera todo y «Solo» queda deshabilitada', async () => {
    conBanco(10)
    render(<SubjectContent subject={subject} />)
    abrir()
    await esperarLaCuenta()
    conBanco('falla')
    fireEvent.click(screen.getByRole('button', { name: 'cantidad 6' }))
    await waitFor(() => expect(fuente()!.textContent).toContain('No pudimos leer el banco del programa. Con Mezcla, la IA arma todas.'))
    expect((screen.getByRole('radio', { name: /^Solo/ }) as HTMLButtonElement).disabled).toBe(true)
    expect(fuente()!.dataset).toMatchObject({ sinEnfoque: 'false', motivo: '', boton: '', titulo: '' })
    fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
    await revisionAbierta()
    expect(fuenteDeLaRevision().cuerpo).toMatchObject({ questionCount: 6 })
    expect(fuenteDeLaRevision().delBanco).toEqual([])
  })

  it('con `disponible:false` no aparece nada y se genera como siempre', async () => {
    conBanco('apagado')
    render(<SubjectContent subject={subject} />)
    abrir()
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    await act(async () => { await dejarPasar(10) })
    expect(fuente()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
    await revisionAbierta()
    expect(fuenteDeLaRevision().cuerpo).toMatchObject({ questionCount: 10 })
  })

  /** L66 · Con el tope de tareas, lo que se arma solo con el banco no gasta nada: el diálogo se abre y frena solo si va a la IA. */
  describe('con el tope de tareas del gratis', () => {
    const entrar = async (cuantas: number) => {
      olvidarLectura('/api/teacher/plan')
      conBanco(cuantas)
      const banco = fetchMock.getMockImplementation()!
      fetchMock.mockImplementation(async (url: string, init?: RequestInit) =>
        url === '/api/teacher/plan'
          ? { ok: true, status: 200, json: async () => ({ plan: { estado: 'gratis', nivel: 0, cupo: 2, alumnos: 1, cupoGratis: 2, tipo: 'particular', cuestionarios: 10, topeCuestionarios: 10 }, renovar: null }) }
          : banco(url, init))
      render(<SubjectContent subject={subject} />)
      fireEvent.click(await screen.findByRole('button', { name: 'cerrar límite' }))
      abrir()
      await esperarLaCuenta()
    }
    afterEach(() => olvidarLectura('/api/teacher/plan'))

    it.each([['«Mezcla» que el banco cubre entera', /^Mezcla/], ['«Solo del banco»', /^Solo/]])('%s: abre la revisión sin IA', async (_caso, fuenteDe) => {
      await entrar(10)
      elegir(fuenteDe)
      fireEvent.click(screen.getByRole('button', { name: 'modo mixto' }))
      await revisionAbierta()
      expect(screen.queryByText(/^límite/)).toBeNull()
      expect(vivo.generar).not.toHaveBeenCalled()
    })

    it.each([['«Con IA»', 10, /^Con IA/], ['una mezcla con faltantes', 3, /^Mezcla/]])('%s: el límite al elegir el modo, sin generar', async (_caso, cuantas, fuenteDe) => {
      await entrar(cuantas)
      elegir(fuenteDe)
      fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
      expect(screen.getByText('límite tope_cuestionarios')).toBeTruthy()
      expect(screen.queryByText('revisión abierta')).toBeNull()
      expect(vivo.generar).not.toHaveBeenCalled()
    })
  })

  it('un alumno, o una materia de ejemplo, no piden el banco', async () => {
    conBanco(10)
    tienda.rol = 'ALUMNO'
    const { unmount } = render(<SubjectContent subject={subject} />)
    fireEvent.click(screen.getByRole('button', { name: /Generar cuestionario/ }))
    await act(async () => { await dejarPasar(400) })
    unmount()
    tienda.rol = 'DOCENTE'
    render(<SubjectContent subject={{ ...subject, source: 'core', programId: undefined } as unknown as Subject} />)
    abrir()
    await act(async () => { await dejarPasar(400) })
    // Solo el banco: el plan se lee igual (y según la caché, o no).
    expect(llamadas()).not.toContain('/api/teacher/banco-del-programa')
    expect(fuente()).toBeNull()
  })
})

describe('L14-a · el repaso sin tema elegido', () => {
  const pregunta = (clave: string, tema: string) => ({ clave, tema, pregunta: { type: 'multiple_choice', question: clave, options: ['a', 'b'], correctAnswer: 0 } })
  const abrir = async (extra = '') => {
    tienda.rol = 'DOCENTE'
    tienda.temas = []
    tienda.query = `armar=1&banco=1&origen=repaso&preguntas=1:0&preguntas=g:5${extra}`
    fetchMock.mockReset()
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ preguntas: [pregunta('1:0', 'Importadas'), pregunta('g:5', 'Importadas')] }) })
    const r = render(<SubjectContent subject={subject} />)
    await screen.findByText('Del banco: 2')
    return r
  }
  // L27 (C443): con lo que llegó dice «Armar la tarea»; con más, «Generar la tarea».
  const principal = () => screen.getByRole('button', { name: /(Armar|Generar) la tarea/ }) as HTMLButtonElement
  afterEach(() => {
    cleanup()
    tienda.temas = null
    tienda.para = null
    revision.mockClear()
  })

  it('lo cargado cubre la cantidad: se manda sin tema, sin IA y la tarea lleva los temas del Banco', async () => {
    await abrir()
    expect(principal().disabled).toBe(false)
    expect(principal().textContent).toContain('Armar la tarea')
    expect(principal().textContent).toContain('2 preguntas cargadas del Banco')
    fireEvent.click(principal())
    fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
    await waitFor(() => expect(screen.getByText('revisión abierta')).toBeTruthy())
    const { fuente, cuerpoParaAgregar } = revision.mock.calls[0][0] as { fuente: { cuerpo: unknown; topics: unknown }; cuerpoParaAgregar: unknown }
    expect(fuente.cuerpo).toBeNull()
    expect(cuerpoParaAgregar).toBeNull()
    expect(fuente.topics).toEqual([{ id: 'Importadas', name: 'Importadas', delBancoSinElegir: true }])
  })

  it('si la cantidad pedida no está cubierta, pide tema; al cerrar el diálogo vuelve a lo cargado', async () => {
    await abrir()
    fireEvent.click(principal())
    fireEvent.click(screen.getByRole('button', { name: 'cantidad 6' }))
    expect(principal().disabled).toBe(true)
    expect(principal().textContent).toContain('Generar la tarea')
    expect(principal().textContent).toContain('Elegí al menos 1 tema')
    fireEvent.click(screen.getByRole('button', { name: 'cerrar' }))
    expect(principal().disabled).toBe(false)
    expect(principal().textContent).toContain('Armar la tarea')
  })

  it('el alumno validado después de que llegan las preguntas igual queda nombrado', async () => {
    const r = await abrir('&alumno=u1')
    expect(document.querySelector('[data-aviso-del-banco]')?.textContent).not.toMatch(/grupo|erró/)
    tienda.para = { userId: 'u1', nombre: 'Ana', materiaId: 5 }
    r.rerender(<SubjectContent subject={subject} />)
    expect(document.querySelector('[data-aviso-del-banco]')?.textContent).toContain('Cargamos las 2 preguntas que erró Ana. Se pueden mandar así.')
  })
})

describe('L17-d · el repaso sin tema: la tarjeta de la materia', () => {
  const pregunta = (clave: string) => ({ clave, tema: 'Tema 1', pregunta: { type: 'multiple_choice', question: clave, options: ['a', 'b'], correctAnswer: 0 } })
  const abrir = async (claves: string[], temas: { id: string; name: string }[] = []) => {
    tienda.rol = 'DOCENTE'
    tienda.temas = temas
    tienda.query = `armar=1&banco=1&origen=repaso&${claves.map((c) => `preguntas=${c}`).join('&')}`
    fetchMock.mockReset()
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ preguntas: claves.map(pregunta) }) })
    render(<SubjectContent subject={subject} />)
    await screen.findByText(`Del banco: ${claves.length}`)
  }
  afterEach(() => {
    tienda.temas = null
    tienda.query = ''
  })

  it('sin tema y con lo cargado alcanzando: «Con las N del Banco» y que elegir temas es opcional', async () => {
    await abrir(['1:0', 'g:5'])
    expect(screen.getByText('Con las 2 del Banco')).toBeTruthy()
    expect(screen.getByText('Ya podés seguir. Elegir temas es opcional.')).toBeTruthy()
    expect(screen.queryByText('Elegí al menos un tema')).toBeNull()
    expect(screen.queryByText('Elegí los temas que quieras incluir.')).toBeNull()
  })

  it('con una sola pregunta, en singular', async () => {
    await abrir(['1:0'])
    expect(screen.getByText('Con la pregunta del Banco')).toBeTruthy()
  })

  it('con un tema elegido, la tarjeta y la bajada de siempre', async () => {
    await abrir(['1:0', 'g:5'], [{ id: 't1', name: 'Tema 1' }])
    expect(screen.getByText('1 tema elegido')).toBeTruthy()
    expect(screen.getByText('Elegí los temas que quieras incluir.')).toBeTruthy()
    expect(screen.queryByText(/opcional/)).toBeNull()
  })
})

describe('C492 · el diálogo recibe el enfoque de la materia', () => {
  const conEnfoque = { ...subject, pedagogyProfile: { assessmentStyle: 'practico' } } as unknown as Subject
  const enfoque = () => document.querySelector('[data-enfoque]')?.getAttribute('data-enfoque')

  it('a la docente se le pasa el de su materia', () => {
    render(<SubjectContent subject={conEnfoque} />)
    fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))
    expect(enfoque()).toBe('practico')
  })

  it('al alumno no', () => {
    tienda.rol = 'ALUMNO'
    render(<SubjectContent subject={conEnfoque} />)
    fireEvent.click(screen.getByRole('button', { name: /Generar cuestionario/ }))
    expect(enfoque()).toBe('')
  })
})

describe('SubjectContent · L47 C592, el enfoque elegido se conserva', () => {
  const conEnfoque = { ...subject, pedagogyProfile: { area: 'exactas', assessmentStyle: 'mixto' } } as unknown as Subject

  it('al volver de la revisión, el diálogo abre con el enfoque que había elegido', async () => {
    render(<SubjectContent subject={conEnfoque} />)
    fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))
    fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
    await waitFor(() => expect(revision).toHaveBeenCalled())
    const { alCerrar } = revision.mock.calls.at(-1)![0] as { alCerrar: () => void }
    act(() => alCerrar())
    fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))
    expect(document.querySelector('output[data-enfoque]')!.getAttribute('data-enfoque')).toBe('teorico')
  })
})
