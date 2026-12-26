import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getViewer, leerMateriaPersonal } = vi.hoisted(() => ({ getViewer: vi.fn(), leerMateriaPersonal: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/autodidacta-server', () => ({ leerMateriaPersonal }))
// BV5: una cuenta pasa siempre; un invitado solo con una materia del portal (acá se controla con `delPortal`).
const delPortal = vi.hoisted(() => ({ actual: null as { slug: string; nombre: string } | null }))
vi.mock('@/lib/portal-materia-server', () => ({
  viewerParaMateriaDe: async (v: { isGuest: boolean } | null) => (!v ? null : !v.isGuest ? { viewer: v, portal: null } : delPortal.actual ? { viewer: v, portal: delPortal.actual } : null),
}))
const { paraRepasarHoy, hayEncuestaPendiente } = vi.hoisted(() => ({ paraRepasarHoy: vi.fn(), hayEncuestaPendiente: vi.fn() }))
vi.mock('@/lib/repaso-server', () => ({ paraRepasarHoy }))
vi.mock('@/lib/opiniones-server', () => ({ hayEncuestaPendiente }))
const { cursosDisponibles, leerCursoDeLaMateria } = vi.hoisted(() => ({ cursosDisponibles: vi.fn(), leerCursoDeLaMateria: vi.fn() }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles }))
vi.mock('@/lib/curso-de-la-materia-server', () => ({ leerCursoDeLaMateria }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
const { notFound } = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
}))
vi.mock('next/navigation', () => ({ notFound }))
vi.mock('@/components/autodidacta/materia-inicial', () => ({ MateriaInicialProvider: () => null }))
const jar = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('next/headers', () => ({ cookies: async () => jar }))

import MateriaLayout, { generateMetadata } from './layout'
import { escribirFotoEnCookie } from '@/lib/autodidacta-progreso'

beforeEach(() => {
  vi.clearAllMocks()
  delPortal.actual = null
  cursosDisponibles.mockResolvedValue(false)
  leerCursoDeLaMateria.mockResolvedValue(null)
})

describe('LS364 · el título de «Me preparo solo»: el nombre de la materia, solo para su dueño', () => {
  it('con sesión propia y su materia: el nombre', async () => {
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    leerMateriaPersonal.mockResolvedValue({ nombre: 'Biología II' })
    expect(await generateMetadata({ params: Promise.resolve({ id: '7' }) })).toEqual({ title: 'Biología II' })
    expect(leerMateriaPersonal).toHaveBeenCalledWith('u1', 7, expect.any(Date), { invitado: false })
  })

  it('sin sesión, invitado, materia ajena o id inválido: «Mi materia»', async () => {
    getViewer.mockResolvedValue(null)
    expect(await generateMetadata({ params: Promise.resolve({ id: '8' }) })).toEqual({ title: 'Mi materia' })
    getViewer.mockResolvedValue({ id: 'g', isGuest: true })
    expect(await generateMetadata({ params: Promise.resolve({ id: '9' }) })).toEqual({ title: 'Mi materia' })
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    leerMateriaPersonal.mockResolvedValue(null)
    expect(await generateMetadata({ params: Promise.resolve({ id: '10' }) })).toEqual({ title: 'Mi materia' })
    expect(await generateMetadata({ params: Promise.resolve({ id: 'abc' }) })).toEqual({ title: 'Mi materia' })
  })

  it('si la lectura falla: «Mi materia»', async () => {
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    leerMateriaPersonal.mockImplementation(async () => {
      throw new Error('x')
    })
    expect(await generateMetadata({ params: Promise.resolve({ id: '11' }) })).toEqual({ title: 'Mi materia' })
  })
})

describe('LS458 · la materia que no existe o es de otra persona es la 404', () => {
  const montar = (id: string) => MateriaLayout({ children: null, params: Promise.resolve({ id }) })

  it('inexistente, ajena (la lectura da null) o con el id mal formado: notFound(), igual en los tres casos', async () => {
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    leerMateriaPersonal.mockResolvedValue(null)
    await expect(montar('999')).rejects.toThrow('NEXT_NOT_FOUND')
    for (const malo of ['abc', '1.5', '-3', '0', '99999999999']) await expect(montar(malo)).rejects.toThrow('NEXT_NOT_FOUND')
    expect(notFound).toHaveBeenCalledTimes(6)
  })

  it('su propia materia: se dibuja; una lectura que falla NO es 404 (la pantalla la pide y puede reintentar); sin sesión tampoco', async () => {
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    leerMateriaPersonal.mockResolvedValue({ nombre: 'Biología II' })
    await expect(montar('7')).resolves.toBeTruthy()
    leerMateriaPersonal.mockRejectedValue(new Error('x'))
    await expect(montar('7')).resolves.toBeTruthy()
    getViewer.mockResolvedValue(null)
    await expect(montar('7')).resolves.toBeTruthy()
    expect(notFound).not.toHaveBeenCalled()
  })

  it('BV5 · un invitado con una materia que no es del portal (o ajena, o con el portal apagado): la 404 de siempre', async () => {
    getViewer.mockResolvedValue({ id: 'g', isGuest: true })
    await expect(montar('7')).rejects.toThrow('NEXT_NOT_FOUND')
    expect(leerMateriaPersonal).not.toHaveBeenCalled()
  })

  it('BV5 · un invitado dueño de una materia del portal: la lee como invitado y se dibuja', async () => {
    getViewer.mockResolvedValue({ id: 'g', isGuest: true })
    delPortal.actual = { slug: 'instituto-demo', nombre: 'Instituto Demo' }
    leerMateriaPersonal.mockResolvedValue({ nombre: 'Materia de ejemplo' })
    await expect(montar('7')).resolves.toBeTruthy()
    expect(leerMateriaPersonal).toHaveBeenCalledWith('g', 7, expect.any(Date), { invitado: true })
    expect(await generateMetadata({ params: Promise.resolve({ id: '7' }) })).toEqual({ title: 'Materia de ejemplo' })
  })
})

describe('CI5 · el repaso de hoy y la encuesta de la materia se leen en el servidor', () => {
  const conResultados = { id: 7, nombre: 'Biología II', hizoDiagnostico: true, resultados: 3, practicas: 2, portal: null }
  beforeEach(() => {
    hayEncuestaPendiente.mockResolvedValue(false)
  })
  const props = async (id = '7') => ((await MateriaLayout({ children: null, params: Promise.resolve({ id }) })) as { props: { repaso?: unknown[]; encuesta?: boolean } }).props

  it('una materia con resultados lleva el repaso de SU nombre', async () => {
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    leerMateriaPersonal.mockResolvedValue(conResultados)
    paraRepasarHoy.mockResolvedValue([{ id: 'q1' }])
    expect((await props()).repaso).toEqual([{ id: 'q1' }])
    expect(paraRepasarHoy).toHaveBeenCalledWith('u1', 'Biología II')
  })

  it('sin resultados no se lee (la pantalla no dibuja la tarjeta)', async () => {
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    leerMateriaPersonal.mockResolvedValue({ ...conResultados, hizoDiagnostico: false, resultados: 0, practicas: 0 })
    expect((await props()).repaso).toBeUndefined()
    expect(paraRepasarHoy).not.toHaveBeenCalled()
  })

  it('CW3 · una materia del portal de un invitado con resultados lleva el repaso; sin resultados, no', async () => {
    getViewer.mockResolvedValue({ id: 'g', isGuest: true })
    delPortal.actual = { slug: 'instituto-demo', nombre: 'Instituto Demo' }
    const delInvitado = { ...conResultados, portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' } }
    leerMateriaPersonal.mockResolvedValue(delInvitado)
    paraRepasarHoy.mockResolvedValue([{ id: 'q9' }])
    expect((await props()).repaso).toEqual([{ id: 'q9' }])
    expect(paraRepasarHoy).toHaveBeenCalledWith('g', 'Biología II')
    paraRepasarHoy.mockClear()
    leerMateriaPersonal.mockResolvedValue({ ...delInvitado, hizoDiagnostico: false, resultados: 0, practicas: 0 })
    expect((await props()).repaso).toBeUndefined()
    expect(paraRepasarHoy).not.toHaveBeenCalled()
  })

  it('con 2 prácticas lleva si le toca la encuesta de la 2.ª práctica; con menos, se descarta', async () => {
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    paraRepasarHoy.mockResolvedValue([])
    leerMateriaPersonal.mockResolvedValue(conResultados)
    hayEncuestaPendiente.mockResolvedValue(true)
    expect((await props()).encuesta).toBe(true)
    expect(hayEncuestaPendiente).toHaveBeenCalledWith('u1', 7, 'segunda_practica')
    leerMateriaPersonal.mockResolvedValue({ ...conResultados, practicas: 1 })
    expect((await props()).encuesta).toBeUndefined()
    leerMateriaPersonal.mockResolvedValue({ ...conResultados, portal: { slug: 'x', nombre: 'X' } })
    expect((await props()).encuesta).toBeUndefined()
  })

  it('si la lectura del repaso falla, la materia igual llega y la tarjeta lo pide sola', async () => {
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    leerMateriaPersonal.mockResolvedValue(conResultados)
    paraRepasarHoy.mockRejectedValue(new Error('x'))
    hayEncuestaPendiente.mockRejectedValue(new Error('y'))
    const p = await props()
    expect(p.repaso).toBeUndefined()
    expect(p.encuesta).toBeUndefined()
  })
})

describe('CI8 · el curso de la materia se lee en el servidor, a la vez que la materia', () => {
  const sinResultados = { id: 7, nombre: 'Análisis I', hizoDiagnostico: false, resultados: 0, practicas: 0, portal: null }
  const EN_CURSO = { curso: { nombre: 'Análisis I', docente: 'Ana', activo: true }, compartir: false, respondio: false }
  const curso = async (id = '7') => ((await MateriaLayout({ children: null, params: Promise.resolve({ id }) })) as { props: { curso?: unknown } }).props.curso

  beforeEach(() => {
    hayEncuestaPendiente.mockResolvedValue(false)
    paraRepasarHoy.mockResolvedValue([])
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    leerMateriaPersonal.mockResolvedValue(sinResultados)
    cursosDisponibles.mockResolvedValue(true)
    leerCursoDeLaMateria.mockResolvedValue(EN_CURSO)
  })

  it('una cuenta con los cursos disponibles: lleva el curso, leído con SU id y la materia de la ruta', async () => {
    expect(await curso()).toEqual(EN_CURSO)
    expect(leerCursoDeLaMateria).toHaveBeenCalledWith('u1', 7)
  })

  it('una materia que no está en un curso lleva { curso: null }: la tarjeta no pide', async () => {
    leerCursoDeLaMateria.mockResolvedValue({ curso: null })
    expect(await curso()).toEqual({ curso: null })
  })

  it('con los cursos apagados, un invitado, el portal o un id malo: no se lee y la tarjeta pide sola', async () => {
    cursosDisponibles.mockResolvedValue(false)
    expect(await curso()).toBeUndefined()
    cursosDisponibles.mockResolvedValue(true)
    leerMateriaPersonal.mockResolvedValue({ ...sinResultados, portal: { slug: 'x', nombre: 'X' } })
    expect(await curso()).toBeUndefined()
    leerMateriaPersonal.mockResolvedValue(sinResultados)
    getViewer.mockResolvedValue({ id: 'g', isGuest: true })
    delPortal.actual = { slug: 'x', nombre: 'X' }
    expect(await curso()).toBeUndefined()
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    leerCursoDeLaMateria.mockClear()
    await expect(MateriaLayout({ children: null, params: Promise.resolve({ id: 'abc' }) })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(leerCursoDeLaMateria).not.toHaveBeenCalled()
  })

  it('materia ajena (la lectura da null): ni siquiera se dibuja la 404 con el curso', async () => {
    leerCursoDeLaMateria.mockResolvedValue(null)
    expect(await curso()).toBeUndefined()
  })

  it('si la lectura del curso falla, la materia igual llega y la tarjeta lo pide sola', async () => {
    leerCursoDeLaMateria.mockRejectedValue(new Error('x'))
    expect(await curso()).toBeUndefined()
    cursosDisponibles.mockRejectedValue(new Error('y'))
    expect(await curso()).toBeUndefined()
  })

  it('se lee a la vez que la materia: no suma una espera', async () => {
    let soltar: (v: unknown) => void = () => {}
    leerMateriaPersonal.mockReturnValue(new Promise((r) => (soltar = r)))
    const montando = MateriaLayout({ children: null, params: Promise.resolve({ id: '7' }) })
    await vi.waitFor(() => expect(leerCursoDeLaMateria).toHaveBeenCalled())
    soltar(sinResultados)
    await montando
  })
})

describe('P3-18 · «Qué cambió» se calcula en el servidor con la foto de la cookie', () => {
  const niveles = { Fracciones: 'flojo' as const }
  const conPractica = { id: 7, nombre: 'Biología II', hizoDiagnostico: true, resultados: 2, practicas: 2, portal: null, estados: [{ tema: 'Fracciones', estado: 'sabido', correctas: 8, total: 8 }] }
  const cambios = async () => ((await MateriaLayout({ children: null, params: Promise.resolve({ id: '7' }) })) as { props: { cambios?: unknown } }).props.cambios
  const conCookie = (resultados: number) => {
    const doc = { cookie: '' }
    escribirFotoEnCookie(doc, 7, { niveles, resultados })
    const [nombre, value] = doc.cookie.split(';')[0].split('=')
    jar.get.mockImplementation((n: string) => (n === nombre ? { value } : undefined))
  }

  beforeEach(() => {
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    leerMateriaPersonal.mockResolvedValue(conPractica)
    paraRepasarHoy.mockResolvedValue([])
    hayEncuestaPendiente.mockResolvedValue(false)
    jar.get.mockReset()
  })

  it('con la cookie y un resultado nuevo: llega el cambio', async () => {
    conCookie(1)
    expect(await cambios()).toEqual([{ tema: 'Fracciones', de: 'flojo', a: 'bien', mejoro: true }])
  })

  it('sin un resultado nuevo, sin cookie o sin poder leerla: nada', async () => {
    conCookie(2)
    expect(await cambios()).toBeUndefined()
    jar.get.mockReturnValue(undefined)
    expect(await cambios()).toBeUndefined()
    jar.get.mockImplementation(() => {
      throw new Error('x')
    })
    expect(await cambios()).toBeUndefined()
  })
})
