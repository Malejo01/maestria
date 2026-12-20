// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/** CL2 · La sugerencia de la docente va bajo el título también para quien ya decidió (tarjeta en su lugar), una sola vez. */
const { pedirJson } = vi.hoisted(() => ({ pedirJson: vi.fn() }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } } }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), setActiveView: vi.fn() }) }))
vi.mock('@/components/alumno/repasar-hoy', () => ({ RepasarHoy: () => null }))
vi.mock('@/components/alumno/cambiar-fecha-del-examen', () => ({ CambiarFechaDelExamen: () => null }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: () => null }))
vi.mock('@/components/autodidacta/compartir-con-profe', () => ({ CompartirConProfe: () => null }))
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: () => null }))
vi.mock('@/components/autodidacta/compartir-con-el-docente', () => ({
  LUGAR_DE_LA_TARJETA_DEL_CURSO: 'lugar-de-la-tarjeta-del-curso',
  cursoCambiadoEnEstaPestana: () => false,
  CompartirConElDocente: ({ alSalir, sinSugerencia }: { alSalir?: () => void; sinSugerencia?: boolean }) => (
    <div data-compartir-con-el-docente data-sin-sugerencia={String(sinSugerencia)}>
      <button onClick={alSalir}>salir</button>
    </div>
  ),
}))

import MateriaAutodidactaPage from './page'
import { MateriaInicialProvider } from '@/components/autodidacta/materia-inicial'

const materia = {
  id: 57,
  nombre: 'Didáctica',
  fechaExamen: null,
  unidades: [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'A' }, { id: 't2', name: 'B' }] }],
  area: null,
  nivel: 'Superior',
  hizoDiagnostico: true,
  practicas: 1,
  resultados: 2,
  estados: [{ tema: 'A', estado: 'reforzar', correctas: 0, total: 3 }],
  plan: [],
  acceso: { pase: null, quedan: { diagnostico: 0, practica: 2, simulacro: 0 } },
  precioPase: 6000,
  practicoHoy: false,
  manana: null,
} as never
const SUG = { temas: ['A', 'B'], hasta: '2026-12-27T15:00:00.000Z' }
const curso = (extra: Record<string, unknown> = {}, activo = true) => ({ curso: { nombre: 'Análisis I', docente: 'Ana Docente', activo }, compartir: true, respondio: true, sugerencia: SUG, ...extra }) as never

const montar = (c: never) => render(<MateriaInicialProvider materia={materia} curso={c}><MateriaAutodidactaPage /></MateriaInicialProvider>)

afterEach(cleanup)

describe('/autodidacta/[id] · CL2 · la sugerencia bajo el título', () => {
  it('con la tarjeta en su lugar: la sugerencia está una vez, entre el h1 y la tarjeta, en el primer render', () => {
    montar(curso())
    const sugs = document.querySelectorAll('[data-sugerencia-del-docente]')
    expect(sugs).toHaveLength(1)
    const h1 = document.querySelector('h1')!
    const tarjeta = document.querySelector('[data-compartir-con-el-docente]')!
    expect(h1.compareDocumentPosition(sugs[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(sugs[0].compareDocumentPosition(tarjeta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(tarjeta.getAttribute('data-sin-sugerencia')).toBe('true')
    expect(pedirJson).not.toHaveBeenCalledWith(expect.stringContaining('/curso'), expect.anything())
  })

  it('al salir del curso desaparece', async () => {
    montar(curso())
    await userEvent.click(screen.getByRole('button', { name: 'salir' }))
    expect(document.querySelector('[data-sugerencia-del-docente]')).toBeNull()
  })

  it('con el curso cerrado, sin sugerencia o sin curso: no está', () => {
    montar(curso({}, false))
    expect(document.querySelector('[data-sugerencia-del-docente]')).toBeNull()
    cleanup()
    montar(curso({ sugerencia: undefined }))
    expect(document.querySelector('[data-sugerencia-del-docente]')).toBeNull()
    cleanup()
    montar({ curso: null } as never)
    expect(document.querySelector('[data-sugerencia-del-docente]')).toBeNull()
  })

  it('sin enSuLugar (todavía no decidió): la página no la dibuja, la dibuja la tarjeta', () => {
    montar(curso({ respondio: false }))
    expect(document.querySelector('[data-sugerencia-del-docente]')).toBeNull()
    expect(document.querySelector('[data-compartir-con-el-docente]')!.getAttribute('data-sin-sugerencia')).toBe('false')
  })
})
