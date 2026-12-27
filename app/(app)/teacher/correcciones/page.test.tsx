import { describe, expect, it, vi } from 'vitest'

/** EQB37.2 · La pantalla filtrada pide las cortas y los ensayos ya filtrados; sin filtro, todo como antes. */
const m = vi.hoisted(() => ({ ensayos: vi.fn(async () => ({ disponible: true, ensayos: [] })), cortas: vi.fn(async () => []) }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'doc' }) }))
vi.mock('@/lib/correcciones-server', () => ({ ensayosParaCorregir: m.ensayos }))
vi.mock('@/lib/cortas-revisadas-server', () => ({ cortasParaRevisar: m.cortas }))
vi.mock('@/components/docente/correcciones', () => ({ Correcciones: ({ tareaInicial }: { tareaInicial?: string }) => <div>lista-de-largas{tareaInicial ? ` tarea-${tareaInicial}` : ''}</div> }))
vi.mock('@/components/docente/cortas-para-revisar', () => ({ CortasParaRevisar: ({ disponible, tareaInicial }: { disponible?: boolean; tareaInicial?: string }) => <div>lista-de-cortas{disponible === false && ' sin-lectura'}{tareaInicial ? ` cortas-de-${tareaInicial}` : ''}</div> }))
vi.mock('@/components/docente/filtro-de-revision', () => ({ FiltroDeRevision: ({ hayAlgo }: { hayAlgo: boolean }) => <div>{hayAlgo ? 'hay-algo' : 'nada'}</div> }))
vi.mock('@/components/docente/preguntas-erradas', () => ({ PreguntasErradas: () => null }))
vi.mock('@/components/docente/pestanas-de-tareas', () => ({ PestanasDeTareas: () => null }))
vi.mock('@/lib/revision-del-alumno-server', () => ({
  intentosDelAlumnoEnLaTarea: async () => ({ intentos: new Set([1]), alumno: null, tarea: null }),
  preguntasErradasDelAlumno: async () => [],
  repasoDeLaTarea: async () => null,
}))

import CorreccionesPage from './page'
import { renderToStaticMarkup } from 'react-dom/server'
import { ENSAYO } from '@/lib/textos'

describe('EQB37.2 · /teacher/correcciones', () => {
  it('con ?alumno=&tarea= filtra en la consulta', async () => {
    await CorreccionesPage({ searchParams: Promise.resolve({ alumno: 'nadia', tarea: '77' }) })
    const filtro = { alumnoId: 'nadia', asignacionId: 77 }
    expect(m.ensayos).toHaveBeenLastCalledWith('doc', filtro)
    expect(m.cortas).toHaveBeenLastCalledWith('doc', filtro)
  })

  it('sin filtro no pasa ninguno', async () => {
    await CorreccionesPage({ searchParams: Promise.resolve({}) })
    expect(m.ensayos).toHaveBeenLastCalledWith('doc', null)
    expect(m.cortas).toHaveBeenLastCalledWith('doc', null)
  })
})

describe('EQB38.1 · con filtro y sin largas, lo primero son las cortas', () => {
  const pintar = async (searchParams: Record<string, string>) => renderToStaticMarkup(await CorreccionesPage({ searchParams: Promise.resolve(searchParams) }))

  it('no muestra la sección vacía de largas', async () => {
    m.cortas.mockResolvedValueOnce([{ intentoId: 1 }] as never)
    const html = await pintar({ alumno: 'nadia', tarea: '77' })
    expect(html).toContain('lista-de-cortas')
    expect(html).not.toContain(ENSAYO.correcciones.vacio)
    expect(html).not.toContain('lista-de-largas')
  })

  it('EQB38.1b · si las largas no están disponibles, con filtro el aviso sigue', async () => {
    m.ensayos.mockResolvedValueOnce({ disponible: false, ensayos: [] })
    m.cortas.mockResolvedValueOnce([{ intentoId: 1 }] as never)
    expect(await pintar({ alumno: 'nadia', tarea: '77' })).toContain(ENSAYO.correcciones.noDisponible)
  })

  it('EQB38.2 · con filtro, sin nada en ningún lado y largas no disponibles, el aviso de las largas sigue', async () => {
    m.ensayos.mockResolvedValueOnce({ disponible: false, ensayos: [] })
    expect(await pintar({ alumno: 'nadia', tarea: '77' })).toContain(ENSAYO.correcciones.noDisponible)
  })

  it('con largas las muestra, y sin filtro queda como antes', async () => {
    m.ensayos.mockResolvedValueOnce({ disponible: true, ensayos: [{ intentoId: 1 }] as never })
    expect(await pintar({ alumno: 'nadia', tarea: '77' })).toContain('lista-de-largas')
    expect(await pintar({})).toContain('lista-de-largas')
  })
})

describe('EQB38.2 · si falla la lectura de las cortas y no hay largas', () => {
  it('el aviso de las cortas sigue, y no se dice que no hay nada', async () => {
    m.cortas.mockRejectedValueOnce(new Error('caída'))
    const html = renderToStaticMarkup(await CorreccionesPage({ searchParams: Promise.resolve({ alumno: 'nadia', tarea: '77' }) }))
    expect(html).toContain('lista-de-cortas sin-lectura')
    expect(html).toContain('hay-algo')
  })
  it('sin fallas y sin nada, no se repiten los vacíos', async () => {
    const html = renderToStaticMarkup(await CorreccionesPage({ searchParams: Promise.resolve({ alumno: 'nadia', tarea: '77' }) }))
    expect(html).not.toContain('lista-de-cortas')
    expect(html).toContain('nada')
  })
})

describe('EQD6.1 · con ?tarea= sola', () => {
  const pintar = async (searchParams: Record<string, string>) => renderToStaticMarkup(await CorreccionesPage({ searchParams: Promise.resolve(searchParams) }))

  it('la lista arranca en esa tarea, sin filtrar la consulta', async () => {
    m.ensayos.mockResolvedValueOnce({ disponible: true, ensayos: [{ intentoId: 1 }] as never })
    expect(await pintar({ tarea: '77' })).toContain('lista-de-largas tarea-77')
    expect(m.ensayos).toHaveBeenLastCalledWith('doc', null)
  })

  it('las cortas también arrancan en esa tarea', async () => {
    expect(await pintar({ tarea: '77' })).toContain('cortas-de-77')
  })

  it('algo que no es un id se ignora', async () => {
    m.ensayos.mockResolvedValueOnce({ disponible: true, ensayos: [{ intentoId: 1 }] as never })
    expect(await pintar({ tarea: 'x' })).not.toContain(' tarea-')
  })
})
