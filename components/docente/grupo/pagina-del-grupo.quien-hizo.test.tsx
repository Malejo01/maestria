// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { PaginaDelGrupo, type GrupoDeLaPagina } from './pagina-del-grupo'
import { MIS_GRUPOS, PAGINA_DEL_GRUPO, vocabularioDe } from '@/lib/textos'
import { olvidarLecturas } from '@/lib/pedir-json'

/** EQB24.1 · Con `tarea` en la URL, «Quién hizo» va apenas después del título. Datos ficticios. */
let consulta = ''
const diag = vi.hoisted(() => ({ datos: null as unknown }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/teacher/grupos/4',
  useSearchParams: () => new URLSearchParams(consulta),
}))
vi.mock('@/components/docente/armar-diagnostico', () => ({ ArmarDiagnostico: () => null }))
vi.mock('@/components/sistema/como-funciona', () => ({ ComoFunciona: () => null }))
vi.mock('@/components/docente/entro-de-nuevo', () => ({ EntroDeNuevo: () => null }))
vi.mock('@/components/share-quiz-dialog', () => ({ ShareQuizDialog: () => null }))
vi.mock('./reportes-del-grupo', () => ({ ReportesDelGrupo: () => null }))
vi.mock('./aviso-de-invitados', () => ({ AvisoDeInvitados: () => null }))
vi.mock('./practica-de-invitados', () => ({ PracticaDeInvitados: () => null }))
vi.mock('./mandar-tarea-al-grupo', () => ({ MandarTareaAlGrupo: () => null }))
vi.mock('./rindiendo-ahora', () => ({ RindiendoAhora: () => null }))
vi.mock('./planilla-de-tarea', () => ({ PlanillaDeTarea: (p: { idTitulo?: string }) => <h3 id={p.idTitulo}>panel-quien-hizo</h3> }))
vi.mock('./diagnosticos-del-grupo', () => ({
  DiagnosticosDelGrupo: () => null,
  useDiagnosticosDelGrupo: () => ({ datos: diag.datos, leer: vi.fn() }),
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  olvidarLecturas()
  consulta = ''
  diag.datos = null
})

const grupo: GrupoDeLaPagina = { id: 4, nombre: 'Física de Prueba', codigo: 'ABC123', estado: 'open', materiaId: 1, materia: 'Física', nivel: 'Secundario', grado: '4to Año' }
const tarea = { id: 9, title: 'Tarea de prueba', questionCount: 5, opensAt: null, dueAt: null, maxAttempts: null, submittedCount: 0, pendingCount: 1, attemptCount: 0, averageScore: null }

function simularRed(modalidad: string, tareas: object[] = [tarea]) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/teacher/plan') return new Response(JSON.stringify({ plan: { modalidad }, renovar: null }))
      if (url === '/api/teacher/classrooms') return new Response(JSON.stringify({ classrooms: [] }))
      if (url.includes('/quien-falta')) return new Response(JSON.stringify({ tareas: [] }))
      // EQB27.2 · Con un alumno: sin nadie, el primario es «Copiar link».
      const students = [{ memberId: 1, userId: 'u1', displayName: 'Alumno 1', isVerified: true, attemptCount: 0, weakTopics: [] }]
      return new Response(JSON.stringify({ students, topics: [], assignments: tareas, summary: { studentCount: 1, groupAverage: null, inactiveCount: 0 } }))
    }),
  )
}

const antes = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
const dibujar = () => render(<PaginaDelGrupo grupo={grupo} pestana="tareas" nuevo={false} />)

describe('PaginaDelGrupo — «Quién hizo» primero (EQB24.1)', () => {
  it.each(['particular', 'curso'])('%s con `tarea`: título, panel y recién después el link, los botones y las pestañas', async (modalidad) => {
    consulta = 'pestaña=tareas&tarea=9'
    simularRed(modalidad)
    dibujar()
    const panel = await screen.findByText('panel-quien-hizo')
    const link = await screen.findByText(/\/aula\/ABC123/)
    expect(antes(screen.getByRole('heading', { level: 1 }), panel)).toBe(true)
    expect(antes(panel, link)).toBe(true)
    expect(antes(panel, screen.getByRole('button', { name: modalidad === 'particular' ? PAGINA_DEL_GRUPO.masParticular : vocabularioDe('curso')(PAGINA_DEL_GRUPO.mas) }))).toBe(true)
    expect(antes(panel, screen.getByRole('navigation', { name: /Secciones/ }))).toBe(true)
    expect(screen.getAllByText('panel-quien-hizo')).toHaveLength(1)
    expect(screen.getAllByText(/\/aula\/ABC123/)).toHaveLength(1)
  })

  it('particular sin `tarea` y con alumnos: «Tu link para alumnos» va debajo de las pestañas (C555)', async () => {
    consulta = 'pestaña=tareas'
    simularRed('particular')
    dibujar()
    const titulo = await screen.findByText(MIS_GRUPOS.particular.titulo)
    expect(antes(screen.getByRole('navigation', { name: /Secciones/ }), titulo)).toBe(true)
  })

  it('sin nota todavía, la tarjeta del promedio no aparece (ni ningún «—»)', async () => {
    consulta = 'pestaña=tareas'
    simularRed('particular')
    const { container } = dibujar()
    await screen.findByText(PAGINA_DEL_GRUPO.resumen.alumnos)
    await waitFor(() => expect(screen.getByText(tarea.title)).toBeTruthy())
    expect(screen.queryByText(PAGINA_DEL_GRUPO.resumen.promedioParticular)).toBeNull()
    expect(container.textContent).not.toContain('—')
  })
})

/** EQB26.1 · N1 y N6 del recorrido EQB25. */
const esPrincipal = (e: Element) => e.className.split(' ').includes('bg-accion')
const armar = () => screen.findByRole('button', { name: MIS_GRUPOS.armar })
const conDiagnosticos = { disponible: true, grupo: true, diagnosticos: [] }

describe.each([
  ['del grupo', tarea],
  ['para un solo alumno', { ...tarea, individual: true, destinatario: 'Alumna de Prueba' }],
])('PaginaDelGrupo — «Quién hizo» con una tarea %s (EQB26.1)', (_nombre, pedida) => {
  it('«Armar diagnóstico» y «Ocultar» son secundarios', async () => {
    consulta = 'pestaña=tareas&tarea=9'
    diag.datos = conDiagnosticos
    simularRed('particular', [pedida])
    dibujar()
    await screen.findByText('panel-quien-hizo')
    expect(esPrincipal(await armar())).toBe(false)
    const ocultar = screen.getByRole('button', { name: new RegExp(`^${PAGINA_DEL_GRUPO.tareas.ocultarQuienes}`) })
    expect(esPrincipal(ocultar)).toBe(false)
  })

  it('a 390 el panel deja aire al foco sin correr la alineación ni salirse de la tarjeta', async () => {
    consulta = 'pestaña=tareas&tarea=9'
    simularRed('particular', [pedida])
    const { container } = dibujar()
    const region = (await screen.findByText('panel-quien-hizo')).closest('[role="region"]')!
    const clases = region.className.split(' ')
    expect(clases).toEqual(expect.arrayContaining(['max-sm:border-0', 'max-sm:-mx-2', 'max-sm:p-2']))
    expect(clases).not.toContain('max-sm:p-0')
    // Con `w-full`, el margen negativo correría el panel en vez de ensancharlo.
    if (clases.includes('w-full')) expect(clases).toContain('max-sm:w-auto')
    // Sin scroll a 320: los 8 px del margen entran en el padding de la cabecera, y la página recorta el eje x.
    expect(region.closest('header')!.className.split(' ')).toContain('p-4')
    expect(container.firstElementChild!.className).toContain('overflow-x-clip')
  })
})

describe('PaginaDelGrupo — sin `tarea` (EQB26.1)', () => {
  it('sin tareas mandadas, «Armar diagnóstico» sigue principal', async () => {
    consulta = 'pestaña=tareas'
    diag.datos = conDiagnosticos
    simularRed('particular', [])
    dibujar()
    expect(esPrincipal(await armar())).toBe(true)
  })
})
