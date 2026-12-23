// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MandarTareaAlGrupo } from './mandar-tarea-al-grupo'
import { olvidarLecturas } from '@/lib/pedir-json'
import { PAGINA_DEL_GRUPO } from '@/lib/textos'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
const { toast, exportar } = vi.hoisted(() => ({ toast: vi.fn(), exportar: vi.fn() }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }))
vi.mock('@/lib/exportar-moodle-perezoso', () => ({ exportarParaMoodleAlPedirlo: exportar }))
// El diálogo de mandar, reducido a lo que importa acá: el botón de exportar y su estado.
vi.mock('@/components/share-quiz-dialog', () => ({
  ShareQuizDialog: ({ quiz, onExportMoodle, isExporting, grupoInicial, leerSiYaEsta }: { grupoInicial?: number | null; leerSiYaEsta?: boolean; quiz: { id: number } | null; onExportMoodle: (f: 'xml' | 'gift') => void; isExporting?: boolean }) =>
    quiz ? (
      <button type="button" data-exportar data-grupo={grupoInicial} data-leer={String(leerSiYaEsta)} disabled={isExporting} onClick={() => onExportMoodle('xml')}>
        {isExporting ? 'exportando' : 'exportar'}
      </button>
    ) : null,
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

const T = PAGINA_DEL_GRUPO.elegirTarea
const fila = (id: number, title: string, created_at: string, question_count: number) => ({ id, title, created_at, question_count, user_id: 'd', teacher_program_id: 1 })

function servidor(quizzes: unknown[]) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ quizzes }), { status: 200 })))
}

// Como en la página: la lista se cierra al elegir (el diálogo de mandar espera a que se cierre).
function EnLaPagina() {
  const [abierto, setAbierto] = useState(true)
  return <MandarTareaAlGrupo abierto={abierto} onCambiar={setAbierto} grupoId={4} materiaId={1} alMandar={() => {}} />
}
const dibujar = () => render(<EnLaPagina />)

describe('MandarTareaAlGrupo — tareas con el mismo nombre (AG7)', () => {
  it('dos tareas con el mismo título se distinguen por la fecha y las preguntas', async () => {
    servidor([
      fila(1, 'Diagnóstico integral · Lengua', '2026-11-19T15:00:00Z', 7),
      fila(2, 'Diagnóstico integral · Lengua', '2026-11-22T15:00:00Z', 10),
      fila(3, 'Otra tarea', '2026-11-22T15:00:00Z', 5),
    ])
    dibujar()
    expect(await screen.findByText('Otra tarea')).toBeTruthy()
    const titulos = screen.getAllByText(/Diagnóstico integral · Lengua/).map((n) => n.textContent)
    expect(titulos).toHaveLength(2)
    expect(new Set(titulos).size).toBe(2)
    expect(titulos[0]).toMatch(/7 preguntas/)
    expect(titulos[1]).toMatch(/10 preguntas/)
  })

  it('AQ2 · «N preguntas» una sola vez: si el título ya lo trae, debajo sólo va el tiempo', async () => {
    servidor([
      fila(1, 'Diagnóstico integral · Lengua', '2026-11-19T15:00:00Z', 7),
      fila(2, 'Diagnóstico integral · Lengua', '2026-11-22T15:00:00Z', 10),
      fila(3, 'Otra tarea', '2026-11-22T15:00:00Z', 5),
    ])
    dibujar()
    expect(await screen.findByText('Otra tarea')).toBeTruthy()
    const botones = Array.from(document.querySelectorAll('li button'))
    expect(botones[0].textContent).toMatch(/7 preguntas/)
    expect((botones[0].textContent?.match(/preguntas/g) ?? []).length).toBe(1)
    // La que no se repite conserva «5 preguntas · unos N min».
    expect(botones[2].textContent).toMatch(/5 preguntas · unos [0-9]+ min/)
  })

  it('sin repetidos, el título queda igual', async () => {
    servidor([fila(1, 'Tarea A', '2026-11-19T15:00:00Z', 7), fila(2, 'Tarea B', '2026-11-19T15:00:00Z', 7)])
    dibujar()
    expect(await screen.findByText('Tarea A')).toBeTruthy()
    expect(screen.getByText('Tarea B')).toBeTruthy()
  })
})

describe('MandarTareaAlGrupo · EQB16.2', () => {
  it('abre el diálogo con este grupo y le pide que averigüe si ya tiene la tarea (la lista no lo trae)', async () => {
    servidor([fila(1, 'Tarea A', '2026-11-19T15:00:00Z', 7)])
    dibujar()
    fireEvent.click(await screen.findByText('Tarea A'))
    const boton = await screen.findByText('exportar')
    expect(boton.getAttribute('data-grupo')).toBe('4')
    expect(boton.getAttribute('data-leer')).toBe('true')
  })
})

describe('MandarTareaAlGrupo · LS385 exportar a Moodle', () => {
  const COMPLETA = {
    id: 1, title: 'Tarea A', user_id: 'd', teacher_program_id: 1, subject_name: 'Matemática', mode: 'teorico', question_count: 2, created_at: '2026-11-19T15:00:00Z',
    selected_topics: [{ id: 't', name: 'Sumas' }],
    questions: [
      { id: 'q1', type: 'true_false', question: '¿Dos más dos es cuatro?', correctAnswer: true, explanation: 'Sí.' },
      { id: 'q2', type: 'true_false', question: '¿Tres es par?', correctAnswer: false, explanation: 'No.' },
    ],
  }
  const pedidos: string[] = []
  function servidorConDetalle(detalle: () => Response) {
    pedidos.length = 0
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      // El plan (EQB16.4) no es parte de lo que se mira acá.
      if (url !== '/api/teacher/plan') pedidos.push(url)
      if (url.startsWith('/api/teacher/quizzes/')) return detalle()
      return new Response(JSON.stringify({ quizzes: [fila(1, 'Tarea A', '2026-11-19T15:00:00Z', 2)] }), { status: 200 })
    }))
  }
  async function elegirYExportar() {
    dibujar()
    fireEvent.click(await screen.findByText('Tarea A'))
    fireEvent.click(await screen.findByText('exportar'))
  }

  it('la lista se pide con resumen=1 (sin las preguntas) y de la materia', async () => {
    servidorConDetalle(() => new Response(JSON.stringify({ quiz: COMPLETA }), { status: 200 }))
    dibujar()
    await screen.findByText('Tarea A')
    expect(pedidos).toEqual(['/api/teacher/quizzes?programId=1&resumen=1'])
  })

  it('al exportar pide la tarea completa y el XML sale con sus preguntas', async () => {
    servidorConDetalle(() => new Response(JSON.stringify({ quiz: COMPLETA }), { status: 200 }))
    exportar.mockResolvedValue('tarea-a.xml')
    await elegirYExportar()
    await waitFor(() => expect(exportar).toHaveBeenCalledTimes(1))
    expect(pedidos).toEqual(['/api/teacher/quizzes?programId=1&resumen=1', '/api/teacher/quizzes/1'])
    const [quiz, formato] = exportar.mock.calls[0]
    expect(formato).toBe('xml')
    expect(quiz.questions).toHaveLength(2)
    const { convertQuizToMoodleXml } = await import('@/lib/moodle-xml')
    const xml = convertQuizToMoodleXml(quiz)
    expect(xml).toContain('¿Dos más dos es cuatro?')
    expect(xml).toContain('¿Tres es par?')
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ title: 'Exportación lista', description: 'Se descargó tarea-a.xml' }))
  })

  it('mientras pide la tarea el botón queda deshabilitado y diciendo que exporta', async () => {
    let soltar: (r: Response) => void = () => {}
    pedidos.length = 0
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.startsWith('/api/teacher/quizzes/')) return new Promise<Response>((r) => (soltar = r))
      return new Response(JSON.stringify({ quizzes: [fila(1, 'Tarea A', '2026-11-19T15:00:00Z', 2)] }), { status: 200 })
    }))
    exportar.mockResolvedValue('tarea-a.xml')
    await elegirYExportar()
    const boton = await screen.findByText('exportando')
    expect((boton as HTMLButtonElement).disabled).toBe(true)
    soltar(new Response(JSON.stringify({ quiz: COMPLETA }), { status: 200 }))
    await waitFor(() => expect(screen.getByText('exportar')).toBeTruthy())
  })

  it('si el pedido falla, avisa y no descarga nada', async () => {
    servidorConDetalle(() => new Response(JSON.stringify({ error: 'boom' }), { status: 500 }))
    await elegirYExportar()
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ title: 'No pudimos exportar', description: 'No pudimos leer la tarea para exportarla. Probá de nuevo.' }))
    expect(exportar).not.toHaveBeenCalled()
    expect(await screen.findByText('exportar')).toBeTruthy()
  })

  it('si la exportación en sí falla, el aviso lleva el motivo y se puede reintentar', async () => {
    servidorConDetalle(() => new Response(JSON.stringify({ quiz: COMPLETA }), { status: 200 }))
    exportar.mockRejectedValueOnce(new Error('Moodle no lo importaría: x'))
    await elegirYExportar()
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ title: 'No pudimos exportar', description: 'Moodle no lo importaría: x' }))
    expect(await screen.findByText('exportar')).toBeTruthy()
  })
})

describe('MandarTareaAlGrupo · EQB16.4, decisión 20', () => {
  for (const modalidad of ['particular', 'curso', null] as const) {
    it(`${modalidad ?? 'sin leer'}: el título del diálogo`, async () => {
      olvidarLecturas()
      const fetchDoble = vi.fn(async (url: string) =>
        url === '/api/teacher/plan'
          ? new Response(JSON.stringify(modalidad ? { plan: { modalidad } } : {}), { status: modalidad ? 200 : 500 })
          : new Response(JSON.stringify({ quizzes: [] }), { status: 200 }),
      )
      vi.stubGlobal('fetch', fetchDoble)
      dibujar()
      await screen.findByText(T.vacio)
      const titulo = modalidad === 'particular' ? T.tituloParticular : modalidad === 'curso' ? 'Mandar una tarea al curso' : T.titulo
      await waitFor(() => expect(screen.getByRole('heading').textContent).toBe(titulo))
      expect(fetchDoble.mock.calls.filter(([url]) => url === '/api/teacher/plan')).toHaveLength(1)
      olvidarLecturas()
    })
  }
})

describe('MandarTareaAlGrupo — EQB28.1: armar no pierde el curso', () => {
  it('«Armar una tarea» lleva la materia y el grupo', async () => {
    servidor([])
    dibujar()
    const enlace = await screen.findByRole('link', { name: T.armar })
    expect(enlace.getAttribute('href')).toBe('/teacher?seccion=tareas&armar=1&materia=1&grupo=4')
  })
})
