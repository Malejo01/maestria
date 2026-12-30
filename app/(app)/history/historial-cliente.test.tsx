// @vitest-environment jsdom
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import HistoryPage from './historial-cliente'
import { CARGA_FALLIDA, GUARDADO_DEL_RESULTADO, MI_PROGRESO, RESULTADOS } from '@/lib/textos'
import { useAppStore } from '@/lib/store'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import { dejarPasar } from '@/tests/lib/turnos'

/**
 * Tanda AF · AF4. «Mi progreso» (/history) con la disposición nueva: el
 * resumen, los filtros con aria-pressed, un intento que se abre y se cierra con
 * un botón real (aria-expanded), el detalle en verde y naranja de token (nunca
 * rojo) y el estado vacío. Con el fetch simulado. Datos ficticios.
 */
const sesion = vi.hoisted(() => ({ status: 'authenticated' }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: sesion.status, data: null }) }))
// EQC6.5: el id de quien mira se pide una vez por carga; acá un test puede fijarlo.
const mira = vi.hoisted(() => ({ id: null as string | null }))
vi.mock('@/lib/viewer-cliente', async (original) => {
  const real = await original<typeof import('@/lib/viewer-cliente')>()
  return { ...real, obtenerViewerId: () => (mira.id ? Promise.resolve(mira.id) : real.obtenerViewerId()) }
})
const parametros = vi.hoisted(() => ({ actuales: '' }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(parametros.actuales) }))
vi.mock('@/components/diagnostic-report-card', () => ({ DiagnosticReportCard: () => null }))
vi.mock('@/components/weak-points-section', () => ({ WeakPointsSection: () => null }))
vi.mock('@/components/alumno/ya-lo-dominas', () => ({ YaLoDominas: () => null }))
vi.mock('@/components/alumno/tips-del-alumno', () => ({ TipsDelAlumno: () => null }))
vi.mock('@/components/latex-renderer', () => ({ LaTeXRenderer: ({ content }: { content: string }) => <span>{content}</span> }))
vi.mock('@/components/explicacion-markdown', () => ({ ExplicacionMarkdown: ({ content }: { content: string }) => <span>{content}</span> }))

const intento = (id: string, subject: string, mode: string, score: number, correctas: number) => ({
  id,
  subject,
  mode,
  topics: ['Tema'],
  total_questions: 4,
  correct_answers: correctas,
  score,
  completed_at: '2026-11-20T15:00:00.000Z',
})

const HISTORIAL = {
  attempts: [intento('a1', 'Álgebra de Prueba', 'practico', 9, 4), intento('a2', 'Historia de Prueba', 'teorico', 3, 1)],
  mastery: [],
  totals: [
    { subject: 'Álgebra de Prueba', mode: 'practico', attempts: 5, correct: 18, graded: 20, deTarea: true },
    { subject: 'Álgebra de Prueba', mode: 'practico', attempts: 4, correct: 1, graded: 8, deTarea: false },
    { subject: 'Historia de Prueba', mode: 'teorico', attempts: 2, correct: 2, graded: 8, deTarea: true },
  ],
  mejoresDeTareas: [{ subject: 'Álgebra de Prueba', mode: 'practico', correct: 9, graded: 10 }],
  reinforce: [{ subject: 'Historia de Prueba', topicId: 'fechas', topicName: 'Fechas' }],
  dominados: [],
  aReforzar: [],
}

const RESPUESTAS = {
  answers: [
    {
      id: 'r1',
      question_id: 'q1',
      question_text: 'Pregunta bien respondida',
      question_type: 'multiple_choice',
      options: ['uno', 'dos', 'tres'],
      selected_answer: 0,
      correct_answer: 0,
      is_correct: true,
      explanation: '',
      topic_name: 'Tema',
    },
    {
      id: 'r2',
      question_id: 'q2',
      question_text: 'Pregunta mal respondida',
      question_type: 'multiple_choice',
      options: ['uno', 'dos', 'tres'],
      selected_answer: 1,
      correct_answer: 2,
      is_correct: false,
      explanation: '',
      topic_name: 'Tema',
    },
  ],
}

let llamadas: string[] = []
function simularRed(historial: unknown = HISTORIAL, estado = 200) {
  llamadas = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      llamadas.push(url)
      if (url.startsWith('/api/quiz/history')) return new Response(JSON.stringify(historial), { status: estado })
      if (url.startsWith('/api/quiz/attempt/')) return new Response(JSON.stringify(RESPUESTAS))
      if (url.startsWith('/api/subjects/meta')) return new Response(JSON.stringify({ subjects: {} }))
      return new Response('{}')
    }),
  )
}

beforeEach(() => {
  sesion.status = 'authenticated'
  parametros.actuales = ''
  simularRed()
})
afterEach(() => {
  parametros.actuales = ''
  cleanup()
  vi.unstubAllGlobals()
})

const dibujar = async () => {
  render(<HistoryPage />)
  await screen.findByRole('heading', { name: MI_PROGRESO.titulo })
}

/** Los botones de intento (no los chips de filtro, que llevan el mismo nombre de materia). */
const botonesDeIntentos = () => screen.queryAllByRole('button').filter((b) => b.hasAttribute('data-intento'))
const botonDe = (materia: string) => botonesDeIntentos().find((b) => (b.textContent ?? '').startsWith(materia)) ?? null
const esperarBotonDe = async (materia: string) => {
  await waitFor(() => expect(botonDe(materia)).not.toBeNull())
  return botonDe(materia) as HTMLElement
}

describe('/history — el resumen (AF4)', () => {
  it('con todas las materias: «Tareas con nota» cuenta solo tareas, las prácticas van aparte y no hay nota', async () => {
    await dibujar()
    const dl = (await screen.findByLabelText(MI_PROGRESO.resumen.etiqueta)) as HTMLElement
    // 5 + 2 intentos de tareas; las 4 prácticas sin tarea no suman ahí.
    expect(within(dl).getByText(MI_PROGRESO.cuestionarios).previousElementSibling?.textContent).toBe('7')
    expect(within(dl).getByText(MI_PROGRESO.practicasHechas).previousElementSibling?.textContent).toBe('4')
    expect(within(dl).queryByText(MI_PROGRESO.resumen.notaDeTareas)).toBeNull()
    expect(within(dl).getByText(MI_PROGRESO.resumen.aReforzar)).toBeTruthy()
  })

  it('al elegir una materia el resumen la sigue y la nota sale solo de sus tareas (9,0)', async () => {
    await dibujar()
    const filtros = await screen.findByLabelText(MI_PROGRESO.filtros.titulo)
    await userEvent.click(within(filtros).getByRole('button', { name: 'Álgebra de Prueba' }))
    const dl = screen.getByLabelText(MI_PROGRESO.resumen.etiqueta)
    expect(within(dl).getByText(MI_PROGRESO.cuestionarios).previousElementSibling?.textContent).toBe('5')
    expect(within(dl).getByText(MI_PROGRESO.practicasHechas).previousElementSibling?.textContent).toBe('4')
    expect(within(dl).getByText(MI_PROGRESO.resumen.notaDeTareas)).toBeTruthy()
    expect(dl.textContent).toMatch(/9[.,]0 de 10/)
  })
})

describe('/history — los filtros (AF4)', () => {
  it('son botones con aria-pressed: «Todas las materias» y «Todos» arrancan activos', async () => {
    await dibujar()
    const filtros = await screen.findByLabelText(MI_PROGRESO.filtros.titulo)
    expect(within(filtros).getByRole('button', { name: MI_PROGRESO.filtros.todasLasMaterias }).getAttribute('aria-pressed')).toBe('true')
    expect(within(filtros).getByRole('button', { name: MI_PROGRESO.modos.all }).getAttribute('aria-pressed')).toBe('true')
    expect(within(filtros).getByRole('button', { name: 'Historia de Prueba' }).getAttribute('aria-pressed')).toBe('false')
    expect(within(filtros).getByRole('group', { name: MI_PROGRESO.filtros.materia })).toBeTruthy()
    expect(within(filtros).getByRole('group', { name: MI_PROGRESO.filtroModo })).toBeTruthy()
  })

  it('elegir una materia la marca, desmarca la anterior y filtra la lista', async () => {
    await dibujar()
    const filtros = await screen.findByLabelText(MI_PROGRESO.filtros.titulo)
    await userEvent.click(within(filtros).getByRole('button', { name: 'Historia de Prueba' }))
    expect(within(filtros).getByRole('button', { name: 'Historia de Prueba' }).getAttribute('aria-pressed')).toBe('true')
    expect(within(filtros).getByRole('button', { name: MI_PROGRESO.filtros.todasLasMaterias }).getAttribute('aria-pressed')).toBe('false')
    expect(botonDe('Historia de Prueba')).toBeTruthy()
    expect(botonDe('Álgebra de Prueba')).toBeNull()
  })

  it('una combinación sin resultados dice que ningún cuestionario coincide (no el vacío de «todavía no hiciste»)', async () => {
    await dibujar()
    const filtros = await screen.findByLabelText(MI_PROGRESO.filtros.titulo)
    await userEvent.click(within(filtros).getByRole('button', { name: 'Historia de Prueba' }))
    await userEvent.click(within(filtros).getByRole('button', { name: MI_PROGRESO.modos.practico }))
    expect(screen.getByText(MI_PROGRESO.sinCoincidencias)).toBeTruthy()
    expect(screen.queryByText(MI_PROGRESO.sinIntentos)).toBeNull()
  })
})

describe('/history — un intento se abre y se cierra (AF4)', () => {
  it('EQI2 · «Explicame el error» manda la materia del intento (sin ella, la IA explicaba para «General»)', async () => {
    await dibujar()
    await userEvent.click(await esperarBotonDe('Álgebra de Prueba'))
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(RESULTADOS.explicarError) }))
    const pedido = vi.mocked(fetch).mock.calls.find(([url]) => url === '/api/explain-error')
    expect(JSON.parse(String(pedido?.[1]?.body))).toMatchObject({ topic: 'Tema', subject: 'Álgebra de Prueba' })
  })

  it('es un botón real con aria-expanded; abrir lee el detalle de ESE intento una sola vez', async () => {
    await dibujar()
    const boton = await esperarBotonDe('Álgebra de Prueba')
    expect(boton.tagName).toBe('BUTTON')
    expect(boton.getAttribute('aria-expanded')).toBe('false')

    await userEvent.click(boton)
    expect(boton.getAttribute('aria-expanded')).toBe('true')
    expect(await screen.findByText('Pregunta bien respondida')).toBeTruthy()
    expect(llamadas.filter((u) => u === '/api/quiz/attempt/a1')).toHaveLength(1)

    await userEvent.click(boton)
    expect(boton.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText('Pregunta bien respondida')).toBeNull()

    // Abrir de nuevo no vuelve a pedir.
    await userEvent.click(boton)
    expect(await screen.findByText('Pregunta bien respondida')).toBeTruthy()
    expect(llamadas.filter((u) => u === '/api/quiz/attempt/a1')).toHaveLength(1)
  })

  it('con el teclado: Enter sobre el botón lo abre', async () => {
    await dibujar()
    const boton = await esperarBotonDe('Álgebra de Prueba')
    boton.focus()
    await userEvent.keyboard('{Enter}')
    expect(boton.getAttribute('aria-expanded')).toBe('true')
  })

  it('abrir otro intento cierra el primero', async () => {
    await dibujar()
    const a = await esperarBotonDe('Álgebra de Prueba')
    const b = botonDe('Historia de Prueba') as HTMLElement
    await userEvent.click(a)
    await userEvent.click(b)
    expect(a.getAttribute('aria-expanded')).toBe('false')
    expect(b.getAttribute('aria-expanded')).toBe('true')
  })

  it('el detalle: lo correcto en verde de token, lo errado en naranja de token, y nunca rojo', async () => {
    await dibujar()
    await userEvent.click(await esperarBotonDe('Álgebra de Prueba'))
    const bien = (await screen.findByText('Pregunta bien respondida')).closest('div.rounded-md')!
    const mal = screen.getByText('Pregunta mal respondida').closest('div.rounded-md')!
    expect(bien.className).toContain('border-logrado')
    expect(bien.className).toContain('bg-logrado-fondo')
    expect(mal.className).toContain('border-flojo')
    expect(mal.className).toContain('bg-flojo-fondo')
    // Sólo el intento abierto: los primitivos vendored de la página (pestañas) traen sus propias clases.
    const html = bien.closest('li')!.innerHTML
    expect(html).not.toMatch(/\b(text|bg|border)-(red|rose|pink)-\d/)
    expect(html).not.toMatch(/\bdestructive\b/)
    // El error muestra lo que respondió y la correcta, con las opciones leídas.
    expect(within(mal as HTMLElement).getByText(/Tu respuesta:/)).toBeTruthy()
    expect(within(mal as HTMLElement).getByText(/Correcta:/)).toBeTruthy()
    // Lo correcto no repite «Tu respuesta».
    expect(within(bien as HTMLElement).queryByText(/Tu respuesta:/)).toBeNull()
  })

  it('si el detalle no se pudo leer, lo dice y no queda mudo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.startsWith('/api/quiz/history')) return new Response(JSON.stringify(HISTORIAL))
        if (url.startsWith('/api/quiz/attempt/')) return new Response('{}', { status: 500 })
        return new Response(JSON.stringify({ subjects: {} }))
      }),
    )
    await dibujar()
    await userEvent.click(await esperarBotonDe('Álgebra de Prueba'))
    expect(await screen.findByText(MI_PROGRESO.sinDetalles)).toBeTruthy()
  })

  it('LS336b · el aviso del detalle es un alert con «Reintentar ahora»; reintentar lo pide de nuevo y muestra las respuestas', async () => {
    let falla = true
    const pedidos: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        pedidos.push(url)
        if (url.startsWith('/api/quiz/history')) return new Response(JSON.stringify(HISTORIAL))
        if (url.startsWith('/api/quiz/attempt/')) return falla ? new Response('{}', { status: 500 }) : new Response(JSON.stringify(RESPUESTAS))
        return new Response(JSON.stringify({ subjects: {} }))
      }),
    )
    await dibujar()
    await userEvent.click(await esperarBotonDe('Álgebra de Prueba'))
    const aviso = await screen.findByRole('alert')
    expect(aviso.textContent).toContain(MI_PROGRESO.sinDetalles)
    falla = false
    await userEvent.click(within(aviso).getByRole('button', { name: GUARDADO_DEL_RESULTADO.reintentar }))
    expect(await screen.findByText('Pregunta bien respondida')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(pedidos.filter((u) => u === '/api/quiz/attempt/a1')).toHaveLength(2)
  })
})

describe('/history — el vacío y los errores (AF4)', () => {
  it('sin cuestionarios: «Todavía no hiciste ningún cuestionario.» y el botón para empezar', async () => {
    simularRed({ attempts: [], mastery: [], totals: [], reinforce: [], dominados: [], aReforzar: [] })
    await dibujar()
    expect(await screen.findByText(MI_PROGRESO.sinIntentos)).toBeTruthy()
    const empezar = screen.getByRole('link', { name: MI_PROGRESO.empezar })
    expect(empezar.getAttribute('href')).toBe('/')
    // El resumen en cero, no escondido.
    const dl = screen.getByLabelText(MI_PROGRESO.resumen.etiqueta)
    expect(within(dl).getAllByText('0').length).toBeGreaterThanOrEqual(1)
    expect(screen.queryByText(MI_PROGRESO.sinCoincidencias)).toBeNull()
  })

  it('un error del servidor no se pinta como historial vacío', async () => {
    simularRed({ error: 'Falló de prueba' }, 500)
    await dibujar()
    await waitFor(() => expect(screen.queryByText(MI_PROGRESO.sinIntentos)).toBeNull())
    // EQD3.3: el texto del error va al registro, no a la vista del alumno.
    expect(await screen.findByText(CARGA_FALLIDA.delAlumno)).toBeTruthy()
    expect(screen.queryByText(/Falló de prueba/)).toBeNull()
  })
})

const muchosIntentos = (n: number) =>
  Array.from({ length: n }, (_, i) => intento(`m${i + 1}`, i % 2 === 0 ? 'Álgebra de Prueba' : 'Historia de Prueba', 'practico', 8, 3))

const botonesDeIntento = botonesDeIntentos

describe('/history — «Ver más» (AF4)', () => {
  it('con 25 intentos muestra 10, dice «Mostrando 10 de 25» y suma de a 10 hasta el final', async () => {
    simularRed({ ...HISTORIAL, attempts: muchosIntentos(25) })
    await dibujar()
    await waitFor(() => expect(botonesDeIntento().length).toBeGreaterThan(0))
    expect(botonesDeIntento()).toHaveLength(10)
    expect(screen.getByText(MI_PROGRESO.mostrando(10, 25))).toBeTruthy()

    await userEvent.click(screen.getByRole('button', { name: MI_PROGRESO.verMas }))
    expect(botonesDeIntento()).toHaveLength(20)
    expect(screen.getByText(MI_PROGRESO.mostrando(20, 25))).toBeTruthy()

    await userEvent.click(screen.getByRole('button', { name: MI_PROGRESO.verMas }))
    expect(botonesDeIntento()).toHaveLength(25)
    // Al llegar al final, el botón y el contador desaparecen.
    expect(screen.queryByRole('button', { name: MI_PROGRESO.verMas })).toBeNull()
    expect(screen.queryByText(/^Mostrando/)).toBeNull()
  })

  it('con 10 o menos no hay «Ver más»', async () => {
    simularRed({ ...HISTORIAL, attempts: muchosIntentos(10) })
    await dibujar()
    await waitFor(() => expect(botonesDeIntento().length).toBeGreaterThan(0))
    expect(botonesDeIntento()).toHaveLength(10)
    expect(screen.queryByRole('button', { name: MI_PROGRESO.verMas })).toBeNull()
  })

  it('cambiar un filtro vuelve a 10', async () => {
    simularRed({ ...HISTORIAL, attempts: muchosIntentos(40) })
    await dibujar()
    await waitFor(() => expect(botonesDeIntento().length).toBeGreaterThan(0))
    await userEvent.click(screen.getByRole('button', { name: MI_PROGRESO.verMas }))
    expect(botonesDeIntento()).toHaveLength(20)

    const filtros = screen.getByLabelText(MI_PROGRESO.filtros.titulo)
    await userEvent.click(within(filtros).getByRole('button', { name: 'Álgebra de Prueba' }))
    // 20 intentos de Álgebra: se ven 10 otra vez, no los 20 de antes.
    expect(botonesDeIntento()).toHaveLength(10)
    expect(screen.getByText(MI_PROGRESO.mostrando(10, 20))).toBeTruthy()
  })
})

describe('/history — «Dominio por tema» (AF4)', () => {
  // BE6: sólo vive en la pestaña «Por tema».
  beforeEach(() => {
    parametros.actuales = 'tab=temas'
  })
  const tema = (subject: string, id: string, nombre: string, max: number, intentos = 2) => ({
    subject,
    topic_id: id,
    topic_name: nombre,
    max_score: max,
    attempts_count: intentos,
    last_attempt_at: '2026-11-20T15:00:00.000Z',
  })
  const MASTERY = [
    tema('Álgebra de Prueba', 'a1', 'Ecuaciones', 9),
    tema('Álgebra de Prueba', 'a2', 'Polinomios', 4),
    tema('Álgebra de Prueba', 'a3', 'Funciones', 7),
    tema('Historia de Prueba', 'h1', 'Revoluciones', 6, 1),
  ]

  it('agrupa por materia con un botón «Materia (N temas)»: la primera abierta y las demás cerradas', async () => {
    simularRed({ ...HISTORIAL, mastery: MASTERY })
    await dibujar()
    const algebra = await screen.findByRole('button', { name: MI_PROGRESO.temasDeLaMateria('Álgebra de Prueba', 3) })
    const historia = screen.getByRole('button', { name: MI_PROGRESO.temasDeLaMateria('Historia de Prueba', 1) })
    expect(algebra.getAttribute('aria-expanded')).toBe('true')
    expect(historia.getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByText('Ecuaciones')).toBeTruthy()
    expect(screen.queryByText('Revoluciones')).toBeNull()
    expect(screen.getByRole('heading', { name: MI_PROGRESO.dominio })).toBeTruthy()
  })

  it('dentro de una materia, del tema más flojo al más firme', async () => {
    simularRed({ ...HISTORIAL, mastery: MASTERY })
    await dibujar()
    const algebra = await screen.findByRole('button', { name: MI_PROGRESO.temasDeLaMateria('Álgebra de Prueba', 3) })
    const lista = document.getElementById(algebra.getAttribute('aria-controls')!)!
    const nombres = within(lista).getAllByRole('listitem').map((li) => li.textContent ?? '')
    expect(nombres[0]).toContain('Polinomios')
    expect(nombres[1]).toContain('Funciones')
    expect(nombres[2]).toContain('Ecuaciones')
  })

  it('abrir y cerrar una materia cambia aria-expanded y muestra u oculta sus temas', async () => {
    simularRed({ ...HISTORIAL, mastery: MASTERY })
    await dibujar()
    const historia = await screen.findByRole('button', { name: MI_PROGRESO.temasDeLaMateria('Historia de Prueba', 1) })
    await userEvent.click(historia)
    expect(historia.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('Revoluciones')).toBeTruthy()
    expect(screen.getByText(MI_PROGRESO.intentos(1))).toBeTruthy()
    await userEvent.click(historia)
    expect(historia.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText('Revoluciones')).toBeNull()
  })

  it('sin temas con nota, la sección no se dibuja', async () => {
    parametros.actuales = ''
    simularRed({ ...HISTORIAL, mastery: [] })
    await dibujar()
    // Con la carga lista (aparecen los filtros) se pasa a «Por tema»: ahí tampoco hay sección sin temas con nota.
    await screen.findByLabelText(MI_PROGRESO.filtros.titulo)
    await userEvent.click(screen.getByRole('tab', { name: MI_PROGRESO.pestanas.temas }))
    expect(screen.queryByRole('heading', { name: MI_PROGRESO.dominio })).toBeNull()
  })
})

describe('/history — «Dominio por tema» sigue el filtro de materia (AF4)', () => {
  const irAPorTema = () => userEvent.click(screen.getByRole('tab', { name: MI_PROGRESO.pestanas.temas }))
  const tema = (subject: string, id: string, nombre: string, max: number) => ({
    subject,
    topic_id: id,
    topic_name: nombre,
    max_score: max,
    attempts_count: 2,
    last_attempt_at: '2026-11-20T15:00:00.000Z',
  })
  const MASTERY = [
    tema('Álgebra de Prueba', 'a1', 'Ecuaciones', 9),
    tema('Álgebra de Prueba', 'a2', 'Polinomios', 4),
    tema('Historia de Prueba', 'h1', 'Revoluciones', 6),
  ]
  const nombreAlgebra = MI_PROGRESO.temasDeLaMateria('Álgebra de Prueba', 2)
  const nombreHistoria = MI_PROGRESO.temasDeLaMateria('Historia de Prueba', 1)

  it('sin filtro muestra todas las materias', async () => {
    parametros.actuales = 'tab=temas'
    simularRed({ ...HISTORIAL, mastery: MASTERY })
    await dibujar()
    expect(await screen.findByRole('button', { name: nombreAlgebra })).toBeTruthy()
    expect(screen.getByRole('button', { name: nombreHistoria })).toBeTruthy()
  })

  it('con una materia elegida muestra sólo su grupo, abierto', async () => {
    simularRed({ ...HISTORIAL, mastery: MASTERY })
    await dibujar()
    const filtros = await screen.findByLabelText(MI_PROGRESO.filtros.titulo)
    await userEvent.click(within(filtros).getByRole('button', { name: 'Historia de Prueba' }))
    await irAPorTema()
    const historia = await screen.findByRole('button', { name: nombreHistoria })
    expect(screen.queryByRole('button', { name: nombreAlgebra })).toBeNull()
    expect(historia.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('Revoluciones')).toBeTruthy()
  })

  it('el botón muestra la cantidad de temas como nota', async () => {
    parametros.actuales = 'tab=temas'
    simularRed({ ...HISTORIAL, mastery: MASTERY })
    await dibujar()
    const boton = await screen.findByRole('button', { name: nombreAlgebra })
    expect(within(boton).getByText(MI_PROGRESO.cantidadDeTemas(2))).toBeTruthy()
  })

  it('si la materia elegida no tiene temas con nota, lo dice en vez de dejar la sección vacía ni mostrar las de otras', async () => {
    // Lengua tiene un intento pero ningún tema con nota.
    simularRed({
      ...HISTORIAL,
      attempts: [...HISTORIAL.attempts, intento('a3', 'Lengua de Prueba', 'practico', 8, 3)],
      mastery: MASTERY,
    })
    await dibujar()
    const filtros = await screen.findByLabelText(MI_PROGRESO.filtros.titulo)
    await userEvent.click(within(filtros).getByRole('button', { name: 'Lengua de Prueba' }))
    await irAPorTema()
    expect(await screen.findByText(MI_PROGRESO.sinTemasEnLaMateria('Lengua de Prueba'))).toBeTruthy()
    expect(screen.queryByRole('button', { name: nombreAlgebra })).toBeNull()
    expect(screen.queryByRole('button', { name: nombreHistoria })).toBeNull()
    expect(screen.getByRole('heading', { name: MI_PROGRESO.dominio })).toBeTruthy()
  })

  it('volver a «Todas las materias» devuelve todos los grupos', async () => {
    simularRed({ ...HISTORIAL, mastery: MASTERY })
    await dibujar()
    const filtros = await screen.findByLabelText(MI_PROGRESO.filtros.titulo)
    await userEvent.click(within(filtros).getByRole('button', { name: 'Historia de Prueba' }))
    await irAPorTema()
    expect(screen.queryByRole('button', { name: nombreAlgebra })).toBeNull()
    await userEvent.click(screen.getByRole('tab', { name: MI_PROGRESO.pestanas.historial }))
    await userEvent.click(within(await screen.findByLabelText(MI_PROGRESO.filtros.titulo)).getByRole('button', { name: MI_PROGRESO.filtros.todasLasMaterias }))
    await irAPorTema()
    expect(await screen.findByRole('button', { name: nombreAlgebra })).toBeTruthy()
  })
})

describe('/history — AU6c · ?intento=<id> abre ese intento', () => {
  it('abre el intento pedido y trae su detalle', async () => {
    parametros.actuales = 'intento=a2'
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    await dibujar()
    await waitFor(() => expect(scroll).toHaveBeenCalled())
    expect((scroll.mock.instances[0] as HTMLElement).getAttribute('data-intento')).toBe('a2')
    const boton = await esperarBotonDe('Historia de Prueba')
    await waitFor(() => expect(boton.getAttribute('aria-expanded')).toBe('true'))
    expect(llamadas).toContain('/api/quiz/attempt/a2')
    expect(botonDe('Álgebra de Prueba')?.getAttribute('aria-expanded')).toBe('false')
  })

  it('un id que no es de los intentos del alumno no abre nada (se pregunta una vez y el servidor dice 404)', async () => {
    parametros.actuales = 'intento=ajeno'
    simularRed()
    const base = (globalThis.fetch as unknown as (url: string) => Promise<Response>)
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url === '/api/quiz/attempt/ajeno') {
        llamadas.push(url)
        return new Response(JSON.stringify({ error: 'Intento no encontrado' }), { status: 404 })
      }
      return base(url)
    }))
    await dibujar()
    await esperarBotonDe('Historia de Prueba')
    await waitFor(() => expect(llamadas).toContain('/api/quiz/attempt/ajeno'))
    expect(botonesDeIntentos().every((b) => b.getAttribute('aria-expanded') === 'false')).toBe(true)
    expect(llamadas.filter((l) => l === '/api/quiz/attempt/ajeno')).toHaveLength(1)
  })

  it('LS31 · un intento fuera de los 20 más recientes se pide aparte, se suma en su lugar y se abre sin repetir el detalle', async () => {
    parametros.actuales = 'intento=viejo'
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    const viejo = { ...intento('viejo', 'Lengua de Prueba', 'practico', 7, 3), completed_at: '2026-01-05T15:00:00.000Z' }
    const recientes = Array.from({ length: 20 }, (_, i) => intento(`r${i + 1}`, 'Álgebra de Prueba', 'practico', 8, 3))
    simularRed({ ...HISTORIAL, attempts: recientes })
    const base = globalThis.fetch as unknown as (url: string) => Promise<Response>
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url === '/api/quiz/attempt/viejo') {
        llamadas.push(url)
        return new Response(JSON.stringify({ attempt: viejo, ...RESPUESTAS }))
      }
      return base(url)
    }))
    await dibujar()
    const boton = await esperarBotonDe('Lengua de Prueba')
    await waitFor(() => expect(boton.getAttribute('aria-expanded')).toBe('true'))
    await waitFor(() => expect(scroll).toHaveBeenCalled())
    expect((scroll.mock.instances[0] as HTMLElement).getAttribute('data-intento')).toBe('viejo')
    // Un solo pedido del intento: el detalle que vino con él se reaprovecha al abrirlo.
    expect(llamadas.filter((l) => l === '/api/quiz/attempt/viejo')).toHaveLength(1)
  })

  it('LS31b · un id ajeno (404) se pide una sola vez, también con el doble efecto de StrictMode y al re-renderizar', async () => {
    parametros.actuales = 'intento=ajeno'
    simularRed()
    const base = globalThis.fetch as unknown as (url: string) => Promise<Response>
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url === '/api/quiz/attempt/ajeno') {
        llamadas.push(url)
        return new Response(JSON.stringify({ error: 'Intento no encontrado' }), { status: 404 })
      }
      return base(url)
    }))
    const { rerender } = render(<StrictMode><HistoryPage /></StrictMode>)
    await screen.findByRole('heading', { name: MI_PROGRESO.titulo })
    await esperarBotonDe('Historia de Prueba')
    await waitFor(() => expect(llamadas).toContain('/api/quiz/attempt/ajeno'))
    rerender(<StrictMode><HistoryPage /></StrictMode>)
    await userEvent.click(botonDe('Historia de Prueba') as HTMLElement)
    expect(llamadas.filter((l) => l === '/api/quiz/attempt/ajeno')).toHaveLength(1)
  })

  it('LS31b · con StrictMode el intento viejo sigue llegando con un solo pedido (la respuesta no se descarta)', async () => {
    parametros.actuales = 'intento=viejo'
    const viejo = { ...intento('viejo', 'Lengua de Prueba', 'practico', 7, 3), completed_at: '2026-01-05T15:00:00.000Z' }
    simularRed()
    const base = globalThis.fetch as unknown as (url: string) => Promise<Response>
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url === '/api/quiz/attempt/viejo') {
        llamadas.push(url)
        return new Response(JSON.stringify({ attempt: viejo, ...RESPUESTAS }))
      }
      return base(url)
    }))
    render(<StrictMode><HistoryPage /></StrictMode>)
    const boton = await esperarBotonDe('Lengua de Prueba')
    await waitFor(() => expect(boton.getAttribute('aria-expanded')).toBe('true'))
    expect(llamadas.filter((l) => l === '/api/quiz/attempt/viejo')).toHaveLength(1)
  })

  it('LS31c · si el historial falla mientras el intento viejo está en vuelo, la respuesta igual llega y se abre', async () => {
    parametros.actuales = 'intento=viejo'
    const viejo = { ...intento('viejo', 'Lengua de Prueba', 'practico', 7, 3), completed_at: '2026-01-05T15:00:00.000Z' }
    let soltarViejo: (r: Response) => void = () => {}
    const quizViejo = new Promise<Response>((resolver) => { soltarViejo = resolver })
    let historiales = 0
    llamadas = []
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      llamadas.push(url)
      if (url.startsWith('/api/quiz/history')) {
        historiales += 1
        if (historiales === 1) return new Response(JSON.stringify(HISTORIAL))
        if (historiales === 2) return new Response(JSON.stringify({ error: 'falló' }), { status: 500 })
        return new Promise<Response>(() => {}) // la tercera no vuelve: la lista se ve con lo que había
      }
      if (url === '/api/quiz/attempt/viejo') return quizViejo
      if (url.startsWith('/api/subjects/meta')) return new Response(JSON.stringify({ subjects: {} }))
      return new Response('{}')
    }))
    const { rerender } = render(<HistoryPage />)
    await screen.findByRole('heading', { name: MI_PROGRESO.titulo })
    await esperarBotonDe('Historia de Prueba')
    await waitFor(() => expect(llamadas).toContain('/api/quiz/attempt/viejo'))

    // La sesión se relee y el historial falla (historyError) con el pedido todavía en vuelo.
    sesion.status = 'loading'
    rerender(<HistoryPage />)
    sesion.status = 'authenticated'
    rerender(<HistoryPage />)
    await waitFor(() => expect(historiales).toBe(2))
    await screen.findByText(MI_PROGRESO.queCargamos, { exact: false })
    soltarViejo(new Response(JSON.stringify({ attempt: viejo, ...RESPUESTAS })))

    // Otra relectura despeja el error y deja la lista a la vista: el intento tiene que estar, abierto.
    sesion.status = 'loading'
    rerender(<HistoryPage />)
    sesion.status = 'authenticated'
    rerender(<HistoryPage />)
    await waitFor(() => expect(historiales).toBe(3))
    const boton = await esperarBotonDe('Lengua de Prueba')
    await waitFor(() => expect(boton.getAttribute('aria-expanded')).toBe('true'))
    expect(llamadas.filter((l) => l === '/api/quiz/attempt/viejo')).toHaveLength(1)
  })

  it('LS31d · una relectura del historial que termina bien no pierde el intento traído aparte', async () => {
    parametros.actuales = 'intento=viejo'
    const viejo = { ...intento('viejo', 'Lengua de Prueba', 'practico', 7, 3), completed_at: '2026-01-05T15:00:00.000Z' }
    let historiales = 0
    llamadas = []
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      llamadas.push(url)
      if (url.startsWith('/api/quiz/history')) {
        historiales += 1
        return new Response(JSON.stringify(HISTORIAL))
      }
      if (url === '/api/quiz/attempt/viejo') return new Response(JSON.stringify({ attempt: viejo, ...RESPUESTAS }))
      if (url.startsWith('/api/subjects/meta')) return new Response(JSON.stringify({ subjects: {} }))
      return new Response('{}')
    }))
    const { rerender } = render(<HistoryPage />)
    const boton = await esperarBotonDe('Lengua de Prueba')
    await waitFor(() => expect(boton.getAttribute('aria-expanded')).toBe('true'))

    // La sesión se relee y el historial vuelve BIEN, sin el intento viejo.
    sesion.status = 'loading'
    rerender(<HistoryPage />)
    sesion.status = 'authenticated'
    rerender(<HistoryPage />)
    await waitFor(() => expect(historiales).toBe(2))
    await esperarBotonDe('Historia de Prueba')
    const despues = await esperarBotonDe('Lengua de Prueba')
    expect(despues.getAttribute('aria-expanded')).toBe('true')
    expect(llamadas.filter((l) => l === '/api/quiz/attempt/viejo')).toHaveLength(1)
  })

  it('un segundo ?intento= distinto abre ese otro (se guarda el id, no un booleano)', async () => {
    parametros.actuales = 'intento=a1'
    const { rerender } = render(<HistoryPage />)
    await screen.findByRole('heading', { name: MI_PROGRESO.titulo })
    await waitFor(() => expect(botonDe('Álgebra de Prueba')?.getAttribute('aria-expanded')).toBe('true'))
    parametros.actuales = 'intento=a2'
    rerender(<HistoryPage />)
    await waitFor(() => expect(botonDe('Historia de Prueba')?.getAttribute('aria-expanded')).toBe('true'))
  })
})

describe('/history — LS58 · «Ver intentos anteriores»', () => {
  const al = (id: string, dia: number) => ({ ...intento(id, 'Álgebra de Prueba', 'practico', 8, 3), completed_at: `2026-11-${String(dia).padStart(2, '0')}T15:00:00.000Z` })
  const pagina1 = { ...HISTORIAL, hayMas: true, siguiente: '2026-11-19T15:00:00.123456Z|p2', attempts: [al('p1', 20), al('p2', 19)] }
  const pagina2 = { attempts: [al('p2', 19), al('p3', 18), al('p4', 17)], hayMas: false }

  function simular(segunda: () => Response | Promise<Response>) {
    llamadas = []
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      llamadas.push(url)
      if (url.startsWith('/api/quiz/history?antesDe=')) return segunda()
      if (url.startsWith('/api/quiz/history')) return new Response(JSON.stringify(pagina1))
      if (url.startsWith('/api/quiz/attempt/')) return new Response(JSON.stringify(RESPUESTAS))
      if (url.startsWith('/api/subjects/meta')) return new Response(JSON.stringify({ subjects: {} }))
      return new Response('{}')
    }))
  }
  const boton = () => screen.queryByRole('button', { name: MI_PROGRESO.verAnteriores })

  it('con `hayMas` ofrece el botón; trae la página siguiente con el cursor, no duplica, enfoca el primero nuevo y se va', async () => {
    simular(() => new Response(JSON.stringify(pagina2)))
    await dibujar()
    await waitFor(() => expect(botonesDeIntentos()).toHaveLength(2))
    await userEvent.click(await screen.findByRole('button', { name: MI_PROGRESO.verAnteriores }))
    await waitFor(() => expect(botonesDeIntentos()).toHaveLength(4))
    // Cursor: el `siguiente` que armó el servidor, devuelto tal cual (con sus microsegundos).
    expect(llamadas.find((l) => l.includes('antesDe='))).toBe(`/api/quiz/history?antesDe=${encodeURIComponent('2026-11-19T15:00:00.123456Z|p2')}`)
    // `p2` venía en las dos páginas: está una sola vez.
    expect(botonesDeIntentos().filter((b) => b.getAttribute('data-intento') === 'p2')).toHaveLength(1)
    // Foco en el primero que no se veía (p3).
    await waitFor(() => expect(document.activeElement?.getAttribute('data-intento')).toBe('p3'))
    // Era la última página: el botón desaparece.
    expect(boton()).toBeNull()
  })

  it('sin `hayMas` no hay botón', async () => {
    simular(() => new Response('{}'))
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.startsWith('/api/quiz/history') ? new Response(JSON.stringify({ ...pagina1, hayMas: false })) : new Response('{}'))))
    await dibujar()
    await waitFor(() => expect(botonesDeIntentos()).toHaveLength(2))
    expect(boton()).toBeNull()
  })

  it('si la página falla, avisa, deja el botón y no pierde lo que ya se veía', async () => {
    simular(() => new Response(JSON.stringify({ error: 'x' }), { status: 500 }))
    await dibujar()
    await waitFor(() => expect(botonesDeIntentos()).toHaveLength(2))
    await userEvent.click(await screen.findByRole('button', { name: MI_PROGRESO.verAnteriores }))
    expect(await screen.findByText(MI_PROGRESO.noSePudieronTraer)).toBeTruthy()
    expect(botonesDeIntentos()).toHaveLength(2)
    expect(boton()).toBeTruthy()
  })

  it('el cliente devuelve `siguiente` tal cual, también `infinity|id` (último intento sin fecha); no lo calcula', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      llamadas.push(url)
      if (url.startsWith('/api/quiz/history?antesDe=')) return new Response(JSON.stringify({ attempts: [], hayMas: false }))
      if (url.startsWith('/api/quiz/history')) return new Response(JSON.stringify({ ...HISTORIAL, hayMas: true, siguiente: 'infinity|sf', attempts: [al('p1', 20), { ...al('sf', 1), completed_at: null }] }))
      return new Response('{}')
    }))
    llamadas = []
    await dibujar()
    await userEvent.click(await screen.findByRole('button', { name: MI_PROGRESO.verAnteriores }))
    expect(llamadas.find((l) => l.includes('antesDe='))).toBe(`/api/quiz/history?antesDe=${encodeURIComponent('infinity|sf')}`)
  })

  it('sin `siguiente` en la respuesta no hay botón (no se inventa un cursor)', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.startsWith('/api/quiz/history') ? new Response(JSON.stringify({ ...pagina1, siguiente: null })) : new Response('{}'))))
    await dibujar()
    await waitFor(() => expect(botonesDeIntentos()).toHaveLength(2))
    expect(boton()).toBeNull()
  })

  it('una relectura del historial con la página de «anteriores» en vuelo: esa página ya no vale y el botón sigue sirviendo', async () => {
    let soltar: (r: Response) => void = () => {}
    const enVuelo = new Promise<Response>((resolver) => { soltar = resolver })
    let historiales = 0
    llamadas = []
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      llamadas.push(url)
      if (url.startsWith('/api/quiz/history?antesDe=')) return llamadas.filter((l) => l.includes('antesDe=')).length === 1 ? enVuelo : new Response(JSON.stringify(pagina2))
      if (url.startsWith('/api/quiz/history')) {
        historiales += 1
        return new Response(JSON.stringify(pagina1))
      }
      if (url.startsWith('/api/subjects/meta')) return new Response(JSON.stringify({ subjects: {} }))
      return new Response('{}')
    }))
    const { rerender } = render(<HistoryPage />)
    await screen.findByRole('heading', { name: MI_PROGRESO.titulo })
    await userEvent.click(await screen.findByRole('button', { name: MI_PROGRESO.verAnteriores }))
    expect(await screen.findByRole('button', { name: MI_PROGRESO.buscandoAnteriores })).toBeTruthy()

    // El historial se relee (la sesión se refresca) mientras la página sigue en vuelo.
    sesion.status = 'loading'
    rerender(<HistoryPage />)
    sesion.status = 'authenticated'
    rerender(<HistoryPage />)
    await waitFor(() => expect(historiales).toBe(2))
    // El botón se libera (no queda «Buscando…» colgado) y la página vieja, al volver, no entra.
    const boton = await screen.findByRole('button', { name: MI_PROGRESO.verAnteriores })
    soltar(new Response(JSON.stringify({ attempts: [al('viejisimo', 5)], hayMas: false })))
    // LS114d · Espera de tiempo real a propósito (no `vaciarPromesas`): la respuesta suelta se lee del cuerpo de un `Response` (`.json()`), que
    // no se resuelve en un número fijo de vueltas del bucle; hay que dejar pasar tiempo para que, si la página vieja entrara, ya se viera.
    // Es una afirmación de ausencia, sin nada observable que esperar. 100 ms es un margen empírico.
    await dejarPasar(100)
    expect(botonesDeIntentos().some((b) => b.getAttribute('data-intento') === 'viejisimo')).toBe(false)
    expect(botonesDeIntentos()).toHaveLength(2)

    // Y con el cursor de ahora, otra pasada trae lo que corresponde.
    await userEvent.click(boton)
    await waitFor(() => expect(botonesDeIntentos()).toHaveLength(4))
  })

  it('el foco y la cuenta: lo repetido entre páginas no cuenta como nuevo; el primero nuevo recibe el foco', async () => {
    simular(() => new Response(JSON.stringify({ attempts: [al('p2', 19), al('p3', 18)], hayMas: false })))
    await dibujar()
    await userEvent.click(await screen.findByRole('button', { name: MI_PROGRESO.verAnteriores }))
    await waitFor(() => expect(botonesDeIntentos()).toHaveLength(3))
    await waitFor(() => expect(document.activeElement?.getAttribute('data-intento')).toBe('p3'))
  })

  it('el intento traído aparte (?intento=) no se duplica si la página siguiente lo trae', async () => {
    parametros.actuales = 'intento=p3'
    simular(() => new Response(JSON.stringify(pagina2)))
    const base = globalThis.fetch as unknown as (url: string) => Promise<Response>
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url === '/api/quiz/attempt/p3') {
        llamadas.push(url)
        return new Response(JSON.stringify({ attempt: al('p3', 18), ...RESPUESTAS }))
      }
      return base(url)
    }))
    await dibujar()
    await waitFor(() => expect(botonesDeIntentos().some((b) => b.getAttribute('data-intento') === 'p3')).toBe(true))
    await userEvent.click(await screen.findByRole('button', { name: MI_PROGRESO.verAnteriores }))
    await waitFor(() => expect(botonesDeIntentos()).toHaveLength(4))
    expect(botonesDeIntentos().filter((b) => b.getAttribute('data-intento') === 'p3')).toHaveLength(1)
  })
})

describe('BD2 · pestañas de Mi progreso', () => {
  it('marca con aria-selected solo la pestaña elegida y cambia al elegir otra', async () => {
    parametros.actuales = ''
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ attempts: [], mastery: [], totals: [] }), { status: 200 })))
    render(<HistoryPage />)
    const pestanas = await screen.findAllByRole('tab')
    expect(pestanas).toHaveLength(4)
    const elegidas = () => pestanas.filter((p) => p.getAttribute('aria-selected') === 'true')
    expect(elegidas()).toHaveLength(1)
    expect(elegidas()[0].textContent).toBe(MI_PROGRESO.pestanas.historial)
    await userEvent.click(screen.getByRole('tab', { name: MI_PROGRESO.pestanas.tips }))
    expect(elegidas()).toHaveLength(1)
    expect(elegidas()[0].textContent).toBe(MI_PROGRESO.pestanas.tips)
    vi.unstubAllGlobals()
  })
})

describe('/history — «Lo que hice» no repite «Dominio por tema» (BE6)', () => {
  it('en la pestaña por defecto no se dibuja', async () => {
    simularRed({ ...HISTORIAL, mastery: [{ subject: 'Álgebra de Prueba', topic_id: 'a1', topic_name: 'Ecuaciones', max_score: 9, attempts_count: 2, last_attempt_at: '2026-11-20T15:00:00.000Z' }] })
    await dibujar()
    await screen.findByLabelText(MI_PROGRESO.filtros.titulo)
    expect(screen.queryByRole('heading', { name: MI_PROGRESO.dominio })).toBeNull()
  })
})

describe('/history — filtro de materia visible en «Por tema» (BE6)', () => {
  it('con un filtro activo, «Por tema» muestra el chip y un botón para quitarlo', async () => {
    simularRed({ ...HISTORIAL, mastery: [] })
    await dibujar()
    const filtros = await screen.findByLabelText(MI_PROGRESO.filtros.titulo)
    await userEvent.click(within(filtros).getByRole('button', { name: 'Historia de Prueba' }))
    await userEvent.click(screen.getByRole('tab', { name: MI_PROGRESO.pestanas.temas }))
    expect(screen.getByText(MI_PROGRESO.filtroActivo('Historia de Prueba'))).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: MI_PROGRESO.quitarFiltro }))
    expect(screen.queryByText(MI_PROGRESO.filtroActivo('Historia de Prueba'))).toBeNull()
  })
  it('sin filtro no hay chip', async () => {
    parametros.actuales = 'tab=temas'
    simularRed({ ...HISTORIAL, mastery: [] })
    await dibujar()
    expect(document.querySelector('[data-filtro-activo]')).toBeNull()
  })
})

describe('LS33 · áreas táctiles de las pestañas', () => {
  it('las cuatro pestañas miden al menos 44 px (min-h-11, sin el min-h-9 del base)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ attempts: [], mastery: [], totals: [] }), { status: 200 })))
    render(<HistoryPage />)
    const pestanas = await screen.findAllByRole('tab')
    expect(pestanas).toHaveLength(4)
    for (const p of pestanas) {
      expect(p.className).toContain('min-h-11')
      expect(p.className).not.toContain('min-h-9')
    }
  })
})

describe('LS29 · la migración de «A reforzar» no se duplica con StrictMode', () => {
  it('manda lo del navegador a la base una sola vez', async () => {
    const antes = useAppStore.getState().userProgress
    useAppStore.setState({
      userProgress: { ...antes, weakPoints: [{ topic: 't1', topicName: 'Ecuaciones', subject: 'Álgebra', count: 1, duenio: 'ana' }] },
    })
    const pedidos: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === 'POST') pedidos.push(url)
        if (url.startsWith('/api/student/a-reforzar')) return new Response(JSON.stringify({ migrados: 1, aceptados: ['ana'], ajenos: [] }), { status: 200 })
        return new Response(JSON.stringify({ attempts: [], mastery: [], totals: [] }), { status: 200 })
      }),
    )
    render(
      <StrictMode>
        <HistoryPage />
      </StrictMode>,
    )
    await screen.findByRole('heading', { name: MI_PROGRESO.titulo })
    await waitFor(() => expect(useAppStore.getState().userProgress.weakPoints).toHaveLength(0))
    expect(pedidos.filter((u) => u.startsWith('/api/student/a-reforzar'))).toHaveLength(1)
    useAppStore.setState({ userProgress: antes })
  })

  it('EQC6.5: borra lo sin dueño, y lo ajeno queda en el aparato sin marcas', async () => {
    const antes = useAppStore.getState().userProgress
    const tema = (topic: string, duenio?: string) => ({ topic, topicName: topic, subject: 'Álgebra', count: 1, ...(duenio ? { duenio } : {}) })
    // Cien temas ajenos delante: lo propio entra igual en el primer envío.
    const ajenos = Array.from({ length: 100 }, (_, i) => tema(`deAna${i}`, 'ana'))
    useAppStore.setState({ userProgress: { ...antes, weakPoints: [tema('viejo'), ...ajenos, tema('deBeto', 'beto')] } })
    const enviados: string[][] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (url.startsWith('/api/student/a-reforzar')) {
        enviados.push((JSON.parse(String(init?.body)).debiles as { topic: string }[]).map((d) => d.topic))
        return new Response(JSON.stringify({ migrados: 1, aceptados: ['beto'] }))
      }
      return new Response(JSON.stringify({ attempts: [], mastery: [], totals: [] }))
    }))
    mira.id = 'beto'
    render(<HistoryPage />)
    await waitFor(() => expect(useAppStore.getState().userProgress.weakPoints).toEqual(ajenos))
    expect(enviados[0]).toHaveLength(100)
    expect(enviados[0][0]).toBe('deBeto')
    mira.id = null
    useAppStore.setState({ userProgress: antes })
  })

  /** Un historial con 20 recientes y un intento viejo que se pide aparte por `?intento=viejo`. */
  function conViejo() {
    const viejo = { ...intento('viejo', 'Lengua de Prueba', 'practico', 7, 3), completed_at: '2026-01-05T15:00:00.000Z' }
    simularRed()
    const base = globalThis.fetch as unknown as (url: string) => Promise<Response>
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url === '/api/quiz/attempt/viejo') {
        llamadas.push(url)
        return new Response(JSON.stringify({ attempt: viejo, ...RESPUESTAS }))
      }
      return base(url)
    }))
  }
  const relectura = (rerender: (ui: React.ReactElement) => void) => {
    sesion.status = 'loading'
    rerender(<HistoryPage />)
    sesion.status = 'authenticated'
    rerender(<HistoryPage />)
  }

  it('LS31e · al pasar a otro ?intento o salir de ?intento, una relectura no vuelve a meter el intento viejo', async () => {
    parametros.actuales = 'intento=viejo'
    conViejo()
    const { rerender } = render(<HistoryPage />)
    await screen.findByRole('heading', { name: MI_PROGRESO.titulo })
    await esperarBotonDe('Lengua de Prueba')

    // Otro id (uno que sí está en la lista): la relectura trae el historial sin el viejo.
    parametros.actuales = 'intento=a1'
    rerender(<HistoryPage />)
    relectura(rerender)
    await esperarBotonDe('Álgebra de Prueba')
    await waitFor(() => expect(botonDe('Lengua de Prueba')).toBeNull())
  })

  it('LS31e · salir de ?intento tampoco lo reinserta', async () => {
    parametros.actuales = 'intento=viejo'
    conViejo()
    const { rerender } = render(<HistoryPage />)
    await screen.findByRole('heading', { name: MI_PROGRESO.titulo })
    await esperarBotonDe('Lengua de Prueba')

    parametros.actuales = ''
    rerender(<HistoryPage />)
    relectura(rerender)
    await waitFor(() => expect(botonDe('Lengua de Prueba')).toBeNull())
    await esperarBotonDe('Álgebra de Prueba')
  })

  it('LS31e · de A a B y de vuelta a A (A no está en la lista): A se vuelve a pedir y se abre', async () => {
    parametros.actuales = 'intento=viejo'
    const viejo = { ...intento('viejo', 'Lengua de Prueba', 'practico', 7, 3), completed_at: '2026-01-05T15:00:00.000Z' }
    simularRed()
    const base = globalThis.fetch as unknown as (url: string) => Promise<Response>
    let soltarPrimero: (r: Response) => void = () => {}
    let pedidos = 0
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url === '/api/quiz/attempt/viejo') {
        llamadas.push(url)
        pedidos += 1
        if (pedidos === 1) return new Promise<Response>((resolver) => { soltarPrimero = resolver })
        return new Response(JSON.stringify({ attempt: viejo, ...RESPUESTAS }))
      }
      return base(url)
    }))
    const { rerender } = render(<HistoryPage />)
    await screen.findByRole('heading', { name: MI_PROGRESO.titulo })
    await esperarBotonDe('Historia de Prueba')
    await waitFor(() => expect(pedidos).toBe(1))

    // A B (que está en la lista) con el pedido de A todavía en vuelo; llega y se descarta.
    parametros.actuales = 'intento=a1'
    rerender(<HistoryPage />)
    // Se vacían las promesas pendientes: comprueba que la respuesta vieja NO abre nada. LS136b: dentro de act, porque la respuesta llega ahí.
    await act(async () => {
      soltarPrimero(new Response(JSON.stringify({ attempt: viejo, ...RESPUESTAS })))
      await vaciarPromesas()
    })
    expect(botonDe('Lengua de Prueba')).toBeNull()

    // De vuelta a A: se pide otra vez y abre.
    parametros.actuales = 'intento=viejo'
    rerender(<HistoryPage />)
    const boton = await esperarBotonDe('Lengua de Prueba')
    await waitFor(() => expect(boton.getAttribute('aria-expanded')).toBe('true'))
    expect(pedidos).toBe(2)
  })

  it('LS31e · con ids numéricos (SERIAL en el servidor) ?intento= abre el intento, también el traído aparte', async () => {
    parametros.actuales = 'intento=2070'
    const numerico = (id: number, subject: string, fecha: string) => ({ ...intento('x', subject, 'practico', 8, 3), id, completed_at: fecha })
    const viejo = numerico(2070, 'Lengua de Prueba', '2026-01-05T15:00:00.000Z')
    simularRed({ ...HISTORIAL, attempts: [numerico(2100, 'Álgebra de Prueba', '2026-11-20T15:00:00.000Z')] })
    const base = globalThis.fetch as unknown as (url: string) => Promise<Response>
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url === '/api/quiz/attempt/2070') {
        llamadas.push(url)
        return new Response(JSON.stringify({ attempt: viejo, ...RESPUESTAS }))
      }
      return base(url)
    }))
    await dibujar()
    const boton = await esperarBotonDe('Lengua de Prueba')
    await waitFor(() => expect(boton.getAttribute('aria-expanded')).toBe('true'))
  })

  it('LS31e · con ids numéricos, un intento que sí está en la lista también abre', async () => {
    parametros.actuales = 'intento=2100'
    const reciente = { ...intento('x', 'Álgebra de Prueba', 'practico', 8, 3), id: 2100 }
    simularRed({ ...HISTORIAL, attempts: [reciente] })
    await dibujar()
    const boton = await esperarBotonDe('Álgebra de Prueba')
    await waitFor(() => expect(boton.getAttribute('aria-expanded')).toBe('true'))
  })
})

describe('/history · LS425 · «Errores que se repiten» sin ninguno', () => {
  it('dice que no hay y ofrece «Empezar a practicar» a un toque', async () => {
    simularRed({ attempts: [], mastery: [], totals: [], reinforce: [], dominados: [], aReforzar: [] })
    await dibujar()
    await userEvent.click(await screen.findByRole('tab', { name: MI_PROGRESO.pestanas.reforzar(0) }))
    expect(screen.getByText(MI_PROGRESO.sinPendientes.titulo)).toBeTruthy()
    expect(screen.getByText(MI_PROGRESO.sinPendientes.detalle)).toBeTruthy()
    const empezar = screen.getAllByRole('link', { name: MI_PROGRESO.empezar }).at(-1) as HTMLAnchorElement
    expect(empezar.getAttribute('href')).toBe('/')
  })
})

describe('/history — «Mis materias» (BX5)', () => {
  const materia = { id: 4, nombre: 'Análisis de Prueba', fechaExamen: null, temasTotal: 2, bien: 1, reforzar: 1, sinDatos: 0, flojos: ['Derivadas'], hayResultados: true, unidades: [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'Límites' }, { id: 't2', name: 'Derivadas' }] }], estados: [] }
  const conMaterias = (materias: unknown[]) =>
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.startsWith('/api/quiz/history')) return new Response(JSON.stringify(HISTORIAL))
        if (url.startsWith('/api/student/materias-progreso')) return new Response(JSON.stringify({ materias, hayMas: false }))
        if (url.startsWith('/api/subjects/meta')) return new Response(JSON.stringify({ subjects: {} }))
        return new Response('{}')
      }),
    )

  it('con materias aparece la pestaña, después de «Lo que hice», y muestra la tarjeta', async () => {
    conMaterias([materia])
    await dibujar()
    const pestana = await screen.findByRole('tab', { name: MI_PROGRESO.pestanas.materias })
    const nombres = screen.getAllByRole('tab').map((t) => t.textContent)
    expect(nombres[0]).toBe(MI_PROGRESO.pestanas.historial)
    await userEvent.click(pestana)
    expect(await screen.findByText('1 de 2 temas en Bien')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Abrir la materia/ }).getAttribute('href')).toBe('/autodidacta/4')
  })
  it('quien solo tiene materias entra por «Mis materias», primera', async () => {
    conMaterias([materia])
    render(<HistoryPage soloMaterias />)
    expect(await screen.findByText('1 de 2 temas en Bien')).toBeTruthy()
    expect(screen.getAllByRole('tab')[0].textContent).toBe(MI_PROGRESO.pestanas.materias)
  })
  it('soloMaterias con el endpoint caído cae a «Lo que hice»', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.startsWith('/api/quiz/history')) return new Response(JSON.stringify(HISTORIAL))
        if (url.startsWith('/api/student/materias-progreso')) return new Response(JSON.stringify({ error: 'x' }), { status: 500 })
        if (url.startsWith('/api/subjects/meta')) return new Response(JSON.stringify({ subjects: {} }))
        return new Response('{}')
      }),
    )
    render(<HistoryPage soloMaterias />)
    await waitFor(() => expect(screen.getByRole('tab', { name: MI_PROGRESO.pestanas.historial }).getAttribute('aria-selected')).toBe('true'))
    expect(screen.queryByRole('tab', { name: MI_PROGRESO.pestanas.materias })).toBeNull()
  })
  it('sin materias no hay pestaña y al pie de «Lo que hice» se ofrece armar una', async () => {
    conMaterias([])
    await dibujar()
    await waitFor(() => expect(document.querySelector('[data-ofrece-materia]')).not.toBeNull())
    expect(screen.queryByRole('tab', { name: MI_PROGRESO.pestanas.materias })).toBeNull()
  })
  it('si no se pueden leer las materias, el resto de la pantalla sigue igual', async () => {
    await dibujar()
    expect(screen.queryByRole('tab', { name: MI_PROGRESO.pestanas.materias })).toBeNull()
    expect(screen.getByRole('tab', { name: MI_PROGRESO.pestanas.historial })).toBeTruthy()
  })
})
