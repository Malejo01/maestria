// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** COM5 · El tope mensual del básico en la pantalla de la materia: el texto, la caja de los pases y, para el invitado, el botón de entrar. */
const { pedirJson, signIn } = vi.hoisted(() => ({ pedirJson: vi.fn(), signIn: vi.fn() }))
vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: () => null }))
vi.mock('@/components/autodidacta/borrador-del-trabajo-practico', () => ({ BorradorDelTrabajoPractico: () => null }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } } }), signIn, getProviders: async () => ({ google: {} }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), agregarPreguntas: vi.fn(), ajustarTotal: vi.fn(), setActiveView: vi.fn() }) }))
vi.mock('@/components/alumno/repasar-hoy', () => ({ RepasarHoy: () => null }))
vi.mock('@/components/alumno/cambiar-fecha-del-examen', () => ({ CambiarFechaDelExamen: () => null }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: () => <div data-caja-de-pases="">Caja de los pases</div> }))
vi.mock('@/components/autodidacta/compartir-con-profe', () => ({ CompartirConProfe: () => null }))
vi.mock('@/components/autodidacta/compartir-con-el-docente', () => ({ LUGAR_DE_LA_TARJETA_DEL_CURSO: 'lugar-de-la-tarjeta-del-curso', CompartirConElDocente: () => null }))
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: () => null }))
vi.mock('@/components/autodidacta/guardar-progreso', () => ({ GuardarProgreso: () => null, rutaDeVuelta: (v?: string) => v ?? '/aulas' }))

import MateriaAutodidactaPage from './page'
import { AUTODIDACTA as T } from '@/lib/textos'

const BASICO = { renuevaEl: '2027-02-01', cupo: { diagnostico: 1, practica: 4 } }
const materia = {
  id: 57, nombre: 'Didáctica de la Matemática', fechaExamen: null,
  unidades: [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Fracciones' }] }],
  area: null, nivel: 'Superior', hizoDiagnostico: false, practicas: 0, resultados: 0, estados: [], plan: [],
  acceso: { pase: null, quedan: { diagnostico: 1, practica: 0, simulacro: 0 }, basico: BASICO }, precioPase: 6000,
}
const TEXTO_DEL_TOPE = T.topeDelBasico.practica(4, '1 de febrero')

beforeEach(() => {
  pedirJson.mockReset()
  signIn.mockReset()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('COM5 · la pantalla con el tope del mes', () => {
  it('7 · sin prácticas este mes: el texto del tope con la fecha de renovación y la caja de los pases (una cuenta no ve «entrar»)', async () => {
    pedirJson.mockResolvedValue({ data: materia })
    render(<MateriaAutodidactaPage />)
    expect(await screen.findByText(TEXTO_DEL_TOPE)).toBeTruthy()
    expect(TEXTO_DEL_TOPE).toBe('Ya hiciste 4 prácticas gratis de este mes en esta materia. El 1 de febrero tenés 4 más, o seguí ahora con un pase.')
    // Una sola caja de pases (la del tope reemplaza a la de «gratis»).
    expect(screen.getAllByText('Caja de los pases')).toHaveLength(1)
    expect(screen.queryByRole('button', { name: T.topeDelBasico.entrar })).toBeNull()
  })

  it('7 · el invitado del portal ve además el aviso de que el pase es con Google y el botón de entrar', async () => {
    pedirJson.mockResolvedValue({ data: { ...materia, portal: { slug: 'isft', nombre: 'ISFT' } } })
    render(<MateriaAutodidactaPage />)
    expect(await screen.findByText(TEXTO_DEL_TOPE)).toBeTruthy()
    expect(screen.getByText('Para sacar el pase, entrá con tu cuenta de Google. Lo que practicaste viene con vos.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: T.topeDelBasico.entrar }))
    await waitFor(() => expect(signIn).toHaveBeenCalledWith('google', { callbackUrl: '/i/isft' }))
    // El pase se saca con la cuenta: sin la caja de los pases para quien no la tiene.
    expect(screen.queryByText('Caja de los pases')).toBeNull()
  })

  it('con prácticas que quedan: dice cuántas y cuándo se renuevan, sin el bloque del tope', async () => {
    pedirJson.mockResolvedValue({ data: { ...materia, acceso: { ...materia.acceso, quedan: { diagnostico: 0, practica: 2, simulacro: 0 } } } })
    const { container } = render(<MateriaAutodidactaPage />)
    expect(await screen.findByText(T.topeDelBasico.quedan(2, 0, '1 de febrero'))).toBeTruthy()
    expect(container.querySelector('[data-tope-del-basico]')).toBeNull()
  })

  it('sin `basico` (tope apagado) la pantalla es la de siempre', async () => {
    pedirJson.mockResolvedValue({ data: { ...materia, acceso: { pase: null, quedan: { diagnostico: 2, practica: 1, simulacro: 0 } } } })
    const { container } = render(<MateriaAutodidactaPage />)
    expect(await screen.findByText(T.gratis(1, true))).toBeTruthy()
    expect(container.querySelector('[data-tope-del-basico]')).toBeNull()
  })

  it('un 402 con motivo `tope_basico` al pedir el diagnóstico muestra el texto del servidor y el bloque, sin repetirlo', async () => {
    pedirJson.mockResolvedValue({ data: { ...materia, acceso: { ...materia.acceso, quedan: { diagnostico: 1, practica: 3, simulacro: 0 } } } })
    const error = T.topeDelBasico.diagnostico(1, '1 de febrero')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 402, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ questions: [], error, pase: true, motivo: 'tope_basico', renuevaEl: '2027-02-01' }) }))
    const { container } = render(<MateriaAutodidactaPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Hacer el diagnóstico' }))
    await waitFor(() => expect(screen.getAllByText(error)).toHaveLength(1))
    expect(container.querySelector('[data-tope-del-basico]')).not.toBeNull()
    // Una sola caja de pases: con el 402 se oculta la del bloque «gratis».
    expect(screen.getAllByText('Caja de los pases')).toHaveLength(1)
  })
})
