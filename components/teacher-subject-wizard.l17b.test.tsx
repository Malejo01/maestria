// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
// L53: el plan ya llegó; la espera se prueba en teacher-subject-wizard.l53r.
vi.mock('@/components/docente/use-plan-vencido', () => ({ usePlanParaCrear: () => ({ llegado: true, vencido: null }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'docente-1', role: 'DOCENTE' } }, status: 'authenticated' }) }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { TeacherSubjectWizard } from './teacher-subject-wizard'
import { SUBIR_PROGRAMA, WIZARD_TEMARIO } from '@/lib/textos'
import type { TeacherProgram } from '@/lib/types'

/** L17-b · El plan oficial con una materia que no está en el plan, y la bajada del paso 1 (C390). Datos ficticios. */
class RO { observe() {} unobserve() {} disconnect() {} }
vi.stubGlobal('ResizeObserver', RO)
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {}
if (!Element.prototype.hasPointerCapture) Element.prototype.hasPointerCapture = () => false

const pedidos: string[] = []
beforeEach(() => {
  localStorage.clear()
  pedidos.length = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      pedidos.push(url)
      if (url.startsWith('/api/curriculum/grades')) return new Response(JSON.stringify({ grades: ['4to Año'] }))
      if (url.startsWith('/api/curriculum/subjects')) return new Response(JSON.stringify({ subjects: ['Física', 'Química'] }))
      return new Response(JSON.stringify({ axes: [{ eje: 'Movimiento', temas: ['MRU'] }] }))
    }),
  )
})
afterEach(async () => {
  cleanup()
  // Radix programa un timer al cerrar un diálogo: se le da un turno antes del teardown.
  await new Promise<void>((resolver) => setTimeout(resolver, 0))
})

function programa(extra: Partial<TeacherProgram> = {}): TeacherProgram {
  return {
    id: 1,
    userId: 'docente-prueba',
    subjectName: 'Taller de Prueba',
    iconName: 'book-open',
    colorName: 'teal',
    pedagogyProfile: {} as TeacherProgram['pedagogyProfile'],
    units: [{ id: 'u-1', name: 'Unidad uno', topics: [{ id: 't-1', name: 'Tema uno' }] }],
    sourceFileName: null,
    createdAt: '2026-11-01T00:00:00Z',
    nivel: 'Secundario',
    grado: '4to Año',
    jurisdiccion: null,
    createdFrom: 'manual',
    ...extra,
  } as TeacherProgram
}

function montar(props: Partial<React.ComponentProps<typeof TeacherSubjectWizard>> = {}) {
  return render(
    <TeacherSubjectWizard open onOpenChange={() => {}} onProgramCreated={() => {}} onProgramUpdated={() => {}} {...props} />,
  )
}

const aviso = (materia: string) => WIZARD_TEMARIO.plan.noEsta(materia, '4to Año')
const buscador = () => screen.queryByRole('searchbox', { name: WIZARD_TEMARIO.plan.buscar })
const paso = (nombre: string) => screen.getByRole('button', { name: new RegExp(nombre) })

describe('L17-b · plan oficial y materia que no está en el plan', () => {
  it('el texto del aviso', () => {
    expect(aviso('Taller de Prueba')).toBe(
      'Taller de Prueba no está en el plan oficial de 4to Año. Elegí la más parecida o escribí tus temas.',
    )
  })

  it('con unidades en el temario no avisa: un nombre propio ya armado no lo ve en cada edición', async () => {
    montar({ programToEdit: programa() })
    expect(await screen.findByRole('button', { name: 'Física' })).toBeTruthy()
    expect(screen.queryByText(aviso('Taller de Prueba'))).toBeNull()
    expect(screen.queryByRole('button', { name: SUBIR_PROGRAMA.escribirlo })).toBeNull()
  })

  it.each([
    ['cero ejes', () => new Response(JSON.stringify({ axes: [] }))],
    ['falla la lectura', () => new Response('{}', { status: 500 })],
  ])('materia del plan con %s: lo dice y ofrece «Escribirlo yo»', async (_caso, respuesta) => {
    const base = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.startsWith('/api/curriculum/topics') ? respuesta() : base(url))))
    montar({ programToEdit: programa({ subjectName: 'Física' }) })
    expect(await screen.findByText('No encontramos temas del plan para Física. Podés escribirlos vos.')).toBeTruthy()
    expect(screen.queryByText(WIZARD_TEMARIO.plan.sinResultados)).toBeNull()
    expect(buscador()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: SUBIR_PROGRAMA.escribirlo }))
    expect(await screen.findAllByPlaceholderText(WIZARD_TEMARIO.panel.nombreUnidad)).toHaveLength(2)
  })

  it('al editar: avisa, ofrece «Escribirlo yo», sin buscador ni «No se encontraron temas»', async () => {
    montar({ programToEdit: programa({ units: [] }) })
    expect(await screen.findByText(aviso('Taller de Prueba'))).toBeTruthy()
    expect(screen.queryByText(WIZARD_TEMARIO.plan.sinResultados)).toBeNull()
    expect(buscador()).toBeNull()
    expect(screen.getByRole('button', { name: 'Física' })).toBeTruthy()
    expect(pedidos.some((u) => u.startsWith('/api/curriculum/topics'))).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: SUBIR_PROGRAMA.escribirlo }))
    const nombres = await screen.findAllByPlaceholderText(WIZARD_TEMARIO.panel.nombreUnidad)
    expect(nombres).toHaveLength(1)
    await waitFor(() => expect(document.activeElement).toBe(nombres[0]))
    // Ya hay una unidad: el aviso se va.
    expect(screen.queryByText(aviso('Taller de Prueba'))).toBeNull()
  })

  it('al elegir la más parecida se va el aviso y aparecen los ejes con su buscador', async () => {
    montar({ programToEdit: programa({ units: [] }) })
    await screen.findByText(aviso('Taller de Prueba'))
    fireEvent.click(screen.getByRole('button', { name: 'Física' }))
    expect(await screen.findByRole('button', { name: /^Movimiento/ })).toBeTruthy()
    expect(screen.queryByText(aviso('Taller de Prueba'))).toBeNull()
    expect(buscador()).toBeTruthy()
  })

  it('está en el plan aunque difiera en tildes y mayúsculas: sin aviso, con los ejes', async () => {
    montar({ programToEdit: programa({ subjectName: 'FISICA' }) })
    expect(await screen.findByRole('button', { name: /^Movimiento/ })).toBeTruthy()
    expect(screen.queryByText(aviso('FISICA'))).toBeNull()
    expect(pedidos.some((u) => u.includes(new URLSearchParams({ materia: 'Física' }).toString()))).toBe(true)
  })

  it('«No se encontraron temas» sale solo si se buscó algo', async () => {
    montar({ programToEdit: programa({ subjectName: 'Física' }) })
    await screen.findByRole('button', { name: /^Movimiento/ })
    expect(screen.queryByText(WIZARD_TEMARIO.plan.sinResultados)).toBeNull()
    fireEvent.change(buscador()!, { target: { value: 'zzz' } })
    expect(screen.getByText(WIZARD_TEMARIO.plan.sinResultados)).toBeTruthy()
    expect(buscador()).toBeTruthy()
  })

  it('si se cambia el nombre por uno que no está, avisa con el nombre nuevo', async () => {
    montar({ programToEdit: programa({ subjectName: 'Física', units: [] }) })
    await screen.findByRole('button', { name: /^Movimiento/ })
    fireEvent.click(paso(WIZARD_TEMARIO.pasos[2]))
    fireEvent.change(screen.getByLabelText(WIZARD_TEMARIO.materia.nombre), { target: { value: 'Huerta' } })
    fireEvent.click(paso(WIZARD_TEMARIO.pasos[3]))
    expect(await screen.findByText(aviso('Huerta'))).toBeTruthy()
  })
})

describe('L17-b · bajada del paso 1 (C390)', () => {
  const BAJADA = 'Primero decinos nivel y año. Después subís el programa.'

  it('materia sin nivel ni año: el paso 1 pide eso primero; en el paso 2 vuelve la de siempre', async () => {
    montar({ initialPath: 'import', programToEdit: programa({ units: [], nivel: null, grado: null }) })
    expect(screen.getByText(BAJADA)).toBeTruthy()
    expect(screen.queryByText(SUBIR_PROGRAMA.detalleDelArmado)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Nivel Secundario/ }))
    fireEvent.click(await screen.findByRole('button', { name: '4to Año' }))
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))
    expect(screen.getByText(SUBIR_PROGRAMA.detalleDelArmado)).toBeTruthy()
    expect(screen.queryByText(BAJADA)).toBeNull()
  })

  it('con nivel y año ya cargados no cambia, ni al volver al paso 1', () => {
    montar({ initialPath: 'import', programToEdit: programa({ units: [] }) })
    fireEvent.click(paso(WIZARD_TEMARIO.pasos[1]))
    expect(screen.getByText(SUBIR_PROGRAMA.detalleDelArmado)).toBeTruthy()
    expect(screen.queryByText(BAJADA)).toBeNull()
  })
})
