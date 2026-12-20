// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const pedirJson = vi.fn()
vi.mock('@/lib/pedir-json', () => ({ pedirJson: (...a: unknown[]) => pedirJson(...a) }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

import type { VistaDelCurso } from '@/lib/vista-del-curso'
import { SeguimientoDelCurso } from './seguimiento-del-curso'
import { SugerirAlCurso } from './sugerir-al-curso'

const alumno = (id: number, nombre: string, sobre = {}) => ({
  materiaId: id,
  nombre,
  practicas: 3,
  tramo: 'esta_semana' as const,
  bien: 1,
  regular: 0,
  flojos: 1,
  temas: [
    { tema: 'Límites', nivel: 'bien' as const, unidad: 'Unidad 1: Funciones', unidadOrden: 1 },
    { tema: 'Derivadas', nivel: 'flojo' as const, unidad: 'Unidad 2: Derivadas', unidadOrden: 2 },
  ],
  ...sobre,
})
const UNIDADES = [{ orden: 1, titulo: 'Unidad 1: Funciones' }, { orden: 2, titulo: 'Unidad 2: Derivadas' }, { orden: 3, titulo: 'Unidad 3: Integrales' }]
const vista = (sobre: Partial<VistaDelCurso> = {}): VistaDelCurso => ({ cursoId: 4, curso: 'Análisis I', programa: 'Análisis Matemático', comparten: 2, alumnos: [alumno(1, 'Ana'), alumno(2, 'Beto', { tramo: 'mas_de_2' })], unidades: UNIDADES, ...sobre })

const enTabla = (c: HTMLElement) => c.querySelector('[data-vista="tabla"]') as HTMLElement
const enTarjetas = (c: HTMLElement) => c.querySelector('[data-vista="tarjetas"]') as HTMLElement

beforeEach(() => {
  pedirJson.mockReset()
  refresh.mockReset()
})
afterEach(cleanup)

describe('SeguimientoDelCurso (BZ3)', () => {
  it('muestra «N comparten» y no habla de quienes entraron o no comparten', () => {
    const { container } = render(<SeguimientoDelCurso vista={vista()} />)
    expect(screen.getByText('2 comparten')).toBeTruthy()
    expect(container.textContent).not.toMatch(/entraron|no comparten|inscript/i)
  })

  it('una tabla accesible con el tramo de actividad (nunca una fecha) y los temas en texto', () => {
    const { container } = render(<SeguimientoDelCurso vista={vista()} />)
    const tabla = screen.getByRole('table')
    expect(within(tabla).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Alumno', 'Prácticas', 'Actividad', 'Temas', 'Acciones'])
    const fila = enTabla(container).querySelector('[data-alumno="2"]') as HTMLElement
    expect(within(fila).getByRole('rowheader').textContent).toBe('Beto')
    expect(fila.textContent).toContain('Más de 2 semanas')
    expect(fila.textContent).toContain('3 prácticas')
    expect(fila.textContent).toContain('1 bien')
    expect(fila.textContent).toContain('1 flojo')
    expect(container.textContent).not.toMatch(/\d{1,2}\/\d{1,2}\/\d{2,4}|\d{4}-\d{2}-\d{2}/)
  })

  it('«Temas para reforzar» aparece solo si la vista la trae', () => {
    const { rerender } = render(<SeguimientoDelCurso vista={vista()} />)
    expect(screen.queryByText('Temas para reforzar en el curso')).toBeNull()
    rerender(<SeguimientoDelCurso vista={vista({ temasParaReforzar: [{ tema: 'Límites', unidad: 'Unidad 1: Funciones', unidadOrden: 1 }] })} />)
    expect(screen.getByText('Temas para reforzar en el curso')).toBeTruthy()
    const seccion = screen.getByText('Temas para reforzar en el curso').closest('section') as HTMLElement
    expect(within(seccion).getByText('Límites')).toBeTruthy()
    expect(within(seccion).getByText('Unidad 1: Funciones')).toBeTruthy()
  })

  it('CG4: «Ver temas» agrupa por unidad, en orden, con su resumen, y abre solas las que tienen flojos', () => {
    const temas = [
      { tema: 'Dominio', nivel: 'bien' as const, unidad: 'Unidad 1: Funciones', unidadOrden: 1 },
      { tema: 'Lineales', nivel: 'regular' as const, unidad: 'Unidad 2: Ecuaciones', unidadOrden: 2 },
      { tema: 'Cuadráticas', nivel: 'flojo' as const, unidad: 'Unidad 2: Ecuaciones', unidadOrden: 2 },
    ]
    const { container } = render(<SeguimientoDelCurso vista={vista({ alumnos: [alumno(1, 'Ana', { temas })] })} />)
    const grupos = [...enTabla(container).querySelectorAll('[data-unidad]')] as HTMLDetailsElement[]
    expect(grupos.map((g) => g.getAttribute('data-unidad'))).toEqual(['1', '2'])
    expect(grupos[0].textContent).toContain('Unidad 1: Funciones')
    expect(grupos[0].textContent).toContain('1 bien')
    expect(grupos[1].textContent).toContain('1 flojo · 1 regular')
    expect(grupos[0].open).toBe(false)
    expect(grupos[1].open).toBe(true)
  })

  it('dice que no es anónimo', () => {
    render(<SeguimientoDelCurso vista={vista()} />)
    expect(screen.getByText(/Ves el nombre de cada persona/)).toBeTruthy()
  })

  it('cada fila trae «Quitar» y al quitar la fila sale y baja el conteo', async () => {
    pedirJson.mockResolvedValue({ data: { ok: true } })
    const { container } = render(<SeguimientoDelCurso vista={vista()} />)
    await userEvent.click(within(enTabla(container)).getByRole('button', { name: 'Quitar a Ana' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Solo quitar' }))
    expect(pedirJson).toHaveBeenCalledWith('/api/teacher/institucion/cursos/4/alumnos/1', { method: 'DELETE' })
    expect(await screen.findByText('1 comparte')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Quitar a Ana' })).toBeNull()
    expect(within(enTabla(container)).getByRole('button', { name: 'Quitar a Beto' })).toBeTruthy()
    expect(within(enTarjetas(container)).getByRole('button', { name: 'Quitar a Beto' })).toBeTruthy()
  })

  it('P2-4: con 0 prácticas, en lugar de los chips y «Ver temas» dice «Todavía no practicó»', () => {
    const { container } = render(<SeguimientoDelCurso vista={vista({ alumnos: [alumno(1, 'Ana', { practicas: 0, bien: 0, flojos: 0, temas: [] }), alumno(2, 'Beto')] })} />)
    const ana = enTabla(container).querySelector('[data-alumno="1"]') as HTMLElement
    expect(ana.textContent).toContain('Todavía no practicó')
    expect(within(ana).queryByText('Ver temas')).toBeNull()
    expect(within(ana).queryByText('0 bien')).toBeNull()
    expect(within(enTabla(container).querySelector('[data-alumno="2"]') as HTMLElement).getByText('Ver temas')).toBeTruthy()
  })

  it('P2-2: el link nuevo de «Quitar y armar un link nuevo» lleva «Copiar link» y «Quitaste a…» va con borde de acento', async () => {
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })
    pedirJson.mockResolvedValueOnce({ data: { token: 'T'.repeat(43), slug: 'demo', venceEl: '2027-01-19T12:00:00.000Z' } }).mockResolvedValueOnce({ data: { ok: true } })
    const { container } = render(<SeguimientoDelCurso vista={vista()} />)
    await userEvent.click(within(enTabla(container)).getByRole('button', { name: 'Quitar a Ana' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Quitar y armar un link nuevo' }))
    const campo = (await screen.findByLabelText('Link del curso')) as HTMLInputElement
    await userEvent.click(screen.getByRole('button', { name: 'Copiar link' }))
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(campo.value)
    expect(await screen.findByRole('button', { name: 'Link copiado' })).toBeTruthy()
    const estado = screen.getByText('Quitaste a Ana del curso.')
    expect(estado.className).toContain('border-l-2')
    expect(estado.className).toContain('border-accion')
    expect(estado.className).toContain('pl-3')
    expect(container.querySelector('[data-link-nuevo]')).toBeTruthy()
  })

  describe('CG7a: tabla y tarjetas en el DOM a la vez, alternadas con CSS (sin matchMedia)', () => {
    afterEach(() => vi.unstubAllGlobals())

    it('se dibujan las dos vistas sin mirar matchMedia: la tabla con `hidden sm:block` y las tarjetas con `sm:hidden`', () => {
      const matchMedia = vi.fn()
      vi.stubGlobal('matchMedia', matchMedia)
      const { container } = render(<SeguimientoDelCurso vista={vista()} />)
      expect(matchMedia).not.toHaveBeenCalled()
      expect(enTabla(container).className).toContain('hidden')
      expect(enTabla(container).className).toContain('sm:block')
      expect(enTarjetas(container).className).toContain('sm:hidden')
      expect(enTabla(container).querySelector('table')).toBeTruthy()
      expect(enTarjetas(container).querySelectorAll('li[data-alumno]')).toHaveLength(2)
    })

    it('la tarjeta: nombre, «N prácticas · tramo», chips, y «Ver temas» y «Quitar» en la misma línea', () => {
      const { container } = render(<SeguimientoDelCurso vista={vista()} />)
      const tarjeta = enTarjetas(container).querySelector('[data-alumno="2"]') as HTMLElement
      expect(tarjeta.textContent).toContain('Beto')
      expect(tarjeta.textContent).toContain('3 prácticas · Más de 2 semanas')
      expect(tarjeta.textContent).toContain('1 bien')
      expect(tarjeta.textContent).toContain('1 flojo')
      const ver = within(tarjeta).getByRole('button', { name: 'Ver temas' })
      const quitar = within(tarjeta).getByRole('button', { name: 'Quitar a Beto' })
      expect(ver.parentElement).toBe(quitar.parentElement)
    })

    it('lo abierto es de la pantalla: abrir en la tarjeta lo abre en la tabla, con «Ocultar temas» y aria-expanded en las dos', async () => {
      const { container } = render(<SeguimientoDelCurso vista={vista()} />)
      const tarjeta = enTarjetas(container).querySelector('[data-alumno="1"]') as HTMLElement
      const fila = enTabla(container).querySelector('[data-alumno="1"]') as HTMLElement
      const verT = within(tarjeta).getByRole('button', { name: 'Ver temas' })
      const verF = within(fila).getByRole('button', { name: 'Ver temas' })
      expect(verT.getAttribute('aria-expanded')).toBe('false')
      expect(verF.getAttribute('aria-expanded')).toBe('false')
      expect((document.getElementById(verT.getAttribute('aria-controls')!) as HTMLElement).hidden).toBe(true)
      await userEvent.click(verT)
      const ocultarT = within(tarjeta).getByRole('button', { name: 'Ocultar temas' })
      const ocultarF = within(fila).getByRole('button', { name: 'Ocultar temas' })
      expect(ocultarT.getAttribute('aria-expanded')).toBe('true')
      expect(ocultarF.getAttribute('aria-expanded')).toBe('true')
      expect((document.getElementById(ocultarF.getAttribute('aria-controls')!) as HTMLElement).hidden).toBe(false)
      // Los de otro alumno siguen cerrados.
      expect(within(enTabla(container).querySelector('[data-alumno="2"]') as HTMLElement).getByRole('button', { name: 'Ver temas' }).getAttribute('aria-expanded')).toBe('false')
      await userEvent.click(ocultarF)
      expect(within(tarjeta).getByRole('button', { name: 'Ver temas' }).getAttribute('aria-expanded')).toBe('false')
    })

    it('ningún id se repite entre las dos vistas y cada aria-controls apunta a un solo elemento', () => {
      const { container } = render(<SeguimientoDelCurso vista={vista()} />)
      const ids = [...container.querySelectorAll('[id]')].map((e) => e.id)
      expect(new Set(ids).size).toBe(ids.length)
      for (const b of container.querySelectorAll('[aria-controls]')) expect(ids.filter((i) => i === b.getAttribute('aria-controls'))).toHaveLength(1)
    })

    it('con 0 prácticas dice «Todavía no practicó» y deja «Quitar»', () => {
      const { container } = render(<SeguimientoDelCurso vista={vista({ alumnos: [alumno(1, 'Ana', { practicas: 0, tramo: 'sin_actividad' as const })] })} />)
      const tarjeta = enTarjetas(container).querySelector('[data-alumno="1"]') as HTMLElement
      expect(tarjeta.textContent).toContain('0 prácticas · Sin actividad')
      expect(tarjeta.textContent).toContain('Todavía no practicó')
      expect(within(tarjeta).queryByRole('button', { name: 'Ver temas' })).toBeNull()
      expect(within(tarjeta).getByRole('button', { name: 'Quitar a Ana' })).toBeTruthy()
    })

    it('«Quitar» pesa menos que una acción primaria (terciario con el color de «flojo»)', () => {
      const { container } = render(<SeguimientoDelCurso vista={vista()} />)
      const q = within(enTarjetas(container)).getByRole('button', { name: 'Quitar a Ana' })
      expect(q.className).toContain('text-flojo')
      expect(q.className).not.toContain('bg-accion')
    })
  })

  it('CG7a: con muchos flojos solo se abren las 2 primeras unidades con flojos', () => {
    const temas = [1, 2, 3, 4].map((n) => ({ tema: `Tema ${n}`, nivel: 'flojo' as const, unidad: `Unidad ${n}`, unidadOrden: n }))
    const { container } = render(<SeguimientoDelCurso vista={vista({ alumnos: [alumno(1, 'Ana', { temas, flojos: 4 })] })} />)
    const grupos = [...enTabla(container).querySelectorAll('[data-unidad]')] as HTMLDetailsElement[]
    expect(grupos.map((g) => g.open)).toEqual([true, true, false, false])
  })

  it('sin nadie que comparta, lo dice sin sugerir cuántos hay', () => {
    const { container } = render(<SeguimientoDelCurso vista={vista({ comparten: 0, alumnos: [] })} />)
    expect(screen.getByText('Todavía nadie comparte su avance con vos en este curso.')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
    expect(container.textContent).toContain('0 comparten')
  })
})

describe('CJ3 · El curso por unidad', () => {
  const seis = () => [1, 2, 3, 4, 5, 6].map((n) => alumno(n, `Alumna ${n}`, n === 1 ? {} : { temas: [{ tema: 'Límites', nivel: 'bien' as const, unidad: 'Unidad 1: Funciones', unidadOrden: 1 }, ...(n <= 3 ? [{ tema: 'Derivadas', nivel: 'bien' as const, unidad: 'Unidad 2: Derivadas', unidadOrden: 2 }] : [])] }))
  const conSeis = () => vista({ comparten: 6, alumnos: seis() })

  it('con 6 que comparten: una línea por unidad con 5 o más y las demás juntas, sin números', () => {
    const { container } = render(<SeguimientoDelCurso vista={conSeis()} />)
    const s = container.querySelector('[data-curso-por-unidad]') as HTMLElement
    expect(within(s).getByRole('heading', { name: 'El curso por unidad' })).toBeTruthy()
    expect(within(s).getByText('Unidad 1 · Funciones: la practicaron 6; ninguno con tema flojo')).toBeTruthy()
    expect(s.textContent).toContain('Con menos de 5 que la practicaron: Unidad 2 · Derivadas; Unidad 3 · Integrales')
    expect(s.textContent).not.toMatch(/%|\bde 6\b|no comparten|entraron/)
  })

  it('con 4 que comparten no hay sección', () => {
    const { container } = render(<SeguimientoDelCurso vista={vista({ comparten: 4, alumnos: seis().slice(0, 4) })} />)
    expect(container.querySelector('[data-curso-por-unidad]')).toBeNull()
  })

  it('al «Quitar» a una (de 5 a 4) la sección desaparece sin recargar, y de 6 a 5 el número baja', async () => {
    pedirJson.mockResolvedValue({ data: { ok: true } })
    const { container } = render(<SeguimientoDelCurso vista={conSeis()} />)
    expect((container.querySelector('[data-unidad-del-curso="1"]') as HTMLElement).textContent).toContain('la practicaron 6')
    const quitar = async (nombre: string) => {
      await userEvent.click(within(enTarjetas(container)).getByRole('button', { name: `Quitar a ${nombre}` }))
      await userEvent.click(await screen.findByRole('button', { name: 'Solo quitar' }))
    }
    await quitar('Alumna 6')
    expect((await screen.findByText(/Quitaste a Alumna 6/))).toBeTruthy()
    expect((container.querySelector('[data-unidad-del-curso="1"]') as HTMLElement).textContent).toContain('la practicaron 5')
    await quitar('Alumna 5')
    expect(await screen.findByText(/Quitaste a Alumna 5/)).toBeTruthy()
    expect(container.querySelector('[data-curso-por-unidad]')).toBeNull()
  })
})

describe('CK3 · «Temas para reforzar» al quitar', () => {
  const REFORZAR = [{ tema: 'Límites', unidad: 'Unidad 1: Funciones', unidadOrden: 1 }]
  const conReforzar = (sobre: Partial<VistaDelCurso> = {}) => vista({ temasParaReforzar: REFORZAR, ...sobre })
  const quitar = async (container: HTMLElement, nombre: string) => {
    await userEvent.click(within(enTabla(container)).getByRole('button', { name: `Quitar a ${nombre}` }))
    await userEvent.click(await screen.findByRole('button', { name: 'Solo quitar' }))
  }

  it('al quitar, la sección se esconde en el momento y se pide una lectura nueva al servidor, una vez', async () => {
    pedirJson.mockResolvedValue({ data: { ok: true } })
    const { container } = render(<SeguimientoDelCurso vista={conReforzar()} />)
    expect(container.querySelector('[data-temas-para-reforzar]')).toBeTruthy()
    await quitar(container, 'Ana')
    expect(await screen.findByText(/Quitaste a Ana/)).toBeTruthy()
    expect(container.querySelector('[data-temas-para-reforzar]')).toBeNull()
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('con props nuevas que la traen, la sección vuelve; con props sin ella, no', async () => {
    pedirJson.mockResolvedValue({ data: { ok: true } })
    const { container, rerender } = render(<SeguimientoDelCurso vista={conReforzar()} />)
    await quitar(container, 'Ana')
    expect(await screen.findByText(/Quitaste a Ana/)).toBeTruthy()
    expect(container.querySelector('[data-temas-para-reforzar]')).toBeNull()
    rerender(<SeguimientoDelCurso vista={conReforzar()} />)
    expect(container.querySelector('[data-temas-para-reforzar]')).toBeTruthy()

    await quitar(container, 'Beto')
    expect(await screen.findByText(/Quitaste a Beto/)).toBeTruthy()
    expect(container.querySelector('[data-temas-para-reforzar]')).toBeNull()
    rerender(<SeguimientoDelCurso vista={vista({ comparten: 0, alumnos: [] })} />)
    expect(container.querySelector('[data-temas-para-reforzar]')).toBeNull()
  })

  it('el aviso y el link nuevo sobreviven al refresh: el componente no se vuelve a montar', async () => {
    pedirJson.mockResolvedValueOnce({ data: { token: 'T'.repeat(43), slug: 'demo', venceEl: '2027-01-19T12:00:00.000Z' } }).mockResolvedValueOnce({ data: { ok: true } })
    const { container, rerender } = render(<SeguimientoDelCurso vista={conReforzar()} />)
    const raiz = container.querySelector('[data-seguimiento-del-curso]')
    await userEvent.click(within(enTabla(container)).getByRole('button', { name: 'Quitar a Ana' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Quitar y armar un link nuevo' }))
    expect(await screen.findByLabelText('Link del curso')).toBeTruthy()
    rerender(<SeguimientoDelCurso vista={conReforzar({ comparten: 1, alumnos: [alumno(2, 'Beto')] })} />)
    expect(container.querySelector('[data-seguimiento-del-curso]')).toBe(raiz)
    expect(screen.getByText('Quitaste a Ana del curso.')).toBeTruthy()
    expect(container.querySelector('[data-link-nuevo]')).toBeTruthy()
    expect(container.querySelector('[data-temas-para-reforzar]')).toBeTruthy()
  })

  describe('CK7b · «Sugerir» y la sección quitada', () => {
    const UNIDADES_S = [{ nombre: 'Unidad 1', temas: [{ id: 't1', nombre: 'Límites' }, { id: 't2', nombre: 'Derivadas' }] }]
    const conSugerir = () => <SugerirAlCurso cursoId={4} unidades={UNIDADES_S} sugerencia={null} idsActuales={[]} precargados={['t1']} />

    it('al quitar a una alumna, «Sugerir» ya no dice que marcó los temas y desmarca la preselección', async () => {
      pedirJson.mockResolvedValue({ data: { ok: true } })
      const { container } = render(<SeguimientoDelCurso vista={conReforzar()} sugerir={conSugerir()} />)
      expect(screen.getByText(/Marcamos los temas para reforzar del curso/)).toBeTruthy()
      expect((screen.getByRole('checkbox', { name: 'Límites' }) as HTMLInputElement).checked).toBe(true)
      await quitar(container, 'Ana')
      expect(await screen.findByText(/Quitaste a Ana/)).toBeTruthy()
      expect(screen.queryByText(/Marcamos los temas para reforzar del curso/)).toBeNull()
      expect((screen.getByRole('checkbox', { name: 'Límites' }) as HTMLInputElement).checked).toBe(false)
    })

    it('lo que la docente marcó a mano se respeta', async () => {
      pedirJson.mockResolvedValue({ data: { ok: true } })
      const { container } = render(<SeguimientoDelCurso vista={conReforzar()} sugerir={conSugerir()} />)
      await userEvent.click(screen.getByRole('checkbox', { name: 'Derivadas' }))
      await quitar(container, 'Ana')
      expect(await screen.findByText(/Quitaste a Ana/)).toBeTruthy()
      expect((screen.getByRole('checkbox', { name: 'Límites' }) as HTMLInputElement).checked).toBe(true)
      expect((screen.getByRole('checkbox', { name: 'Derivadas' }) as HTMLInputElement).checked).toBe(true)
    })

    it('si el refresh no trae nada nuevo (falla), la sección queda escondida y sin marcador de espera', async () => {
      pedirJson.mockResolvedValue({ data: { ok: true } })
      const { container } = render(<SeguimientoDelCurso vista={conReforzar()} />)
      await quitar(container, 'Ana')
      expect(await screen.findByText(/Quitaste a Ana/)).toBeTruthy()
      expect(container.querySelector('[data-temas-para-reforzar]')).toBeNull()
      expect(container.querySelector('[aria-busy="true"]')).toBeNull()
    })
  })
})

describe('CM2 · «Ordenar por»', () => {
  const cuatro = () => [
    alumno(1, 'Ana', { flojos: 0, tramo: 'sin_actividad' as const }),
    alumno(2, 'Beto', { flojos: 2, tramo: 'esta_semana' as const }),
    alumno(3, 'Carla', { flojos: 3, tramo: 'mas_de_2' as const }),
    alumno(4, 'Dora', { flojos: 1, tramo: '1_2_semanas' as const }),
  ]
  const ids = (el: HTMLElement) => [...el.querySelectorAll('[data-alumno]')].map((f) => f.getAttribute('data-alumno'))

  it('tiene etiqueta visible, 44 px y arranca por nombre con aria-sort en «Alumno»', () => {
    const { container } = render(<SeguimientoDelCurso vista={vista({ alumnos: cuatro() })} />)
    const sel = screen.getByLabelText('Ordenar por') as HTMLSelectElement
    expect(sel.value).toBe('nombre')
    expect(sel.className).toContain('min-h-11')
    expect(ids(enTabla(container))).toEqual(['1', '2', '3', '4'])
    const cab = within(enTabla(container)).getAllByRole('columnheader')
    expect(cab.map((c) => c.getAttribute('aria-sort'))).toEqual(['ascending', null, null, null, null])
  })

  it('al cambiar, la tabla y las tarjetas cambian juntas y aria-sort pasa a la columna del criterio', async () => {
    const { container } = render(<SeguimientoDelCurso vista={vista({ alumnos: cuatro() })} />)
    await userEvent.selectOptions(screen.getByLabelText('Ordenar por'), 'flojos')
    expect(ids(enTabla(container))).toEqual(['3', '2', '4', '1'])
    expect(ids(enTarjetas(container))).toEqual(['3', '2', '4', '1'])
    expect(within(enTabla(container)).getAllByRole('columnheader').map((c) => c.getAttribute('aria-sort'))).toEqual([null, null, null, 'descending', null])
    await userEvent.selectOptions(screen.getByLabelText('Ordenar por'), 'actividad')
    expect(ids(enTabla(container))).toEqual(['1', '3', '4', '2'])
    expect(ids(enTarjetas(container))).toEqual(['1', '3', '4', '2'])
    expect(within(enTabla(container)).getAllByRole('columnheader').map((c) => c.getAttribute('aria-sort'))).toEqual([null, null, 'ascending', null, null])
  })

  it('al «Quitar» a una el orden sigue y lo abierto con «Ver temas» sigue abierto', async () => {
    pedirJson.mockResolvedValue({ ok: true, data: {} })
    const { container } = render(<SeguimientoDelCurso vista={vista({ alumnos: cuatro() })} />)
    await userEvent.selectOptions(screen.getByLabelText('Ordenar por'), 'flojos')
    const fila = enTabla(container).querySelector('[data-alumno="2"]') as HTMLElement
    await userEvent.click(within(fila).getByRole('button', { name: 'Ver temas' }))
    expect(within(fila).getByRole('button', { name: 'Ocultar temas' })).toBeTruthy()
    await userEvent.click(within(enTabla(container).querySelector('[data-alumno="4"]') as HTMLElement).getByRole('button', { name: /Quitar a Dora/ }))
    const confirmar = await screen.findByRole('button', { name: 'Solo quitar' })
    await userEvent.click(confirmar)
    await screen.findByText('Quitaste a Dora del curso.')
    expect(ids(enTabla(container))).toEqual(['3', '2', '1'])
    expect(within(enTabla(container).querySelector('[data-alumno="2"]') as HTMLElement).getByRole('button', { name: 'Ocultar temas' })).toBeTruthy()
    expect((screen.getByLabelText('Ordenar por') as HTMLSelectElement).value).toBe('flojos')
  })

  it('CM6c · reordenar con una fila abierta no falla sin `scrollIntoView` (jsdom) y la acerca a la vista cuando existe', async () => {
    const rects = vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
    try {
      const { container } = render(<SeguimientoDelCurso vista={vista({ alumnos: cuatro() })} />)
      const fila = enTabla(container).querySelector('[data-alumno="2"]') as HTMLElement
      await userEvent.click(within(fila).getByRole('button', { name: 'Ver temas' }))
      expect((HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView).toBeUndefined()
      await userEvent.selectOptions(screen.getByLabelText('Ordenar por'), 'flojos')
      expect(within(fila).getByRole('button', { name: 'Ocultar temas' })).toBeTruthy()
      const scroll = vi.fn()
      ;(HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView = scroll
      await userEvent.selectOptions(screen.getByLabelText('Ordenar por'), 'actividad')
      expect(scroll).toHaveBeenCalled()
    } finally {
      delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView
      rects.mockRestore()
    }
  })
})
