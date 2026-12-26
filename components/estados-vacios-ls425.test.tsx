// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'

/**
 * LS425 · Cada pantalla que puede quedar vacía dice qué pasa y, si hay algo para hacer, lo ofrece a un toque. Acá van las
 * que no tenían su caso vacío probado. El vacío no se confunde con «cargando» ni con un error de lectura.
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => '/', useSearchParams: () => new URLSearchParams() }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))

import { ListaDelBanco } from '@/components/docente/banco-de-preguntas'
import { DiagnosticosDelGrupo } from '@/components/docente/grupo/diagnosticos-del-grupo'
import { SeccionDiagnostico } from '@/components/docente/seccion-diagnostico'
import { BuzonDeReportes } from '@/components/admin/buzon-de-reportes'
import { BANCO, BUZON, DIAGNOSTICO, PAGINA_DEL_GRUPO } from '@/lib/textos'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status })
const pregunta = (n: number) => ({ clave: `${n}:0`, quizId: n, indice: 0, cuestionario: 'Tarea de Prueba', materiaId: 1, materia: 'Matemática', unidad: null, tema: 'Tema', tipo: 'multiple_choice', valoracion: 'sin', creadoEl: '2026-12-01T10:00:00.000Z', pregunta: { type: 'multiple_choice', question: `Enunciado ${n}`, options: ['a', 'b'], correctAnswer: 0 } })

describe('Banco · LS425', () => {
  const facetas = (materias: { id: number; nombre: string }[]) => ({ materias, unidades: [], temas: [], tipos: [] })

  it('sin ninguna pregunta guardada: dice por qué y ofrece «Armar una tarea»', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ preguntas: [], total: 0, facetas: facetas([]) })))
    render(<ListaDelBanco />)
    expect(await screen.findByText(BANCO.sinPreguntas.titulo)).toBeTruthy()
    expect(screen.getByText(BANCO.sinPreguntas.detalle)).toBeTruthy()
    expect((screen.getByRole('link', { name: BANCO.sinPreguntas.armar }) as HTMLAnchorElement).getAttribute('href')).toBe('/teacher?seccion=tareas')
  })

  it('con preguntas pero ninguna con esos filtros: no es lo mismo, dice «probá con otra búsqueda» y ofrece limpiar', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ preguntas: [], total: 5, facetas: facetas([{ id: 1, nombre: 'Matemática' }]) })))
    render(<ListaDelBanco inicial={{ texto: 'xyz' }} />)
    expect(await screen.findByText(BANCO.vacio.titulo)).toBeTruthy()
    expect(screen.getByRole('button', { name: BANCO.vacio.limpiar })).toBeTruthy()
    expect(screen.queryByText(BANCO.sinPreguntas.titulo)).toBeNull()
  })

  it('mientras carga no muestra ningún vacío', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    render(<ListaDelBanco />)
    expect(await screen.findByText(BANCO.cargando)).toBeTruthy()
    expect(screen.queryByText(BANCO.sinPreguntas.titulo)).toBeNull()
    expect(screen.queryByText(BANCO.vacio.titulo)).toBeNull()
  })

  it('con preguntas no hay vacío', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ preguntas: [pregunta(1)], total: 1, facetas: facetas([{ id: 1, nombre: 'Matemática' }]) })))
    render(<ListaDelBanco />)
    await waitFor(() => expect(screen.queryByText(BANCO.cargando)).toBeNull())
    expect(screen.queryByText(BANCO.sinPreguntas.titulo)).toBeNull()
    expect(screen.queryByText(BANCO.vacio.titulo)).toBeNull()
  })
})

describe('Diagnósticos del grupo · LS425', () => {
  const V = PAGINA_DEL_GRUPO.diagnosticos.vacio

  it('sin diagnósticos: dice qué es y ofrece «Armar diagnóstico»', () => {
    const armar = vi.fn()
    render(<DiagnosticosDelGrupo grupoId={4} diagnosticos={[]} alCambiar={() => {}} alArmar={armar} />)
    expect(screen.getByText(V.titulo)).toBeTruthy()
    expect(screen.getByText(V.detalle)).toBeTruthy()
    expect(screen.getByRole('button', { name: V.armar })).toBeTruthy()
  })

  it('EQB6.3 · H08 · el título del vacío es un h2, sin saltar niveles', () => {
    render(<DiagnosticosDelGrupo grupoId={4} diagnosticos={[]} alCambiar={() => {}} />)
    expect(screen.getByRole('heading', { name: V.titulo, level: 2 })).toBeTruthy()
  })

  it('con el grupo cerrado: explica por qué no hay botón', () => {
    render(<DiagnosticosDelGrupo grupoId={4} diagnosticos={[]} alCambiar={() => {}} cerrado />)
    expect(screen.getByText(V.cerrado)).toBeTruthy()
    expect(screen.queryByRole('button', { name: V.armar })).toBeNull()
  })

  it('cargando no es vacío', () => {
    render(<DiagnosticosDelGrupo grupoId={4} diagnosticos={[]} alCambiar={() => {}} cargando />)
    expect(screen.queryByText(V.titulo)).toBeNull()
    expect(screen.getByRole('status')).toBeTruthy()
  })
})

describe('Diagnóstico de la ficha · LS425', () => {
  const inicial = { disponible: true, individualDisponible: true, grupo: { classroomId: 4, materiaId: 2, materia: 'Matemática', unidades: [] }, diagnosticos: [] }

  it('sin diagnósticos: dice que todavía no armó uno y el botón «Armar diagnóstico» está a la vista', () => {
    render(<SeccionDiagnostico destino={{ alumno: 'u1' }} nombre="Ana" inicial={inicial as never} />)
    expect(screen.getByText(DIAGNOSTICO.vacio)).toBeTruthy()
    expect(screen.getByRole('button', { name: DIAGNOSTICO.armar })).toBeTruthy()
  })

  it('un error de lectura no se dice «todavía no armaste»: ofrece reintentar', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'Se cayó' }, 500)))
    render(<SeccionDiagnostico destino={{ alumno: 'u1' }} nombre="Ana" />)
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
    expect(screen.queryByText(DIAGNOSTICO.vacio)).toBeNull()
  })
})

describe('Buzón de reportes · LS425', () => {
  it('sin reportes: lo dice (no queda en blanco)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ reportes: [], nuevos: 0 })))
    await act(async () => {
      render(<BuzonDeReportes />)
    })
    expect(await screen.findByText(BUZON.vacio)).toBeTruthy()
  })
})
