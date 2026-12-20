// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import type { MateriaConPlan } from '@/lib/autodidacta-server'
import type { CursoDeLaMateria } from '@/lib/curso-de-la-materia-server'

const pedirJson = vi.fn()
vi.mock('@/lib/pedir-json', () => ({ pedirJson: (...a: unknown[]) => pedirJson(...a) }))

import { MateriaInicialProvider } from './materia-inicial'
import { CompartirConElDocente, LUGAR_DE_LA_TARJETA_DEL_CURSO, olvidarCambiosDelCurso } from './compartir-con-el-docente'

const materia = { id: 70, practicas: 0 } as unknown as MateriaConPlan
const enCurso = (extra: Record<string, unknown> = {}): CursoDeLaMateria =>
  ({ curso: { nombre: 'Análisis I', docente: 'Ana Docente', activo: true }, compartir: false, respondio: true, ...extra }) as CursoDeLaMateria
const FILA = { nombre: 'Sofía', practicas: 2, tramo: 'esta_semana', bien: 1, flojos: 0, temas: [] }

const con = (curso: CursoDeLaMateria | undefined, hijo: ReactNode, m: MateriaConPlan = materia) => (
  <MateriaInicialProvider materia={m} curso={curso}>
    {hijo}
  </MateriaInicialProvider>
)

beforeEach(() => {
  olvidarCambiosDelCurso()
  pedirJson.mockReset()
  pedirJson.mockImplementation(async (_u: string, init?: RequestInit) => {
    if (init?.method === 'PUT') return { data: { compartir: JSON.parse(init.body as string).compartir } }
    if (init?.method === 'DELETE') return { data: { ok: true } }
    return { data: enCurso() }
  })
})
afterEach(cleanup)

describe('CI8 · la tarjeta del curso con la lectura del servidor', () => {
  it('llega dibujada en el primer render y NO pide al montar', async () => {
    render(con(enCurso({ respondio: false }), <CompartirConElDocente materiaId={70} />))
    expect(screen.getByRole('heading', { name: 'Compartir con tu docente: Análisis I' })).toBeTruthy()
    expect(screen.getByText('Te sumaste a «Análisis I».')).toBeTruthy()
    await new Promise((r) => setTimeout(r, 20))
    expect(pedirJson).not.toHaveBeenCalled()
  })

  it('sin curso en la lectura (la materia no está en uno): no dibuja nada y tampoco pide', async () => {
    const { container } = render(con({ curso: null }, <CompartirConElDocente materiaId={70} />))
    await new Promise((r) => setTimeout(r, 20))
    expect(container.querySelector('input')).toBeNull()
    expect(screen.queryByRole('heading')).toBeNull()
    expect(pedirJson).not.toHaveBeenCalled()
  })

  it('sin lectura del servidor, o de otra materia: pide como siempre', async () => {
    render(con(undefined, <CompartirConElDocente materiaId={70} />))
    expect(await screen.findByRole('heading', { name: 'Compartir con tu docente: Análisis I' })).toBeTruthy()
    expect(pedirJson).toHaveBeenCalledTimes(1)
    cleanup()
    pedirJson.mockClear()
    render(con(enCurso(), <CompartirConElDocente materiaId={71} />))
    await waitFor(() => expect(pedirJson).toHaveBeenCalledTimes(1))
    expect(pedirJson.mock.calls[0][0]).toBe('/api/autodidacta/71/curso')
  })

  it('quien ya decidió: la tarjeta va al lugar de la página (al montar), no en el encabezado', async () => {
    const { container } = render(
      con(
        enCurso({ compartir: true, respondio: true }),
        <div>
          <CompartirConElDocente materiaId={70} />
          <div id={LUGAR_DE_LA_TARJETA_DEL_CURSO} />
        </div>,
      ),
    )
    await waitFor(() => expect(container.querySelector(`#${LUGAR_DE_LA_TARJETA_DEL_CURSO} #compartir-con-docente`)).toBeTruthy())
    expect(container.querySelectorAll('#compartir-con-docente')).toHaveLength(1)
    expect(screen.queryByText(/Te sumaste a/)).toBeNull()
    expect(pedirJson).not.toHaveBeenCalled()
  })

  it('quien ya decidió, en una página sin ese lugar: la tarjeta queda donde está el componente', async () => {
    const { container } = render(con(enCurso({ respondio: true }), <CompartirConElDocente materiaId={70} />))
    await waitFor(() => expect(container.querySelector('[data-compartir-con-el-docente] #compartir-con-docente')).toBeTruthy())
  })

  it('el enlace al diagnóstico aparece si la página dibujó «Para empezar»', async () => {
    render(
      con(
        enCurso({ respondio: false }),
        <div>
          <div id="para-empezar" />
          <CompartirConElDocente materiaId={70} />
        </div>,
      ),
    )
    expect(await screen.findByRole('link', { name: 'Ir al diagnóstico' })).toBeTruthy()
  })

  it('CH8a · «Así te ve» abierto si no comparte al leer, y marcar la casilla no lo pliega; después sigue yendo por el PUT', async () => {
    const usuario = userEvent.setup()
    const { container } = render(con(enCurso({ compartir: false, comoTeVe: FILA }), <CompartirConElDocente materiaId={70} />))
    await screen.findByRole('checkbox')
    expect(container.querySelector('[data-como-te-ve-abierto]')).toBeTruthy()
    await usuario.click(screen.getByRole('checkbox', { name: 'Compartir mi avance con mi docente' }))
    await waitFor(() => expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true))
    const put = pedirJson.mock.calls.find(([, i]) => (i as RequestInit | undefined)?.method === 'PUT')!
    expect(put[0]).toBe('/api/autodidacta/70/curso')
    expect(container.querySelector('[data-como-te-ve-abierto]')).toBeTruthy()
    expect(container.querySelector('details[data-como-te-ve]')).toBeNull()
  })

  it('CH8a · si ya compartía al leer, «Así te ve» arranca plegado', async () => {
    const { container } = render(con(enCurso({ compartir: true, comoTeVe: FILA }), <CompartirConElDocente materiaId={70} />))
    await screen.findByRole('checkbox')
    expect(container.querySelector('[data-como-te-ve-abierto]')).toBeNull()
    expect(container.querySelector('details[data-como-te-ve]')).toBeTruthy()
  })

  it('CI3 · la sugerencia de la lectura se dibuja en el primer render (sin esperar al montaje)', () => {
    render(con(enCurso({ sugerencia: { temas: ['Límites'], hasta: '2026-12-27T00:00:00.000Z' } }), <CompartirConElDocente materiaId={70} />))
    expect(document.body.textContent).toContain('Límites')
  })

  it('un curso sin docente (inactivo): sin casilla, se puede salir', async () => {
    render(con(enCurso({ curso: { nombre: 'Análisis I', docente: 'tu docente', activo: false } }), <CompartirConElDocente materiaId={70} />))
    expect(await screen.findByRole('button', { name: 'Salir del curso' })).toBeTruthy()
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.getByRole('button', { name: 'Salir del curso' })).toBeTruthy()
  })

  it('después de marcar la casilla, al volver a montarse no usa la lectura vieja del layout: pide', async () => {
    const user = userEvent.setup()
    const vieja = enCurso({ compartir: false, respondio: true })
    render(con(vieja, <CompartirConElDocente materiaId={70} />))
    await user.click(await screen.findByRole('checkbox'))
    await waitFor(() => expect(pedirJson).toHaveBeenCalledWith('/api/autodidacta/70/curso', expect.objectContaining({ method: 'PUT' })))
    cleanup()
    pedirJson.mockClear()
    pedirJson.mockResolvedValue({ data: enCurso({ compartir: true, respondio: true }) })
    // El layout no se volvió a leer: la lectura del servidor sigue diciendo «no comparte».
    render(con(vieja, <CompartirConElDocente materiaId={70} />))
    await waitFor(() => expect(pedirJson).toHaveBeenCalledWith('/api/autodidacta/70/curso'))
    await waitFor(() => expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true))
  })
})

describe('CJ5 · quien ya decidió: la tarjeta nace en su lugar, sin portal', () => {
  it('con `enSuLugar` la tarjeta está en el PRIMER render (también el HTML del servidor) dentro del lugar de la página, y no pide', async () => {
    const { renderToString } = await import('react-dom/server')
    const arbol = con(
      enCurso({ compartir: true, respondio: true }),
      <div id={LUGAR_DE_LA_TARJETA_DEL_CURSO}>
        <CompartirConElDocente materiaId={70} enSuLugar />
      </div>,
    )
    // Sin portal el servidor puede dibujarla: llega con el primer HTML, antes de hidratar (con portal no se veía hasta ~5 s en celular lento).
    const html = renderToString(arbol)
    expect(html).toContain('Compartir con tu docente: Análisis I')
    expect(html.indexOf(LUGAR_DE_LA_TARJETA_DEL_CURSO)).toBeLessThan(html.indexOf('Compartir con tu docente'))
    const { container } = render(arbol)
    expect(container.querySelector(`#${LUGAR_DE_LA_TARJETA_DEL_CURSO} [data-compartir-con-el-docente] section`)).not.toBeNull()
    await new Promise((r) => setTimeout(r, 20))
    expect(pedirJson).not.toHaveBeenCalled()
  })

  it('sin `enSuLugar` (como antes) el primer render no la dibuja: espera al portal', async () => {
    const { renderToString } = await import('react-dom/server')
    const html = renderToString(
      con(enCurso({ compartir: true, respondio: true }), <div id={LUGAR_DE_LA_TARJETA_DEL_CURSO}><CompartirConElDocente materiaId={70} /></div>),
    )
    expect(html).not.toContain('Compartir con tu docente')
  })
})
