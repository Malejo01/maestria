// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { PaginaDelGrupo, type GrupoDeLaPagina } from './pagina-del-grupo'
import { MIS_GRUPOS, PAGINA_DEL_GRUPO as T } from '@/lib/textos'
import { olvidarLecturas } from '@/lib/pedir-json'
import type { PestanaDelGrupo } from '@/lib/grupo-del-docente'

/** L43 (C555, C561) · La página del grupo a 390 y los detalles. Datos ficticios. */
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

vi.mock('./practica-de-invitados', () => ({ PracticaDeInvitados: () => <p data-practica-de-invitados="">invitados</p> }))
vi.mock('./temas-de-practica', async (original) => ({ ...(await original<typeof import('./temas-de-practica')>()), TemasDePractica: () => null }))

afterEach(async () => {
  cleanup()
  olvidarLecturas()
  if (!vi.isFakeTimers()) await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
})

const grupo: GrupoDeLaPagina = { id: 4, nombre: 'Física de Prueba', codigo: 'ABC123', estado: 'open', materiaId: 1, materia: 'Física', nivel: 'Secundario', grado: '4to Año' }
const alumno = { userId: 'u1', nombre: 'Alumna de Prueba', temas: [], intentos: [] }

async function montar({ modalidad = 'particular', alumnos = 1, tareas = 0, pestana = 'alumnos' as PestanaDelGrupo, conPractica = true } = {}) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/teacher/plan') return new Response(JSON.stringify({ plan: { modalidad }, renovar: null }))
      if (url === '/api/teacher/classrooms') return new Response(JSON.stringify({ classrooms: [] }))
      if (url.endsWith('/practica-temas')) return new Response(JSON.stringify(conPractica ? { disponible: true, abiertos: null, unidades: [{ id: 'u', name: 'U', topics: [{ id: 't', name: 'Tema' }] }] } : { disponible: false, abiertos: null, unidades: [] }))
      if (url.endsWith('/diagnosticos') || url.includes('diagnostico')) return new Response(JSON.stringify({ disponible: true, grupo: { materia: 'Física', unidades: [] }, diagnosticos: [] }))
      return new Response(
        JSON.stringify({
          students: Array.from({ length: alumnos }, (_, i) => ({ ...alumno, userId: `u${i}` })),
          topics: [],
          assignments: Array.from({ length: tareas }, (_, i) => ({ id: i + 1, title: 'Tarea', individual: false })),
          summary: null,
        }),
      )
    }),
  )
  diagnosticosSimulados.datos = { disponible: true, grupo: { materia: 'Física', unidades: [] }, diagnosticos: [] }
  const { container } = render(<PaginaDelGrupo grupo={grupo} pestana={pestana} nuevo={false} />)
  // El informe ya llegó: la cabecera dice cuántos alumnos.
  await waitFor(() => expect(cabecera(container)?.textContent ?? '').toContain(T.alumnos(alumnos)))
  return container
}
const cabecera = (c: Element) => c.querySelector('header') as HTMLElement
const tarjetaDelLink = (c: Element) => c.querySelector('[data-link-del-grupo]') as HTMLElement
const antes = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
const nombre = () => screen.getByRole('heading', { level: 1 })
const pestanas = (c: Element) => c.querySelector('nav [data-recorrido="grupo-alumnos"]')!.closest('nav')!

describe('C555 · el nombre primero y el link debajo de las pestañas', () => {
  it('particular con alumnos: nombre, acciones, pestañas y recién después la tarjeta del link', async () => {
    const c = await montar()
    const tarjeta = tarjetaDelLink(c)
    expect(tarjeta.textContent).toContain(MIS_GRUPOS.particular.titulo)
    expect(antes(nombre(), screen.getByRole('button', { name: T.mandarTarea }))).toBe(true)
    expect(antes(screen.getByRole('button', { name: T.mandarTarea }), pestanas(c))).toBe(true)
    expect(antes(pestanas(c), tarjeta)).toBe(true)
    expect(cabecera(c).contains(tarjeta)).toBe(false)
    expect(screen.getAllByText(/\/aula\/ABC123/)).toHaveLength(1)
  })

  it('particular sin alumnos: el link queda en la cabecera, después del nombre y las acciones', async () => {
    const c = await montar({ alumnos: 0 })
    const tarjeta = tarjetaDelLink(c)
    expect(cabecera(c).contains(tarjeta)).toBe(true)
    expect(antes(nombre(), tarjeta)).toBe(true)
    expect(antes(screen.getByRole('button', { name: T.mandarTarea }), tarjeta)).toBe(true)
    expect(screen.getAllByText(/\/aula\/ABC123/)).toHaveLength(1)
  })

  it('curso: no cambia', async () => {
    const c = await montar({ modalidad: 'curso' })
    expect(tarjetaDelLink(c)).toBeNull()
    expect(antes(screen.getByText(/\/aula\/ABC123/), pestanas(c))).toBe(true)
  })
})

describe('C561 · «Práctica sin cuenta» solo en la pestaña Práctica', () => {
  it.each([
    ['alumnos', 0],
    ['tareas', 0],
    ['practica', 1],
  ])('en %s', async (pestana, cuantas) => {
    const c = await montar({ pestana: pestana as PestanaDelGrupo })
    await screen.findByRole('link', { name: /Práctica/ })
    expect(c.querySelectorAll('[data-practica-de-invitados]')).toHaveLength(cuantas)
  })

  it('un grupo sin pestaña «Práctica» la conserva al pie: si no, no habría dónde apagarla', async () => {
    const c = await montar({ conPractica: false })
    await waitFor(() => expect(c.querySelector('[data-practica-de-invitados]')).not.toBeNull())
  })
})

describe('C561 · el botón principal con tareas ya mandadas', () => {
  it.each([
    [0, false],
    [2, true],
  ])('con %d tareas', async (tareas, principal) => {
    await montar({ tareas })
    const boton = await screen.findByRole('button', { name: T.mandarTarea })
    expect(/(^|\s)bg-accion(\s|$)/.test(boton.className)).toBe(principal)
  })
})
