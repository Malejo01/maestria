// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

/** L13.1-a · «¿Cuándo rendís?» en la pantalla de la materia: dónde se ve y qué aparece al guardar. Datos ficticios. */
const { pedirJson, refresh, sesion } = vi.hoisted(() => ({ pedirJson: vi.fn(), refresh: vi.fn(), sesion: { data: { user: { role: 'ALUMNO' } } } as { data: { user: { role: string } } } }))
vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: () => null }))
vi.mock('@/components/autodidacta/borrador-del-trabajo-practico', () => ({ BorradorDelTrabajoPractico: () => null }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn(), refresh }) }))
vi.mock('next-auth/react', () => ({ useSession: () => sesion }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), agregarPreguntas: vi.fn(), ajustarTotal: vi.fn(), setActiveView: vi.fn() }) }))
vi.mock('@/components/alumno/repasar-hoy', () => ({ RepasarHoy: () => null }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: () => null }))
vi.mock('@/components/autodidacta/compartir-con-profe', () => ({ CompartirConProfe: () => null }))
vi.mock('@/components/autodidacta/compartir-con-el-docente', () => ({ LUGAR_DE_LA_TARJETA_DEL_CURSO: 'lugar-de-la-tarjeta-del-curso', CompartirConElDocente: () => null, cursoCambiadoEnEstaPestana: () => false }))
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: () => null }))
vi.mock('@/components/autodidacta/guardar-progreso', () => ({ GuardarProgreso: () => null }))

import MateriaAutodidactaPage from './page'
import { AUTODIDACTA as A, AUTODIDACTA_SIN_FECHA as T } from '@/lib/textos'

const materia = {
  id: 57, nombre: 'Didáctica de la Matemática', fechaExamen: null as string | null,
  unidades: [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Fracciones' }] }],
  area: null, nivel: 'Superior', hizoDiagnostico: false, practicas: 0, resultados: 0, estados: [], plan: [] as unknown[],
  acceso: { pase: null, quedan: { diagnostico: 1, practica: 4, simulacro: 0 } }, precioPase: 6000,
}

beforeEach(() => {
  pedirJson.mockReset()
  refresh.mockReset()
  sesion.data = { user: { role: 'ALUMNO' } }
  window.sessionStorage.clear()
})
afterEach(cleanup)

const abrir = async (datos: Record<string, unknown>) => {
  pedirJson.mockResolvedValue({ data: datos })
  const r = render(<MateriaAutodidactaPage />)
  await screen.findByRole('heading', { level: 1, name: materia.nombre })
  return r
}

describe('L13.1-a · la materia sin fecha', () => {
  it('debajo del encabezado, con el botón secundario sin resultados y un solo h1', async () => {
    const { container } = await abrir(materia)
    const tarjeta = container.querySelector('#fecha-del-examen')!
    expect(tarjeta.previousElementSibling?.tagName).toBe('HEADER')
    expect(screen.getByRole('button', { name: T.boton }).className).toContain('border-borde-control')
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })

  it.each([
    ['en el portal', { portal: { slug: 'isft', nombre: 'ISFT' } }, 'ALUMNO'],
    ['en la vista previa del docente', {}, 'DOCENTE'],
    ['con fecha', { fechaExamen: '2099-02-12' }, 'ALUMNO'],
  ])('no se ve %s', async (_caso, extra, role) => {
    sesion.data = { user: { role } }
    const { container } = await abrir({ ...materia, ...extra })
    expect(container.querySelector('#fecha-del-examen')).toBeNull()
  })

  it('con la mesa del instituto sale la pista', async () => {
    await abrir({ ...materia, proximaMesa: { tipo: 'mesa', nombre: 'Mesa de febrero', desde: '2099-02-08', hasta: '2099-02-19' } })
    expect(screen.getByText(T.mesa('Mesa de febrero', '8 de febrero', '19 de febrero'))).toBeTruthy()
  })

  it('L13.4-c · mientras está la tarjeta no sale «Poner la fecha del examen»; con «Todavía no sé» vuelve', async () => {
    await abrir(materia)
    expect(screen.getByRole('heading', { name: T.titulo })).toBeTruthy()
    expect(screen.queryByRole('button', { name: A.ponerFecha })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: T.todaviaNo }))
    expect(screen.queryByRole('heading', { name: T.titulo })).toBeNull()
    expect(screen.getByRole('button', { name: A.ponerFecha })).toBeTruthy()
  })

  it.each([
    ['con fecha', { fechaExamen: '2099-02-12' }, 'ALUMNO', A.cambiarFecha],
    ['en la vista previa del docente', {}, 'DOCENTE', A.ponerFecha],
  ])('L13.4-c · %s no hay tarjeta y el enlace de la fecha sigue', async (_caso, extra, role, enlace) => {
    sesion.data = { user: { role } }
    await abrir({ ...materia, ...extra })
    expect(screen.getByRole('button', { name: enlace })).toBeTruthy()
  })

  it('al guardar vuelve a leer la materia y aparecen «Para hoy» y «Agendar en mi calendario»', async () => {
    const conResultados = { ...materia, hizoDiagnostico: true, resultados: 1 }
    await abrir(conResultados)
    expect(screen.queryByRole('heading', { name: A.paraHoy })).toBeNull()
    pedirJson.mockReset()
    pedirJson
      .mockResolvedValueOnce({ data: { fechaExamen: '2027-06-12', pase: null, resultado: 'sin-pase' } })
      .mockResolvedValue({ data: { ...conResultados, fechaExamen: '2027-06-12', plan: [{ fecha: '2026-12-26', temas: ['Fracciones'], simulacro: false }] } })
    fireEvent.change(screen.getByLabelText(A.fechaExamen), { target: { value: '2027-06-12' } })
    fireEvent.click(screen.getByRole('button', { name: T.boton }))
    expect(await screen.findByRole('heading', { name: A.paraHoy })).toBeTruthy()
    // L13.4-c: la tarjeta queda con «Listo: …», y «Cambiar la fecha» ya volvió para corregir el día.
    expect(screen.getByText(T.listo('12/6/2027'))).toBeTruthy()
    expect(screen.getByRole('button', { name: A.cambiarFecha })).toBeTruthy()
    expect(screen.getByRole('link', { name: A.calendario.boton })).toBeTruthy()
    expect(pedirJson.mock.calls.filter((c) => c[1]?.method === 'PATCH')).toHaveLength(1)
    expect(refresh).toHaveBeenCalledTimes(1)
  })
})
