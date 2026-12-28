// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'docente-1', role: 'DOCENTE' } }, status: 'authenticated' }) }))
import { Correcciones } from './correcciones'
import { FiltroDeAlumno } from './filtro-de-revision'
import { CortasParaRevisar } from './cortas-para-revisar'
import { AnclasDeCorrecciones } from './anclas-de-correcciones'
import { CuentasDeCorrecciones, PendientesDelAlumno } from './pendientes-del-alumno'
import { notaEnPantalla } from '@/lib/nota'
import { CORTAS_REVISADAS, ENSAYO, REVISION_DEL_ALUMNO } from '@/lib/textos'
import type { EnsayoParaCorregir } from '@/lib/correcciones-server'
import type { CortaParaRevisar } from '@/lib/cortas-revisadas-server'

/** L17-a · Corregir sin dar por terminada la tarea antes de tiempo. */
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const sugerencia = { criterios: [{ criterio: 'Claridad', nivel: 'logrado', devolucion: '' }], nota: 8, devolucion: '' }
const ensayo = (id: number, cambios: Partial<EnsayoParaCorregir> = {}): EnsayoParaCorregir => ({
  respuestaId: id,
  intentoId: 1,
  alumnoId: 'ana-1',
  cortasEnEspera: 0,
  alumno: 'Ana',
  grupo: 'Grupo',
  grupoId: 1,
  tareaId: 7,
  tarea: 'Tarea',
  consigna: `Explicá ${id}`,
  guia: '',
  rubrica: [{ criterio: 'Claridad' }] as never,
  respuesta: 'Texto',
  materia: 'Historia',
  sugerencia: sugerencia as never,
  respondidaEl: '2026-12-27T00:00:00.000Z',
  ...cambios,
})

const corta = {
  respuestaId: 50,
  intentoId: 1,
  alumno: 'Ana',
  grupo: 'Grupo',
  tarea: 'Tarea',
  consigna: '¿Cuándo?',
  respuesta: '1810',
  aceptadas: [],
  ia: { isCorrect: false, feedback: 'No' },
  estado: 'mal',
  correcta: false,
  marca: null,
} as unknown as CortaParaRevisar

const responder = () => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, nota: 8 }), { status: 200, headers: { 'Content-Type': 'application/json' } })))
const aviso = () => document.querySelector('[data-aviso-de-correccion]')?.textContent
const confirmarLaPrimera = () => fireEvent.click(screen.getAllByRole('button', { name: /^Confirmar/ })[0])
const ficha = { href: '/teacher/alumnos/ana-1', nombre: 'Ana' }
const volver = () => screen.queryAllByRole('link', { name: REVISION_DEL_ALUMNO.volverALaFicha('Ana') })
const titulo = () => document.querySelector('[data-filtro-de-revision] h2')?.textContent

describe('L17-a · el aviso al confirmar', () => {
  it('con 2 largas de la misma tarea: primero parcial, después el de siempre', async () => {
    responder()
    render(<Correcciones inicial={[ensayo(1), ensayo(2)]} />)
    confirmarLaPrimera()
    await waitFor(() => expect(aviso()).toBe('Guardada. Todavía falta 1 respuesta de Ana en esta tarea: la nota puede cambiar.'))
    confirmarLaPrimera()
    await waitFor(() => expect(aviso()).toBe(ENSAYO.correcciones.confirmadaConNota('Ana', notaEnPantalla(8))))
  })

  it('en plural', () => {
    expect(ENSAYO.correcciones.faltanDelAlumno(2, 'Ana')).toBe('Guardada. Todavía faltan 2 respuestas de Ana en esta tarea: la nota puede cambiar.')
  })

  it('lo pendiente de otra tarea o de otro alumno no lo hace parcial', async () => {
    responder()
    render(<Correcciones inicial={[ensayo(1), ensayo(2, { tareaId: 8, intentoId: 2 }), ensayo(3, { alumno: 'Beto', alumnoId: 'beto', intentoId: 3 })]} />)
    confirmarLaPrimera()
    await waitFor(() => expect(aviso()).toBe(ENSAYO.correcciones.confirmadaConNota('Ana', notaEnPantalla(8))))
  })
})

describe('L17-a · homónimos y cortas en espera', () => {
  it('dos «Ana» en la misma tarea no se mezclan', async () => {
    responder()
    render(<Correcciones inicial={[ensayo(1), ensayo(2, { alumnoId: 'ana-2', intentoId: 2 })]} />)
    confirmarLaPrimera()
    await waitFor(() => expect(aviso()).toBe(ENSAYO.correcciones.confirmadaConNota('Ana', notaEnPantalla(8))))
  })

  it('con 1 larga y 1 corta en espera, al confirmar la larga la nota es parcial', async () => {
    responder()
    render(<Correcciones inicial={[ensayo(1, { cortasEnEspera: 1 })]} />)
    confirmarLaPrimera()
    await waitFor(() => expect(aviso()).toBe('Guardada. Todavía falta 1 respuesta de Ana en esta tarea: la nota puede cambiar.'))
  })

  it('con el filtro, si la corta se revisó antes ya no cuenta, aunque quede una de otra tarea', async () => {
    responder()
    render(
      <CuentasDeCorrecciones>
        <PendientesDelAlumno largas={1} cortas={2}>
          <Correcciones inicial={[ensayo(1, { cortasEnEspera: 1 })]} />
          <CortasParaRevisar inicial={[{ ...corta, alumnoId: 'ana-1', assignmentId: 7 }, { ...corta, respuestaId: 52, consigna: '¿Dónde?', tarea: 'Otra', alumnoId: 'ana-1', assignmentId: 8 }]} />
        </PendientesDelAlumno>
      </CuentasDeCorrecciones>,
    )
    fireEvent.click(screen.getAllByRole('button', { name: CORTAS_REVISADAS.guardarDe('Ana') })[0])
    await waitFor(() => expect(screen.getByText(/Ya revisadas/)).toBeTruthy())
    // La larga de esa tarea sigue sin corregir: se avisa.
    expect(screen.getByText(new RegExp(CORTAS_REVISADAS.faltanLargas(1)))).toBeTruthy()
    await act(async () => {})
    confirmarLaPrimera()
    await waitFor(() => expect(aviso()).toBe(ENSAYO.correcciones.confirmadaConNota('Ana', notaEnPantalla(8))))
  })

  it('EQE3 · sin filtro tampoco cuenta la corta que se revisó acá, y los saltos de arriba se ponen al día', async () => {
    responder()
    render(
      <CuentasDeCorrecciones>
        <AnclasDeCorrecciones largas={1} cortas={2} />
        <Correcciones inicial={[ensayo(1, { cortasEnEspera: 1 })]} />
        <CortasParaRevisar inicial={[{ ...corta, alumnoId: 'ana-1', assignmentId: 7 }, { ...corta, respuestaId: 51, alumno: 'Beto', alumnoId: 'beto-1', assignmentId: 7 }]} />
      </CuentasDeCorrecciones>,
    )
    fireEvent.click(screen.getByRole('button', { name: CORTAS_REVISADAS.guardarDe('Ana') }))
    await waitFor(() => expect(screen.getByText(/Ya revisadas/)).toBeTruthy())
    await act(async () => {})
    expect(screen.getByRole('link', { name: '1 corta' })).toBeTruthy()
    confirmarLaPrimera()
    await waitFor(() => expect(aviso()).toBe(ENSAYO.correcciones.confirmadaConNota('Ana', notaEnPantalla(8))))
    await waitFor(() => expect(screen.queryByRole('link', { name: /larga/ })).toBeNull())
  })

  it('EQE3 · la corta de otro alumno en la misma tarea no descuenta la suya', async () => {
    responder()
    render(
      <CuentasDeCorrecciones>
        <Correcciones inicial={[ensayo(1, { cortasEnEspera: 1 })]} />
        <CortasParaRevisar inicial={[{ ...corta, alumno: 'Beto', alumnoId: 'beto-1', assignmentId: 7 }]} />
      </CuentasDeCorrecciones>,
    )
    fireEvent.click(screen.getByRole('button', { name: CORTAS_REVISADAS.guardarDe('Beto') }))
    await waitFor(() => expect(screen.getByText(/Ya revisadas/)).toBeTruthy())
    await act(async () => {})
    confirmarLaPrimera()
    await waitFor(() => expect(aviso()).toMatch(/Todavía falta 1/))
  })
})

describe('L17-a · volver a la ficha', () => {
  it('junto al aviso final, y no antes', async () => {
    responder()
    render(<Correcciones inicial={[ensayo(1), ensayo(2)]} ficha={ficha} />)
    confirmarLaPrimera()
    await waitFor(() => expect(aviso()).toMatch(/Todavía falta/))
    expect(volver()).toHaveLength(0)
    confirmarLaPrimera()
    await waitFor(() => expect(volver()).toHaveLength(1))
    expect(volver()[0].getAttribute('href')).toBe(ficha.href)
  })

  it('junto al aviso final de las cortas, con el filtro', async () => {
    responder()
    render(
      <PendientesDelAlumno largas={0} cortas={1} ficha={ficha}>
        <CortasParaRevisar inicial={[corta]} />
      </PendientesDelAlumno>,
    )
    expect(volver()).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: CORTAS_REVISADAS.guardarDe('Ana') }))
    await waitFor(() => expect(volver()).toHaveLength(1))
    expect(volver()[0].getAttribute('href')).toBe(ficha.href)
  })

  it('sin filtro, las cortas no suman el enlace', async () => {
    responder()
    render(<CortasParaRevisar inicial={[corta]} />)
    fireEvent.click(screen.getByRole('button', { name: CORTAS_REVISADAS.guardarDe('Ana') }))
    await waitFor(() => expect(document.querySelector('[data-aviso-de-revision]')?.textContent).not.toBe(''))
    expect(volver()).toHaveLength(0)
  })

  it('en el encabezado del filtro', () => {
    render(<FiltroDeAlumno alumno="Ana" hayPendiente fichaHref={ficha.href} />)
    expect(volver()[0].getAttribute('href')).toBe(ficha.href)
  })

  it('sin alumno conocido no hay enlace', () => {
    render(<FiltroDeAlumno alumno={null} hayPendiente={false} fichaHref={ficha.href} />)
    expect(screen.queryByRole('link', { name: /Volver a la ficha/ })).toBeNull()
  })
})

describe('L17-a · el título en vivo', () => {
  it('cambia recién al corregir lo último', async () => {
    responder()
    render(
      <PendientesDelAlumno largas={2} cortas={0}>
        <FiltroDeAlumno alumno="Ana" hayPendiente />
        <Correcciones inicial={[ensayo(1), ensayo(2)]} />
      </PendientesDelAlumno>,
    )
    confirmarLaPrimera()
    await waitFor(() => expect(aviso()).toMatch(/Todavía falta/))
    expect(titulo()).toBe(REVISION_DEL_ALUMNO.tituloDelAlumno('Ana'))
    confirmarLaPrimera()
    await waitFor(() => expect(titulo()).toBe('Ya corregiste todo lo de Ana'))
  })

  it('con una corta en espera, espera a que se revise', async () => {
    responder()
    render(
      <PendientesDelAlumno largas={1} cortas={1}>
        <FiltroDeAlumno alumno="Ana" hayPendiente />
        <Correcciones inicial={[ensayo(1)]} />
        <CortasParaRevisar inicial={[corta]} />
      </PendientesDelAlumno>,
    )
    confirmarLaPrimera()
    await waitFor(() => expect(aviso()).toMatch(/Listo/))
    expect(titulo()).toBe(REVISION_DEL_ALUMNO.tituloDelAlumno('Ana'))
    fireEvent.click(screen.getByRole('button', { name: CORTAS_REVISADAS.guardarDe('Ana') }))
    await waitFor(() => expect(titulo()).toBe('Ya corregiste todo lo de Ana'))
  })

  it('sin saber si queda algo (una lectura caída), no cambia', async () => {
    render(
      <PendientesDelAlumno largas={0} cortas={0}>
        <FiltroDeAlumno alumno="Ana" hayPendiente sinSaber />
      </PendientesDelAlumno>,
    )
    expect(titulo()).toBe(REVISION_DEL_ALUMNO.tituloDelAlumno('Ana'))
  })
})
