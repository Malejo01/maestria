// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const pedirJson = vi.fn()
vi.mock('@/lib/pedir-json', () => ({ pedirJson: (...a: unknown[]) => pedirJson(...a) }))

import { CompartirConElDocente } from './compartir-con-el-docente'

const enCurso = (compartir = false) => ({ data: { curso: { nombre: 'Análisis I', docente: 'Ana Docente' }, compartir } })

beforeEach(() => {
  pedirJson.mockReset()
  pedirJson.mockImplementation(async (_u: string, init?: RequestInit) => {
    if (init?.method === 'PUT') return { data: { compartir: JSON.parse(init.body as string).compartir } }
    if (init?.method === 'DELETE') return { data: { ok: true } }
    return enCurso(false)
  })
})
afterEach(cleanup)

describe('CompartirConElDocente (BZ2)', () => {
  it('fuera de un curso, o con los cursos apagados (404), no dibuja nada', async () => {
    pedirJson.mockResolvedValue({ data: { curso: null } })
    const { container } = render(<CompartirConElDocente materiaId={70} />)
    await waitFor(() => expect(pedirJson).toHaveBeenCalled())
    expect(screen.queryByRole('heading')).toBeNull()
    pedirJson.mockResolvedValue({ error: 'x', noEncontrado: true })
    cleanup()
    render(<CompartirConElDocente materiaId={70} />)
    await waitFor(() => expect(pedirJson).toHaveBeenCalledTimes(2))
    expect(screen.queryByRole('heading')).toBeNull()
    expect(container.querySelector('input')).toBeNull()
  })

  it('el texto dice exactamente lo que ve la docente, nombrándola, y la casilla arranca SIN marcar', async () => {
    render(<CompartirConElDocente materiaId={70} />)
    expect(await screen.findByRole('heading', { name: 'Compartir con tu docente: Análisis I' })).toBeTruthy()
    expect(
      screen.getByText(
        'Tu docente Ana Docente (Análisis I) va a ver tu nombre, cuántas prácticas hiciste, si practicaste esta semana, hace una o dos semanas o hace más, y en qué temas vas bien, regular o flojo. No ve tus respuestas, tus preguntas ni tus notas. La coordinación del instituto no ve nada.',
      ),
    ).toBeTruthy()
    const casilla = screen.getByRole('checkbox', { name: 'Compartir mi avance con mi docente' }) as HTMLInputElement
    expect(casilla.checked).toBe(false)
    expect(pedirJson.mock.calls.some(([, i]) => (i as RequestInit | undefined)?.method === 'PUT')).toBe(false)
    expect(screen.getByRole('button', { name: 'Salir del curso' })).toBeTruthy()
    // sin compartir, no hay nada que dejar de compartir
    expect(screen.queryByRole('button', { name: 'Dejar de compartir' })).toBeNull()
  })

  it('un curso sin docente (cuenta borrada): no hay casilla ni texto de lo que ve; se puede salir', async () => {
    pedirJson.mockResolvedValue({ data: { curso: { nombre: 'Análisis I', docente: 'tu docente', activo: false }, compartir: false } })
    render(<CompartirConElDocente materiaId={70} />)
    expect(await screen.findByText(/ya no tiene docente/)).toBeTruthy()
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.getByRole('button', { name: 'Salir del curso' })).toBeTruthy()
  })

  it('no se vende como anónimo', async () => {
    render(<CompartirConElDocente materiaId={70} />)
    await screen.findByRole('heading')
    expect(document.body.textContent).not.toMatch(/anónim/i)
  })

  it('marcar la casilla guarda hacia /curso (no hacia /compartir) y lo anuncia; «Dejar de compartir» lo retira', async () => {
    render(<CompartirConElDocente materiaId={70} />)
    await userEvent.click(await screen.findByRole('checkbox'))
    expect(await screen.findByText('Listo: tu docente ve lo que dice arriba.')).toBeTruthy()
    const put = pedirJson.mock.calls.find(([, i]) => (i as RequestInit | undefined)?.method === 'PUT')!
    expect(put[0]).toBe('/api/autodidacta/70/curso')
    expect(JSON.parse((put[1] as RequestInit).body as string)).toEqual({ compartir: true })
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Dejar de compartir' }))
    expect(await screen.findByText(/dejaste de compartir/)).toBeTruthy()
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false)
    expect(screen.queryByRole('button', { name: 'Dejar de compartir' })).toBeNull()
  })

  it('si ya compartía, arranca marcada', async () => {
    pedirJson.mockResolvedValue(enCurso(true))
    render(<CompartirConElDocente materiaId={70} />)
    expect(((await screen.findByRole('checkbox')) as HTMLInputElement).checked).toBe(true)
  })

  it('«Salir del curso» pide confirmar, dice qué pasa con los resultados y suelta la materia', async () => {
    render(<CompartirConElDocente materiaId={70} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Salir del curso' }))
    expect(await screen.findByText('¿Salir del curso «Análisis I»?')).toBeTruthy()
    expect(screen.getByText(/Tus resultados siguen siendo tuyos/)).toBeTruthy()
    expect(pedirJson.mock.calls.some(([, i]) => (i as RequestInit | undefined)?.method === 'DELETE')).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: 'Sí, salir del curso' }))
    expect(await screen.findByText('Saliste del curso.')).toBeTruthy()
    const del = pedirJson.mock.calls.find(([, i]) => (i as RequestInit | undefined)?.method === 'DELETE')!
    expect(del[0]).toBe('/api/autodidacta/70/curso')
    expect(screen.queryByRole('heading', { name: /Compartir con tu docente/ })).toBeNull()
  })

  it('si falla al guardar, lo dice y no cambia lo marcado', async () => {
    pedirJson.mockImplementation(async (_u: string, init?: RequestInit) => (init?.method === 'PUT' ? { error: 'x' } : enCurso(false)))
    render(<CompartirConElDocente materiaId={70} />)
    await userEvent.click(await screen.findByRole('checkbox'))
    expect((await screen.findByRole('alert')).textContent).toContain('No se pudo guardar')
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false)
  })
})
