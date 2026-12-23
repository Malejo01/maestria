// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MisAlumnos } from '@/components/docente/mis-alumnos'
import { MisGrupos } from '@/components/docente/mis-grupos'
import { EstaSemana } from '@/components/docente/esta-semana'
import { Correcciones } from '@/components/docente/correcciones'
import { FichaAlumno } from '@/components/docente/ficha-alumno'
import { MisAulas } from '@/components/alumno/mis-aulas'
import { Campanita } from '@/components/sistema/campanita'
import { AVISOS_ALUMNO, AVISOS_DOCENTE } from '@/lib/textos'

/**
 * AN4 · Pantallas vacías que explican. Cada lista principal de las dos
 * experiencias, con la lectura simulada vacía, dice qué va ahí (título), para
 * qué sirve (una frase) y trae EXACTAMENTE un botón con destino. Datos
 * ficticios, sin servidor.
 *
 * Excepción (CE3): «Correcciones» sin respuestas largas es una sola línea de texto, sin tarjeta de estado vacío ni botón.
 */
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/',
}))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { name: 'Prueba' } }, status: 'authenticated' }) }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('@/components/docente/grupo/crear-grupo', () => ({ CrearGrupo: () => <button type="button">Crear curso</button> }))
vi.mock('@/components/docente/seccion-diagnostico', () => ({ SeccionDiagnostico: () => null }))
vi.mock('@/components/docente/ficha-pedagogica', () => ({ FichaPedagogica: () => null }))
vi.mock('@/components/docente/subir-programa', () => ({ SubirPrograma: () => null }))
vi.mock('@/components/docente/editor-preparacion', () => ({ EditorPreparacion: () => null }))
vi.mock('@/components/docente/compartir-informe', () => ({ CompartirInforme: () => null }))
vi.mock('@/components/sistema/como-funciona', () => ({ ComoFunciona: () => null }))

afterEach(async () => {
  cleanup()
  // El FocusScope de Radix despacha un evento en un setTimeout(0) al desmontarse: se deja correr con el
  // jsdom todavía vivo (si cae al terminar el archivo, vitest lo cuenta como error no manejado y el CI falla).
  await new Promise((r) => setTimeout(r, 0))
  vi.unstubAllGlobals()
})

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })
const simular = (cuerpo: unknown) => vi.stubGlobal('fetch', vi.fn(async () => json(cuerpo)))

/** Un estado vacío del sistema: título, explicación y exactamente una acción (botón o link con destino). */
function verificarVacio(raiz: ParentNode = document.body, indice = 0) {
  const vacio = raiz.querySelectorAll<HTMLElement>('[data-estado-vacio]')[indice]
  expect(vacio, 'no se dibujó el estado vacío').toBeTruthy()
  const titulo = vacio.querySelector('h2, h3, p')
  expect(titulo?.textContent?.trim().length ?? 0).toBeGreaterThan(3)
  const explicacion = vacio.querySelector('p.cuerpo-s')
  expect(explicacion?.textContent?.trim().length ?? 0).toBeGreaterThan(20)
  const acciones = vacio.querySelectorAll('button, a[href]')
  expect(acciones.length).toBe(1)
  const accion = acciones[0]
  expect(accion.textContent?.trim().length ?? 0).toBeGreaterThan(2)
  if (accion.tagName === 'A') expect(accion.getAttribute('href')).toMatch(/^\//)
  return vacio
}

describe('AN4 · docente', () => {
  const sinNada = { alumnos: [], sugerencia: null, resumen: { temaFlojo: null, tareasEstaSemana: 0 }, materias: [] }
  const props = { agregarAbierto: false, onAgregarCambia: () => {}, onArmarTarea: () => {}, refrescarCon: 0 }

  it('Mis alumnos sin materias: explica y lleva a armar la primera materia', async () => {
    simular(sinNada)
    render(<MisAlumnos {...props} />)
    await screen.findByText('Primero armá tu materia')
    const vacio = verificarVacio()
    expect(within(vacio).getByRole('link').getAttribute('href')).toBe('/teacher?seccion=materias&crear=materia')
  })

  it('Mis alumnos con materia y sin alumnos: un solo botón «Agregar alumno»', async () => {
    simular({ ...sinNada, materias: [{ id: 1, nombre: 'Matemática', nivel: 'Secundario', grado: '3er Año' }] })
    render(<MisAlumnos {...props} />)
    await screen.findByText('Todavía no agregaste alumnos')
    const vacio = verificarVacio()
    expect(within(vacio).getByRole('button').textContent).toBe('Agregar alumno')
  })

  it('Mis grupos sin grupos, particular: un solo botón hacia agregar alumno', async () => {
    simular({ classrooms: [] })
    render(<MisGrupos materias={[]} modalidad="particular" />)
    await waitFor(() => expect(document.querySelector('[data-estado-vacio]')).toBeTruthy())
    const vacio = verificarVacio()
    expect(within(vacio).getByRole('link').getAttribute('href')).toBe('/teacher?seccion=alumnos&vista=alumnos&agregar=1')
  })

  it('EQB29.2b · Mis cursos sin cursos: un solo botón, «Crear curso»', async () => {
    simular({ classrooms: [] })
    render(<MisGrupos materias={[]} modalidad="curso" />)
    await waitFor(() => expect(document.querySelector('[data-estado-vacio]')).toBeTruthy())
    expect(within(verificarVacio()).getByRole('button').textContent).toBe('Crear curso')
    expect(screen.getAllByRole('button', { name: 'Crear curso' })).toHaveLength(1)
  })

  it('Esta semana sin alumnos: explica y lleva a agregar al primero', async () => {
    simular({ resumen: { total: 0, filas: [], frase: '', nadie: true }, ultimaTarea: null, programaPendiente: null, examenes: [] })
    render(<EstaSemana />)
    await waitFor(() => expect(document.querySelector('[data-estado-vacio]')).toBeTruthy())
    const vacio = verificarVacio()
    expect(within(vacio).getByRole('link').getAttribute('href')).toContain('agregar=1')
  })

  it('CE3 · Correcciones sin respuestas largas: una línea, no una tarjeta de estado vacío', () => {
    const { container } = render(<Correcciones inicial={[]} />)
    expect(container.querySelector('[data-estado-vacio]')).toBeNull()
    expect(screen.getByText('Sin respuestas largas por corregir.')).toBeTruthy()
  })

  it('la ficha de un alumno sin actividad: una explicación y un solo paso, no tres secciones vacías', async () => {
    const ficha = {
      userId: 'alumno-prueba',
      nombre: 'Alumno de Prueba',
      contexto: '',
      sinCuenta: false,
      materias: [{ id: 7, nombre: 'Matemática' }],
      ultimaVez: null,
      temas: [],
      intentos: [],
      poblaciones: {
        tareas: { intentos: 0, ejercicios: 0, correctas: 0, calificadas: 0, porcentaje: null, nota: null },
        practica: { intentos: 0, ejercicios: 0, correctas: 0, calificadas: 0, porcentaje: null, mejora: null },
        diagnosticos: { intentos: 0 },
      },
      temaQueMejoro: null,
      errores: [],
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => (String(url).includes('/api/teacher/alumnos/') ? json({ ficha, hayLa051: false, grupos: [] }) : json({ disponible: false, materias: [] }))),
    )
    render(<FichaAlumno userId="alumno-prueba" />)
    await waitFor(() => expect(document.querySelector('[data-ficha-vacia]')).toBeTruthy())
    const vacio = verificarVacio()
    expect(within(vacio).getByRole('link').getAttribute('href')).toBe('/teacher?seccion=tareas&armar=1&materia=7')
  })
})

describe('AN4 · alumno', () => {
  it('Mis tareas sin aulas: explica y manda a unirse con el código', async () => {
    simular({ classrooms: [] })
    await act(async () => {
      render(<MisAulas inicial={{ classrooms: [], viewer: { isGuest: false, displayName: 'Alumno de Prueba' } }} />) // LS136b: las lecturas del montaje terminan dentro de act
    })
    const vacio = verificarVacio()
    // CD1: la única acción es armar el plan propio; el código queda como secundario fuera del vacío.
    expect(within(vacio).getByRole('link').getAttribute('href')).toBe('/autodidacta')
  })
})

describe('AN4 · avisos sin avisos', () => {
  const casos = [
    { quien: 'alumno', T: AVISOS_ALUMNO, endpoint: '/api/avisos', href: '/aulas' },
    { quien: 'docente', T: AVISOS_DOCENTE, endpoint: '/api/teacher/avisos', href: '/teacher?seccion=alumnos&vista=grupos' },
  ] as const
  for (const caso of casos) {
    it(`la campanita del ${caso.quien}: título, para qué sirve y un solo botón`, async () => {
      simular({ avisos: [], vistoEl: null, puedeMarcar: false })
      render(<Campanita endpoint={caso.endpoint} vacio={caso.T.vacio} vacioDetalle={caso.T.vacioDetalle} vacioAccion={caso.T.vacioAccion} />)
      fireEvent.click(screen.getByRole('button'))
      expect(await screen.findByText(caso.T.vacio)).toBeTruthy()
      expect(screen.getByText(caso.T.vacioDetalle)).toBeTruthy()
      const links = screen.getAllByRole('link')
      expect(links.length).toBe(1)
      expect(links[0].getAttribute('href')).toBe(caso.href)
      expect(links[0].textContent).toBe(caso.T.vacioAccion.texto)
    })
  }
})
