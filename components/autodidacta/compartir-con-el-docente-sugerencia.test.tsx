// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const pedirJson = vi.fn()
vi.mock('@/lib/pedir-json', () => ({ pedirJson: (...a: unknown[]) => pedirJson(...a) }))

import { CompartirConElDocente, olvidarCambiosDelCurso } from './compartir-con-el-docente'
import { CURSOS_INSTITUTO } from '@/lib/textos'

const SUGERENCIA = { temas: ['Límites', 'Derivadas'], hasta: '2026-12-27T15:00:00.000Z' }
const lectura = (extra: Record<string, unknown> = {}, compartir = false) => ({ data: { curso: { nombre: 'Análisis I', docente: 'Ana Docente', activo: true }, compartir, respondio: true, ...extra } })

beforeEach(() => {
  pedirJson.mockReset()
  pedirJson.mockImplementation(async (_u: string, init?: RequestInit) => {
    if (init?.method === 'PUT') return { data: { compartir: JSON.parse(init.body as string).compartir } }
    if (init?.method === 'DELETE') return { data: { ok: true } }
    return lectura({ sugerencia: SUGERENCIA })
  })
})
afterEach(cleanup)

describe('CompartirConElDocente · la sugerencia de la docente (CI3)', () => {
  it('la alumna que NO comparte la ve', async () => {
    render(<CompartirConElDocente materiaId={70} alPracticar={vi.fn()} />)
    expect(await screen.findByText('Ana Docente sugiere practicar: Límites · Derivadas.')).toBeTruthy()
    expect((screen.getByRole('checkbox', { name: 'Compartir mi avance con mi docente' }) as HTMLInputElement).checked).toBe(false)
  })

  it('la alumna que SÍ comparte la ve igual', async () => {
    pedirJson.mockImplementation(async () => lectura({ sugerencia: SUGERENCIA }, true))
    render(<CompartirConElDocente materiaId={70} alPracticar={vi.fn()} />)
    expect(await screen.findByText('Ana Docente sugiere practicar: Límites · Derivadas.')).toBeTruthy()
    expect((screen.getByRole('checkbox', { name: 'Compartir mi avance con mi docente' }) as HTMLInputElement).checked).toBe(true)
  })

  it('«Practicar estos temas» llama a alPracticar con los temas de su materia', async () => {
    const alPracticar = vi.fn()
    render(<CompartirConElDocente materiaId={70} alPracticar={alPracticar} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Practicar estos temas' }))
    expect(alPracticar).toHaveBeenCalledWith(['Límites', 'Derivadas'])
  })

  it('sin sugerencia, con el curso sin docente o fuera de un curso: sin bloque', async () => {
    pedirJson.mockImplementation(async () => lectura())
    render(<CompartirConElDocente materiaId={70} alPracticar={vi.fn()} />)
    await screen.findByRole('heading', { name: 'Compartir con tu docente: Análisis I' })
    expect(document.querySelector('[data-sugerencia-del-docente]')).toBeNull()
    cleanup()
    pedirJson.mockImplementation(async () => ({ data: { curso: { nombre: 'Análisis I', docente: 'tu docente', activo: false }, compartir: false, sugerencia: SUGERENCIA } }))
    render(<CompartirConElDocente materiaId={70} alPracticar={vi.fn()} />)
    await screen.findByText(/ya no tiene docente/)
    expect(document.querySelector('[data-sugerencia-del-docente]')).toBeNull()
    cleanup()
    pedirJson.mockImplementation(async () => ({ data: { curso: null } }))
    render(<CompartirConElDocente materiaId={70} alPracticar={vi.fn()} />)
    await waitFor(() => expect(pedirJson).toHaveBeenCalled())
    expect(document.querySelector('[data-sugerencia-del-docente]')).toBeNull()
  })

  it('CH8a se mantiene: marcar la casilla no mueve la fila ni la sugerencia, que no depende de lo abierto', async () => {
    pedirJson.mockImplementation(async (_u: string, init?: RequestInit) => {
      if (init?.method === 'PUT') return { data: { compartir: true } }
      return lectura({ sugerencia: SUGERENCIA, comoTeVe: { materiaId: 70, nombre: 'Ana', practicas: 0, tramo: 'sin_actividad', bien: 0, regular: 0, flojos: 0, temas: [] } })
    })
    render(<CompartirConElDocente materiaId={70} alPracticar={vi.fn()} />)
    await screen.findByText(/sugiere practicar/)
    // lo abierto se decidió al montar (no compartía): la fila está a la vista
    expect(document.querySelector('[data-como-te-ve-abierto]')).not.toBeNull()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Compartir mi avance con mi docente' }))
    await waitFor(() => expect((screen.getByRole('checkbox', { name: 'Compartir mi avance con mi docente' }) as HTMLInputElement).checked).toBe(true))
    expect(document.querySelector('[data-como-te-ve-abierto]')).not.toBeNull()
    expect(document.querySelector('[data-como-te-ve]')).toBeNull()
    expect(screen.getByText(/sugiere practicar/)).toBeTruthy()
  })

  it('L24-a (C431) · avisa qué temas dibuja, y `null` si no dibuja (salir, o la dibuja la página)', async () => {
    const avisa = vi.fn()
    const { unmount } = render(<CompartirConElDocente materiaId={70} alPracticar={vi.fn()} alMostrarSugerencia={avisa} />)
    await screen.findByText(/sugiere practicar/)
    await waitFor(() => expect(avisa).toHaveBeenLastCalledWith(['Límites', 'Derivadas']))
    await userEvent.click(screen.getByRole('button', { name: 'Salir del curso' }))
    await userEvent.click(await screen.findByRole('button', { name: CURSOS_INSTITUTO.consentimiento.salirConfirmar }))
    await waitFor(() => expect(avisa).toHaveBeenLastCalledWith(null))
    unmount()
    avisa.mockClear()
    olvidarCambiosDelCurso()
    render(<CompartirConElDocente materiaId={70} alPracticar={vi.fn()} sinSugerencia alMostrarSugerencia={avisa} />)
    await screen.findByRole('heading', { name: 'Compartir con tu docente: Análisis I' })
    expect(avisa).toHaveBeenLastCalledWith(null)
  })

  it('L22-b (C421) · pasa `secundario` a la sugerencia', async () => {
    const { rerender } = render(<CompartirConElDocente materiaId={70} alPracticar={vi.fn()} />)
    const boton = () => screen.getByRole('button', { name: 'Practicar estos temas' })
    await screen.findByText(/sugiere practicar/)
    expect(boton().className).toContain('bg-accion ')
    rerender(<CompartirConElDocente materiaId={70} alPracticar={vi.fn()} secundario />)
    expect(boton().className).not.toContain('bg-accion ')
    expect(boton().className).toContain('border-borde-control')
  })
  it('al salir del curso la sugerencia desaparece', async () => {
    render(<CompartirConElDocente materiaId={70} alPracticar={vi.fn()} />)
    await screen.findByText(/sugiere practicar/)
    await userEvent.click(screen.getByRole('button', { name: 'Salir del curso' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Sí, salir del curso' }))
    await screen.findByText(/Saliste del curso/)
    expect(document.querySelector('[data-sugerencia-del-docente]')).toBeNull()
  })
  it('CL2 · con sinSugerencia (la página la dibuja bajo el título) no la repite, y alSalir avisa al salir', async () => {
    const alSalir = vi.fn()
    render(<CompartirConElDocente materiaId={70} alPracticar={vi.fn()} sinSugerencia alSalir={alSalir} />)
    await screen.findByRole('heading', { name: 'Compartir con tu docente: Análisis I' })
    expect(document.querySelector('[data-sugerencia-del-docente]')).toBeNull()
    expect(alSalir).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Salir del curso' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Sí, salir del curso' }))
    await screen.findByText(/Saliste del curso/)
    expect(alSalir).toHaveBeenCalledTimes(1)
  })
})
