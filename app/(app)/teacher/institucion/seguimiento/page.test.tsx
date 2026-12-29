import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  disponibles: vi.fn(),
  cursos: vi.fn(),
  leer: vi.fn(),
  getTeacherViewer: vi.fn(),
  getAdminViewer: vi.fn(),
  miInstitucion: vi.fn(),
  portal: vi.fn(),
  materias: vi.fn(),
  captura: vi.fn(),
  puente: vi.fn(),
  anterior: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
}))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.disponibles, cursosDeLaDocente: m.cursos, leerVistaDelCurso: m.leer }))
vi.mock('@/lib/materia-del-programa-server', () => ({ programaDelCursoParaArmar: m.puente }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.getTeacherViewer, getAdminViewer: m.getAdminViewer }))
vi.mock('@/lib/instituciones-server', () => ({ miInstitucion: m.miInstitucion }))
vi.mock('@/lib/portal-institucion', () => ({ portalGlobalActivo: m.portal }))
vi.mock('@/lib/portal-institucion-server', () => ({ materiasDelInstitutoParaEjemplo: m.materias }))
vi.mock('@/lib/institucion-anterior-server', () => ({ institucionDeLaQueSalio: m.anterior }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captura }))
vi.mock('next/navigation', () => ({ notFound: m.notFound, unstable_rethrow: (e: unknown) => { if (e instanceof Error && e.message === 'NEXT_NOT_FOUND') throw e }, useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {} }) }))
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children?: unknown }) => <a href={href} {...r}>{children as never}</a> }))

// `cache` de React solo memoiza dentro de un pedido de servidor: acá se simula uno por prueba.
const memorias = vi.hoisted(() => [] as Map<unknown, unknown>[])
vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>()
  return {
    ...real,
    cache: <F extends (...a: never[]) => unknown>(fn: F): F => {
      const memo = new Map<unknown, unknown>()
      memorias.push(memo)
      return ((...a: never[]) => {
        if (!memo.has(a[0])) memo.set(a[0], fn(...a))
        return memo.get(a[0])
      }) as F
    },
  }
})

import { renderToStaticMarkup } from 'react-dom/server'
import Pagina, { generateMetadata } from './page'
import { fechaLargaAR } from '@/lib/fecha-ar'
import { CURSOS_INSTITUTO, INSTITUCION, SEGUIMIENTO_CURSO, TITULOS } from '@/lib/textos'

const VISTA = { cursoId: 4, curso: 'A', programa: 'P', comparten: 0, alumnos: [] }
const props = (q: Record<string, string> = {}) => ({ searchParams: Promise.resolve(q) })
const esReal = (el: unknown) => JSON.stringify(el, (_k, v) => (typeof v === 'function' ? undefined : v)).includes('data-seguimiento-real')
const alumno = (id: number, nombre: string) => ({ materiaId: id, nombre, practicas: 2, tramo: 'esta_semana' as const, bien: 1, regular: 0, flojos: 0, temas: [{ tema: 'Límites', nivel: 'bien' as const, unidad: 'Unidad 1: Análisis', unidadOrden: 1 }] })

beforeEach(() => {
  vi.clearAllMocks()
  memorias.forEach((x) => x.clear())
  m.disponibles.mockResolvedValue(true)
  m.getAdminViewer.mockResolvedValue(null)
  m.getTeacherViewer.mockResolvedValue({ id: 'doc-1' })
  m.miInstitucion.mockResolvedValue({ id: 1, nombre: 'I', rol: 'docente' })
  m.cursos.mockResolvedValue([{ id: 4, nombre: 'A' }])
  m.leer.mockResolvedValue(VISTA)
  m.portal.mockReturnValue(true)
  m.materias.mockResolvedValue(null)
  m.puente.mockResolvedValue(null)
  m.anterior.mockResolvedValue(null)
})

describe('/teacher/institucion/seguimiento (BZ3)', () => {
  it('docente con cursos y llaves: la vista real, leída con SU id', async () => {
    const el = await Pagina(props())
    expect(esReal(el)).toBe(true)
    expect(m.leer).toHaveBeenCalledWith('doc-1', 4)
  })

  it('?curso= de otra docente, cerrado o que dejó de cumplir: 404', async () => {
    m.leer.mockResolvedValue(null)
    await expect(Pagina(props({ curso: '99' }))).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(Pagina(props({ curso: 'abc' }))).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('sin ?curso= salta los cursos que ya no cumplen y abre el primero que sí', async () => {
    m.cursos.mockResolvedValue([{ id: 1, nombre: 'X' }, { id: 4, nombre: 'A' }])
    m.leer.mockResolvedValueOnce(null).mockResolvedValueOnce(VISTA)
    expect(esReal(await Pagina(props()))).toBe(true)
  })

  it('con cursos pero ninguno visible: un estado vacío, no el ejemplo', async () => {
    m.leer.mockResolvedValue(null)
    const el = await Pagina(props())
    expect(esReal(el)).toBe(true)
    const html = renderToStaticMarkup(el as never)
    expect(html).toContain('Ninguno de tus cursos se puede ver ahora')
    expect(html).not.toContain('data-cartel-ejemplo')
  })

  it('el HTML (con los aria-label) nunca habla de quienes entraron, no comparten o están inscriptos', async () => {
    m.cursos.mockResolvedValue([{ id: 4, nombre: 'A' }, { id: 5, nombre: 'B' }])
    m.leer.mockResolvedValue({ ...VISTA, comparten: 2, alumnos: [alumno(1, 'Ana'), alumno(2, 'Beto')], temasParaReforzar: [{ tema: 'Límites', unidad: 'Unidad 1: Análisis', unidadOrden: 1 }] })
    const html = renderToStaticMarkup((await Pagina(props())) as never)
    expect(html).toContain('2 comparten')
    expect(html).not.toMatch(/inscript|no comparten|entraron/i)
    m.leer.mockResolvedValue({ ...VISTA })
    expect(renderToStaticMarkup((await Pagina(props())) as never)).not.toMatch(/inscript|no comparten|entraron/i)
  })

  it('la admin ve el ejemplo aunque tenga cursos: no lee ninguno', async () => {
    m.getAdminViewer.mockResolvedValue({ id: 'admin' })
    const el = await Pagina(props())
    expect(esReal(el)).toBe(false)
    expect(m.cursos).not.toHaveBeenCalled()
    expect(m.leer).not.toHaveBeenCalled()
  })

  it('docente del instituto sin cursos abiertos (tuvo o no): un estado vacío con el enlace a sus cursos, no un 404', async () => {
    m.cursos.mockResolvedValue([])
    const el = await Pagina(props())
    expect(esReal(el)).toBe(true)
    const html = renderToStaticMarkup(el as never)
    expect(html).toContain('Todavía no tenés cursos abiertos')
    expect(html).toContain('Armá uno para ver quiénes comparten su avance con vos.')
    expect(html).toContain('href="/teacher/institucion/cursos"')
    expect(html).toContain('Ir a tus cursos')
    expect(html).not.toContain('data-cartel-ejemplo')
  })

  it('sin cursos: el ejemplo de BV6 (la coordinación sigue entrando)', async () => {
    m.cursos.mockResolvedValue([])
    m.miInstitucion.mockResolvedValue({ id: 1, nombre: 'I', rol: 'coordinacion' })
    expect(esReal(await Pagina(props()))).toBe(false)
  })

  it('E11: la coordinación que da clases ve SU curso con ?curso=, y sin él sigue el ejemplo', async () => {
    m.miInstitucion.mockResolvedValue({ id: 1, nombre: 'I', rol: 'coordinacion' })
    expect(esReal(await Pagina(props({ curso: '4' })))).toBe(true)
    expect(m.leer).toHaveBeenCalledWith('doc-1', 4)
    m.leer.mockClear()
    expect(esReal(await Pagina(props()))).toBe(false)
    expect(m.leer).not.toHaveBeenCalled()
  })

  it('sin las llaves: como hoy (ni mira los cursos); una docente sin rol de coordinación, 404', async () => {
    m.disponibles.mockResolvedValue(false)
    await expect(Pagina(props())).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.cursos).not.toHaveBeenCalled()
    expect(m.leer).not.toHaveBeenCalled()
  })

  it('DE4: el título sigue a la vista (docente: el del h1; admin y coordinación: el de ejemplo)', async () => {
    expect((await generateMetadata(props())).title).toBe(SEGUIMIENTO_CURSO.titulo)
    // Cada generateMetadata de abajo es un pedido nuevo.
    memorias.forEach((x) => x.clear())
    m.getAdminViewer.mockResolvedValue({ id: 'admin' })
    expect((await generateMetadata(props())).title).toBe(TITULOS.seguimientoEjemplo)
    memorias.forEach((x) => x.clear())
    m.getAdminViewer.mockResolvedValue(null)
    m.cursos.mockResolvedValue([])
    m.miInstitucion.mockResolvedValue({ id: 1, nombre: 'I', rol: 'coordinacion' })
    expect((await generateMetadata(props())).title).toBe(TITULOS.seguimientoEjemplo)
  })

  it('DE4: la página y generateMetadata leen los cursos una sola vez por pedido', async () => {
    const q = props()
    await generateMetadata(q)
    await Pagina(q)
    expect(m.cursos).toHaveBeenCalledTimes(1)
    expect(m.leer).toHaveBeenCalledTimes(1)
  })

  it('DE4: si la base falla en la metadata: título de ejemplo y un registro', async () => {
    const error = new Error('base caída')
    m.cursos.mockRejectedValue(error)
    expect((await generateMetadata(props())).title).toBe(TITULOS.seguimientoEjemplo)
    expect(m.captura).toHaveBeenCalledTimes(1)
    expect(m.captura).toHaveBeenCalledWith(error, expect.objectContaining({ operation: 'titulo' }))
  })

  it('DE4: si cursosReales da notFound en la metadata, sigue lanzando (404)', async () => {
    m.leer.mockResolvedValue(null)
    await expect(generateMetadata(props({ curso: '99' }))).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.captura).not.toHaveBeenCalled()
  })
})

describe('L13.2 (C345) · «Armar una tarea con estos temas» según el puente', () => {
  const conReforzar = { ...VISTA, comparten: 1, alumnos: [alumno(1, 'Ana')], temasParaReforzar: [{ tema: 'Límites', unidad: 'Unidad 1: Análisis', unidadOrden: 1 }] }
  const html = async () => renderToStaticMarkup((await Pagina(props())) as never)

  beforeEach(() => m.leer.mockResolvedValue(conReforzar))

  it('pregunta con la docente y el curso; con programa, el botón con el nombre del curso', async () => {
    m.puente.mockResolvedValue(12)
    const salida = await html()
    expect(m.puente).toHaveBeenCalledWith('doc-1', 4)
    expect(salida).toContain('aria-label="Armar una tarea con estos temas: A"')
  })

  it('sin llave o sin programa: nada de Armar', async () => {
    expect(await html()).not.toContain('Armar una tarea')
  })

  it('si la lectura falla: la página sale sin el botón y queda registrado', async () => {
    const error = new Error('base caída')
    m.puente.mockRejectedValue(error)
    const salida = await html()
    expect(salida).toContain('Temas para reforzar en el curso')
    expect(salida).not.toContain('Armar una tarea')
    expect(m.captura).toHaveBeenCalledWith(error, expect.objectContaining({ operation: 'para-armar' }))
  })
})

describe('L22-d (C424) · el link del curso activo, calculado en el servidor', () => {
  const AHORA = new Date('2027-03-10T15:00:00.000Z')
  const enDias = (n: number) => new Date(AHORA.getTime() + n * 86_400_000).toISOString()
  const curso = (id: number, linkVigente: boolean, dias: number) => ({ id, nombre: `C${id}`, linkVigente, venceEl: enDias(dias) })
  const html = async (q: Record<string, string> = {}) => renderToStaticMarkup((await Pagina(props(q))) as never)

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(AHORA)
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('vence en 3 días: «El link vence el …» y «Nuevo link»', async () => {
    m.cursos.mockResolvedValue([curso(4, true, 3)])
    const salida = await html()
    expect(salida).toContain(CURSOS_INSTITUTO.docente.link.porVencer(fechaLargaAR(enDias(3))))
    expect(salida).toContain(CURSOS_INSTITUTO.docente.link.nuevo)
  })

  it('venció hace 20 días: la línea en suave, sin ícono', async () => {
    m.cursos.mockResolvedValue([curso(4, false, -20)])
    const salida = await html()
    expect(salida).toContain('data-link-del-curso="vencidoViejo"')
    expect(salida).toContain(CURSOS_INSTITUTO.docente.link.vencido)
    expect(salida).not.toContain('data-icono-link')
  })

  it('vigente a 20 días: nada', async () => {
    m.cursos.mockResolvedValue([curso(4, true, 20)])
    const salida = await html()
    expect(salida).not.toContain('data-link-del-curso')
    expect(salida).not.toContain(CURSOS_INSTITUTO.docente.link.nuevo)
  })

  it('es el link del curso que se está viendo, no el de otro', async () => {
    m.cursos.mockResolvedValue([curso(5, false, -2), curso(4, true, 20)])
    expect(await html({ curso: '4' })).not.toContain('data-link-del-curso')
  })
})

describe('L37 (C516) · volver y entender dónde se está', () => {
  it('el seguimiento de la docente tiene «Cursos del instituto» arriba del título', async () => {
    const html = renderToStaticMarkup((await Pagina(props())) as never)
    const enlace = html.indexOf('href="/teacher/institucion/cursos"')
    expect(enlace).toBeGreaterThan(-1)
    expect(enlace).toBeLessThan(html.indexOf('<h1'))
    expect(html.slice(enlace, html.indexOf('<h1'))).toContain(CURSOS_INSTITUTO.docente.titulo)
  })

  const quitada = () => {
    m.cursos.mockResolvedValue([])
    m.miInstitucion.mockResolvedValue(null)
    m.anterior.mockResolvedValue({ nombre: 'Instituto Demo' })
  }

  it.each<Record<string, string>>([{}, { curso: '4' }])('la docente quitada ve el texto y no el 404 (%o)', async (q) => {
    quitada()
    const html = renderToStaticMarkup((await Pagina(props(q))) as never)
    expect(html).toContain(INSTITUCION.yaNoEsDocente.detalle('Instituto Demo'))
    expect(html).not.toContain('data-cartel-ejemplo')
    expect(m.anterior).toHaveBeenCalledWith('doc-1')
  })

  it('el título de la pestaña no dice «de ejemplo» para ella', async () => {
    quitada()
    expect((await generateMetadata(props())).title).toBe(SEGUIMIENTO_CURSO.titulo)
  })

  it('quien nunca fue del instituto: 404', async () => {
    quitada()
    m.anterior.mockResolvedValue(null)
    await expect(Pagina(props())).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('con las llaves apagadas: 404 sin preguntar', async () => {
    quitada()
    m.disponibles.mockResolvedValue(false)
    await expect(Pagina(props())).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.anterior).not.toHaveBeenCalled()
  })
})
