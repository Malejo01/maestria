// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MandarAUnAlumno } from './mandar-a-un-alumno'
import { MANDAR_A_ALUMNOS as T, PLAN, REVISA_Y_APROBA, vocabularioDe } from '@/lib/textos'
import { olvidarLecturas } from '@/lib/pedir-json'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'

/** AS2 · «Mandarle una tarea» desde la ficha, sobre un servidor simulado. */
const GRUPO_A = { classroomId: 3, nombre: '3.º A', materiaId: 31, materia: 'Física' }
const GRUPO_B = { classroomId: 5, nombre: '3.º B', materiaId: 32, materia: 'Química' }
const TAREAS = [
  { id: 1, title: 'Tarea de Física', teacher_program_id: 31, question_count: 5, status: 'saved', tipo: 'tarea', borrador: null },
  { id: 2, title: 'Tarea de Química', teacher_program_id: 32, question_count: 1, status: 'saved', tipo: 'tarea', borrador: null },
]

let alumno: Record<string, unknown>
let llamadas: { url: string; init?: RequestInit }[]

beforeEach(() => {
  llamadas = []
  alumno = { disponible: true, permitido: true, grupos: [GRUPO_A] }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      llamadas.push({ url, init })
      if (url.startsWith('/api/teacher/mandar-a-alumno')) return { ok: true, status: 200, json: async () => alumno }
      if (url.startsWith('/api/teacher/quizzes')) return { ok: true, status: 200, json: async () => ({ quizzes: TAREAS }) }
      return { ok: true, status: 200, json: async () => ({ assignment: { id: 9 } }) }
    }),
  )
})
afterEach(async () => {
  cleanup()
  // Radix programa un timer al cerrar un diálogo: se le da un turno para que corra antes del teardown (LS8).
  if (!vi.isFakeTimers()) await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
})

const abrir = async (destino: { userId: string } | { invitacionId: number } = { userId: 'u1' }) => {
  render(<MandarAUnAlumno destino={destino} nombre="Ana" />)
  fireEvent.click(await screen.findByRole('button', { name: T.ficha.boton }))
}

describe('MandarAUnAlumno (AS2)', () => {
  it('con un solo grupo no pide elegir grupo', async () => {
    await abrir()
    await screen.findByText('Tarea de Física')
    expect(screen.queryByText(T.ficha.grupo)).toBeNull()
  })

  it('con dos grupos lo pide, y la lista de tareas sigue a la materia del grupo', async () => {
    alumno = { disponible: true, permitido: true, grupos: [GRUPO_A, GRUPO_B] }
    await abrir()
    await screen.findByText(T.ficha.grupo)
    await screen.findByText('Tarea de Física')
    expect(screen.queryByText('Tarea de Química')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Química/ }))
    await screen.findByText('Tarea de Química')
    expect(screen.queryByText('Tarea de Física')).toBeNull()
  })

  it('AS8b · con tareas para elegir, «Armarle una tarea nueva» no se repite en el diálogo (queda el de la ficha)', async () => {
    await abrir()
    await screen.findByText('Tarea de Física')
    expect(within(screen.getByRole('dialog')).queryByRole('link', { name: T.ficha.armarNueva })).toBeNull()
  })

  it('AS8b · una tarea que el alumno ya hizo lleva «Ya la hizo»; las otras no', async () => {
    render(<MandarAUnAlumno destino={{ userId: 'u1' }} nombre="Ana" tareasHechas={[1, 2]} />)
    fireEvent.click(await screen.findByRole('button', { name: T.ficha.boton }))
    await screen.findByText('Tarea de Física')
    const dialogo = within(screen.getByRole('dialog'))
    // El id 2 es una tarea de otra materia: no aparece en la lista de este grupo, así que no se marca.
    expect(dialogo.getAllByText(T.ficha.yaLaHizo)).toHaveLength(1)
    expect(dialogo.queryByText('Tarea de Química')).toBeNull()
  })

  it('AS8b · en un grupo sin tareas guardadas, el diálogo sí ofrece armar con la materia de ese grupo', async () => {
    alumno = { disponible: true, permitido: true, grupos: [GRUPO_A, { classroomId: 7, nombre: '3.º C', materiaId: 33, materia: 'Historia' }] }
    await abrir()
    await screen.findByText('Tarea de Física')
    fireEvent.click(screen.getByRole('button', { name: /Historia/ }))
    const enlace = await within(screen.getByRole('dialog')).findByRole('link', { name: T.ficha.armarNueva })
    expect(enlace.getAttribute('href')).toBe('/teacher?seccion=tareas&armar=1&materia=33')
  })

  it('el POST va al grupo del alumno y lleva un único destinatario', async () => {
    await abrir({ userId: 'u1' })
    fireEvent.click(await screen.findByLabelText(/Tarea de Física/))
    fireEvent.click(screen.getByRole('button', { name: T.ficha.mandar('Ana') }))
    await screen.findByText(T.ficha.hecho('Ana'))
    const post = llamadas.find((l) => l.init?.method === 'POST')!
    expect(post.url).toBe('/api/teacher/classrooms/3/assignments')
    expect(JSON.parse(String(post.init!.body))).toEqual({ teacherQuizId: 1, destinatarios: [{ userId: 'u1' }], sumar: true })
  })

  it('una invitación pendiente se manda como invitacionId', async () => {
    await abrir({ invitacionId: 12 })
    fireEvent.click(await screen.findByLabelText(/Tarea de Física/))
    fireEvent.click(screen.getByRole('button', { name: T.ficha.mandar('Ana') }))
    await screen.findByText(T.ficha.hecho('Ana'))
    const post = llamadas.find((l) => l.init?.method === 'POST')!
    expect(JSON.parse(String(post.init!.body)).destinatarios).toEqual([{ invitacionId: 12 }])
    expect(llamadas[0].url).toContain('invitacionId=12')
  })

  it('el botón de mandar está deshabilitado hasta elegir tarea', async () => {
    await abrir()
    await screen.findByText('Tarea de Física')
    expect((screen.getByRole('button', { name: T.ficha.mandar('Ana') }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('sin la 052 el botón no aparece', async () => {
    alumno = { disponible: false, permitido: false, grupos: [] }
    render(<MandarAUnAlumno destino={{ userId: 'u1' }} nombre="Ana" />)
    await waitFor(() => expect(llamadas.length).toBeGreaterThan(0))
    // Se vacían las promesas pendientes: se afirma que el botón NO aparece sin la 052; no hay evento que esperar.
    await act(async () => {
      await vaciarPromesas()
    }) // LS136b: dentro de act, la lectura simulada contesta mientras se espera
    expect(screen.queryByRole('button', { name: T.ficha.boton })).toBeNull()
  })

  it('sin grupos abiertos o con plan Aula, tampoco', async () => {
    alumno = { disponible: true, permitido: true, grupos: [] }
    const a = render(<MandarAUnAlumno destino={{ userId: 'u1' }} nombre="Ana" />)
    await waitFor(() => expect(llamadas.length).toBeGreaterThan(0))
    // Se vacían las promesas pendientes: se afirma que el botón NO aparece sin grupos abiertos; no hay evento que esperar.
    await act(async () => {
      await vaciarPromesas()
    }) // LS136b: dentro de act, la lectura simulada contesta mientras se espera
    expect(screen.queryByRole('button', { name: T.ficha.boton })).toBeNull()
    a.unmount()
    alumno = { disponible: true, permitido: false, grupos: [GRUPO_A] }
    render(<MandarAUnAlumno destino={{ userId: 'u2' }} nombre="Ana" />)
    // Se vacían las promesas pendientes: se afirma que el botón NO aparece con plan Aula; no hay evento que esperar.
    await act(async () => {
      await vaciarPromesas()
    }) // LS136b: dentro de act, la lectura simulada contesta mientras se espera
    expect(screen.queryByRole('button', { name: T.ficha.boton })).toBeNull()
  })

  it('AS7b · con tareas guardadas, «Mandarle una tarea» es la principal y armar queda secundaria', async () => {
    render(<MandarAUnAlumno destino={{ userId: 'u1' }} nombre="Ana" armarHref="/armar" />)
    const mandar = await screen.findByRole('button', { name: T.ficha.boton })
    const armar = screen.getAllByRole('link', { name: T.ficha.armarNueva })[0]
    expect(armar.className).not.toBe('')
    expect(mandar.className).not.toBe(armar.className)
  })

  it('AS7b · sin tareas de la materia no aparece «Mandarle una tarea» y armar es lo único', async () => {
    alumno = { disponible: true, permitido: true, grupos: [GRUPO_B], }
    vi.mocked(fetch).mockImplementation((async (url: string, init?: RequestInit) => {
      llamadas.push({ url, init })
      if (url.startsWith('/api/teacher/mandar-a-alumno')) return { ok: true, status: 200, json: async () => alumno }
      if (url.startsWith('/api/teacher/quizzes')) return { ok: true, status: 200, json: async () => ({ quizzes: [TAREAS[0]] }) }
      return { ok: true, status: 200, json: async () => ({}) }
    }) as unknown as typeof fetch)
    render(<MandarAUnAlumno destino={{ userId: 'u1' }} nombre="Ana" armarHref="/armar" />)
    await waitFor(() => expect(llamadas.some((l) => l.url.startsWith('/api/teacher/quizzes'))).toBe(true))
    // Se vacían las promesas pendientes: se afirma que el botón NO aparece aunque haya tareas (el enlace a armar es lo único); no hay evento que esperar.
    await act(async () => {
      await vaciarPromesas()
    }) // LS136b: dentro de act, la lectura simulada contesta mientras se espera
    expect(screen.queryByRole('button', { name: T.ficha.boton })).toBeNull()
    const armar = screen.getByRole('link', { name: T.ficha.armarNueva })
    expect(armar.getAttribute('href')).toBe('/teacher?seccion=tareas&armar=1&materia=32')
  })

  it('AS7b · sin la 052, igual queda «Armarle una tarea nueva» (con armarHref)', async () => {
    alumno = { disponible: false, permitido: false, grupos: [] }
    render(<MandarAUnAlumno destino={{ userId: 'u1' }} nombre="Ana" armarHref="/armar" />)
    // Se vacían las promesas pendientes: se afirma que el botón NO aparece sin la 052 (el enlace a armar sí); no hay evento que esperar.
    await act(async () => {
      await vaciarPromesas()
    }) // LS136b: dentro de act, la lectura simulada contesta mientras se espera
    expect(screen.getByRole('link', { name: T.ficha.armarNueva }).getAttribute('href')).toBe('/armar')
    expect(screen.queryByRole('button', { name: T.ficha.boton })).toBeNull()
  })
})

describe('BD4 · con lo leído en el servidor, los botones están desde el primer pintado', () => {
  it('«Mandarle una tarea» y «Armarle una tarea nueva» están en el primer render, sin pedir nada', () => {
    const inicial = { disponible: true, permitido: true, grupos: [GRUPO_A], tareas: TAREAS }
    render(<MandarAUnAlumno destino={{ userId: 'u1' }} nombre="Ana" inicial={inicial} />)
    expect(screen.getByRole('button', { name: T.ficha.boton })).toBeTruthy()
    expect(screen.getByRole('link', { name: T.ficha.armarNueva })).toBeTruthy()
    expect(llamadas).toHaveLength(0)
  })

  it('sin tareas guardadas la principal es armar y mandar no aparece, también sin pedir nada', () => {
    const inicial = { disponible: true, permitido: true, grupos: [GRUPO_A], tareas: [] }
    render(<MandarAUnAlumno destino={{ userId: 'u1' }} nombre="Ana" inicial={inicial} />)
    expect(screen.queryByRole('button', { name: T.ficha.boton })).toBeNull()
    expect(screen.getByRole('link', { name: T.ficha.armarNueva })).toBeTruthy()
    expect(llamadas).toHaveLength(0)
  })
})

describe('LS229d · el servidor dice que la tarea sigue sin aprobar (409)', () => {
  const SIN_APROBAR = { error: 'Antes de mandarla, revisala y aprobala.', codigo: 'sin_aprobar' }

  const responderConSinAprobar = (cuerpo: Record<string, unknown>, estado = 409) => {
    const original = fetch as unknown as (url: string, init?: RequestInit) => Promise<unknown>
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === 'POST') return { ok: false, status: estado, json: async () => cuerpo }
        return original(url, init)
      }),
    )
  }

  it('muestra el mismo aviso que «Mandar la tarea», con el enlace a «Revisá y aprobá» de esa tarea', async () => {
    await abrir()
    await screen.findByText('Tarea de Física')
    responderConSinAprobar(SIN_APROBAR)
    fireEvent.click(screen.getByRole('radio'))
    fireEvent.click(screen.getByRole('button', { name: T.ficha.mandar('Ana') }))
    const aviso = await screen.findByText(REVISA_Y_APROBA.faltaAprobar.titulo)
    expect(aviso).toBeTruthy()
    expect(screen.getByText(REVISA_Y_APROBA.faltaAprobar.detalle)).toBeTruthy()
    const enlace = screen.getByRole('link', { name: REVISA_Y_APROBA.titulo })
    expect(enlace.getAttribute('href')).toBe('/teacher?seccion=tareas&revisar=1')
    expect(document.querySelector('[data-falta-aprobar]')).not.toBeNull()
    // No quedó el formulario ni un error rojo: el aviso lo reemplaza.
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('radio')).toBeNull()
  })

  it('otro 409 (sin ese código) y otros errores siguen mostrando el error de siempre', async () => {
    await abrir()
    await screen.findByText('Tarea de Física')
    responderConSinAprobar({ error: 'Ya no tenés lugar.' })
    fireEvent.click(screen.getByRole('radio'))
    fireEvent.click(screen.getByRole('button', { name: T.ficha.mandar('Ana') }))
    expect((await screen.findByRole('alert')).textContent).toContain('Ya no tenés lugar.')
    expect(screen.queryByText(REVISA_Y_APROBA.faltaAprobar.titulo)).toBeNull()
  })

  it('el aviso no queda pegado: al volver a abrir el diálogo está el formulario', async () => {
    await abrir()
    await screen.findByText('Tarea de Física')
    responderConSinAprobar(SIN_APROBAR)
    fireEvent.click(screen.getByRole('radio'))
    fireEvent.click(screen.getByRole('button', { name: T.ficha.mandar('Ana') }))
    await screen.findByText(REVISA_Y_APROBA.faltaAprobar.titulo)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.click(await screen.findByRole('button', { name: T.ficha.boton }))
    await screen.findByText('Tarea de Física')
    expect(screen.queryByText(REVISA_Y_APROBA.faltaAprobar.titulo)).toBeNull()
  })
})

describe('LS383 · la lista de tareas se pide sin las preguntas', () => {
  it('pide /api/teacher/quizzes?resumen=1 y sigue mostrando «Mandarle una tarea»', async () => {
    render(<MandarAUnAlumno destino={{ userId: 'u1' }} nombre="Ana" armarHref="/armar" />)
    await waitFor(() => expect(llamadas.some((l) => l.url === '/api/teacher/quizzes?resumen=1')).toBe(true))
    expect(llamadas.some((l) => l.url === '/api/teacher/quizzes')).toBe(false)
    expect(await screen.findByRole('button', { name: T.ficha.boton })).toBeTruthy()
  })
})

describe('EQB14.3 · tareas que ya están mandadas en el grupo', () => {
  const conAsignadas = (assignments: unknown[]) => {
    const original = fetch as unknown as (url: string, init?: RequestInit) => Promise<unknown>
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (!init && url === '/api/teacher/classrooms/3/assignments') return { ok: true, status: 200, json: async () => ({ assignments }) }
        return original(url, init)
      }),
    )
  }

  it('la mandada a todo el grupo lo dice antes de elegirla y no se puede mandar', async () => {
    conAsignadas([{ id: 50, teacher_quiz_id: 1 }])
    await abrir()
    await screen.findByText(T.ficha.yaLaTiene)
    const radio = screen.getByRole('radio') as HTMLInputElement
    expect(radio.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(radio)
    expect(radio.checked).toBe(false)
    expect(screen.queryByRole('button', { name: T.ficha.mandar('Ana') })).toBeNull()
    expect(screen.queryByText(T.ficha.elegirTarea)).toBeNull()
    expect(within(screen.getByRole('dialog')).getByRole('link', { name: T.ficha.armarNueva })).toBeTruthy()
  })

  it('si la tarea ya cerró, el diálogo muestra lo que dice el servidor', async () => {
    await abrir()
    await screen.findByText('Tarea de Física')
    const original = fetch as unknown as (url: string, init?: RequestInit) => Promise<unknown>
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) =>
        init?.method === 'POST' ? { ok: false, status: 409, json: async () => ({ error: T.errores.yaCerro }) } : original(url, init),
      ),
    )
    fireEvent.click(screen.getByRole('radio'))
    fireEvent.click(screen.getByRole('button', { name: T.ficha.mandar('Ana') }))
    expect((await screen.findByRole('alert')).textContent).toContain(T.errores.yaCerro)
  })

  it('la mandada solo a algunos se puede elegir y mandar', async () => {
    conAsignadas([{ id: 50, teacher_quiz_id: 1, para_varios: true, destinatarios: [{ user_id: 'otra', invitation_id: null }] }])
    await abrir()
    await screen.findByText('Tarea de Física')
    fireEvent.click(screen.getByRole('radio'))
    fireEvent.click(screen.getByRole('button', { name: T.ficha.mandar('Ana') }))
    await screen.findByText(T.ficha.hecho('Ana'))
    expect(screen.queryByText(T.ficha.yaLaTiene)).toBeNull()
  })
})

describe('EQB15.3 · la tarea «para algunos» que ya incluye a esta persona', () => {
  const conAsignadas = (assignments: unknown[]) => {
    const original = fetch as unknown as (url: string, init?: RequestInit) => Promise<unknown>
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (!init && url === '/api/teacher/classrooms/3/assignments') return { ok: true, status: 200, json: async () => ({ assignments }) }
        return original(url, init)
      }),
    )
  }
  const paraVarios = (destinatarios: unknown[]) => ({ id: 50, teacher_quiz_id: 1, para_varios: true, destinatarios })

  const casos: [string, { userId: string } | { invitacionId: number }, unknown][] = [
    ['en la lista, con cuenta', { userId: 'u1' }, paraVarios([{ user_id: 'u1', invitation_id: null }])],
    ['en la lista, por invitación', { invitacionId: 12 }, paraVarios([{ user_id: null, invitation_id: 12 }])],
    ['asignada solo a ella', { userId: 'u1' }, { id: 51, teacher_quiz_id: 1, solo_user_id: 'u1' }],
    ['asignada solo a su invitación', { invitacionId: 12 }, { id: 52, teacher_quiz_id: 1, solo_invitacion_id: 12 }],
  ]
  it.each(casos)('%s: dice «Ya la tiene» y no se puede elegir', async (_caso, destino, asignacion) => {
    conAsignadas([asignacion])
    await abrir(destino)
    await screen.findByText(T.ficha.yaLaTieneElla)
    const radio = screen.getByRole('radio') as HTMLInputElement
    expect(radio.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(radio)
    expect(radio.checked).toBe(false)
    expect(screen.queryByRole('button', { name: T.ficha.mandar('Ana') })).toBeNull()
    expect(screen.queryByText(T.ficha.yaLaTiene)).toBeNull()
  })
})

describe('MandarAUnAlumno · EQB16.4, decisión 20', () => {
  for (const modalidad of ['particular', 'curso', null] as const) {
    it(`${modalidad ?? 'sin leer'}: cómo se nombra a quién le llega`, async () => {
      olvidarLecturas()
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
          const cuerpo = url.startsWith('/api/teacher/mandar-a-alumno')
            ? { disponible: true, permitido: true, grupos: [GRUPO_A, GRUPO_B] }
            : url.startsWith('/api/teacher/quizzes')
              ? { quizzes: TAREAS }
              : url === '/api/teacher/plan'
                ? modalidad && { plan: { modalidad } }
                : { assignments: [{ teacher_quiz_id: 1 }] }
          return { ok: cuerpo !== null, status: cuerpo === null ? 500 : 200, json: async () => cuerpo }
        }),
      )
      await abrir()
      const particular = modalidad === 'particular'
      // EQC10.3: con modalidad curso, «grupo» se lee «curso».
      const v = vocabularioDe(modalidad)
      expect(await screen.findByText(particular ? T.ficha.yaLaTieneParticular : v(T.ficha.yaLaTiene))).toBeTruthy()
      await waitFor(() => expect(screen.getByText(particular ? T.ficha.materia : v(T.ficha.grupo))).toBeTruthy())
      expect(screen.getByText(particular ? T.ficha.detalleParticular : v(T.ficha.detalle))).toBeTruthy()
      if (particular) expect(screen.getByRole('dialog').textContent).not.toMatch(/todo el grupo|resto del grupo|En qué grupo/)
      olvidarLecturas()
    })
  }
})

describe('MandarAUnAlumno · EQB17.3, decisión 20: carga y errores', () => {
  const E = T.errores
  const servidor = (modalidad: 'particular' | 'curso' | null, alMandar: string, codigo?: string) =>
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === 'POST') return { ok: false, status: 409, json: async () => ({ error: alMandar, codigo }) }
        const cuerpo = url.startsWith('/api/teacher/mandar-a-alumno')
          ? { disponible: true, permitido: true, grupos: [GRUPO_A] }
          : url.startsWith('/api/teacher/quizzes')
            ? { quizzes: TAREAS }
            : url === '/api/teacher/plan'
              ? modalidad && { plan: { modalidad } }
              : { assignments: [] }
        return { ok: cuerpo !== null, status: cuerpo === null ? 500 : 200, json: async () => cuerpo }
      }),
    )

  for (const modalidad of ['particular', 'curso', null] as const) {
    const particular = modalidad === 'particular'
    const casos = [
      ['yaAsignada', E.yaAsignada, particular ? E.yaAsignadaParticular : vocabularioDe(modalidad)(E.yaAsignada)],
      ['alumnoAjeno', E.alumnoAjeno, particular ? E.alumnoAjenoParticular : vocabularioDe(modalidad)(E.alumnoAjeno)],
      ['yaCerro', E.yaCerro, particular ? E.yaCerroParticular : vocabularioDe(modalidad)(E.yaCerro)],
    ] as const
    it.each(casos)(`${modalidad ?? 'sin leer'}: error %s`, async (_caso, delServidor, esperado) => {
      olvidarLecturas()
      servidor(modalidad, delServidor)
      await abrir()
      fireEvent.click(await screen.findByLabelText(/Tarea de Física/))
      fireEvent.click(screen.getByRole('button', { name: T.ficha.mandar('Ana') }))
      await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(esperado))
      if (particular) expect(screen.getByRole('alert').textContent).not.toMatch(/grupo/i)
      olvidarLecturas()
    })
  }

  // EQB18.1: con código, la variante sale del código aunque el texto del servidor cambie.
  it.each([
    ['yaAsignada', E.yaAsignadaParticular],
    ['alumnoAjeno', E.alumnoAjenoParticular],
    ['yaCerro', E.yaCerroParticular],
  ])('particular con código %s y otro texto: la variante', async (codigo, esperado) => {
    olvidarLecturas()
    servidor('particular', 'Un texto nuevo del grupo.', codigo)
    await abrir()
    fireEvent.click(await screen.findByLabelText(/Tarea de Física/))
    fireEvent.click(screen.getByRole('button', { name: T.ficha.mandar('Ana') }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(esperado))
    olvidarLecturas()
  })

  it('curso con código: queda el texto del servidor, con «curso»', async () => {
    olvidarLecturas()
    servidor('curso', E.yaAsignada, 'yaAsignada')
    await abrir()
    fireEvent.click(await screen.findByLabelText(/Tarea de Física/))
    fireEvent.click(screen.getByRole('button', { name: T.ficha.mandar('Ana') }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(vocabularioDe('curso')(E.yaAsignada)))
    olvidarLecturas()
  })

  it('el texto de carga de la particular no dice «grupo»', () => {
    expect(T.ficha.cargandoParticular).not.toMatch(/grupo/i)
  })
})

describe('MandarAUnAlumno · EQB17.3, la nota del plan Aula', () => {
  const inicial = (disponible: boolean, permitido: boolean, grupos = [GRUPO_A]) => ({ disponible, permitido, grupos, tareas: TAREAS })
  const montar = (datos: ReturnType<typeof inicial>, armarHref = '/teacher?seccion=tareas') =>
    render(<MandarAUnAlumno destino={{ userId: 'u1' }} nombre="Ana" armarHref={armarHref} inicial={datos} />)

  it('plan Aula: sin el botón de mandar, se explica; armar sigue estando', () => {
    montar(inicial(true, false))
    expect(screen.getByText(T.ficha.soloPlanParticular)).toBeTruthy()
    expect(screen.queryByRole('button', { name: T.ficha.boton })).toBeNull()
    expect(screen.getByRole('link', { name: T.ficha.armarNueva })).toBeTruthy()
  })

  it('plan Aula sin destino para armar: queda la nota sola', () => {
    render(<MandarAUnAlumno destino={{ invitacionId: 12 }} nombre="Ana" inicial={inicial(true, false, [])} />)
    expect(screen.queryByText(T.ficha.soloPlanParticular)).toBeNull()
  })

  it.each([
    ['con permiso', inicial(true, true)],
    ['sin la 052', inicial(false, false)],
    ['sin grupos abiertos', inicial(true, false, [])],
  ])('%s: sin nota', (_caso, datos) => {
    montar(datos)
    expect(screen.queryByText(T.ficha.soloPlanParticular)).toBeNull()
  })
})

describe('EQB19.2 · sumar a una tarea programada', () => {
  const mandarConApertura = async (opens_at: string | null) => {
    await abrir()
    await screen.findByText('Tarea de Física')
    const original = fetch as unknown as (url: string, init?: RequestInit) => Promise<unknown>
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) =>
        init?.method === 'POST'
          ? { ok: true, status: 200, json: async () => ({ assignment: { id: 50 }, assignments: [{ id: 50, teacher_quiz_id: 1, opens_at }] }) }
          : original(url, init),
      ),
    )
    fireEvent.click(screen.getByRole('radio'))
    fireEvent.click(screen.getByRole('button', { name: T.ficha.mandar('Ana') }))
  }

  it('dice cuándo la va a ver, en hora de Argentina', async () => {
    await mandarConApertura('2099-12-24T11:00:00.000Z')
    await screen.findByText(T.ficha.hechoProgramada('Ana'))
    expect(screen.getByText(T.ficha.hechoProgramadaDetalle('24/12', '08:00'))).toBeTruthy()
    expect(screen.queryByText(T.ficha.hechoDetalle)).toBeNull()
  })

  it.each([null, '2020-01-01T00:00:00.000Z'])('con apertura %s, la ve ya', async (opens) => {
    await mandarConApertura(opens)
    await screen.findByText(T.ficha.hecho('Ana'))
    expect(screen.getByText(T.ficha.hechoDetalle)).toBeTruthy()
  })
})

describe('EQC9.4 · cambia el alumno sin que se vuelva a montar', () => {
  it('el grupo elegido a mano que el nuevo no tiene no deja la lista vacía', async () => {
    alumno = { disponible: true, permitido: true, grupos: [GRUPO_A, GRUPO_B] }
    const { rerender } = render(<MandarAUnAlumno destino={{ userId: 'u1' }} nombre="Ana" />)
    fireEvent.click(await screen.findByRole('button', { name: T.ficha.boton }))
    fireEvent.click(await screen.findByRole('button', { name: /Química/ }))
    await screen.findByText('Tarea de Química')
    alumno = { disponible: true, permitido: true, grupos: [GRUPO_A] }
    await act(async () => {
      rerender(<MandarAUnAlumno destino={{ userId: 'u2' }} nombre="Beto" />)
      await vaciarPromesas()
    })
    expect(screen.getByText('Tarea de Física')).toBeTruthy()
  })

  it('la tarea ya marcada que no es de su grupo no deja «Mandar» encendido', async () => {
    alumno = { disponible: true, permitido: true, grupos: [GRUPO_A, GRUPO_B] }
    const { rerender } = render(<MandarAUnAlumno destino={{ userId: 'u1' }} nombre="Ana" />)
    fireEvent.click(await screen.findByRole('button', { name: T.ficha.boton }))
    fireEvent.click(await screen.findByRole('button', { name: /Química/ }))
    fireEvent.click(await screen.findByRole('radio', { name: /Tarea de Química/ }))
    alumno = { disponible: true, permitido: true, grupos: [GRUPO_A] }
    await act(async () => {
      rerender(<MandarAUnAlumno destino={{ userId: 'u2' }} nombre="Beto" />)
      await vaciarPromesas()
    })
    expect(screen.getByText('Tarea de Física')).toBeTruthy()
    expect((screen.getByRole('button', { name: T.ficha.mandar('Beto') }) as HTMLButtonElement).disabled).toBe(true)
  })
})

/** L59 (K11) · Con el plan vencido no se ofrece mandar: se dice. */
describe('MandarAUnAlumno con el plan vencido', () => {
  it('no hay botón de mandar y dice que venció', async () => {
    alumno = { disponible: true, permitido: false, vencido: true, grupos: [GRUPO_A] }
    render(<MandarAUnAlumno destino={{ userId: 'u1' }} nombre="Ana" />)
    await screen.findByText(PLAN.vencimiento.lineaResumida)
    expect(screen.queryByRole('button', { name: T.ficha.boton })).toBeNull()
    expect(screen.queryByText(T.ficha.soloPlanParticular)).toBeNull()
  })
})
