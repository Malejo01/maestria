// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { PaginaDelGrupo, type GrupoDeLaPagina } from './pagina-del-grupo'
import { MIS_GRUPOS, PAGINA_DEL_GRUPO } from '@/lib/textos'
import { olvidarLecturas } from '@/lib/pedir-json'

/**
 * Tanda AF · AF1 (AC1). La cabecera de la página del grupo según la modalidad:
 * el particular ve «Tu link para alumnos» ARRIBA DE TODO; el de curso, el
 * encabezado de siempre y el link debajo. Los hijos pesados van simulados:
 * acá sólo importa la cabecera.
 */
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/teacher/grupos/4',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/components/docente/armar-diagnostico', () => ({ ArmarDiagnostico: () => null }))
vi.mock('@/components/sistema/como-funciona', () => ({ ComoFunciona: () => null }))
vi.mock('./reportes-del-grupo', () => ({ ReportesDelGrupo: () => null }))
vi.mock('./aviso-de-invitados', () => ({ AvisoDeInvitados: () => null }))
vi.mock('./mandar-tarea-al-grupo', () => ({ MandarTareaAlGrupo: () => null }))
vi.mock('./planilla-del-grupo', () => ({ PlanillaDelGrupo: () => null }))
// EQB27.2b · Se anota lo que la cabecera le pide al vacío de Tareas.
const tareasPedidas = vi.hoisted(() => ({ mandarSecundario: undefined as boolean | undefined }))
vi.mock('./tareas-del-grupo', () => ({
  TareasDelGrupo: (p: { mandarSecundario?: boolean }) => {
    tareasPedidas.mandarSecundario = p.mandarSecundario
    return <p>panel-tareas</p>
  },
}))
vi.mock('./temas-del-grupo', () => ({ TemasDelGrupo: () => null }))
// AS6: los diagnósticos del grupo se cambian por test.
const diagnosticosSimulados: { datos: unknown } = { datos: null }
vi.mock('./diagnosticos-del-grupo', () => ({
  DiagnosticosDelGrupo: () => null,
  useDiagnosticosDelGrupo: () => ({ datos: diagnosticosSimulados.datos, leer: vi.fn() }),
}))

afterEach(async () => {
  cleanup()
  // Radix programa un timer al cerrar un diálogo: se le da un turno para que corra antes del teardown (LS8).
  if (!vi.isFakeTimers()) await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
  diagnosticosSimulados.datos = null
})

const grupo: GrupoDeLaPagina = {
  id: 4,
  nombre: 'Física de Prueba',
  codigo: 'ABC123',
  estado: 'open',
  materiaId: 1,
  materia: 'Física',
  nivel: 'Secundario',
  grado: '4to Año',
}

function simularRed(modalidad: string | null) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/teacher/plan') return new Response(JSON.stringify({ plan: { modalidad }, renovar: null }))
      if (url === '/api/teacher/classrooms') return new Response(JSON.stringify({ classrooms: [] }))
      return new Response(JSON.stringify({ students: [], topics: [], assignments: [], summary: null }))
    }),
  )
}

const dibujar = () => render(<PaginaDelGrupo grupo={grupo} pestana="alumnos" nuevo={false} />)

import userEvent from '@testing-library/user-event'
import { CARGA_FALLIDA, CONFIRMAR, INFORME_IMPRESO, PAGINA_DEL_GRUPO as T, vocabularioDe } from '@/lib/textos'
import { dejarPasar } from '@/tests/lib/turnos'

describe('PaginaDelGrupo — según la modalidad (AF1)', () => {
  it('particular: «Tu link para alumnos» arriba de todo, antes del nombre del grupo, con su explicación', async () => {
    simularRed('particular')
    dibujar()
    const titulo = await screen.findByText(MIS_GRUPOS.particular.titulo)
    const nombre = screen.getByRole('heading', { level: 1, name: grupo.nombre })
    expect(titulo.compareDocumentPosition(nombre) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText(MIS_GRUPOS.particular.explicacion('ABC123'))).toBeTruthy()
    // El link se muestra una sola vez (arriba), no repetido debajo.
    expect(screen.getAllByText(/\/aula\/ABC123/)).toHaveLength(1)
  })

  it('curso: no cambia — sin «Tu link para alumnos» y el link va debajo del nombre', async () => {
    simularRed('curso')
    dibujar()
    const nombre = await screen.findByRole('heading', { level: 1, name: grupo.nombre })
    // Dejar que termine de leer el plan antes de afirmar que NO está.
    await waitFor(() => expect((globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.some((c) => c[0] === '/api/teacher/plan')).toBe(true))
    // Espera fija a propósito: se afirma que «Tu link para alumnos» NO aparece una vez leído el plan; no hay evento que esperar.
    await act(async () => { await dejarPasar(50) }) // LS136: dentro de act, el fetch simulado contesta mientras se espera
    expect(screen.queryByText(MIS_GRUPOS.particular.titulo)).toBeNull()
    const link = screen.getByText(/\/aula\/ABC123/)
    expect(nombre.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('sin modalidad (todavía no leyó el plan o falló): se ve como curso', async () => {
    simularRed(null)
    dibujar()
    await screen.findByRole('heading', { level: 1, name: grupo.nombre })
    // Espera fija a propósito: se afirma que «Tu link para alumnos» NO aparece sin modalidad; no hay evento que esperar.
    await act(async () => { await dejarPasar(50) }) // LS136: dentro de act, el fetch simulado contesta mientras se espera
    expect(screen.queryByText(MIS_GRUPOS.particular.titulo)).toBeNull()
  })

  it('mientras el plan no se leyó no se pinta ni el link de curso ni «Tu link para alumnos» (sin parpadeo)', async () => {
    let soltarPlan: (r: Response) => void = () => {}
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url === '/api/teacher/plan') return new Promise<Response>((res) => (soltarPlan = res))
        if (url === '/api/teacher/classrooms') return Promise.resolve(new Response(JSON.stringify({ classrooms: [] })))
        return Promise.resolve(new Response(JSON.stringify({ students: [], topics: [], assignments: [], summary: null })))
      }),
    )
    dibujar()
    await screen.findByRole('heading', { level: 1, name: grupo.nombre })
    // Espera fija a propósito: se afirma que con el plan pendiente NO se pinta ningún link (sin parpadeo); el plan lo suelta el test más abajo.
    await act(async () => { await dejarPasar(50) }) // LS136: dentro de act, el fetch simulado contesta mientras se espera
    expect(screen.queryByText(MIS_GRUPOS.particular.titulo)).toBeNull()
    expect(screen.queryByText(/\/aula\/ABC123/)).toBeNull()
    expect(screen.queryByRole('button', { name: MIS_GRUPOS.copiarLink(grupo.nombre) })).toBeNull()

    soltarPlan(new Response(JSON.stringify({ plan: { modalidad: 'particular' }, renovar: null })))
    expect(await screen.findByText(MIS_GRUPOS.particular.titulo)).toBeTruthy()
    expect(screen.getByText(/\/aula\/ABC123/)).toBeTruthy()
  })

  it('si el plan no se pudo leer, el link aparece igual (como curso) y no queda el hueco para siempre', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/teacher/plan') return new Response('{}', { status: 500 })
        if (url === '/api/teacher/classrooms') return new Response(JSON.stringify({ classrooms: [] }))
        return new Response(JSON.stringify({ students: [], topics: [], assignments: [], summary: null }))
      }),
    )
    dibujar()
    expect(await screen.findByText(/\/aula\/ABC123/)).toBeTruthy()
    expect(screen.queryByText(MIS_GRUPOS.particular.titulo)).toBeNull()
  })
})

// LS5: estos tests usan modalidad curso, que dice «curso» donde los textos dicen «grupo».
const vc = vocabularioDe('curso')

describe('PaginaDelGrupo — «Más» y el cierre con confirmación (AG, AG5)', () => {
  it('Copiar link queda a la vista; Regenerar código, Imprimir y Cerrar van en «Más acciones»', async () => {
    simularRed('curso')
    const usuario = userEvent.setup()
    dibujar()
    await screen.findByRole('heading', { level: 1, name: grupo.nombre })
    expect(screen.getByRole('button', { name: vc(MIS_GRUPOS.copiarLink(grupo.nombre)) })).toBeTruthy()
    expect(screen.queryByRole('button', { name: T.regenerarCodigo })).toBeNull()
    expect(screen.queryByRole('button', { name: vc(MIS_GRUPOS.cerrar) })).toBeNull()
    await usuario.click(screen.getByRole('button', { name: vc(T.mas) }))
    expect(await screen.findByRole('menuitem', { name: T.regenerarCodigo })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: vc(MIS_GRUPOS.cerrar) })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: INFORME_IMPRESO.boton })).toBeTruthy()
  })

  it('«Cerrar grupo» desde el menú pregunta antes de cerrar', async () => {
    simularRed('curso')
    const usuario = userEvent.setup()
    dibujar()
    await screen.findByRole('heading', { level: 1, name: grupo.nombre })
    await usuario.click(screen.getByRole('button', { name: vc(T.mas) }))
    await usuario.click(await screen.findByRole('menuitem', { name: vc(MIS_GRUPOS.cerrar) }))
    expect(await screen.findByText(vc(CONFIRMAR.cerrarGrupo.titulo('@')).replace('@', grupo.nombre))).toBeTruthy()
    const llamadas = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls
    expect(llamadas.some((c) => (c[1] as RequestInit | undefined)?.method === 'PATCH')).toBe(false)
  })

  it('con teclado: «Más» → «Cerrar grupo» → el diálogo toma el foco → Escape lo devuelve al disparador y no deja la página bloqueada', async () => {
    simularRed('curso')
    const usuario = userEvent.setup()
    dibujar()
    await screen.findByRole('heading', { level: 1, name: grupo.nombre })
    const mas = screen.getByRole('button', { name: vc(T.mas) })
    act(() => mas.focus()) // LS136b: el foco manual del menú de Radix va dentro de act
    await usuario.keyboard('{Enter}')
    const cerrar = await screen.findByRole('menuitem', { name: vc(MIS_GRUPOS.cerrar) })
    act(() => cerrar.focus())
    await usuario.keyboard('{Enter}')
    const dialogo = await screen.findByRole('dialog')
    await waitFor(() => expect(dialogo.contains(document.activeElement)).toBe(true))
    await usuario.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(mas))
    expect(document.body.style.pointerEvents).not.toBe('none')
  })
})

describe('PaginaDelGrupo — el botón principal según el momento (AS6)', () => {
  function botonesDeAccion() {
    return screen
      .getAllByRole('button')
      .map((b) => b.textContent?.trim())
      .filter((t) => t === MIS_GRUPOS.armar || t === T.mandarTarea)
  }

  it('sin diagnósticos: «Armar diagnóstico» va primero', async () => {
    diagnosticosSimulados.datos = { disponible: true, grupo: { id: 4 }, diagnosticos: [] }
    simularRed('curso')
    dibujar()
    await screen.findByRole('heading', { level: 1, name: grupo.nombre })
    expect(botonesDeAccion()).toEqual([MIS_GRUPOS.armar, T.mandarTarea])
  })

  it('con un diagnóstico: «Mandar tarea» va primero', async () => {
    diagnosticosSimulados.datos = { disponible: true, grupo: { id: 4 }, diagnosticos: [{ id: 1 }] }
    simularRed('curso')
    dibujar()
    await screen.findByRole('heading', { level: 1, name: grupo.nombre })
    expect(botonesDeAccion()).toEqual([T.mandarTarea, MIS_GRUPOS.armar])
  })
})

describe('PaginaDelGrupo — el primario sin alumnos (EQB27.2)', () => {
  function red(invitedCount: number) {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/teacher/plan') return new Response(JSON.stringify({ plan: { modalidad: 'curso' }, renovar: null }))
        if (url === '/api/teacher/classrooms') return new Response(JSON.stringify({ classrooms: [] }))
        return new Response(JSON.stringify({ students: [], topics: [], assignments: [], summary: { studentCount: 0, invitedCount } }))
      }),
    )
  }
  const principal = (nombre: string) => screen.getByRole('button', { name: nombre }).className.includes('bg-accion')
  const copiar = MIS_GRUPOS.copiarLinkCurso(grupo.nombre)

  it('con 0 alumnos: «Copiar link» es el principal y «Armar diagnóstico» no', async () => {
    diagnosticosSimulados.datos = { disponible: true, grupo: { id: 4 }, diagnosticos: [] }
    red(0)
    dibujar()
    await screen.findByRole('button', { name: copiar })
    await waitFor(() => expect(principal(copiar)).toBe(true))
    expect(principal(MIS_GRUPOS.armar)).toBe(false)
    expect(principal(T.mandarTarea)).toBe(false)
  })

  it('con alumnos (o invitados): como siempre', async () => {
    diagnosticosSimulados.datos = { disponible: true, grupo: { id: 4 }, diagnosticos: [] }
    red(2)
    dibujar()
    await screen.findByText(/2 alumnos/)
    await screen.findByRole('button', { name: copiar })
    expect(principal(copiar)).toBe(false)
    expect(principal(MIS_GRUPOS.armar)).toBe(true)
  })
})

describe('PaginaDelGrupo — el contador de alumnos cuenta a los invitados (AT3)', () => {
  it('AU6c · si ninguno entró, el total no repite «todavía no entraron» (lo dice la planilla)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/teacher/plan') return new Response(JSON.stringify({ plan: { modalidad: 'curso' }, renovar: null }))
        if (url === '/api/teacher/classrooms') return new Response(JSON.stringify({ classrooms: [] }))
        return new Response(JSON.stringify({ students: [], topics: [], assignments: [], summary: { studentCount: 0, invitedCount: 30 } }))
      }),
    )
    dibujar()
    expect(await screen.findByText(/30 alumnos/)).toBeTruthy()
    expect(screen.queryByText(/30 invitados, todavía no entraron/)).toBeNull()
  })

  it('«7 alumnos (2 invitados, todavía no entraron)»: los que entraron más los invitados', async () => {
    const alumno = (i: number) => ({ memberId: i, userId: `u${i}`, displayName: `Alumno ${i}`, isVerified: true, attemptCount: 0, weakTopics: [] })
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/teacher/plan') return new Response(JSON.stringify({ plan: { modalidad: 'curso' }, renovar: null }))
        if (url === '/api/teacher/classrooms') return new Response(JSON.stringify({ classrooms: [] }))
        return new Response(
          JSON.stringify({ students: [1, 2, 3, 4, 5].map(alumno), topics: [], assignments: [], summary: { studentCount: 5, invitedCount: 2 } }),
        )
      }),
    )
    dibujar()
    expect(await screen.findByText(/7 alumnos \(2 invitados, todavía no entraron\)/)).toBeTruthy()
    // AT6b · El recuadro de números y la pestaña dicen lo mismo que la cabecera.
    expect(screen.getByText('7', { selector: 'dd' })).toBeTruthy()
    expect(screen.getByText(PAGINA_DEL_GRUPO.pestanas.alumnos(7))).toBeTruthy()
  })
})

describe('PaginaDelGrupo · LS118 · el aviso se anuncia en una región que ya estaba', () => {
  it('la región viva existe antes del aviso y el texto entra en el mismo nodo', async () => {
    simularRed('curso')
    const usuario = userEvent.setup()
    dibujar()
    await screen.findByRole('heading', { level: 1, name: grupo.nombre })
    const region = document.querySelector('[data-anuncio]') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    expect(region.textContent).toBe('')
    await usuario.click(screen.getByRole('button', { name: vc(T.mas) }))
    await usuario.click(await screen.findByRole('menuitem', { name: T.regenerarCodigo }))
    await usuario.click(await screen.findByRole('button', { name: T.regenerarDialogo.confirmar }))
    await waitFor(() => expect(region.textContent).toBe(vc(T.codigoNuevo)))
    expect(document.querySelector('[data-anuncio]')).toBe(region)
  })
})

describe('PaginaDelGrupo — EQB17.3, decisión 20: el rótulo de la nota de tareas', () => {
  for (const modalidad of ['particular', 'curso', null] as const) {
    it(`${modalidad ?? 'sin leer'}`, async () => {
      olvidarLecturas()
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
          if (url === '/api/teacher/plan') return new Response(JSON.stringify({ plan: { modalidad }, renovar: null }), { status: modalidad ? 200 : 500 })
          if (url === '/api/teacher/classrooms') return new Response(JSON.stringify({ classrooms: [] }))
          return new Response(JSON.stringify({ students: [], topics: [], assignments: [], summary: { studentCount: 1, groupAverage: 8, inactiveCount: 0 } }))
        }),
      )
      dibujar()
      const esperado = modalidad === 'particular' ? T.resumen.promedioParticular : modalidad === 'curso' ? 'nota de tareas del curso' : T.resumen.promedio
      expect(await screen.findByText(esperado)).toBeTruthy()
      if (modalidad === 'particular') expect(screen.queryByText(T.resumen.promedio)).toBeNull()
      olvidarLecturas()
    })
  }
})

describe('PaginaDelGrupo — el vacío de Tareas sin alumnos (EQB27.2b)', () => {
  it.each([
    [0, true],
    [1, false],
  ])('con %i invitados, «Mandar tarea» del vacío va secundario: %s', async (invitedCount, secundario) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/teacher/plan') return new Response(JSON.stringify({ plan: { modalidad: 'curso' }, renovar: null }))
        if (url === '/api/teacher/classrooms') return new Response(JSON.stringify({ classrooms: [] }))
        return new Response(JSON.stringify({ students: [], topics: [], assignments: [], summary: { studentCount: 0, invitedCount } }))
      }),
    )
    render(<PaginaDelGrupo grupo={grupo} pestana="tareas" nuevo={false} />)
    await screen.findByText('panel-tareas')
    await waitFor(() => expect(tareasPedidas.mandarSecundario).toBe(secundario))
  })
})

describe('PaginaDelGrupo · el curso que no recibe por link (EQB28.2)', () => {
  const aviso = 'Con el plan gratis, el link recibe alumnos en un solo curso: 3.º A. Para sumar este curso, mirá los planes.'
  const fila = (id: number, name: string, recibePorLink: boolean) => ({ id, name, join_code: 'ABC123', status: 'open', new_guests_today: 0, guest_join_limit: 10, recibePorLink })
  const simular = (recibe: boolean, invitados = 0) => {
    olvidarLecturas()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/teacher/plan') return new Response(JSON.stringify({ plan: { modalidad: 'curso' }, renovar: null }))
        if (url === '/api/teacher/classrooms') return new Response(JSON.stringify({ classrooms: [fila(4, grupo.nombre, recibe), fila(5, '3.º A', true)] }))
        return new Response(JSON.stringify({ students: [], topics: [], assignments: [], summary: invitados ? { invitedCount: invitados, studentCount: 0, inactiveCount: 0, groupAverage: null } : null }))
      }),
    )
  }
  const copiar = () => screen.queryByRole('button', { name: MIS_GRUPOS.copiarLinkCurso(grupo.nombre) })

  it('sin nadie: no ofrece copiar el link ni muestra el código, dice cuál curso recibe y lleva a los planes', async () => {
    simular(false)
    dibujar()
    expect(await screen.findByText(aviso)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ver los planes' }).getAttribute('href')).toBe('/precios')
    expect(copiar()).toBeNull()
    expect(document.body.textContent).not.toContain('ABC123')
    expect(screen.queryByText(/Los que cargaste por nombre/)).toBeNull()
  })

  it('con invitados por nombre: el link queda, como secundario', async () => {
    simular(false, 2)
    dibujar()
    expect(await screen.findByText(`${aviso} Los que cargaste por nombre sí entran.`)).toBeTruthy()
    expect(document.body.textContent).toContain('Código ABC123')
    expect(copiar()?.className).not.toContain('bg-accion ')
  })

  it('el que recibe queda como antes: «Copiar link» y sin aviso', async () => {
    simular(true)
    dibujar()
    await waitFor(() => expect(copiar()).toBeTruthy())
    expect(screen.queryByText(/el link recibe alumnos en un solo curso/)).toBeNull()
  })
})

describe('EQB34.1 · el informe llega antes que el plan', () => {
  it('no muestra los números del grupo hasta saber la modalidad', async () => {
    let soltarPlan: (r: Response) => void = () => {}
    olvidarLecturas()
    const summary = { studentCount: 1, inactiveCount: 1, totalAttempts: 0, groupAverage: null, tareasEntregadas: 0, tareasEntregadasConSueltas: 3, inactiveCountConSueltas: 0, weakTopicCount: 0 }
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url === '/api/teacher/plan') return new Promise<Response>((res) => (soltarPlan = res))
        if (url === '/api/teacher/classrooms') return Promise.resolve(new Response(JSON.stringify({ classrooms: [] })))
        return Promise.resolve(new Response(JSON.stringify({ students: [], topics: [], assignments: [], summary })))
      }),
    )
    dibujar()
    // Espera fija a propósito: se afirma que los números NO aparecen con el informe ya contestado.
    await act(async () => { await dejarPasar(50) })
    expect(screen.queryByText(T.resumen.resueltos)).toBeNull()
    expect(screen.getByText(T.alumnosSinDato, { exact: false })).toBeTruthy()
    await act(async () => soltarPlan(new Response(JSON.stringify({ plan: { modalidad: 'particular' }, renovar: null }))))
    const etiqueta = await screen.findByText(T.resumen.resueltos)
    expect(etiqueta.parentElement!.querySelector('dd')!.textContent).toBe('3')
  })
})

describe('EQB35.2 · sin el plan todavía, no se supone curso ni grupo', () => {
  it('no dice «Cursos», «grupo», «curso» ni «invitados»; cuando llega, sí', async () => {
    let soltar = () => {}
    const plan = new Promise<Response>((resolver) => {
      soltar = () => resolver(new Response(JSON.stringify({ plan: { modalidad: 'particular' }, renovar: null })))
    })
    olvidarLecturas()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/teacher/plan') return plan
        if (url === '/api/teacher/classrooms') return new Response(JSON.stringify({ classrooms: [] }))
        if (url.endsWith('/practica-invitados')) return new Response(JSON.stringify({ disponible: true, activa: false }))
        return new Response(JSON.stringify({ students: [], topics: [], assignments: [], summary: null }))
      }),
    )
    const { container } = render(<PaginaDelGrupo grupo={{ ...grupo, nombre: 'Física', estado: 'closed' }} pestana="alumnos" nuevo />)
    await act(async () => dejarPasar(20))
    const leido = () => [container.textContent, ...[...container.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label'))].join(' | ')
    expect(leido()).not.toMatch(/grupo|curso|invitado/i)
    expect(screen.getByText(PAGINA_DEL_GRUPO.sinModalidad.cargando)).toBeTruthy()
    await act(async () => soltar())
    expect(await screen.findByText(PAGINA_DEL_GRUPO.cerradoParticular)).toBeTruthy()
    expect(screen.getByRole('button', { name: PAGINA_DEL_GRUPO.reabrirParticular })).toBeTruthy()
  })
})

describe('EQB40.1 · la nota de tareas del encabezado', () => {
  it('dice lo que falta corregir', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url === '/api/teacher/plan') return new Response(JSON.stringify({ plan: { modalidad: 'curso' }, renovar: null }))
      if (url === '/api/teacher/classrooms') return new Response(JSON.stringify({ classrooms: [] }))
      return new Response(JSON.stringify({
        students: [{ porCorregirPorTarea: { '10': 2 } }, { porCorregirPorTarea: { '10': 1 } }],
        topics: [], assignments: [{ id: 10, title: 'T' }],
        summary: { studentCount: 2, groupAverage: 10, tareasEntregadas: 2, ejerciciosPractica: 0, inactiveCount: 0 },
      }))
    }))
    dibujar()
    expect(await screen.findByText('faltan 3 por corregir')).toBeTruthy()
  })
})

describe('L35-c (C498) · el seguimiento habla como la modalidad', () => {
  function red(modalidad: 'curso' | 'particular', informe: () => Promise<Response>) {
    olvidarLecturas()
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url === '/api/teacher/plan') return new Response(JSON.stringify({ plan: { modalidad }, renovar: null }))
      if (url === '/api/teacher/classrooms') return new Response(JSON.stringify({ classrooms: [] }))
      if (url.endsWith('/report')) return informe()
      return new Response(JSON.stringify({ disponible: false }))
    }))
  }
  for (const [modalidad, que, cargando, prohibido] of [
    ['curso', vc(T.queCargamos), vc(T.cargando), /grupo/i],
    ['particular', T.queCargamosParticular, T.cargandoParticular, /curso|grupo/i],
  ] as const) {
    it(`${modalidad}: mientras carga`, async () => {
      red(modalidad, () => new Promise<Response>(() => {}))
      dibujar()
      expect((await screen.findByText(cargando)).textContent).not.toMatch(prohibido)
    })
    it(`${modalidad}: si el informe falla`, async () => {
      red(modalidad, async () => new Response('{}', { status: 500 }))
      dibujar()
      const titulo = await screen.findByText(CARGA_FALLIDA.titulo(que))
      expect(titulo.textContent).not.toMatch(prohibido)
    })
  }
})
