// @vitest-environment jsdom
/** L67-2 · Lo que arma la materia para generar llega al modelo: el alumno (su `fetch`) y la docente (lo que le da a la revisión en vivo). */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { Subject } from '@/lib/types'
import { cuerpoMandado, esperarEnElPedido, pedidoAlModelo } from '@/tests/ayudas/contrato-ia'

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
vi.mock('@/components/docente/pantalla-de-limite', () => ({ DialogoDeLimite: () => null }))

import { SubjectContent } from './subject-content'

const subject = {
  id: 'fisica',
  name: 'Física',
  source: 'teacher',
  programId: 5,
  units: [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema 1' }] }],
} as unknown as Subject

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

// Fuera de un grupo el año no viaja suelto: la ruta lo saca del perfil pedagógico de la materia (`pedagogyContext`).
const pedir = (boton: RegExp) => {
  render(<SubjectContent subject={{ ...subject, pedagogyProfile: { level: 'Secundario', academicYear: '4to Año' } } as unknown as Subject} />)
  fireEvent.click(screen.getByRole('button', { name: boton }))
  fireEvent.click(screen.getByRole('button', { name: 'modo mixto' }))
}

describe('L67-2 · generar desde la materia', () => {
  it('alumno: la materia, el tema, el año y el nivel llegan al modelo', async () => {
    tienda.rol = 'ALUMNO'
    const f = vi.fn(async (..._: unknown[]) => new Response('{"questions":[]}'))
    vi.stubGlobal('fetch', f)
    pedir(/Generar cuestionario/)
    await waitFor(() => cuerpoMandado(f, '/api/generate-quiz'))
    esperarEnElPedido(await pedidoAlModelo('/api/generate-quiz', cuerpoMandado(f, '/api/generate-quiz')), 'Física', 'Tema 1', '4º Año', 'Secundario')
  })

  it('docente: lo mismo con el cuerpo que recibe la generación en vivo', async () => {
    tienda.rol = 'DOCENTE'
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')))
    pedir(/Generar la tarea/)
    await waitFor(() => expect(vivo.generar).toHaveBeenCalled())
    const cuerpo = JSON.stringify((vivo.generar.mock.calls[0] as unknown[])[0])
    esperarEnElPedido(await pedidoAlModelo('/api/generate-quiz', cuerpo), 'Física', 'Tema 1', '4º Año', 'Secundario')
  })
})
