import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ leer: vi.fn(), comoTeVe: vi.fn(), sugerencia: vi.fn(), captura: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captura }))
vi.mock('@/lib/cursos-institucion-server', () => ({ leerComoTeVeTuDocente: m.comoTeVe, sugerenciaParaLaMateria: m.sugerencia }))
vi.mock('@/lib/progreso-compartido-server', () => ({ leerConsentimiento: m.leer }))

import { leerCursoDeLaMateria } from './curso-de-la-materia-server'

const curso = { id: 4, nombre: 'Análisis I', docente: 'Ana Docente', activo: true }
const FILA = { nombre: 'Sofía', practicas: 2, tramo: 'esta_semana', bien: 1, flojos: 0, temas: [] }
const SUG = { temas: ['Límites'], hasta: '2026-12-27T00:00:00.000Z' }

beforeEach(() => {
  vi.clearAllMocks()
  m.leer.mockResolvedValue({ vigente: false, compartidoEn: null, retiradoEn: null, curso })
  m.comoTeVe.mockResolvedValue(null)
  m.sugerencia.mockResolvedValue(null)
})

describe('CI8 · leerCursoDeLaMateria (lo que lee la ruta y el layout)', () => {
  it('materia ajena: null (la ruta responde 404)', async () => {
    m.leer.mockResolvedValue(null)
    expect(await leerCursoDeLaMateria('u1', 70)).toBeNull()
    expect(m.leer).toHaveBeenCalledWith('u1', 70)
    expect(m.comoTeVe).not.toHaveBeenCalled()
  })

  it('sin curso: { curso: null } y no lee nada más', async () => {
    m.leer.mockResolvedValue({ vigente: false, compartidoEn: null, retiradoEn: null, curso: null })
    expect(await leerCursoDeLaMateria('u1', 70)).toEqual({ curso: null })
    expect(m.comoTeVe).not.toHaveBeenCalled()
    expect(m.sugerencia).not.toHaveBeenCalled()
  })

  it('en un curso: nombre, docente, activo, lo que se comparte hoy y si ya decidió', async () => {
    expect(await leerCursoDeLaMateria('u1', 70)).toEqual({ curso: { nombre: 'Análisis I', docente: 'Ana Docente', activo: true }, compartir: false, respondio: false })
  })

  it('con «Así te ve» y la sugerencia, las suma; las dos con la materia y la persona de la sesión', async () => {
    m.leer.mockResolvedValue({ vigente: true, compartidoEn: '2026-12-01T00:00:00Z', retiradoEn: null, curso })
    m.comoTeVe.mockResolvedValue(FILA)
    m.sugerencia.mockResolvedValue(SUG)
    expect(await leerCursoDeLaMateria('u1', 70)).toEqual({ curso: { nombre: 'Análisis I', docente: 'Ana Docente', activo: true }, compartir: true, respondio: true, comoTeVe: FILA, sugerencia: SUG })
    expect(m.comoTeVe).toHaveBeenCalledWith('u1', 70)
    expect(m.sugerencia).toHaveBeenCalledWith('u1', 70)
  })

  it('curso sin docente (inactivo): ni «Así te ve» ni sugerencia', async () => {
    m.leer.mockResolvedValue({ vigente: false, compartidoEn: null, retiradoEn: null, curso: { ...curso, activo: false } })
    expect(await leerCursoDeLaMateria('u1', 70)).toEqual({ curso: { nombre: 'Análisis I', docente: 'Ana Docente', activo: false }, compartir: false, respondio: false })
    expect(m.comoTeVe).not.toHaveBeenCalled()
    expect(m.sugerencia).not.toHaveBeenCalled()
  })

  it('un fallo de la sugerencia no tira la tarjeta', async () => {
    m.sugerencia.mockRejectedValue(new Error('x'))
    const r = await leerCursoDeLaMateria('u1', 70)
    expect(r).toMatchObject({ curso: { nombre: 'Análisis I' } })
    expect(r).not.toHaveProperty('sugerencia')
    expect(m.captura).toHaveBeenCalled()
  })

  it('un fallo del consentimiento o de «Así te ve» lanza (la ruta da 500; el layout lo atrapa)', async () => {
    m.comoTeVe.mockRejectedValue(new Error('x'))
    await expect(leerCursoDeLaMateria('u1', 70)).rejects.toThrow('x')
    m.leer.mockRejectedValue(new Error('y'))
    await expect(leerCursoDeLaMateria('u1', 70)).rejects.toThrow('y')
  })
})
