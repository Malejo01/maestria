// @vitest-environment jsdom
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { Subject } from '@/lib/types'
import { guardarArmado } from '@/lib/armado-recordado'

/** L63 · Recargar a mitad de la generación: lo elegido vuelve; con la primera pregunta se olvida. */
const { tienda, vivo } = vi.hoisted(() => ({
  tienda: { temas: [] as { id: string; name: string }[], toggle: vi.fn() },
  vivo: { generar: vi.fn(async () => {}), agregar: vi.fn(), cancelar: vi.fn(), reemplazar: vi.fn(), quitar: vi.fn(), completarFaltantes: vi.fn(), estado: 'inactivo', total: 0, preguntas: [] as unknown[], avisos: [], error: null, bloqueo: null },
}))

vi.mock('@/lib/store', () => ({
  useAppStore: Object.assign(
    () => ({
      selectedTopics: tienda.temas,
      toggleTopic: tienda.toggle,
      setActiveView: vi.fn(),
      startQuiz: vi.fn(),
      getUsedQuestionIds: () => [],
      addTeacherQuiz: vi.fn(),
      updateTeacherQuiz: vi.fn(),
      userProfile: { role: 'DOCENTE' },
      currentQuiz: null,
      tareaParaAlumno: null,
    }),
    { getState: () => ({ selectedTopics: tienda.temas, setActiveView: vi.fn() }), subscribe: () => () => {} },
  ),
}))
vi.mock('@/lib/viewer-cliente', () => ({ viewerIdConocido: () => 'ana', obtenerViewerId: () => Promise.resolve('ana') }))
vi.mock('@/hooks/use-generar-en-vivo', () => ({ useGenerarEnVivo: () => vivo }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('./quiz-mode-dialog-perezoso', () => ({
  QuizModeDialog: (p: { open: boolean; questionCountValue: string; questionTypes: string[]; enfoqueDeLaMateria?: string | null; onSelectMode: (m: 'mixto') => void; onQuestionCountValueChange: (v: string) => void; onQuestionTypesChange: (t: string[]) => void }) =>
    p.open ? (
      <div>
        <output data-testid="elegido">{`${p.questionCountValue}|${p.questionTypes.join(',')}|${p.enfoqueDeLaMateria ?? ''}`}</output>
        <button onClick={() => p.onQuestionCountValueChange('8')}>cantidad 8</button>
        <button onClick={() => p.onQuestionTypesChange(['numeric'])}>numéricas</button>
        <button onClick={() => p.onSelectMode('mixto')}>modo mixto</button>
      </div>
    ) : null,
}))
vi.mock('@/components/docente/revision-en-vivo', () => ({ RevisionEnVivo: ({ alCerrar }: { alCerrar: () => void }) => <button onClick={alCerrar}>volver</button> }))
vi.mock('@/components/docente/banco-de-preguntas', () => ({ ElegirDelBanco: () => null }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }))
vi.mock('./share-quiz-dialog', () => ({ ShareQuizDialog: () => null }))
vi.mock('@/components/docente/pantalla-de-limite', () => ({ DialogoDeLimite: () => null }))

import { SubjectContent } from './subject-content'

const subject = { id: 'fisica', name: 'Física', source: 'teacher', programId: 5, units: [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema 1' }, { id: 't2', name: 'Tema 2' }] }] } as unknown as Subject
const guardado = () => window.sessionStorage.getItem('maestria:armar:ana:5')
const abrirElDialogo = () => fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))

beforeEach(() => {
  vi.clearAllMocks()
  window.sessionStorage.clear()
  tienda.temas = []
  vivo.preguntas = []
  vivo.estado = 'inactivo'
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('SubjectContent · lo elegido sobrevive a la recarga', () => {
  it('se escribe solo al apretar «Generar»: ids de temas, modo, cantidad y tipos', async () => {
    tienda.temas = [{ id: 't2', name: 'Tema 2' }]
    render(<SubjectContent subject={subject} />)
    abrirElDialogo()
    fireEvent.click(screen.getByRole('button', { name: 'cantidad 8' }))
    fireEvent.click(screen.getByRole('button', { name: 'numéricas' }))
    expect(guardado()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'modo mixto' }))
    await waitFor(() => expect(guardado()).not.toBeNull())
    expect(JSON.parse(guardado()!)).toMatchObject({ temas: ['t2'], modo: 'mixto', cantidad: 8, tipos: ['numeric'] })
    expect(guardado()).not.toContain('Tema 2')
  })

  it.each([['sin', false], ['con', true]])('al volver a Armar (%s modo estricto) vuelve como estaba; un tema que ya no está se ignora', async (_n, estricto) => {
    guardarArmado(window.sessionStorage, 'ana', '5', { temas: ['t2', 'borrado'], modo: 'practico', cantidad: 8, tipos: ['numeric'] })
    const pantalla = <SubjectContent subject={subject} />
    render(estricto ? <StrictMode>{pantalla}</StrictMode> : pantalla)
    await waitFor(() => expect(tienda.toggle).toHaveBeenCalled())
    expect(tienda.toggle.mock.calls).toEqual([['t2', 'Tema 2']])
    tienda.temas = [{ id: 't2', name: 'Tema 2' }]
    cleanup()
    render(<SubjectContent subject={subject} />)
    abrirElDialogo()
    await waitFor(() => expect(screen.getByTestId('elegido').textContent).toBe('8|numeric|practico'))
    expect(tienda.toggle).toHaveBeenCalledTimes(1)
  })

  it('con temas ya elegidos no los pisa', async () => {
    guardarArmado(window.sessionStorage, 'ana', '5', { temas: ['t2'], modo: 'practico', cantidad: 8, tipos: ['numeric'] })
    tienda.temas = [{ id: 't1', name: 'Tema 1' }]
    render(<SubjectContent subject={subject} />)
    abrirElDialogo()
    await waitFor(() => expect(screen.getByTestId('elegido').textContent).toBe('8|numeric|practico'))
    expect(tienda.toggle).not.toHaveBeenCalled()
  })

  it('un dato roto se ignora sin romper', async () => {
    window.sessionStorage.setItem('maestria:armar:ana:5', '{')
    render(<SubjectContent subject={subject} />)
    await Promise.resolve()
    expect(screen.getByRole('button', { name: /Generar la tarea/ })).toBeTruthy()
    expect(tienda.toggle).not.toHaveBeenCalled()
  })

  it.each([['cancelar antes de la primera pregunta la borra', 'generando', false], ['volver después de una falla la conserva', 'error', true], ['volver de un corte la conserva', 'cortado', true]])(
    '%s',
    async (_n, estado, queda) => {
      tienda.temas = [{ id: 't1', name: 'Tema 1' }]
      vivo.generar.mockImplementationOnce(async () => {
        vivo.estado = estado
      })
      const { rerender } = render(<SubjectContent subject={subject} />)
      abrirElDialogo()
      fireEvent.click(screen.getByRole('button', { name: 'modo mixto' }))
      await waitFor(() => expect(guardado()).not.toBeNull())
      rerender(<SubjectContent subject={subject} />)
      fireEvent.click(screen.getByRole('button', { name: 'volver' }))
      expect(guardado() !== null).toBe(queda)
    },
  )

  it('con la primera pregunta se borra', async () => {
    tienda.temas = [{ id: 't1', name: 'Tema 1' }]
    const { rerender } = render(<SubjectContent subject={subject} />)
    abrirElDialogo()
    fireEvent.click(screen.getByRole('button', { name: 'modo mixto' }))
    await waitFor(() => expect(guardado()).not.toBeNull())
    vivo.preguntas = [{}]
    rerender(<SubjectContent subject={subject} />)
    await waitFor(() => expect(guardado()).toBeNull())
  })
})
