// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
// EQB7.5: el borrador local toma el id de la sesión.
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'docente-1', role: 'DOCENTE' } }, status: 'authenticated' }) }))
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { TeacherSubjectWizard } from './teacher-subject-wizard'
import { SUBIR_PROGRAMA, WIZARD_TEMARIO } from '@/lib/textos'
import type { TeacherProgram } from '@/lib/types'

/**
 * Tanda AF · AF2 — caracterización del wizard del temario ANTES de partirlo en
 * pasos. Fija lo que se ve hoy: el marco (título, pasos, botones) y en qué paso
 * abre cada modo. Si el refactor cambia la lógica, esto se rompe; si solo
 * cambia la presentación, sigue verde. Datos ficticios.
 */
const toast = vi.hoisted(() => vi.fn())
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }))

// LS136 · Las listas del plan oficial se piden con fetch: sin un servidor, contestaban con un error después de la última aserción
// y movían el estado fuera de act (22 avisos). Por defecto la lectura queda colgada; el test que necesita una respuesta pone la suya.
beforeEach(() => {
  // EQB29.3: el borrador que deja un test no puede preguntarle al siguiente si sigue donde quedó.
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
})
afterEach(async () => {
  toast.mockClear()
  cleanup()
  // Radix programa un timer al cerrar un diálogo: se le da un turno para que corra antes del teardown (LS8).
  if (!vi.isFakeTimers()) await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
})

// Radix pide ResizeObserver y scrollIntoView, que jsdom no trae.
class RO { observe() {} unobserve() {} disconnect() {} }
vi.stubGlobal('ResizeObserver', RO)
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {}
if (!Element.prototype.hasPointerCapture) Element.prototype.hasPointerCapture = () => false

const PASOS = Object.values(WIZARD_TEMARIO.pasos)

function programa(extra: Partial<TeacherProgram> = {}): TeacherProgram {
  return {
    id: 1,
    userId: 'docente-prueba',
    subjectName: 'Física de Prueba',
    iconName: 'book-open',
    colorName: 'teal',
    pedagogyProfile: {} as TeacherProgram['pedagogyProfile'],
    units: [{ id: 'u-1', name: 'Unidad uno', topics: [{ id: 't-1', name: 'Tema uno' }] }],
    sourceFileName: null,
    createdAt: '2026-11-01T00:00:00Z',
    nivel: 'Secundario',
    grado: '3er Año',
    jurisdiccion: null,
    createdFrom: 'manual',
    ...extra,
  } as TeacherProgram
}

function montar(props: Partial<React.ComponentProps<typeof TeacherSubjectWizard>> = {}) {
  return render(
    <TeacherSubjectWizard open onOpenChange={() => {}} onProgramCreated={() => {}} onProgramUpdated={() => {}} {...props} />,
  )
}

const botonesDePaso = () => screen.getAllByRole('listitem').map((li) => li.textContent ?? '')

describe('TeacherSubjectWizard — el marco, hoy (AF2)', () => {
  it('cerrado no dibuja nada', () => {
    montar({ open: false })
    expect(screen.queryByText(WIZARD_TEMARIO.tituloCrear)).toBeNull()
  })

  it('alta con el plan oficial: título de crear, los 4 pasos en su orden y abre en el paso 1', () => {
    montar({ initialPath: 'curriculum' })
    expect(screen.getByText(WIZARD_TEMARIO.tituloCrear)).toBeTruthy()
    expect(screen.getByText(WIZARD_TEMARIO.detalle)).toBeTruthy()
    const items = botonesDePaso()
    expect(items).toHaveLength(4)
    PASOS.forEach((nombre, i) => expect(items[i]).toContain(nombre))
    expect(screen.getByRole('button', { name: new RegExp(PASOS[0]) }).getAttribute('aria-current')).toBe('step')
    expect(screen.getByRole('button', { name: WIZARD_TEMARIO.cancelar })).toBeTruthy()
    expect(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar })).toBeTruthy()
  })

  it('alta subiendo un archivo: el orden pone la materia y el temario antes del nivel', () => {
    montar({ initialPath: 'import' })
    const items = botonesDePaso()
    expect(items[0]).toContain(WIZARD_TEMARIO.pasos[2])
    expect(items[1]).toContain(WIZARD_TEMARIO.pasos[3])
    expect(items[2]).toContain(WIZARD_TEMARIO.pasos[1])
    expect(items[3]).toContain(WIZARD_TEMARIO.pasos[4])
    expect(screen.getByRole('button', { name: new RegExp(WIZARD_TEMARIO.pasos[2]) }).getAttribute('aria-current')).toBe('step')
  })

  it('sin nombre de materia, Continuar queda bloqueado en el paso de la materia', () => {
    montar({ initialPath: 'curriculum' })
    // Paso 1 sin nivel: no se avanza.
    expect(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }).getAttribute('aria-disabled')).toBe('true')
  })

  it('EQB4.4b · el aviso de lo que falta es gris hasta intentar; el clic en «Continuar» bloqueado lo vuelve error anunciado y no avanza', async () => {
    montar({ initialPath: 'manual' })
    fireEvent.change(screen.getByLabelText('Nombre de la materia'), { target: { value: 'Física de Prueba' } })
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))
    fireEvent.click(await screen.findByRole('button', { name: /Unidad nueva/ }))
    // Con la unidad recién agregada falta su nombre: se dice, pero todavía sin alarma.
    const aviso = await waitFor(() => {
      const el = document.querySelector('[data-aviso-de-bloqueo]') as HTMLElement
      expect(el.textContent).toBeTruthy()
      return el
    })
    expect(aviso.getAttribute('data-aviso-de-bloqueo')).toBe('pendiente')
    expect(document.querySelector('[role="alert"][data-aviso-de-bloqueo]')).toBeNull()
    const continuar = screen.getByRole('button', { name: WIZARD_TEMARIO.continuar })
    expect(continuar.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(continuar)
    const alerta = document.querySelector('[role="alert"][data-aviso-de-bloqueo="error"]') as HTMLElement
    expect(alerta).toBeTruthy()
    expect(alerta.querySelector('svg[aria-hidden="true"]')).toBeTruthy()
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Falta completar un paso' }))
    // No avanzó: sigue el paso del temario.
    expect(screen.getByPlaceholderText('Nombre de la unidad')).toBeTruthy()
  })

  it('AU6c · al cambiar de paso, el diálogo vuelve arriba (no queda cortado)', () => {
    const scroll = vi.fn()
    const original = Element.prototype.scrollTo
    Element.prototype.scrollTo = scroll as typeof Element.prototype.scrollTo
    try {
      montar({ programToEdit: programa() })
      scroll.mockClear() // abrir en el paso de la edición no cuenta
      fireEvent.click(screen.getAllByRole('listitem')[0].querySelector('button')!)
      expect(scroll).toHaveBeenCalled()
      expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }))
      expect((scroll.mock.instances[0] as HTMLElement).getAttribute('role')).toBe('dialog')
    } finally {
      Element.prototype.scrollTo = original
    }
  })

  it('edición con nivel y año: título de editar, abre en el temario y el último paso dice «Guardar cambios»', () => {
    montar({ programToEdit: programa() })
    expect(screen.getByText(WIZARD_TEMARIO.tituloEditar)).toBeTruthy()
    expect(screen.getByRole('button', { name: new RegExp(WIZARD_TEMARIO.pasos[3]) }).getAttribute('aria-current')).toBe('step')
    expect(document.body.textContent).toContain('1 unidad · 1 tema')
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))
    expect(screen.getByRole('button', { name: WIZARD_TEMARIO.guardar })).toBeTruthy()
    expect(screen.queryByRole('button', { name: WIZARD_TEMARIO.crear })).toBeNull()
  })

  it('edición sin nivel ni año: abre en el paso 1 para que el docente complete el dato', () => {
    montar({ programToEdit: programa({ nivel: null, grado: null }) })
    expect(screen.getByRole('button', { name: new RegExp(WIZARD_TEMARIO.pasos[1]) }).getAttribute('aria-current')).toBe('step')
  })

  it('AE3 · modoSubirPrograma: materia sin unidades + camino import muestra la bajada de subir programa', () => {
    montar({ initialPath: 'import', programToEdit: programa({ units: [] }) })
    expect(screen.getByText(SUBIR_PROGRAMA.detalleDelArmado)).toBeTruthy()
    expect(screen.queryByText(WIZARD_TEMARIO.detalle)).toBeNull()
    expect(screen.getByText(WIZARD_TEMARIO.tituloEditar)).toBeTruthy()
  })

  it('camino import pero la materia YA tiene unidades: no es modo subir programa', () => {
    montar({ initialPath: 'import', programToEdit: programa() })
    expect(screen.getByText(WIZARD_TEMARIO.detalle)).toBeTruthy()
    expect(screen.queryByText(SUBIR_PROGRAMA.detalleDelArmado)).toBeNull()
  })
})

// ─── El guardado: la red de seguridad del refactor de AF2 ─────────────────────

const PERFIL = { methodology: 'Resolvemos juntos y después practican.', complexity: 'Intermedia', assessmentStyle: 'mixto', degree: '' }

/** fetch simulado: las lecturas del plan oficial devuelven vacío; el guardado, lo que se le pida. */
function simularRed(guardado: { ok: boolean; cuerpo: unknown }) {
  const llamadas: { url: string; init?: RequestInit }[] = []
  const mock = vi.fn(async (url: string, init?: RequestInit) => {
    llamadas.push({ url, init })
    if (url.startsWith('/api/curriculum/grades')) return new Response(JSON.stringify({ grades: [] }), { status: 200 })
    if (url.startsWith('/api/curriculum/subjects')) return new Response(JSON.stringify({ subjects: [] }), { status: 200 })
    return new Response(JSON.stringify(guardado.cuerpo), { status: guardado.ok ? 200 : 500 })
  })
  vi.stubGlobal('fetch', mock)
  const guardados = () => llamadas.filter((l) => l.init?.method === 'POST' || l.init?.method === 'PATCH')
  const cuerpoDe = (l: { init?: RequestInit }) => JSON.parse(String(l.init?.body))
  return { guardados, cuerpoDe }
}

const FILA = {
  id: 7,
  user_id: 'docente-prueba',
  subject_name: 'Física de Prueba',
  icon_name: 'book-open',
  color_name: 'teal',
  pedagogy_profile: {},
  units: [],
  created_at: '2026-11-01T00:00:00Z',
}

const irAlUltimoPaso = () => fireEvent.click(screen.getByRole('button', { name: new RegExp(WIZARD_TEMARIO.pasos[4]) }))

describe('TeacherSubjectWizard — el guardado, hoy (AF2)', () => {
  it.each([
    ['desde Materias', false],
    ['desde Armar (EQB26.2)', true],
  ])('alta a mano %s: POST a /api/teacher/programs con nivel, grado, materia, unidades y perfil', async (_, sinAvisoAlCrear) => {
    const red = simularRed({ ok: true, cuerpo: { program: FILA } })
    const creada = vi.fn()
    const cerrar = vi.fn()
    montar({ initialPath: 'manual', onProgramCreated: creada, onOpenChange: cerrar, sinAvisoAlCrear })

    // Orden de «manual»: materia, temario, nivel, ajustes.
    fireEvent.change(screen.getByLabelText('Nombre de la materia'), { target: { value: '  Física de Prueba  ' } })
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))

    fireEvent.click(await screen.findByRole('button', { name: /Unidad nueva/ }))
    fireEvent.change(screen.getByPlaceholderText('Nombre de la unidad'), { target: { value: 'Cinemática' } })
    fireEvent.change(screen.getByPlaceholderText('Escribí un tema propio'), { target: { value: 'MRU' } })
    fireEvent.keyDown(screen.getByPlaceholderText('Escribí un tema propio'), { key: 'Enter' })
    await screen.findByLabelText('Quitar MRU')
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))

    fireEvent.click(await screen.findByRole('button', { name: /Nivel Secundario/ }))
    fireEvent.change(screen.getByPlaceholderText('Ej: 3er Año'), { target: { value: '4to Año' } })
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))

    fireEvent.change(await screen.findByLabelText(/Tu metodología de enseñanza/), { target: { value: 'Resolvemos juntos.' } })
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.crear }))

    await waitFor(() => expect(red.guardados()).toHaveLength(1))
    const [llamada] = red.guardados()
    expect(llamada.url).toBe('/api/teacher/programs')
    expect(llamada.init?.method).toBe('POST')
    expect(red.cuerpoDe(llamada)).toMatchObject({
      subjectName: 'Física de Prueba',
      nivel: 'Secundario',
      grado: '4to Año',
      createdFrom: 'manual',
      pedagogyProfile: { level: 'Secundario', academicYear: '4to Año', methodology: 'Resolvemos juntos.' },
      units: [{ name: 'Cinemática', topics: [{ name: 'MRU' }] }],
    })
    await waitFor(() => expect(creada).toHaveBeenCalledTimes(1))
    expect(cerrar).toHaveBeenCalledWith(false)
    const avisoDeCreada = expect.objectContaining({ title: WIZARD_TEMARIO.avisos.creada })
    if (sinAvisoAlCrear) expect(toast).not.toHaveBeenCalledWith(avisoDeCreada)
    else expect(toast).toHaveBeenCalledWith(avisoDeCreada)
  })

  it('edición: PATCH a /api/teacher/programs/[id] con las unidades editadas, y avisa por onProgramUpdated', async () => {
    const red = simularRed({ ok: true, cuerpo: { program: { ...FILA, id: 5 } } })
    const actualizada = vi.fn()
    const creada = vi.fn()
    montar({ programToEdit: programa({ id: 5, pedagogyProfile: PERFIL as never }), onProgramUpdated: actualizada, onProgramCreated: creada })

    fireEvent.change(screen.getByDisplayValue('Unidad uno'), { target: { value: 'Unidad editada' } })
    irAlUltimoPaso()
    fireEvent.click(await screen.findByRole('button', { name: WIZARD_TEMARIO.guardar }))

    await waitFor(() => expect(red.guardados()).toHaveLength(1))
    const [llamada] = red.guardados()
    expect(llamada.url).toBe('/api/teacher/programs/5')
    expect(llamada.init?.method).toBe('PATCH')
    expect(red.cuerpoDe(llamada)).toMatchObject({
      subjectName: 'Física de Prueba',
      nivel: 'Secundario',
      grado: '3er Año',
      units: [{ id: 'u-1', name: 'Unidad editada', topics: [{ id: 't-1', name: 'Tema uno' }] }],
    })
    await waitFor(() => expect(actualizada).toHaveBeenCalledTimes(1))
    expect(creada).not.toHaveBeenCalled()
  })

  it('modoSubirPrograma sin unidades: no avanza al último paso ni sale nada a la red (el PATCH va en teacher-subject-wizard-subir.test.tsx)', async () => {
    const red = simularRed({ ok: true, cuerpo: { program: { ...FILA, id: 9 } } })
    const creada = vi.fn()
    montar({ initialPath: 'import', onProgramCreated: creada, programToEdit: programa({ id: 9, units: [], pedagogyProfile: PERFIL as never }) })
    expect(screen.getByText(SUBIR_PROGRAMA.detalleDelArmado)).toBeTruthy()

    // Sin temario no se avanza ni se guarda.
    irAlUltimoPaso()
    expect(toast).toHaveBeenCalled()
    expect(red.guardados()).toHaveLength(0)
    await act(async () => {}) // LS136b · la lectura del plan oficial queda colgada (no contesta): este act solo vacía los efectos y estados que dejó la interacción
  })

  it('un error del servidor muestra el aviso, no cierra y deja volver a intentar', async () => {
    const red = simularRed({ ok: false, cuerpo: { error: 'Falló el guardado de prueba' } })
    const cerrar = vi.fn()
    const actualizada = vi.fn()
    montar({ programToEdit: programa({ id: 5, pedagogyProfile: PERFIL as never }), onOpenChange: cerrar, onProgramUpdated: actualizada })

    irAlUltimoPaso()
    fireEvent.click(await screen.findByRole('button', { name: WIZARD_TEMARIO.guardar }))

    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'No pudimos guardar la materia', description: 'Falló el guardado de prueba' })))
    expect(red.guardados()).toHaveLength(1)
    expect(cerrar).not.toHaveBeenCalled()
    expect(actualizada).not.toHaveBeenCalled()
    await waitFor(() => expect((screen.getByRole('button', { name: WIZARD_TEMARIO.guardar }) as HTMLButtonElement).disabled).toBe(false))
  })

  it('AS4 · sin metodología SÍ guarda: la etiqueta dice «(opcional)» y el PATCH sale con la metodología vacía', async () => {
    const red = simularRed({ ok: true, cuerpo: { program: { ...FILA, id: 5 } } })
    montar({ programToEdit: programa({ id: 5 }) })
    irAlUltimoPaso()
    expect(await screen.findByLabelText(/Tu metodología de enseñanza \(opcional\)/)).toBeTruthy()
    const guardar = (await screen.findByRole('button', { name: WIZARD_TEMARIO.guardar })) as HTMLButtonElement
    expect(guardar.disabled).toBe(false)
    fireEvent.click(guardar)
    await waitFor(() => expect(red.guardados()).toHaveLength(1))
    expect(red.cuerpoDe(red.guardados()[0]).pedagogyProfile.methodology).toBe('')
  })

  it('AS4 · un ejemplo completa el campo vacío y, si ya hay texto, se suma en otra línea sin pisarlo ni repetirse', async () => {
    simularRed({ ok: true, cuerpo: { program: FILA } })
    montar({ programToEdit: programa({ id: 5 }) })
    irAlUltimoPaso()
    const campo = (await screen.findByLabelText(/Tu metodología de enseñanza/)) as HTMLTextAreaElement
    const [uno, dos] = WIZARD_TEMARIO.comoDas.ejemplos
    fireEvent.click(screen.getByRole('button', { name: uno }))
    expect(campo.value).toBe(uno)
    fireEvent.click(screen.getByRole('button', { name: dos }))
    expect(campo.value).toBe(`${uno}
${dos}`)
    fireEvent.click(screen.getByRole('button', { name: dos }))
    expect(campo.value).toBe(`${uno}
${dos}`)
  })
})

describe('TeacherSubjectWizard — el guardado por el plan oficial (AF2)', () => {
  it('alta con el plan oficial: POST con createdFrom «curriculum» y los temas marcados con su origen y su eje', async () => {
    const llamadas: { url: string; init?: RequestInit }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        llamadas.push({ url, init })
        if (url.startsWith('/api/curriculum/grades')) return new Response(JSON.stringify({ grades: ['4to Año'] }))
        if (url.startsWith('/api/curriculum/subjects')) return new Response(JSON.stringify({ subjects: ['Física'] }))
        if (url.startsWith('/api/curriculum/topics')) {
          return new Response(JSON.stringify({ axes: [{ eje: 'Movimiento', temas: ['MRU', 'MRUV'] }] }))
        }
        return new Response(JSON.stringify({ program: FILA }))
      }),
    )
    const creada = vi.fn()
    montar({ initialPath: 'curriculum', onProgramCreated: creada })

    // Orden de «curriculum»: nivel, materia, temario, ajustes.
    fireEvent.click(screen.getByRole('button', { name: /Nivel Secundario/ }))
    fireEvent.click(await screen.findByRole('button', { name: '4to Año' }))
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))

    fireEvent.change(screen.getByLabelText('Nombre de la materia'), { target: { value: 'Física' } })
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))

    // La materia del plan oficial coincide por nombre: sus ejes y temas se ofrecen solos.
    // AS8b: los ejes arrancan plegados.
    fireEvent.click(await screen.findByRole('button', { name: /^Movimiento/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Agregar MRU' }))
    fireEvent.click(screen.getByRole('button', { name: 'Agregar MRUV' }))
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))

    fireEvent.change(await screen.findByLabelText(/Tu metodología de enseñanza/), { target: { value: 'Resolvemos juntos.' } })
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.crear }))

    await waitFor(() => expect(creada).toHaveBeenCalledTimes(1))
    const guardados = llamadas.filter((l) => l.init?.method === 'POST' || l.init?.method === 'PATCH')
    expect(guardados).toHaveLength(1)
    expect(guardados[0].url).toBe('/api/teacher/programs')
    expect(guardados[0].init?.method).toBe('POST')
    expect(JSON.parse(String(guardados[0].init?.body))).toMatchObject({
      subjectName: 'Física',
      nivel: 'Secundario',
      grado: '4to Año',
      createdFrom: 'curriculum',
      units: [
        {
          name: 'Unidad 1',
          topics: [
            { name: 'MRU', origin: 'curriculum', sourceEje: 'Movimiento' },
            { name: 'MRUV', origin: 'curriculum', sourceEje: 'Movimiento' },
          ],
        },
      ],
    })
  })
})

// ─── Los retoques de AF2: lo que se puede probar en jsdom ─────────────────────

function simularPlanOficial() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.startsWith('/api/curriculum/grades')) return new Response(JSON.stringify({ grades: ['4to Año'] }))
      if (url.startsWith('/api/curriculum/subjects')) return new Response(JSON.stringify({ subjects: ['Física'] }))
      if (url.startsWith('/api/curriculum/topics')) return new Response(JSON.stringify({ axes: [{ eje: 'Movimiento', temas: ['MRU', 'MRUV'] }] }))
      return new Response(JSON.stringify({ program: FILA }))
    }),
  )
}

const pasoDelStepper = (indice: number) => within(screen.getAllByRole('listitem')[indice]).getByRole('button')

async function llegarAlTemarioDelPlan() {
  fireEvent.click(screen.getByRole('button', { name: /Nivel Secundario/ }))
  fireEvent.click(await screen.findByRole('button', { name: '4to Año' }))
  fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))
  fireEvent.change(screen.getByLabelText('Nombre de la materia'), { target: { value: 'Física' } })
  fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))
}

/** Camino «escribirlo yo»: una unidad escrita para llegar al nivel, y de vuelta al temario con el nivel y el año elegidos. */
async function volverAlTemarioPorEscribirloYo() {
  fireEvent.change(screen.getByLabelText('Nombre de la materia'), { target: { value: 'Física' } })
  fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))
  fireEvent.click(await screen.findByRole('button', { name: /Unidad nueva/ }))
  fireEvent.change(screen.getByPlaceholderText('Nombre de la unidad'), { target: { value: 'Cinemática' } })
  fireEvent.change(screen.getByPlaceholderText('Escribí un tema propio'), { target: { value: 'MRU' } })
  fireEvent.keyDown(screen.getByPlaceholderText('Escribí un tema propio'), { key: 'Enter' })
  await screen.findByLabelText('Quitar MRU')
  fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))
  fireEvent.click(await screen.findByRole('button', { name: /Nivel Secundario/ }))
  fireEvent.click(await screen.findByRole('button', { name: '4to Año' }))
  fireEvent.click(pasoDelStepper(1))
}

describe('EQG3 · un tema escrito sin tocar «+»', () => {
  it('cuenta: deja continuar y queda en el temario', async () => {
    simularPlanOficial()
    montar({ initialPath: 'manual' })
    fireEvent.change(screen.getByLabelText('Nombre de la materia'), { target: { value: 'Física' } })
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))
    fireEvent.click(await screen.findByRole('button', { name: /Unidad nueva/ }))
    fireEvent.change(screen.getByPlaceholderText('Nombre de la unidad'), { target: { value: 'Cinemática' } })
    fireEvent.change(screen.getByPlaceholderText('Escribí un tema propio'), { target: { value: 'MRU' } })
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))
    expect(await screen.findByRole('button', { name: /Nivel Secundario/ })).toBeTruthy()
    fireEvent.click(pasoDelStepper(1))
    expect(await screen.findByLabelText('Quitar MRU')).toBeTruthy()
    expect((screen.getByPlaceholderText('Escribí un tema propio') as HTMLInputElement).value).toBe('')
  })
})

describe('EQG3 · un repetido no se suma ni se borra callado', () => {
  it('escrito en otra unidad: lo dice, no avanza y lo deja escrito', async () => {
    simularPlanOficial()
    montar({ initialPath: 'manual' })
    fireEvent.change(screen.getByLabelText('Nombre de la materia'), { target: { value: 'Física' } })
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))
    for (const [i, unidad] of ['Cinemática', 'Dinámica'].entries()) {
      fireEvent.click(await screen.findByRole('button', { name: /Unidad nueva/ }))
      fireEvent.change(screen.getAllByPlaceholderText('Nombre de la unidad')[i], { target: { value: unidad } })
    }
    const campos = () => screen.getAllByPlaceholderText('Escribí un tema propio') as HTMLInputElement[]
    fireEvent.change(campos()[0], { target: { value: 'MRU' } })
    fireEvent.change(campos()[1], { target: { value: 'mru' } })
    toast.mockClear()
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ description: expect.stringContaining('mru') }))
    expect(campos()[1].value).toBe('mru')
  })
})

describe('TeacherSubjectWizard — los retoques de AF2', () => {
  it('«Elegí un nivel.» arranca sin la clase de error y la toma al intentar pasar de paso sin completarlo', async () => {
    simularPlanOficial()
    montar({ initialPath: 'curriculum' })
    const aviso = await screen.findByText(WIZARD_TEMARIO.bloqueos.nivel)
    expect(aviso.className).not.toContain('text-flojo')

    // Intentar saltar al paso 2 desde el stepper con el paso 1 incompleto.
    fireEvent.click(pasoDelStepper(1))
    await waitFor(() => expect(screen.getByText(WIZARD_TEMARIO.bloqueos.nivel).closest('p')!.className).toContain('text-flojo'))
    expect(toast).toHaveBeenCalled()
  })

  it('al completar el paso el aviso cambia: «Elegí un nivel.» se va y pide el año', async () => {
    simularPlanOficial()
    montar({ initialPath: 'curriculum' })
    fireEvent.click(pasoDelStepper(1))
    await waitFor(() => expect(screen.getByText(WIZARD_TEMARIO.bloqueos.nivel).closest('p')!.className).toContain('text-flojo'))
    fireEvent.click(screen.getByRole('button', { name: /Nivel Secundario/ }))
    const siguiente = await screen.findByText(WIZARD_TEMARIO.bloqueos.grado)
    expect(screen.queryByText(WIZARD_TEMARIO.bloqueos.nivel)).toBeNull()
    // Nota: tras un intento fallido la marca de error sigue hasta que se avanza (o se vuelve atrás): el aviso siguiente ya sale en error.
    expect(siguiente).toBeTruthy()
  })

  it('con materia elegida, ejes cargados y 0 unidades dice «Elegiste Física…» y se va al sumar un eje', async () => {
    simularPlanOficial()
    montar({ initialPath: 'curriculum' })
    await llegarAlTemarioDelPlan()

    expect(await screen.findByText(WIZARD_TEMARIO.plan.elegiste('Física'))).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Sumar toda la unidad: Movimiento' }))
    await waitFor(() => expect(screen.queryByText(WIZARD_TEMARIO.plan.elegiste('Física'))).toBeNull())
  })

  it('sumar un solo tema también hace desaparecer la indicación', async () => {
    simularPlanOficial()
    montar({ initialPath: 'curriculum' })
    await llegarAlTemarioDelPlan()
    await screen.findByText(WIZARD_TEMARIO.plan.elegiste('Física'))
    fireEvent.click(await screen.findByRole('button', { name: /^Movimiento/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Agregar MRU' }))
    await waitFor(() => expect(screen.queryByText(WIZARD_TEMARIO.plan.elegiste('Física'))).toBeNull())
  })

  it('si la materia no está en el plan oficial no se promete «Sumar toda la unidad»', async () => {
    simularPlanOficial()
    montar({ initialPath: 'curriculum' })
    fireEvent.click(screen.getByRole('button', { name: /Nivel Secundario/ }))
    fireEvent.click(await screen.findByRole('button', { name: '4to Año' }))
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))
    fireEvent.change(screen.getByLabelText('Nombre de la materia'), { target: { value: 'Una materia que no está' } })
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))
    await screen.findByText(WIZARD_TEMARIO.plan.titulo)
    expect(screen.queryByText(/^Elegiste /)).toBeNull()
  })

  it('por «escribirlo yo», con 0 unidades, el plegable del plan oficial arranca abierto', async () => {
    simularPlanOficial()
    montar({ initialPath: 'manual' })
    await volverAlTemarioPorEscribirloYo()
    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar unidad' }))
    const plegable = await screen.findByRole('button', { name: new RegExp(WIZARD_TEMARIO.plan.titulo) })
    expect(plegable.getAttribute('aria-expanded')).toBe('true')
  })

  it('por «escribirlo yo» el plegable se puede plegar y volver a abrir', async () => {
    simularPlanOficial()
    montar({ initialPath: 'manual' })
    await volverAlTemarioPorEscribirloYo()
    const plegable = await screen.findByRole('button', { name: new RegExp(WIZARD_TEMARIO.plan.titulo) })
    expect(plegable.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(plegable)
    expect(plegable.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(plegable)
    expect(plegable.getAttribute('aria-expanded')).toBe('true')
  })
})

// ─── AS4: «¿Tenés tu programa en un archivo?» ─────────────────────────────────

/** Sin camino elegido de antemano: el orden de siempre (nivel, materia, temario) hasta la pregunta. */
async function llegarALaPregunta() {
  fireEvent.click(screen.getByRole('button', { name: /Nivel Secundario/ }))
  fireEvent.click(await screen.findByRole('button', { name: '4to Año' }))
  fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))
  fireEvent.change(screen.getByLabelText('Nombre de la materia'), { target: { value: 'Física' } })
  fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))
  return screen.findByText(WIZARD_TEMARIO.pregunta.titulo)
}

describe('TeacherSubjectWizard — la pregunta del archivo (AS4)', () => {
  it('al crear sin camino, lo primero del temario es la pregunta con sus dos botones, y no la lista de materias ni el plan', async () => {
    simularPlanOficial()
    montar()
    await llegarALaPregunta()
    expect(screen.getByRole('button', { name: new RegExp(WIZARD_TEMARIO.pregunta.si.slice(0, 12)) })).toBeTruthy()
    expect(screen.getByRole('button', { name: WIZARD_TEMARIO.pregunta.no })).toBeTruthy()
    expect(screen.queryByText(WIZARD_TEMARIO.plan.titulo)).toBeNull()
    // AS8b: escribir a mano es un link chico, no el acordeón «Agregar temas personalizados».
    expect(screen.getByRole('button', { name: WIZARD_TEMARIO.pregunta.escribirAMano })).toBeTruthy()
    expect(screen.queryByRole('button', { name: new RegExp(WIZARD_TEMARIO.propios.titulo) })).toBeNull()
    expect(screen.getByText(WIZARD_TEMARIO.bloqueos.elegiUnaOpcion)).toBeTruthy()
  })

  it('«Sí, subirlo» muestra el lector de archivo y se puede volver a la pregunta', async () => {
    simularPlanOficial()
    montar()
    await llegarALaPregunta()
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.pregunta.si }))
    expect(await screen.findByText(SUBIR_PROGRAMA.explicacion)).toBeTruthy()
    expect(screen.queryByText(WIZARD_TEMARIO.plan.titulo)).toBeNull()
    // AS8b: una sola línea para cambiar de camino.
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.pregunta.cambiarAPlan }))
    expect(await screen.findByRole('button', { name: /^Movimiento/ })).toBeTruthy()
  })

  it('LS8 · «Sí, subirlo» abre el selector de archivos sin otro toque; el plan oficial no', async () => {
    simularPlanOficial()
    const abrir = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
    montar()
    await llegarALaPregunta()
    expect(abrir).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.pregunta.si }))
    await screen.findByText(SUBIR_PROGRAMA.explicacion)
    expect(abrir).toHaveBeenCalledTimes(1)
    expect((abrir.mock.instances[0] as HTMLInputElement).id).toBe('program-file')
    // «Leer el archivo» sigue siendo explícito.
    expect((screen.getByRole('button', { name: 'Leer el archivo' }) as HTMLButtonElement).disabled).toBe(true)
    abrir.mockRestore()
  })

  it('LS8 · «Sí, subirlo» → Atrás → Continuar no vuelve a abrir el selector', async () => {
    simularPlanOficial()
    const abrir = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
    montar()
    await llegarALaPregunta()
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.pregunta.si }))
    await screen.findByText(SUBIR_PROGRAMA.explicacion)
    expect(abrir).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.atras }))
    await screen.findByLabelText('Nombre de la materia')
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))
    await screen.findByText(SUBIR_PROGRAMA.explicacion)
    expect(abrir).toHaveBeenCalledTimes(1)
    abrir.mockRestore()
  })

  it('«O escribir los temas a mano» arma una unidad en blanco y se puede volver a la pregunta', async () => {
    simularPlanOficial()
    montar()
    await llegarALaPregunta()
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.pregunta.escribirAMano }))
    expect(await screen.findByPlaceholderText(WIZARD_TEMARIO.panel.nombreUnidad)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.pregunta.volver }))
    expect(await screen.findByText(WIZARD_TEMARIO.pregunta.titulo)).toBeTruthy()
    expect(screen.queryByPlaceholderText(WIZARD_TEMARIO.panel.nombreUnidad)).toBeNull()
  })

  it('«No, elegir del plan oficial» muestra el plan con los temas de la materia ya elegida, sin repetir la lista de materias', async () => {
    simularPlanOficial()
    montar()
    await llegarALaPregunta()
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.pregunta.no }))
    fireEvent.click(await screen.findByRole('button', { name: /^Movimiento/ }))
    expect(await screen.findByRole('button', { name: 'Agregar MRU' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Física' })).toBeNull()
    // Y se puede pasar al otro camino.
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.pregunta.cambiarAArchivo }))
    expect(await screen.findByText(SUBIR_PROGRAMA.explicacion)).toBeTruthy()
  })

  it('si el nivel y el año no tienen plan oficial, el segundo botón lo dice y manda a los temas propios', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.startsWith('/api/curriculum/grades')) return new Response(JSON.stringify({ grades: ['4to Año'] }))
        return new Response(JSON.stringify({ subjects: [] }))
      }),
    )
    montar()
    await llegarALaPregunta()
    expect(await screen.findByText(WIZARD_TEMARIO.pregunta.noSinPlan)).toBeTruthy()
  })

  it('un camino elegido antes («import») respeta la elección y salta la pregunta', () => {
    montar({ initialPath: 'import' })
    expect(screen.queryByText(WIZARD_TEMARIO.pregunta.titulo)).toBeNull()
  })

  it('al editar no hay pregunta', () => {
    montar({ programToEdit: programa() })
    expect(screen.queryByText(WIZARD_TEMARIO.pregunta.titulo)).toBeNull()
  })
})

describe('BM2f · crear materia a 390 px', () => {
  it('muestra «Paso N de 4 · Nombre» (la barra de pasos queda para pantallas anchas)', () => {
    montar({ initialPath: 'curriculum' })
    expect(document.querySelector('[data-paso-corto]')?.textContent).toBe(WIZARD_TEMARIO.pasoDe(1, 4, WIZARD_TEMARIO.pasos[1]))
    // LS127: la línea se ve en el celular y en pantallas anchas queda solo para lectores de pantalla (`sm:sr-only`), no oculta (`sm:hidden` = display:none no se anuncia).
    expect(document.querySelector('[data-paso-corto]')?.className).toContain('sm:sr-only')
    expect(document.querySelector('ol')?.className).toContain('hidden')
  })

  it('LS127 · la región del paso sigue montada en escritorio: no lleva `hidden` ni `sm:hidden`, sí `sm:sr-only`, y es una región viva', () => {
    montar({ initialPath: 'curriculum' })
    const region = document.querySelector('[data-paso-corto]') as HTMLElement
    const clases = region.className.split(/\s+/)
    expect(clases).not.toContain('hidden')
    expect(clases).not.toContain('sm:hidden')
    expect(clases).toContain('sm:sr-only')
    expect(region.getAttribute('aria-live')).toBe('polite')
    // El texto cambia en la misma región al pasar de paso (es lo que se anuncia).
    fireEvent.click(screen.getByRole('button', { name: new RegExp(WIZARD_TEMARIO.pasos[2]) }))
    expect(document.querySelector('[data-paso-corto]')).toBe(region)
  })

  it('al elegir el nivel, el campo del año se acerca con scrollIntoView', async () => {
    const scroll = vi.fn()
    const original = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = scroll
    try {
      simularPlanOficial()
      montar({ initialPath: 'curriculum' })
      scroll.mockClear()
      fireEvent.click(screen.getByRole('button', { name: /Nivel Secundario/ }))
      const llamadas = scroll.mock.instances as HTMLElement[]
      expect(llamadas.some((el) => el.getAttribute('aria-labelledby') === 'wizard-grado-etiqueta')).toBe(true)
      await act(async () => {}) // LS136b · la lectura de los años queda colgada (no contesta): este act solo vacía los efectos y estados que dejó la interacción
    } finally {
      Element.prototype.scrollIntoView = original
    }
  })

  it('al abrir con el nivel ya elegido (edición) no hay scroll al año', () => {
    const scroll = vi.fn()
    const original = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = scroll
    try {
      montar({ programToEdit: programa() })
      fireEvent.click(screen.getAllByRole('listitem')[0].querySelector('button')!)
      expect((scroll.mock.instances as HTMLElement[]).some((el) => el.getAttribute('aria-labelledby') === 'wizard-grado-etiqueta')).toBe(false)
    } finally {
      Element.prototype.scrollIntoView = original
    }
  })

  it('en el temario, el pie fijo dice «Tu temario: N unidad(es) · M temas» y se actualiza al sumar', async () => {
    simularPlanOficial()
    montar({ initialPath: 'curriculum' })
    await llegarAlTemarioDelPlan()
    const linea = () => document.querySelector('[data-tu-temario]')?.textContent
    await waitFor(() => expect(linea()).toBe(WIZARD_TEMARIO.tuTemario(0, 0)))
    expect(linea()).toBe('Tu temario: 0 unidades · 0 temas')
    fireEvent.click(await screen.findByRole('button', { name: /^Movimiento/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Agregar MRU' }))
    await waitFor(() => expect(linea()).toBe('Tu temario: 1 unidad · 1 tema'))
  })

  it('«Sumar toda la unidad» reemplaza a «Todo el eje»', async () => {
    simularPlanOficial()
    montar({ initialPath: 'curriculum' })
    await llegarAlTemarioDelPlan()
    expect((await screen.findAllByText(WIZARD_TEMARIO.plan.todoElEje)).length).toBeGreaterThan(0)
    expect(WIZARD_TEMARIO.plan.todoElEje).toBe('Sumar toda la unidad')
    expect(screen.queryByText('Todo el eje')).toBeNull()
  })
})
