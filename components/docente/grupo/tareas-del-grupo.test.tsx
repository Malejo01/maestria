// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// LS174: sin la espera de 0 ms entre acciones de `userEvent` (cada llamada suelta crea su propia sesión con retardo).
const rapido = () => userEvent.setup({ delay: null })
import { formatScore } from '@/components/classroom-report-parts'
import { TareasDelGrupo } from './tareas-del-grupo'
import type { TareaDelInforme } from './use-informe-del-grupo'
import { PAGINA_DEL_GRUPO, ASIGNACIONES_INDIVIDUALES, vocabularioDe, SIN_DESTINATARIOS, COMPARTIR_TAREA, FECHA_DE_LA_TAREA } from '@/lib/textos'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'

/**
 * Tanda AF · AF1. Cerrar y reabrir UNA tarea, «Entregaron X de N» y «Quién falta»,
 * con el fetch simulado. Datos ficticios.
 */
const T = PAGINA_DEL_GRUPO.tareas

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: reemplazar, push: vi.fn() }),
  usePathname: () => '/teacher/grupos/4',
  useSearchParams: () => new URLSearchParams(consultaActual),
}))
let consultaActual = ''
const reemplazar = vi.hoisted(() => vi.fn())
// EQB6.2 · El diálogo de la copia, reducido a lo que importa acá: abierto muestra un botón que lo cierra.
vi.mock('@/components/share-quiz-dialog', () => ({
  ShareQuizDialog: (p: { open: boolean; onOpenChange: (abre: boolean) => void }) =>
    p.open ? <button type="button" onClick={() => p.onOpenChange(false)}>cerrar-copia</button> : null,
}))
vi.mock('./planilla-de-tarea', () => ({
  PlanillaDeTarea: (p: { sinDestinatarios?: string; tareaId: number; particular?: boolean; idTitulo?: string; abreEl?: string; vocabulario?: (t: string) => string }) => (
    <div data-sin-nadie={p.sinDestinatarios} data-abre={p.abreEl} data-planilla={p.tareaId} data-particular={String(Boolean(p.particular))} data-vocabulario={p.vocabulario?.('grupo')}>
      <h3 id={p.idTitulo}>Titulo {p.tareaId}</h3>
      <button type="button">dentro</button>
    </div>
  ),
}))

const tarea = (id: number, extra: Partial<TareaDelInforme> = {}): TareaDelInforme => ({
  id,
  title: `Tarea de prueba ${id}`,
  questionCount: 5,
  opensAt: null,
  dueAt: null,
  maxAttempts: null,
  submittedCount: 5,
  pendingCount: 2,
  attemptCount: 5,
  averageScore: 7,
  ...extra,
})

let llamadas: { url: string; init?: RequestInit }[] = []
function simularRed(extra?: (url: string) => Response | undefined) {
  llamadas = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      llamadas.push({ url, init })
      const propia = extra?.(url)
      if (propia) return propia
      // LS136 · Las tarjetas de tareas abiertas leen «en vivo»: sin una respuesta pedida por el test, esa lectura queda colgada.
      // Si contestara después de la última aserción, React avisaría de un cambio de estado fuera de act (32 avisos).
      if (url.endsWith('/en-vivo')) return new Promise<Response>(() => {})
      return new Response(JSON.stringify({ ok: true }), { status: 200 })
    }),
  )
}
const parches = () => llamadas.filter((l) => l.init?.method === 'PATCH')
const cuerpo = (l: { init?: RequestInit }) => JSON.parse(String(l.init?.body))
// LS373: los botones de cada tarea suman «: título» a su texto; el visible va primero.
const empieza = (texto: string) => new RegExp(`^${texto}`)

function dibujar(tareas: TareaDelInforme[], alCambiar = vi.fn()) {
  render(<TareasDelGrupo grupoId={4} tareas={tareas} alCambiar={alCambiar} />)
  return { alCambiar }
}

beforeEach(() => {
  reemplazar.mockClear()
  consultaActual = ''
  simularRed()
})
afterEach(async () => {
  cleanup()
  // Radix programa un timer al cerrar un diálogo: se le da un turno para que corra antes del teardown (LS8).
  if (!vi.isFakeTimers()) await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
})

describe('TareasDelGrupo — cerrar y reabrir (AF1)', () => {
  it('«Cerrar tarea» pregunta antes y no manda nada hasta confirmar', async () => {
    dibujar([tarea(10)])
    await rapido().click(screen.getByRole('button', { name: empieza(T.cerrar) }))
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByText(T.cerrarDialogo.titulo('Tarea de prueba 10'))).toBeTruthy()
    expect(parches()).toHaveLength(0)
    await rapido().click(screen.getByRole('button', { name: T.cerrarDialogo.cancelar }))
    expect(parches()).toHaveLength(0)
  })

  it('confirmar manda PATCH a la tarea con dueAt ≈ ahora, avisa y deja «Deshacer»', async () => {
    const { alCambiar } = dibujar([tarea(10)])
    const antes = Date.now()
    await rapido().click(screen.getByRole('button', { name: empieza(T.cerrar) }))
    await rapido().click(screen.getByRole('button', { name: T.cerrarDialogo.confirmar }))

    await waitFor(() => expect(parches()).toHaveLength(1))
    const [p] = parches()
    expect(p.url).toBe('/api/teacher/classrooms/4/assignments/10')
    const { dueAt } = cuerpo(p)
    expect(Math.abs(new Date(dueAt).getTime() - antes)).toBeLessThan(10_000)
    expect(await screen.findAllByText(T.cerroAviso('Tarea de prueba 10'))).toHaveLength(2) // región viva + aviso visible
    expect(screen.getByRole('button', { name: T.deshacer })).toBeTruthy()
    expect(alCambiar).toHaveBeenCalled()
  })

  it('«Deshacer» restaura la fecha límite que tenía antes', async () => {
    const previa = new Date(Date.now() + 5 * 86_400_000).toISOString()
    dibujar([tarea(10, { dueAt: previa })])
    await rapido().click(screen.getByRole('button', { name: empieza(T.cerrar) }))
    await rapido().click(screen.getByRole('button', { name: T.cerrarDialogo.confirmar }))
    await rapido().click(await screen.findByRole('button', { name: T.deshacer }))

    await waitFor(() => expect(parches()).toHaveLength(2))
    expect(cuerpo(parches()[1])).toEqual({ dueAt: previa, restaurar: true })
    expect(await screen.findAllByText(T.deshizoAviso('Tarea de prueba 10'))).toHaveLength(2)
  })

  it('«Deshacer» de una tarea que no tenía fecha manda dueAt null', async () => {
    dibujar([tarea(10, { dueAt: null })])
    await rapido().click(screen.getByRole('button', { name: empieza(T.cerrar) }))
    await rapido().click(screen.getByRole('button', { name: T.cerrarDialogo.confirmar }))
    await rapido().click(await screen.findByRole('button', { name: T.deshacer }))
    await waitFor(() => expect(parches()).toHaveLength(2))
    expect(cuerpo(parches()[1])).toEqual({ dueAt: null, restaurar: true })
  })

  it('una tarea con la fecha ya pasada muestra el chip «Cerrada» y «Reabrir», no «Cerrar tarea»', () => {
    dibujar([tarea(10, { dueAt: new Date(Date.now() - 86_400_000).toISOString() })])
    expect(screen.getByText(T.cerrada)).toBeTruthy()
    expect(screen.getByRole('button', { name: empieza(T.reabrir) })).toBeTruthy()
    expect(screen.queryByRole('button', { name: empieza(T.cerrar) })).toBeNull()
  })

  it('una tarea con fecha a futuro NO está cerrada', () => {
    dibujar([tarea(10, { dueAt: new Date(Date.now() + 86_400_000).toISOString() })])
    expect(screen.queryByText(T.cerrada)).toBeNull()
    expect(screen.getByRole('button', { name: empieza(T.cerrar) })).toBeTruthy()
  })

  it('«Reabrir» manda dueAt null y avisa', async () => {
    dibujar([tarea(10, { dueAt: new Date(Date.now() - 86_400_000).toISOString() })])
    await rapido().click(screen.getByRole('button', { name: empieza(T.reabrir) }))
    await waitFor(() => expect(parches()).toHaveLength(1))
    expect(parches()[0].url).toBe('/api/teacher/classrooms/4/assignments/10')
    expect(cuerpo(parches()[0])).toEqual({ dueAt: null })
    expect(await screen.findAllByText(T.reabrioAviso('Tarea de prueba 10'))).toHaveLength(2)
  })

  it('si el servidor falla, avisa el error, no dice que cerró y no ofrece deshacer', async () => {
    simularRed(() => new Response(JSON.stringify({ error: 'Falló de prueba' }), { status: 500 }))
    dibujar([tarea(10)])
    await rapido().click(screen.getByRole('button', { name: empieza(T.cerrar) }))
    await rapido().click(screen.getByRole('button', { name: T.cerrarDialogo.confirmar }))
    expect(await screen.findByText('Falló de prueba')).toBeTruthy()
    expect(screen.queryByText(T.cerroAviso('Tarea de prueba 10'))).toBeNull()
    expect(screen.queryByRole('button', { name: T.deshacer })).toBeNull()
  })

  it('cerrar una tarea no toca a las otras', async () => {
    dibujar([tarea(10), tarea(11)])
    const tarjeta = screen.getByText('Tarea de prueba 11').closest('li')!
    await rapido().click(within(tarjeta).getByRole('button', { name: empieza(T.cerrar) }))
    await rapido().click(screen.getByRole('button', { name: T.cerrarDialogo.confirmar }))
    await waitFor(() => expect(parches()).toHaveLength(1))
    expect(parches()[0].url).toBe('/api/teacher/classrooms/4/assignments/11')
  })
})

describe('TareasDelGrupo — «Entregaron X de N» (AF1)', () => {
  it('N es entregadas + pendientes', () => {
    dibujar([tarea(10, { submittedCount: 5, pendingCount: 2 })])
    expect(screen.getByText(T.entregaronDe(5, 7))).toBeTruthy()
  })

  it('sin pendientes: «Entregaron 7 de 7» y «Todos la entregaron.»', () => {
    dibujar([tarea(10, { submittedCount: 7, pendingCount: 0 })])
    expect(screen.getByText(T.entregaronDe(7, 7))).toBeTruthy()
    expect(screen.getByText(T.nadieFalta)).toBeTruthy()
  })

  it('un solo destinatario usa el singular', () => {
    dibujar([tarea(10, { submittedCount: 0, pendingCount: 1 })])
    expect(screen.getByText('Entregó 0 de 1')).toBeTruthy()
  })

  it('sin entregas todavía: «Entregaron 0 de 3»', () => {
    dibujar([tarea(10, { submittedCount: 0, pendingCount: 3 })])
    expect(screen.getByText('Entregaron 0 de 3')).toBeTruthy()
  })

  it('una lista vacía dice que no hay tareas', () => {
    dibujar([])
    expect(screen.getByText(T.vacio.titulo)).toBeTruthy()
  })

  it('las tareas individuales no entran en la lista del grupo', () => {
    dibujar([tarea(10), tarea(11, { individual: true, destinatario: 'Alumno Individual' })])
    expect(screen.getByText('Tarea de prueba 10')).toBeTruthy()
    expect(screen.queryAllByText(/Entregaron/)).toHaveLength(1)
  })
})

describe('TareasDelGrupo — lo que no se puede cerrar (AF1, revisión)', () => {
  const futuro = () => new Date(Date.now() + 3 * 86_400_000).toISOString()
  const pasado = () => new Date(Date.now() - 86_400_000).toISOString()

  it('un diagnóstico no ofrece «Cerrar tarea» y dice desde dónde se cierra', () => {
    dibujar([tarea(10, { tipo: 'diagnostico' })])
    expect(screen.queryByRole('button', { name: empieza(T.cerrar) })).toBeNull()
    expect(screen.queryByRole('button', { name: empieza(T.reabrir) })).toBeNull()
    expect(screen.getByText(T.seCierraDesdeDiagnosticos)).toBeTruthy()
  })

  it('un diagnóstico con la fecha ya pasada tampoco ofrece «Reabrir»', () => {
    dibujar([tarea(10, { tipo: 'diagnostico', dueAt: pasado() })])
    expect(screen.queryByRole('button', { name: empieza(T.reabrir) })).toBeNull()
    expect(screen.getByText(T.cerrada)).toBeTruthy()
  })

  it('una tarea común no muestra el aviso de los diagnósticos', () => {
    dibujar([tarea(10, { tipo: 'tarea' }), tarea(11)])
    expect(screen.queryByText(T.seCierraDesdeDiagnosticos)).toBeNull()
    expect(screen.getAllByRole('button', { name: empieza(T.cerrar) })).toHaveLength(2)
  })

  it('una tarea programada (opensAt a futuro) no ofrece «Cerrar tarea»', () => {
    dibujar([tarea(10, { opensAt: futuro() })])
    expect(screen.queryByRole('button', { name: empieza(T.cerrar) })).toBeNull()
    expect(screen.queryByRole('button', { name: empieza(T.reabrir) })).toBeNull()
    // Se puede quitar del grupo.
    expect(screen.getByRole('button', { name: empieza(T.quitar) })).toBeTruthy()
  })

  it('una tarea que ya abrió sí se puede cerrar', () => {
    dibujar([tarea(10, { opensAt: pasado() })])
    expect(screen.getByRole('button', { name: empieza(T.cerrar) })).toBeTruthy()
  })

  it('el 400 de «la fecha límite tiene que ser posterior a la de apertura» tiene texto propio', async () => {
    simularRed(() => new Response(JSON.stringify({ error: 'La fecha límite tiene que ser posterior a la de apertura', codigo: 'cierre_antes_de_apertura' }), { status: 400 }))
    dibujar([tarea(10)])
    await rapido().click(screen.getByRole('button', { name: empieza(T.cerrar) }))
    await rapido().click(screen.getByRole('button', { name: T.cerrarDialogo.confirmar }))
    expect(await screen.findByText(T.noSePudoCerrarAntesDeAbrir)).toBeTruthy()
    expect(screen.queryByText(T.cerroAviso('Tarea de prueba 10'))).toBeNull()
  })
})

describe('TareasDelGrupo — el reloj (AF1, revisión)', () => {
  afterEach(() => vi.useRealTimers())

  it('una tarea cuya fecha límite pasa mientras la pantalla está abierta pasa a «Cerrada» sin recargar', () => {
    vi.useFakeTimers()
    dibujar([tarea(10, { dueAt: new Date(Date.now() + 30_000).toISOString() })])
    expect(screen.queryByText(T.cerrada)).toBeNull()
    expect(screen.getByRole('button', { name: empieza(T.cerrar) })).toBeTruthy()
    act(() => {
      vi.advanceTimersByTime(61_000)
    })
    expect(screen.getByText(T.cerrada)).toBeTruthy()
    expect(screen.getByRole('button', { name: empieza(T.reabrir) })).toBeTruthy()
  })

  it('una tarea programada que abre mientras la pantalla está abierta pasa a poder cerrarse', () => {
    vi.useFakeTimers()
    dibujar([tarea(10, { opensAt: new Date(Date.now() + 30_000).toISOString() })])
    expect(screen.queryByRole('button', { name: empieza(T.cerrar) })).toBeNull()
    act(() => {
      vi.advanceTimersByTime(61_000)
    })
    expect(screen.getByRole('button', { name: empieza(T.cerrar) })).toBeTruthy()
  })
})

describe('TareasDelGrupo — errores sin mensaje del servidor (AF1)', () => {
  const sinMensaje = () => new Response('{}', { status: 500 })

  it('cerrar con un 500 sin mensaje muestra el texto propio, no «HTTP 500»', async () => {
    simularRed(sinMensaje)
    dibujar([tarea(10)])
    await rapido().click(screen.getByRole('button', { name: empieza(T.cerrar) }))
    await rapido().click(screen.getByRole('button', { name: T.cerrarDialogo.confirmar }))
    expect(await screen.findByText(T.noSePudoCerrar)).toBeTruthy()
    expect(screen.queryByText(/HTTP 500/)).toBeNull()
  })

  it('reabrir con un 500 sin mensaje muestra el texto propio', async () => {
    simularRed(sinMensaje)
    dibujar([tarea(10, { dueAt: new Date(Date.now() - 86_400_000).toISOString() })])
    await rapido().click(screen.getByRole('button', { name: empieza(T.reabrir) }))
    expect(await screen.findByText(T.noSePudoCerrar)).toBeTruthy()
    expect(screen.queryByText(/HTTP 500/)).toBeNull()
  })

  it('quitar con un 500 sin mensaje muestra «noSePudoQuitar» (tras confirmar)', async () => {
    simularRed(sinMensaje)
    dibujar([tarea(10)])
    await rapido().click(screen.getByRole('button', { name: empieza(T.quitar) }))
    await rapido().click(await screen.findByRole('button', { name: T.quitarDialogo.confirmar }))
    expect(await screen.findByText(T.noSePudoQuitar)).toBeTruthy()
    expect(screen.queryByText(/HTTP 500/)).toBeNull()
  })

  it('un error con mensaje del servidor se muestra tal cual', async () => {
    simularRed(() => new Response(JSON.stringify({ error: 'Mensaje de prueba' }), { status: 500 }))
    dibujar([tarea(10)])
    await rapido().click(screen.getByRole('button', { name: empieza(T.quitar) }))
    await rapido().click(await screen.findByRole('button', { name: T.quitarDialogo.confirmar }))
    expect(await screen.findByText('Mensaje de prueba')).toBeTruthy()
  })
})

describe('TareasDelGrupo — quitar una tarea pregunta antes (AF1)', () => {
  const borrados = () => llamadas.filter((l) => l.init?.method === 'DELETE')

  it('«Quitar del grupo» abre la confirmación y no manda nada todavía', async () => {
    dibujar([tarea(10)])
    await rapido().click(screen.getByRole('button', { name: empieza(T.quitar) }))
    expect(await screen.findByText(T.quitarDialogo.titulo('Tarea de prueba 10'))).toBeTruthy()
    expect(borrados()).toHaveLength(0)
  })

  it('«No quitar» cierra sin mandar nada', async () => {
    dibujar([tarea(10)])
    await rapido().click(screen.getByRole('button', { name: empieza(T.quitar) }))
    await rapido().click(await screen.findByRole('button', { name: T.quitarDialogo.cancelar }))
    await waitFor(() => expect(screen.queryByText(T.quitarDialogo.titulo('Tarea de prueba 10'))).toBeNull())
    expect(borrados()).toHaveLength(0)
  })

  it('«Sí, quitarla» manda el DELETE de ESA tarea y avisa al padre', async () => {
    const { alCambiar } = dibujar([tarea(10), tarea(11)])
    const tarjeta = screen.getByText('Tarea de prueba 11').closest('li')!
    await rapido().click(within(tarjeta).getByRole('button', { name: empieza(T.quitar) }))
    await rapido().click(await screen.findByRole('button', { name: T.quitarDialogo.confirmar }))
    await waitFor(() => expect(borrados()).toHaveLength(1))
    expect(borrados()[0].url).toBe('/api/teacher/classrooms/4/assignments/11')
    await waitFor(() => expect(alCambiar).toHaveBeenCalled())
  })

  it('el foco inicial del diálogo cae en «No quitar», no en la acción destructiva', async () => {
    dibujar([tarea(10)])
    await rapido().click(screen.getByRole('button', { name: empieza(T.quitar) }))
    const cancelar = await screen.findByRole('button', { name: T.quitarDialogo.cancelar })
    await waitFor(() => expect(document.activeElement).toBe(cancelar))
  })
})

describe('TareasDelGrupo — la presentación nueva (AF1)', () => {
  it('ya no hay un chip «N pendientes»', () => {
    dibujar([tarea(10, { submittedCount: 5, pendingCount: 2 })])
    expect(screen.queryByText(T.pendientes(2))).toBeNull()
    expect(screen.getByText(T.entregaronDe(5, 7))).toBeTruthy()
  })

  it('«Entregaron X de N» lleva el color de alerta si falta alguien y la tarea está abierta', () => {
    dibujar([tarea(10, { submittedCount: 5, pendingCount: 2 })])
    expect(screen.getByText(T.entregaronDe(5, 7)).className).toContain('flojo')
  })

  it('sin pendientes no lleva el color de alerta', () => {
    dibujar([tarea(10, { submittedCount: 7, pendingCount: 0 })])
    expect(screen.getByText(T.entregaronDe(7, 7)).className).not.toContain('flojo')
  })

  it('un diagnóstico cerrado muestra «Cerrada» y no «Se cierra desde la pestaña…»', () => {
    dibujar([tarea(10, { tipo: 'diagnostico', dueAt: new Date(Date.now() - 86_400_000).toISOString() })])
    expect(screen.getByText(T.cerrada)).toBeTruthy()
    expect(screen.queryByText(T.seCierraDesdeDiagnosticos)).toBeNull()
  })

  it('«Duplicar» y «Quitar del grupo» siguen estando', () => {
    dibujar([tarea(10, { teacherQuizId: 3 })])
    expect(screen.getByRole('button', { name: empieza(T.quitar) })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Duplicar/ })).toBeTruthy()
  })
})

describe('TareasDelGrupo — duplicar (EQB6.2)', () => {
  const filaCopia = { id: 77, title: 'Tarea de prueba 10 (copia)', questions: [] }
  function simularDuplicar() {
    let resolver!: (r: Response) => void
    const espera = new Promise<Response>((r) => (resolver = r))
    llamadas = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        llamadas.push({ url, init })
        if (url.endsWith('/duplicar')) return espera
        return url.endsWith('/en-vivo') ? new Promise<Response>(() => {}) : Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }))
      }),
    )
    return () => resolver(new Response(JSON.stringify({ quiz: filaCopia }), { status: 200 }))
  }
  const duplicados = () => llamadas.filter((l) => l.url.endsWith('/duplicar'))

  it('mientras espera: aria-disabled (no disabled), el foco queda, dice «Duplicando…» y un segundo Enter no crea otra copia', async () => {
    const responder = simularDuplicar()
    dibujar([tarea(10, { teacherQuizId: 3 })])
    const usuario = rapido()
    const boton = screen.getByRole('button', { name: /^Duplicar/ })
    boton.focus()
    await usuario.keyboard('{Enter}')
    const ocupado = await screen.findByRole('button', { name: /^Duplicando/ })
    expect(ocupado.getAttribute('aria-disabled')).toBe('true')
    expect((ocupado as HTMLButtonElement).disabled).toBe(false)
    await vaciarPromesas()
    expect(document.activeElement).toBe(ocupado)
    expect(ocupado.textContent).toBe('Duplicando…')
    expect(document.querySelector('[data-anuncio-duplicar]')?.textContent).toBe('Duplicando…')
    await usuario.keyboard('{Enter}')
    await usuario.click(ocupado)
    expect(duplicados()).toHaveLength(1)
    await act(async () => responder())
    await waitFor(() => expect(screen.getByRole('button', { name: 'cerrar-copia' })).toBeTruthy())
    expect(duplicados()).toHaveLength(1)
  })

  it('con otra acción en curso sobre esa tarea, «Duplicar» no hace nada', async () => {
    llamadas = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        llamadas.push({ url, init })
        return init?.method === 'PATCH' || url.endsWith('/en-vivo') ? new Promise<Response>(() => {}) : Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }))
      }),
    )
    dibujar([tarea(10, { teacherQuizId: 3, dueAt: '2020-01-01T00:00:00.000Z' })])
    const usuario = rapido()
    await usuario.click(screen.getByRole('button', { name: empieza(T.reabrir) }))
    const boton = screen.getByRole('button', { name: /^Duplicar/ })
    expect(boton.getAttribute('aria-disabled')).toBe('true')
    await usuario.click(boton)
    expect(duplicados()).toHaveLength(0)
  })

  it('al cerrar el diálogo, el foco vuelve a «Duplicar» de la tarea original', async () => {
    const responder = simularDuplicar()
    dibujar([tarea(10, { teacherQuizId: 3 })])
    const usuario = rapido()
    await usuario.click(screen.getByRole('button', { name: /^Duplicar/ }))
    await act(async () => responder())
    await usuario.click(await screen.findByRole('button', { name: 'cerrar-copia' }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Duplicar/ })))
  })
})

describe('TareasDelGrupo — AO7: En vivo encontrable', () => {
  const enVivoConAlguien = (url: string) =>
    url.endsWith('/en-vivo')
      ? new Response(
          JSON.stringify({
            tipo: 'tarea',
            conProgreso: true,
            preguntas: [],
            alumnos: [{ userId: 'u', nombre: 'Ana', estado: 'rindiendo', intento: 1, casillas: [], abierta: null, ultimaActividad: null }],
          }),
          { status: 200, headers: { ETag: '"1"' } },
        )
      : undefined

  it('EQB9.3 · el botón dice «Ver quién la hizo» en la abierta, la cerrada y la programada', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-22T15:00:00.000Z'))
    dibujar([tarea(10), tarea(11, { dueAt: '2020-01-01T10:00:00.000Z' }), tarea(12, { opensAt: '2026-12-25T15:00:00.000Z' })])
    expect(screen.getAllByRole('button', { name: empieza(T.verQuienes) })).toHaveLength(3)
    vi.useRealTimers()
  })

  it('EQB9.3 · la programada muestra «Abre el 25/12», sin «Entregaron 0 de N» ni «Quién falta»; la abierta y la cerrada, como antes', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-22T15:00:00.000Z'))
    dibujar([
      tarea(10, { submittedCount: 0, pendingCount: 24 }),
      tarea(11, { submittedCount: 3, pendingCount: 1, dueAt: '2020-01-01T10:00:00.000Z' }),
      tarea(12, { submittedCount: 0, pendingCount: 24, opensAt: '2026-12-25T15:00:00.000Z' }),
    ])
    const tarjeta = (n: number) => screen.getByText(`Tarea de prueba ${n}`).closest('li') as HTMLElement
    expect(within(tarjeta(12)).getByText(T.programadaAbre('25/12')).className).toContain('bg-superficie-suave')
    expect(within(tarjeta(12)).queryByText(T.entregaronDe(0, 24))).toBeNull()
    expect(within(tarjeta(12)).queryByText(T.quienFalta(24))).toBeNull()
    // Abierta: la alarma de siempre y «Quién falta».
    expect(within(tarjeta(10)).getByText(T.entregaronDe(0, 24)).className).toContain('text-flojo')
    expect(within(tarjeta(10)).getByText(T.quienFalta(24))).toBeTruthy()
    // Cerrada: sin alarma y con su «Cerrada».
    expect(within(tarjeta(11)).getByText(T.entregaronDe(3, 4)).className).not.toContain('text-flojo')
    expect(within(tarjeta(11)).getByText(T.cerrada)).toBeTruthy()
    vi.useRealTimers()
  })

  it('con alguien rindiendo, la tarjeta de la tarea abierta muestra «● 1 rindiendo ahora»; la cerrada no lo busca', async () => {
    simularRed(enVivoConAlguien)
    dibujar([tarea(10), tarea(11, { dueAt: '2020-01-01T10:00:00.000Z' })])
    expect(await screen.findByRole('button', { name: T.rindiendoAhora(1) })).toBeTruthy()
    const urls = llamadas.map((l) => l.url).filter((u) => u.endsWith('/en-vivo'))
    expect(urls).toEqual(['/api/teacher/classrooms/4/assignments/10/en-vivo'])
  })

  it('CA3 · con alguien rindiendo, «1 rindiendo ahora» va antes del título y de las tarjetas', async () => {
    simularRed(enVivoConAlguien)
    dibujar([tarea(10)])
    const pastilla = await screen.findByRole('button', { name: T.rindiendoAhora(1) })
    const titulo = screen.getByRole('heading', { name: T.titulo })
    expect(pastilla.compareDocumentPosition(titulo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(pastilla.closest('[data-rindiendo-arriba]')).toBeTruthy()
  })

  it('sin nadie rindiendo no dibuja la pastilla', async () => {
    simularRed()
    dibujar([tarea(10)])
    await waitFor(() => expect(llamadas.length).toBeGreaterThan(0))
    expect(screen.queryByRole('button', { name: /rindiendo ahora/ })).toBeNull()
  })

  it('en una tarea cerrada, «Quién falta» no ofrece «Recordarle» y dice que se cerró', async () => {
    simularRed((url) =>
      url.endsWith('/assignments/11')
        ? new Response(JSON.stringify({ alumnos: [{ memberId: 1, userId: 'a', nombre: 'Ana Falta', verificado: true, intentos: 0, mejor: null, promedio: null, ultimo: null }] }))
        : undefined,
    )
    render(<TareasDelGrupo grupoId={4} codigo="ABC123" tareas={[tarea(11, { dueAt: '2020-11-29T15:00:00.000Z', pendingCount: 1 })]} alCambiar={vi.fn()} />)
    await rapido().click(screen.getByRole('button', { name: T.quienFalta(1) }))
    expect(await screen.findByText(/Ana Falta/)).toBeTruthy()
    expect(screen.getByText(/Se cerró el 29\/11/)).toBeTruthy()
    expect(screen.queryByText(/Recordarle/)).toBeNull()
  })
})

describe('TareasDelGrupo — LS118 · el aviso se anuncia en una región que ya estaba', () => {
  it('la región viva existe antes del aviso y el texto entra en el mismo nodo', async () => {
    dibujar([tarea(10)])
    const region = document.querySelector('[data-anuncio]') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    expect(region.textContent).toBe('')
    await rapido().click(screen.getByRole('button', { name: empieza(T.cerrar) }))
    await rapido().click(screen.getByRole('button', { name: T.cerrarDialogo.confirmar }))
    await waitFor(() => expect(region.textContent).toBe(T.cerroAviso('Tarea de prueba 10')))
    expect(document.querySelector('[data-anuncio]')).toBe(region)
  })
})

describe('TareasDelGrupo — ancho de las tarjetas (CE7b)', () => {
  it('todas las tarjetas son iguales: ninguna ocupa toda la fila', () => {
    dibujar([tarea(10), tarea(11), tarea(12)])
    const tarjetas = screen.getAllByText(/^Tarea de prueba/).map((t) => t.closest('li'))
    expect(tarjetas).toHaveLength(3)
    for (const li of tarjetas) expect(li?.className).not.toContain('grid-column')
    expect(tarjetas[0]?.parentElement?.className).toContain('auto-fit')
  })
})

describe('TareasDelGrupo · EQB1.2 · docente particular y «Ver quién la hizo»', () => {
  const P = T.particular

  it('el particular no lee «grupo» en la tarjeta ni en el diálogo de quitar; el curso, igual que antes', async () => {
    render(<TareasDelGrupo grupoId={4} tareas={[tarea(10, { teacherQuizId: 3 })]} alCambiar={vi.fn()} particular />)
    expect(screen.getByRole('heading', { name: P.titulo })).toBeTruthy()
    expect(screen.getByRole('button', { name: empieza(P.quitar) })).toBeTruthy()
    expect(screen.getByRole('button', { name: empieza(P.duplicar) })).toBeTruthy()
    await rapido().click(screen.getByRole('button', { name: empieza(P.quitar) }))
    expect(screen.getByText(P.quitarTitulo('Tarea de prueba 10'))).toBeTruthy()
    expect(screen.getByText(P.quitarDetalle)).toBeTruthy()
    for (const texto of [P.titulo, P.quitar, P.duplicar, P.quitarDetalle]) expect(texto).not.toMatch(/grupo/i)
    cleanup()
    dibujar([tarea(10, { teacherQuizId: 3 })])
    expect(screen.getByRole('heading', { name: T.titulo })).toBeTruthy()
    expect(screen.getByRole('button', { name: empieza(T.quitar) })).toBeTruthy()
  })

  it('?tareaDe=<tarea guardada> abre «Quién hizo» de la asignación que le corresponde, y se lo pasa como particular', () => {
    consultaActual = 'tareaDe=3'
    render(<TareasDelGrupo grupoId={4} tareas={[tarea(10, { teacherQuizId: 2 }), tarea(11, { teacherQuizId: 3 })]} alCambiar={vi.fn()} particular />)
    const planilla = document.querySelector('[data-planilla]')
    expect(planilla?.getAttribute('data-planilla')).toBe('11')
    expect(planilla?.getAttribute('data-particular')).toBe('true')
    expect(document.querySelectorAll('[data-planilla]')).toHaveLength(1)
  })

  it('una tarea armada para un solo alumno también abre su planilla con ?tareaDe=', () => {
    consultaActual = 'tareaDe=3'
    render(<TareasDelGrupo grupoId={4} tareas={[tarea(12, { teacherQuizId: 3, individual: true, destinatario: 'Lucía' })]} alCambiar={vi.fn()} particular />)
    expect(document.querySelector('[data-planilla]')?.getAttribute('data-planilla')).toBe('12')
  })

  it('«Ocultar» quita `tarea` y `tareaDe` de la URL: la planilla no se reabre sola', async () => {
    consultaActual = 'pesta%C3%B1a=tareas&tareaDe=3'
    render(<TareasDelGrupo grupoId={4} tareas={[tarea(11, { teacherQuizId: 3 })]} alCambiar={vi.fn()} particular />)
    await rapido().click(screen.getByRole('button', { name: empieza(T.ocultarQuienes) }))
    const destino = String(reemplazar.mock.calls[0][0])
    expect(destino).not.toContain('tareaDe')
    expect(destino).not.toContain('tarea=')
  })

  it('abrir otra con `tarea=` no deja el `tareaDe` anterior', async () => {
    consultaActual = 'tareaDe=3'
    render(<TareasDelGrupo grupoId={4} tareas={[tarea(11, { teacherQuizId: 3 }), tarea(12, { teacherQuizId: 4 })]} alCambiar={vi.fn()} particular />)
    await rapido().click(screen.getByRole('button', { name: new RegExp(`^${T.verQuienes}: Tarea de prueba 12`) }))
    const destino = String(reemplazar.mock.calls[0][0])
    expect(destino).toContain('tarea=12')
    expect(destino).not.toContain('tareaDe')
  })

  it('la planilla de una tarea individual también tiene «Ocultar»', async () => {
    consultaActual = 'tareaDe=3'
    render(<TareasDelGrupo grupoId={4} tareas={[tarea(12, { teacherQuizId: 3, individual: true, destinatario: 'Lucía' })]} alCambiar={vi.fn()} particular />)
    await rapido().click(screen.getByRole('button', { name: empieza(T.ocultarQuienes) }))
    expect(String(reemplazar.mock.calls[0][0])).not.toContain('tareaDe')
  })
})

describe('TareasDelGrupo · EQB2.2 · la planilla abierta ocupa todo el ancho', () => {
  it('no queda dentro de una tarjeta de la grilla: va debajo, a todo el ancho', () => {
    consultaActual = 'tarea=11'
    render(<TareasDelGrupo grupoId={4} tareas={[tarea(10), tarea(11)]} alCambiar={vi.fn()} />)
    const planilla = document.querySelector('[data-planilla="11"]')!
    expect(planilla.closest('li')).toBeNull()
    const region = planilla.closest('[data-planilla-abierta]')!
    expect(region.getAttribute('tabindex')).toBe('-1')
    expect(region.previousElementSibling?.tagName).toBe('UL')
    expect(screen.getByRole('button', { name: /^Ocultar/ }).getAttribute('aria-controls')).toBe(region.id)
    expect(document.querySelectorAll('[data-planilla]')).toHaveLength(1)
  })
})

describe('TareasDelGrupo · EQB6.3b · H06 · la región se nombra y Escape oculta', () => {
  it('el grupo: aria-labelledby apunta al h3 de la planilla, también al cambiar de tarea', () => {
    consultaActual = 'tarea=10'
    const { rerender } = render(<TareasDelGrupo grupoId={4} tareas={[tarea(10), tarea(11)]} alCambiar={vi.fn()} />)
    const region = () => document.querySelector('[data-planilla-abierta]') as HTMLElement
    expect(region().getAttribute('aria-labelledby')).toBe(document.querySelector('[data-planilla="10"] h3')!.id)
    consultaActual = 'tarea=11'
    rerender(<TareasDelGrupo grupoId={4} tareas={[tarea(10), tarea(11)]} alCambiar={vi.fn()} />)
    expect(region().getAttribute('aria-labelledby')).toBe(document.querySelector('[data-planilla="11"] h3')!.id)
    expect(document.querySelector('[data-planilla="11"] h3')!.textContent).toBe('Titulo 11')
  })

  it('el grupo: Escape dentro de la planilla la oculta y devuelve el foco a «Ocultar»', async () => {
    reemplazar.mockClear()
    consultaActual = 'tarea=11'
    render(<TareasDelGrupo grupoId={4} tareas={[tarea(10), tarea(11)]} alCambiar={vi.fn()} />)
    const dentro = screen.getByRole('button', { name: 'dentro' })
    dentro.focus()
    await rapido().keyboard('{Escape}')
    expect(String(reemplazar.mock.calls[0][0])).not.toContain('tarea=')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Ocultar/ }))
  })

  it('Escape que viene de un menú o diálogo abierto no oculta la planilla', async () => {
    reemplazar.mockClear()
    consultaActual = 'tarea=11'
    render(<TareasDelGrupo grupoId={4} tareas={[tarea(10), tarea(11)]} alCambiar={vi.fn()} />)
    const menu = document.createElement('div')
    menu.setAttribute('role', 'menu')
    const item = document.createElement('button')
    menu.appendChild(item)
    document.querySelector('[data-planilla="11"]')!.appendChild(menu)
    item.focus()
    await rapido().keyboard('{Escape}')
    expect(reemplazar).not.toHaveBeenCalled()
  })

  it('el individual: región con aria-labelledby, y Escape oculta y devuelve el foco a «Ocultar»', async () => {
    reemplazar.mockClear()
    consultaActual = 'tareaDe=3'
    render(<TareasDelGrupo grupoId={4} tareas={[tarea(12, { teacherQuizId: 3, individual: true, destinatario: 'Lucía' })]} alCambiar={vi.fn()} particular />)
    const region = screen.getByRole('region')
    expect(region.getAttribute('aria-labelledby')).toBe(document.querySelector('[data-planilla="12"] h3')!.id)
    screen.getByRole('button', { name: 'dentro' }).focus()
    await rapido().keyboard('{Escape}')
    expect(String(reemplazar.mock.calls[0][0])).not.toContain('tareaDe')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Ocultar/ }))
  })
})

describe('TareasDelGrupo · EQB14.1 · la planilla sabe si la tarea todavía no abrió', () => {
  beforeEach(() => simularRed())

  it('a la programada le pasa la fecha de apertura; a la abierta, nada', () => {
    consultaActual = 'tarea=12'
    dibujar([tarea(12, { opensAt: '2099-12-25T15:00:00.000Z' })])
    expect(document.querySelector('[data-planilla="12"]')!.getAttribute('data-abre')).toBe('25/12')
    cleanup()
    dibujar([tarea(12, { opensAt: '2020-01-01T15:00:00.000Z' })])
    expect(document.querySelector('[data-planilla="12"]')!.hasAttribute('data-abre')).toBe(false)
    consultaActual = ''
  })
})

describe('TareasDelGrupo · EQB18.3, en curso se dice «curso»', () => {
  it('curso: el título habla del curso', () => {
    render(<TareasDelGrupo grupoId={4} tareas={[tarea(10, { teacherQuizId: 3 })]} alCambiar={vi.fn()} vocabulario={vocabularioDe('curso')} />)
    expect(screen.getByRole('heading', { name: 'Lo que le mandaste al curso' })).toBeTruthy()
    expect(screen.queryByText(/grupo/i)).toBeNull()
  })

  it('sin plan leído: el texto de siempre', () => {
    render(<TareasDelGrupo grupoId={4} tareas={[tarea(10, { teacherQuizId: 3 })]} alCambiar={vi.fn()} />)
    expect(screen.getByRole('heading', { name: T.titulo })).toBeTruthy()
  })

  it('solo para un alumno: la descripción dice lo que lista', () => {
    render(<TareasDelGrupo grupoId={4} tareas={[tarea(12, { teacherQuizId: 3, individual: true, destinatario: 'Lucía' })]} alCambiar={vi.fn()} particular />)
    const detalle = screen.getByText(ASIGNACIONES_INDIVIDUALES.detalle)
    expect(detalle.textContent).not.toMatch(/grupo|diagn/i)
  })
})

describe('TareasDelGrupo · EQB18.3b, en curso', () => {
  it('le pasa «curso» a «Quién hizo»', async () => {
    consultaActual = 'tarea=10'
    render(<TareasDelGrupo grupoId={4} tareas={[tarea(10)]} alCambiar={vi.fn()} vocabulario={vocabularioDe('curso')} />)
    await waitFor(() => expect(document.querySelector('[data-planilla]')?.getAttribute('data-vocabulario')).toBe('curso'))
  })

  it('el cierre de una que no abrió dice «quitala del curso»', async () => {
    simularRed(() => new Response(JSON.stringify({ error: 'x', codigo: 'cierre_antes_de_apertura' }), { status: 400 }))
    render(<TareasDelGrupo grupoId={4} tareas={[tarea(10)]} alCambiar={vi.fn()} vocabulario={vocabularioDe('curso')} />)
    await rapido().click(screen.getByRole('button', { name: new RegExp(`^${T.cerrar}`) }))
    await rapido().click(screen.getByRole('button', { name: T.cerrarDialogo.confirmar }))
    expect(await screen.findByText(/quitala del curso\./)).toBeTruthy()
  })
})

describe('TareasDelGrupo — EQB24.1', () => {
  it('sin promedio ni fechas no hay filas con «—»', () => {
    dibujar([tarea(1, { averageScore: null, opensAt: null, dueAt: null })])
    expect(document.body.textContent).not.toContain('—')
    expect(screen.getByText(T.intentos(null, 5))).toBeTruthy()
  })

  it('con hueco, el panel abierto se dibuja ahí y recibe el foco', () => {
    consultaActual = 'tarea=1'
    const hueco = document.body.appendChild(document.createElement('div'))
    render(<TareasDelGrupo grupoId={4} tareas={[tarea(1)]} alCambiar={vi.fn()} huecoDeQuienHizo={hueco} />)
    const panel = hueco.querySelector<HTMLElement>('[role="region"]')
    expect(panel).toBeTruthy()
    expect(document.activeElement).toBe(panel)
    hueco.remove()
  })
})

describe('TareasDelGrupo · EQB27.2b · vacío sin alumnos', () => {
  it.each([
    [true, false],
    [false, true],
  ])('mandarSecundario=%s: «Mandar tarea» es principal: %s', (mandarSecundario, principal) => {
    render(<TareasDelGrupo grupoId={4} tareas={[]} alCambiar={vi.fn()} alMandarTarea={vi.fn()} mandarSecundario={mandarSecundario} />)
    expect(screen.getByRole('button', { name: T.vacio.mandar }).className.split(' ').includes('bg-accion')).toBe(principal)
  })
})

describe('TareasDelGrupo · EQB29.1: una tarea en un curso sin alumnos', () => {
  const sinAlumnos = tarea(10, { submittedCount: 0, pendingCount: 0, attemptCount: 0, averageScore: null })

  it('en curso lo dice, sin «0 de 0» ni «Todos la entregaron»', () => {
    render(<TareasDelGrupo grupoId={4} tareas={[sinAlumnos]} alCambiar={vi.fn()} vocabulario={vocabularioDe('curso')} />)
    expect(screen.getByText('Todavía no hay alumnos en este curso.')).toBeTruthy()
    expect(screen.queryByText(T.entregaronDe(0, 0))).toBeNull()
    expect(screen.queryByText(T.nadieFalta)).toBeNull()
  })

  it('la particular no habla de curso ni de grupo', () => {
    render(<TareasDelGrupo grupoId={4} tareas={[sinAlumnos]} alCambiar={vi.fn()} particular />)
    expect(screen.getByText(SIN_DESTINATARIOS.particular)).toBeTruthy()
    expect(screen.queryByText(T.nadieFalta)).toBeNull()
  })

  it('con alumnos que ya entregaron todos, sigue igual', () => {
    dibujar([tarea(10, { submittedCount: 3, pendingCount: 0 })])
    expect(screen.getByText(T.entregaronDe(3, 3))).toBeTruthy()
    expect(screen.getByText(T.nadieFalta)).toBeTruthy()
  })
})

describe('TareasDelGrupo · EQB29.1b: la mandaste a alumnos elegidos que ya se fueron', () => {
  const paraVarios = tarea(10, { deVarios: true, submittedCount: 0, pendingCount: 0, attemptCount: 0, averageScore: null })
  const curso = vocabularioDe('curso')

  it('con otros alumnos en el curso no dice que no hay alumnos', () => {
    render(<TareasDelGrupo grupoId={4} tareas={[paraVarios]} alCambiar={vi.fn()} vocabulario={curso} hayAlumnos />)
    expect(screen.getByText('Los alumnos a los que la mandaste ya no están en este curso.')).toBeTruthy()
    expect(screen.queryByText(SIN_DESTINATARIOS.grupo(curso))).toBeNull()
  })

  it('con el curso vacío queda como estaba', () => {
    render(<TareasDelGrupo grupoId={4} tareas={[paraVarios]} alCambiar={vi.fn()} vocabulario={curso} hayAlumnos={false} />)
    expect(screen.getByText(SIN_DESTINATARIOS.grupo(curso))).toBeTruthy()
  })
})

describe('TareasDelGrupo · EQB30.2: la planilla sabe qué decir sin destinatarios', () => {
  const vacia = tarea(10, { submittedCount: 0, pendingCount: 0, attemptCount: 0, averageScore: null })
  const texto = () => document.querySelector('[data-planilla="10"]')?.getAttribute('data-sin-nadie')

  it.each([
    [false, 'Todavía no hay alumnos en este curso.'],
    [true, SIN_DESTINATARIOS.particular],
  ])('particular=%s', (particular, esperado) => {
    consultaActual = 'tarea=10'
    render(<TareasDelGrupo grupoId={4} tareas={[vacia]} alCambiar={vi.fn()} particular={particular} vocabulario={vocabularioDe('curso')} />)
    expect(texto()).toBe(esperado)
  })
})

describe('TareasDelGrupo · EQB36.3c: el alumno ya no está, pero la tarea se puede manejar', () => {
  const marcada = (id: number, extra: Partial<TareaDelInforme>) =>
    tarea(id, { submittedCount: 0, pendingCount: 0, attemptCount: 0, averageScore: null, sinDestinatariosActivos: true, ...extra })
  const curso = vocabularioDe('curso')

  it('la de varios lo dice y conserva cerrar, quitar y ver quién, también con el curso vacío', () => {
    render(<TareasDelGrupo grupoId={4} tareas={[marcada(10, { deVarios: true })]} alCambiar={vi.fn()} vocabulario={curso} />)
    expect(screen.getByText('Los alumnos ya no están en el curso.')).toBeTruthy()
    expect(screen.queryByText(T.entregaronDe(0, 0))).toBeNull()
    for (const boton of ['Cerrar', 'Quitar', T.verQuienes]) expect(screen.getByRole('button', { name: empieza(boton) })).toBeTruthy()
  })

  it('la suelta no dice «Pendiente» y «Ver quién la hizo» abre, con el mismo texto', () => {
    consultaActual = 'tarea=11'
    const { container } = render(<TareasDelGrupo grupoId={4} tareas={[marcada(11, { individual: true, destinatario: 'Beto' })]} alCambiar={vi.fn()} vocabulario={curso} hayAlumnos />)
    expect(screen.getByText('El alumno ya no está en el curso.')).toBeTruthy()
    expect(screen.queryByText(ASIGNACIONES_INDIVIDUALES.pendiente)).toBeNull()
    expect(container.querySelector('[data-planilla="11"]')?.getAttribute('data-sin-nadie')).toBe('El alumno ya no está en el curso.')
  })

  it('EQB36.3d · programada y sin nadie: dice que no están, no «Programada, abre…»', () => {
    const opensAt = new Date(Date.now() + 7 * 86_400_000).toISOString()
    render(<TareasDelGrupo grupoId={4} tareas={[marcada(10, { deVarios: true, opensAt })]} alCambiar={vi.fn()} vocabulario={curso} hayAlumnos />)
    expect(screen.getByText('Los alumnos ya no están en el curso.')).toBeTruthy()
  })

  it('la particular no habla de curso ni de grupo', () => {
    render(<TareasDelGrupo grupoId={4} tareas={[marcada(11, { individual: true }), marcada(10, { deVarios: true })]} alCambiar={vi.fn()} particular />)
    expect(screen.getByText('El alumno ya no está.')).toBeTruthy()
    expect(screen.getByText('Los alumnos ya no están.')).toBeTruthy()
  })
})

describe('TareasDelGrupo · EQB38.1: mandada a una sola persona que ya no está, en singular', () => {
  const unaSola = (elegidos: number) => tarea(10, { deVarios: true, destinatariosElegidos: elegidos, submittedCount: 0, pendingCount: 0, attemptCount: 0, averageScore: null, sinDestinatariosActivos: true })

  it.each([
    [1, false, 'El alumno ya no está en el curso.'],
    [1, true, 'El alumno ya no está.'],
    [2, false, 'Los alumnos ya no están en el curso.'],
    [2, true, 'Los alumnos ya no están.'],
  ])('con %i elegido(s), particular=%s', (elegidos, particular, texto) => {
    render(<TareasDelGrupo grupoId={4} tareas={[unaSola(elegidos)]} alCambiar={vi.fn()} vocabulario={vocabularioDe('curso')} particular={particular} />)
    expect(screen.getByText(texto)).toBeTruthy()
  })
})

describe('TareasDelGrupo · EQC8.2 · solo faltan los que llegaron tarde', () => {
  it('no dice que no la recibe nadie ni que todos la entregaron', () => {
    simularRed()
    render(<TareasDelGrupo grupoId={4} tareas={[tarea(10, { submittedCount: 0, pendingCount: 0, lateCount: 2, dueAt: '2020-01-01T10:00:00.000Z' })]} alCambiar={vi.fn()} />)
    expect(document.querySelector('[data-sin-destinatarios]')).toBeNull()
    expect(screen.queryByText(T.entregaronDe(0, 0))).toBeNull()
    expect(screen.getByRole('button', { name: T.entraronDespues(2) })).toBeTruthy()
  })
})

describe('EQB40.1 · el promedio de la tarjeta con respuestas sin corregir', () => {
  it('lo dice al lado del promedio; sin pendientes, como antes', () => {
    dibujar([tarea(10, { porCorregir: 3 }), tarea(11)])
    expect(screen.getAllByText(/por corregir/)).toHaveLength(1)
    expect(screen.getByText(/faltan 3 por corregir/).textContent).toBe(T.promedio(formatScore(7)) + ' · faltan 3 por corregir')
  })
})

describe('TareasDelGrupo — «Cambiar la fecha» (EQC12.1)', () => {
  const F = FECHA_DE_LA_TAREA
  const enDias = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()
  const boton = () => screen.getByRole('button', { name: empieza(F.cambiar) })
  const campo = () => screen.getByLabelText(COMPARTIR_TAREA.mandar.hasta) as HTMLInputElement
  const guardar = () => screen.getByRole('button', { name: F.guardar }) as HTMLButtonElement
  const local = (dias: number) => {
    const d = new Date(Date.now() + dias * 86_400_000)
    const dos = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T23:59`
  }

  it('manda el PATCH con la fecha elegida, avisa, relee y el foco vuelve al botón', async () => {
    const { alCambiar } = dibujar([tarea(10, { dueAt: enDias(3) })])
    await rapido().click(boton())
    expect(screen.getByRole('dialog').textContent).toContain(F.titulo('Tarea de prueba 10'))
    fireEvent.change(campo(), { target: { value: local(5) } })
    await rapido().click(guardar())
    await waitFor(() => expect(parches()).toHaveLength(1))
    expect(cuerpo(parches()[0])).toEqual({ dueAt: new Date(local(5)).toISOString() })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(alCambiar).toHaveBeenCalled()
    expect(screen.getAllByText(/ahora es hasta el/)).toHaveLength(2)
    await waitFor(() => expect(document.activeElement).toBe(boton()))
  })

  it('una fecha que ya pasó no se manda', async () => {
    dibujar([tarea(10)])
    await rapido().click(boton())
    fireEvent.change(campo(), { target: { value: local(-1) } })
    expect(screen.getByText(F.yaPaso)).toBeTruthy()
    expect(guardar().disabled).toBe(true)
  })

  it('con el año a medio escribir no dice que ya pasó (el botón sigue apagado)', async () => {
    dibujar([tarea(10)])
    await rapido().click(boton())
    for (const anio of ['0002', '0020', '0202']) {
      fireEvent.change(campo(), { target: { value: `${anio}-12-26T10:00` } })
      expect(screen.queryByText(F.yaPaso)).toBeNull()
      expect(guardar().disabled).toBe(true)
    }
  })

  it('en una cerrada dice que se vuelve a abrir, con «curso» si corresponde', async () => {
    render(<TareasDelGrupo grupoId={4} tareas={[tarea(10, { dueAt: enDias(-2) })]} alCambiar={vi.fn()} vocabulario={vocabularioDe('curso')} />)
    await rapido().click(boton())
    expect(screen.getByRole('dialog').textContent).toContain('se vuelve a abrir para el curso')
    expect(campo().value).toBe('')
  })

  it('si falla, el diálogo queda con el error y se puede reintentar', async () => {
    simularRed((url) => (url.endsWith('/assignments/10') ? new Response(JSON.stringify({ error: 'Se cayó' }), { status: 500 }) : undefined))
    dibujar([tarea(10)])
    await rapido().click(boton())
    fireEvent.change(campo(), { target: { value: local(5) } })
    await rapido().click(guardar())
    const alerta = await screen.findByRole('alert')
    expect(screen.getByRole('dialog').contains(alerta)).toBe(true)
    expect(alerta.textContent).toContain('Se cayó')
    expect(guardar().disabled).toBe(false)
  })

  it('un diagnóstico no lo ofrece (se maneja desde Diagnósticos)', () => {
    dibujar([tarea(10, { tipo: 'diagnostico' })])
    expect(screen.queryByRole('button', { name: empieza(F.cambiar) })).toBeNull()
  })
})

describe('TareasDelGrupo — el diagnóstico no lleva nota (EQC13.1)', () => {
  it('su tarjeta no muestra promedio; la de una tarea, sí', () => {
    dibujar([tarea(10, { tipo: 'diagnostico', averageScore: 10 })])
    expect(screen.queryByText(/Promedio/)).toBeNull()
    cleanup()
    dibujar([tarea(11, { averageScore: 10 })])
    expect(screen.getByText(/Promedio/)).toBeTruthy()
  })
})
