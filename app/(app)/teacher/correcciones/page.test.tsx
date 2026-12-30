import { describe, expect, it, vi } from 'vitest'

/** EQB37.2 · La pantalla filtrada pide las cortas y los ensayos ya filtrados; sin filtro, todo como antes. */
const m = vi.hoisted(() => ({ capturar: vi.fn(), nombre: vi.fn(async (): Promise<string | null> => 'Ana'), erradas: vi.fn(async () => []), intentos: vi.fn(async (): Promise<{ intentos: Set<number>; alumno: string | null; tarea: string | null }> => ({ intentos: new Set([1]), alumno: null, tarea: null })), ensayos: vi.fn(async () => ({ disponible: true, ensayos: [] })), cortas: vi.fn(async () => []) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.capturar }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'doc' }) }))
vi.mock('@/lib/correcciones-server', () => ({ ensayosParaCorregir: m.ensayos }))
vi.mock('@/lib/cortas-revisadas-server', () => ({ cortasParaRevisar: m.cortas }))
vi.mock('@/components/docente/correcciones', () => ({ Correcciones: ({ tareaInicial }: { tareaInicial?: string }) => <div>lista-de-largas{tareaInicial ? ` tarea-${tareaInicial}` : ''}</div> }))
vi.mock('@/components/docente/cortas-para-revisar', () => ({ CortasParaRevisar: ({ disponible, tareaInicial }: { disponible?: boolean; tareaInicial?: string }) => <div>lista-de-cortas{disponible === false && ' sin-lectura'}{tareaInicial ? ` cortas-de-${tareaInicial}` : ''}</div> }))
vi.mock('@/components/docente/filtro-de-revision', () => ({ FiltroDeAlumno: ({ alumno, hayPendiente, falloDeLectura }: { alumno: string | null; hayPendiente: boolean; falloDeLectura?: boolean }) => <div>{`de:${alumno}:${falloDeLectura ? 'fallo' : hayPendiente ? 'pendiente' : 'al-dia'}`}</div>, FiltroDeRevision: ({ hayAlgo, falloDeLectura }: { hayAlgo: boolean; falloDeLectura?: boolean }) => <div>{hayAlgo ? 'hay-algo' : 'nada'}{falloDeLectura && ' sin-poder-leer'}</div> }))
vi.mock('@/components/docente/preguntas-erradas', () => ({ PreguntasErradas: () => null }))
vi.mock('@/components/docente/pestanas-de-tareas', () => ({ PestanasDeTareas: () => null }))
vi.mock('@/lib/revision-del-alumno-server', () => ({
  intentosDelAlumnoEnLaTarea: m.intentos,
  preguntasErradasDelAlumno: m.erradas,
  nombreDelAlumno: m.nombre,
  repasoDeLaTarea: async () => null,
}))

import CorreccionesPage from './page'
import { renderToStaticMarkup } from 'react-dom/server'
import { ANCLAS_DE_CORRECCIONES, ENSAYO } from '@/lib/textos'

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

const pagina = async (searchParams: Record<string, string>) => renderToStaticMarkup(await CorreccionesPage({ searchParams: Promise.resolve(searchParams) }))
const larga = { intentoId: 9 }
const corta = { intentoId: 9, estado: 'mal', correcta: false, marca: null }

describe('EQD6.1 + L15-c · las anclas con ?tarea= cuentan lo que se ve', () => {
  const cargar = () => {
    m.ensayos.mockResolvedValueOnce({ disponible: true, ensayos: [{ ...larga, tareaId: 77 }, { ...larga, tareaId: 78 }, { ...larga, tareaId: 78 }] as never })
    m.cortas.mockResolvedValueOnce([{ ...corta, assignmentId: 77 }, { ...corta, assignmentId: 77 }, { ...corta, assignmentId: 78 }] as never)
  }
  it('las de esa tarea', async () => {
    cargar()
    const html = await pagina({ tarea: '77' })
    expect(html).toContain(ANCLAS_DE_CORRECCIONES.largas(1))
    expect(html).toContain(ANCLAS_DE_CORRECCIONES.cortas(2))
  })
  it('de una tarea sin nada pendiente, todas: las listas también las muestran', async () => {
    cargar()
    const html = await pagina({ tarea: '99' })
    expect(html).toContain(ANCLAS_DE_CORRECCIONES.largas(3))
    expect(html).toContain(ANCLAS_DE_CORRECCIONES.cortas(3))
  })
})

describe('L15-a · con solo ?alumno=', () => {
  it('filtra las consultas, dice de quién es y no busca erradas de una tarea', async () => {
    m.erradas.mockClear()
    m.cortas.mockResolvedValueOnce([corta] as never)
    const html = await pagina({ alumno: 'nadia' })
    const filtro = { alumnoId: 'nadia', asignacionId: null }
    expect(m.ensayos).toHaveBeenLastCalledWith('doc', filtro)
    expect(m.cortas).toHaveBeenLastCalledWith('doc', filtro)
    expect(m.nombre).toHaveBeenLastCalledWith('doc', 'nadia')
    expect(html).toContain('de:Ana:pendiente')
    // No se recorta por los intentos de una tarea.
    expect(html).toContain('lista-de-cortas')
    expect(m.erradas).not.toHaveBeenCalled()
  })
  it('un alumno de otro docente: nada, sin error y sin datos', async () => {
    m.capturar.mockClear()
    m.nombre.mockResolvedValueOnce(null)
    const html = await pagina({ alumno: 'ajeno' })
    expect(html).toContain('de:null:al-dia')
    expect(html).not.toContain('lista-de-')
    expect(m.capturar).not.toHaveBeenCalled()
  })
  it('sin nada en espera (solo cortas ya revisadas), al día', async () => {
    m.cortas.mockResolvedValueOnce([{ ...corta, marca: { valoracion: 'bien' }, correcta: true, estado: 'revisada' }] as never)
    expect(await pagina({ alumno: 'nadia' })).toContain('de:Ana:al-dia')
  })
  it('si no se pudieron leer las cortas, no dice que está al día', async () => {
    m.cortas.mockRejectedValueOnce(new Error('caída'))
    expect(await pagina({ alumno: 'nadia' })).toContain('de:Ana:pendiente')
  })
  it('si falla la lectura del nombre: error de lectura, registrado, y sin datos', async () => {
    const error = new Error('caída')
    m.nombre.mockRejectedValueOnce(error)
    m.cortas.mockResolvedValueOnce([corta] as never)
    m.ensayos.mockResolvedValueOnce({ disponible: true, ensayos: [larga] as never })
    const html = await pagina({ alumno: 'nadia' })
    expect(html).toContain('de:null:fallo')
    expect(html).not.toContain('lista-de-')
    expect(m.capturar).toHaveBeenLastCalledWith(error, { endpoint: 'app/(app)/teacher/correcciones', operation: 'nombre-del-alumno' })
  })
})

describe('L15-c · más corto', () => {
  it('sin largas y con cortas, ni el párrafo ni el bloque de las largas, ni anclas', async () => {
    m.cortas.mockResolvedValueOnce([corta] as never)
    const html = await pagina({})
    expect(html).not.toContain(ENSAYO.correcciones.detalle)
    expect(html).not.toContain('lista-de-largas')
    expect(html).not.toContain('href="#')
    expect(html).toContain('<h1')
  })
  it('con largas y cortas, las dos anclas y el título de las largas enfocable', async () => {
    m.ensayos.mockResolvedValueOnce({ disponible: true, ensayos: [larga, larga, larga] as never })
    m.cortas.mockResolvedValueOnce(Array(13).fill(corta) as never)
    const html = await pagina({})
    expect(html).toContain('href="#largas"')
    expect(html).toContain('3 largas')
    expect(html).toContain('href="#cortas"')
    expect(html).toContain('13 cortas')
    expect(html).toContain('id="largas"')
    expect(html).toMatch(/<h2 id="largas-titulo" tabindex="-1"/)
    expect(html).toContain(ENSAYO.correcciones.detalle)
  })
  it('solo largas: sin anclas', async () => {
    m.ensayos.mockResolvedValueOnce({ disponible: true, ensayos: [larga] as never })
    const html = await pagina({})
    expect(html).toContain('lista-de-largas')
    expect(html).not.toContain('href="#')
  })
})

describe('L17-a · la ficha a la que volver', () => {
  it('con filtro por alumno, el encabezado y la lista reciben la ficha de ese alumno', async () => {
    m.ensayos.mockResolvedValueOnce({ disponible: true, ensayos: [larga] as never })
    const arbol = JSON.stringify(await CorreccionesPage({ searchParams: Promise.resolve({ alumno: 'nadia' }) }))
    expect(arbol).toContain('"fichaHref":"/teacher/alumnos/nadia"')
    expect(arbol).toContain('"ficha":{"href":"/teacher/alumnos/nadia","nombre":"Ana"}')
  })
  it('sin filtro, ninguna', async () => {
    m.ensayos.mockResolvedValueOnce({ disponible: true, ensayos: [larga] as never })
    expect(JSON.stringify(await CorreccionesPage({ searchParams: Promise.resolve({}) }))).not.toContain('/teacher/alumnos/')
  })
})

describe('L27 · C444 · el título no engaña', () => {
  const h1 = (html: string) => html.match(/<h1[^>]*>(.*?)<\/h1>/)![1]
  const deAna = () => m.intentos.mockResolvedValueOnce({ intentos: new Set([9]), alumno: 'Ana', tarea: 'TP' })

  it('con ?alumno=&tarea= y nada pendiente, «Respuestas de {alumno}»', async () => {
    deAna()
    expect(h1(await pagina({ alumno: 'nadia', tarea: '77' }))).toBe(ENSAYO.correcciones.tituloDe('Ana'))
    deAna()
    m.cortas.mockResolvedValueOnce([{ ...corta, marca: { valoracion: 'bien' }, correcta: true, estado: 'revisada' }] as never)
    expect(h1(await pagina({ alumno: 'nadia', tarea: '77' }))).toBe(ENSAYO.correcciones.tituloDe('Ana'))
  })
  it('con pendientes queda igual', async () => {
    deAna()
    m.cortas.mockResolvedValueOnce([corta] as never)
    expect(h1(await pagina({ alumno: 'nadia', tarea: '77' }))).toBe(ENSAYO.correcciones.titulo)
    deAna()
    m.ensayos.mockResolvedValueOnce({ disponible: true, ensayos: [larga] as never })
    expect(h1(await pagina({ alumno: 'nadia', tarea: '77' }))).toBe(ENSAYO.correcciones.titulo)
  })
  it('si no se pudieron leer las cortas, o sin filtro de tarea, queda igual', async () => {
    deAna()
    m.cortas.mockRejectedValueOnce(new Error('caída'))
    expect(h1(await pagina({ alumno: 'nadia', tarea: '77' }))).toBe(ENSAYO.correcciones.titulo)
    expect(h1(await pagina({ alumno: 'nadia' }))).toBe(ENSAYO.correcciones.titulo)
    expect(h1(await pagina({}))).toBe(ENSAYO.correcciones.titulo)
  })
})

describe('EQJ4 · un alumno en una tarea y una lectura que falla', () => {
  const pagina = async () => renderToStaticMarkup(await CorreccionesPage({ searchParams: Promise.resolve({ alumno: 'nadia', tarea: '77' }) }))
  it.each([
    ['los intentos', m.intentos, 'intentos-del-alumno'],
    ['lo que erró', m.erradas, 'erradas'],
  ])('si fallan %s, lo dice y queda registrado', async (_que, lectura, operation) => {
    const error = new Error('caída')
    lectura.mockRejectedValueOnce(error)
    expect(await pagina()).toContain('sin-poder-leer')
    expect(m.capturar).toHaveBeenLastCalledWith(error, { endpoint: 'app/(app)/teacher/correcciones', operation })
  })
  it('sin fallas, no', async () => expect(await pagina()).not.toContain('sin-poder-leer'))
})
