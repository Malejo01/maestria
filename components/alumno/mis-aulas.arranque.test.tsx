// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MisAulas } from './mis-aulas'
import { useAppStore } from '@/lib/store'
import { MIS_TAREAS_ALUMNO as T } from '@/lib/textos'

/**
 * EQC2.2 · Un solo arranque de tarea a la vez: un toque en una tarjeta antes del JavaScript y en otra durante la hidratación
 * abría las dos. Datos ficticios.
 */
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'unauthenticated', data: null }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(''), useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))
vi.mock('@/components/subject-content', () => ({ SubjectContent: () => null }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

const tarea = (id: number) => ({ id, state: 'disponible', title: `Tarea ${id}`, createdAt: '2026-12-01T10:00:00.000Z', questionCount: 1, attemptsUsed: 0, maxAttempts: null, opensAt: null, dueAt: null })
const aula = { id: 3, status: 'open', subjectName: 'Matemática', teacherName: 'Irina de Prueba', teacherProgramId: 7, units: [], programaPendiente: false, assignments: [tarea(1), tarea(2)] }
const viewer = { id: 'guest_ana', isGuest: false, displayName: 'Sofi de Prueba' }

/** Los pedidos de abrir una tarea quedan en la mano del test. */
function montar(duenio = 'guest_ana') {
  const pedidos: ((r: { ok: boolean }) => void)[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (!/\/assignments\/\d+$/.test(String(url))) return Promise.resolve({ ok: true, status: 200, json: async () => ({ classrooms: [aula], viewer }) })
      return new Promise((resolver) => {
        pedidos.push(({ ok }) =>
          resolver({ ok, status: ok ? 200 : 500, json: async () => (ok ? { assignment: { duenio, id: 1, quizId: 1, title: 'Tarea 1', mode: 'practico', selectedTopics: [], questions: [{ id: 'q1', type: 'multiple_choice', question: '¿1+1?', options: ['1', '2'], topic: 't', topicName: 'T', explanation: '' }] } } : {}) }),
        )
      })
    }),
  )
  const vista = render(<MisAulas inicial={{ classrooms: [aula] as never, viewer }} />)
  return { vista, pedidos }
}
const empezar = (cual: number) => fireEvent.click(screen.getAllByRole('button', { name: new RegExp(T.empezar) })[cual])
const contestar = (pedido: (r: { ok: boolean }) => void, ok: boolean) => act(async () => pedido({ ok }))

describe('EQC2.2 · abrir una tarea', () => {
  it('mientras una se abre, un segundo arranque se ignora', async () => {
    const { pedidos } = montar()
    empezar(0)
    empezar(1)
    expect(pedidos).toHaveLength(1)
  })

  it('EQC1.14 · mientras una se abre, las otras no parecen disponibles; si falla, vuelven', async () => {
    const { pedidos } = montar()
    empezar(0)
    const botones = () => screen.getAllByRole('button', { name: new RegExp(T.empezar) }) as HTMLButtonElement[]
    expect(botones().map((b) => b.disabled)).toEqual([true, true])
    await contestar(pedidos[0], false)
    expect(botones().map((b) => b.disabled)).toEqual([false, false])
  })

  it('si falla, se puede volver a intentar', async () => {
    const { pedidos } = montar()
    empezar(0)
    await contestar(pedidos[0], false)
    empezar(1)
    expect(pedidos).toHaveLength(2)
  })

  it('después de abrirse y salir, se puede abrir otra', async () => {
    const { pedidos } = montar()
    empezar(0)
    await contestar(pedidos[0], true)
    expect(useAppStore.getState().activeView).toBe('quiz')
    // EQC6.2: de quién es la tarea queda en su configuración (y con ella, en el borrador).
    expect(useAppStore.getState().currentQuiz.config?.duenio).toBe('guest_ana')
    act(() => useAppStore.getState().setActiveView('dashboard'))
    empezar(1)
    expect(pedidos).toHaveLength(2)
  })

  it('si la persona se fue de la pantalla mientras cargaba, la respuesta tardía no abre nada', async () => {
    const { vista, pedidos } = montar()
    empezar(0)
    vista.unmount()
    await contestar(pedidos[0], true)
    expect(useAppStore.getState().activeView).toBe('dashboard')
  })
})

describe('EQC6.3 · la lista en pantalla es de otra persona', () => {
  const recargar = vi.fn()
  const abrirComo = async (duenio: string) => {
    recargar.mockClear()
    const vista = montar(duenio)
    vi.stubGlobal('location', { ...window.location, reload: recargar })
    empezar(0)
    await contestar(vista.pedidos[0], true)
    return vista
  }

  it('quien tiene la sesión no es el de la lista: no abre la tarea y recarga', async () => {
    const { pedidos } = await abrirComo('guest_beto')
    expect(useAppStore.getState().activeView).toBe('dashboard')
    expect(useAppStore.getState().currentQuiz.config).toBeNull()
    expect(recargar).toHaveBeenCalledOnce()
    // La página se está recargando: otro toque no vuelve a pedir.
    empezar(1)
    expect(pedidos).toHaveLength(1)
  })

  it('es la misma persona: abre como siempre, sin recargar', async () => {
    await abrirComo('guest_ana')
    expect(useAppStore.getState().activeView).toBe('quiz')
    expect(recargar).not.toHaveBeenCalled()
  })
})
