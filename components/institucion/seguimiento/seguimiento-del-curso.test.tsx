// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const pedirJson = vi.fn()
vi.mock('@/lib/pedir-json', () => ({ pedirJson: (...a: unknown[]) => pedirJson(...a) }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

import { fechaLargaAR } from '@/lib/fecha-ar'
import { CURSOS_INSTITUTO, SEGUIMIENTO_CURSO } from '@/lib/textos'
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
  it('L40-d: la nota de privacidad es la de hoy, y con `coordinacionVeTotales` la nueva', () => {
    const { container, rerender } = render(<SeguimientoDelCurso vista={vista()} />)
    expect(container.textContent).toContain(SEGUIMIENTO_CURSO.noEsAnonimo)
    rerender(<SeguimientoDelCurso vista={vista({ coordinacionVeTotales: true })} />)
    expect(container.textContent).toContain(SEGUIMIENTO_CURSO.noEsAnonimoConTotales)
    expect(container.textContent).not.toContain(SEGUIMIENTO_CURSO.noEsAnonimo)
  })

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

  it('DE1: si el portapapeles falla, el foco va al campo del link y su texto queda seleccionado', async () => {
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('no')) } })
    pedirJson.mockResolvedValueOnce({ data: { token: 'T'.repeat(43), slug: 'demo', venceEl: '2027-01-19T12:00:00.000Z' } }).mockResolvedValueOnce({ data: { ok: true } })
    const { container } = render(<SeguimientoDelCurso vista={vista()} />)
    await userEvent.click(within(enTabla(container)).getByRole('button', { name: 'Quitar a Ana' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Quitar y armar un link nuevo' }))
    const campo = (await screen.findByLabelText('Link del curso')) as HTMLInputElement
    await userEvent.click(screen.getByRole('button', { name: 'Copiar link' }))
    await waitFor(() => expect(document.activeElement).toBe(campo))
    expect(campo.selectionStart).toBe(0)
    expect(campo.selectionEnd).toBe(campo.value.length)
    // L37 (C514): además se dice cómo copiarlo a mano.
    expect(await screen.findByText('No pudimos copiarlo. Mantené apretado el link para copiarlo a mano.')).toBeTruthy()
  })

  it('C342: con 0 prácticas y temas con nivel muestra los chips y «Ver temas» (en la tabla y en la tarjeta), no «Todavía no practicó»', () => {
    const { container } = render(<SeguimientoDelCurso vista={vista({ alumnos: [alumno(1, 'Ana', { practicas: 0, tramo: 'sin_actividad' as const })] })} />)
    for (const donde of [enTabla(container), enTarjetas(container)]) {
      const ana = donde.querySelector('[data-alumno="1"]') as HTMLElement
      expect(ana.textContent).not.toContain('Todavía no practicó')
      expect(within(ana).getByRole('button', { name: 'Ver temas' })).toBeTruthy()
      expect(within(ana).getByText('1 flojo', { selector: '[data-chips] span' })).toBeTruthy()
    }
  })

  it('P2-4: con 0 prácticas y sin temas, en lugar de los chips y «Ver temas» dice «Todavía no practicó»', () => {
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

    it('con 0 prácticas y sin temas dice «Todavía no practicó» y deja «Quitar»', () => {
      const { container } = render(<SeguimientoDelCurso vista={vista({ alumnos: [alumno(1, 'Ana', { practicas: 0, tramo: 'sin_actividad' as const, bien: 0, flojos: 0, temas: [] })] })} />)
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
      // Con la suite completa en paralelo, el refresh fallido puede terminar después del aviso: esperar el estado final.
      await waitFor(() => {
        expect(container.querySelector('[data-temas-para-reforzar]')).toBeNull()
        expect(container.querySelector('[aria-busy="true"]')).toBeNull()
      })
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

describe('CN2 · «Buscar por nombre»', () => {
  const NOMBRES = ['Ana', 'María José', 'Beto', 'Carla', 'Dora', 'Eva', 'Flor', 'Gema', 'Hilda', 'Inés', 'Jazmín', 'Lola']
  const muchas = (n: number) => NOMBRES.slice(0, n).map((nombre, i) => alumno(i + 1, nombre, { flojos: i === 1 ? 5 : 0 }))
  const ids = (el: HTMLElement) => [...el.querySelectorAll('[data-alumno]')].map((f) => f.getAttribute('data-alumno'))
  const campo = () => screen.getByLabelText('Buscar por nombre') as HTMLInputElement

  it('con 8 alumnas no hay campo y con 9 sí; etiqueta visible, ayuda, type=search y 44 px', () => {
    const { unmount } = render(<SeguimientoDelCurso vista={vista({ alumnos: muchas(8) })} />)
    expect(screen.queryByLabelText('Buscar por nombre')).toBeNull()
    unmount()
    render(<SeguimientoDelCurso vista={vista({ alumnos: muchas(9) })} />)
    const c = campo()
    expect(c.type).toBe('search')
    expect(c.getAttribute('autocomplete')).toBe('off')
    expect(c.maxLength).toBeGreaterThan(0)
    expect(c.className).toContain('min-h-11')
    expect(screen.getByText('Buscar por nombre').tagName).toBe('LABEL')
    expect(c.getAttribute('aria-describedby')).toBeTruthy()
    expect(screen.getByText(/sin importar mayúsculas ni tildes/)).toBeTruthy()
    expect(c.getAttribute('aria-invalid')).toBeNull()
  })

  it('la tabla y las tarjetas filtran juntas, sin tildes ni mayúsculas, y la región dice «Mostrando N de M»', async () => {
    const { container } = render(<SeguimientoDelCurso vista={vista({ alumnos: muchas(12) })} />)
    const estado = container.querySelector('[data-buscar-mostrando]') as HTMLElement
    expect(estado.getAttribute('role')).toBe('status')
    expect(estado.textContent).toBe('')
    await userEvent.type(campo(), 'MARIA')
    expect(ids(enTabla(container))).toEqual(['2'])
    expect(ids(enTarjetas(container))).toEqual(['2'])
    expect(estado.textContent).toBe('Mostrando 1 de 12')
    await userEvent.clear(campo())
    expect(ids(enTabla(container))).toHaveLength(12)
    expect(estado.textContent).toBe('')
  })

  it('«Más temas flojos primero» con un filtro deja el orden dentro de lo filtrado', async () => {
    const lista = [alumno(1, 'Ana Uno', { flojos: 0 }), alumno(2, 'Ana Dos', { flojos: 3 }), alumno(3, 'Ana Tres', { flojos: 1 }), ...muchas(12).slice(2).map((a) => ({ ...a, materiaId: a.materiaId + 10 }))]
    const { container } = render(<SeguimientoDelCurso vista={vista({ alumnos: lista })} />)
    await userEvent.type(campo(), 'ana')
    await userEvent.selectOptions(screen.getByLabelText('Ordenar por'), 'flojos')
    expect(ids(enTabla(container))).toEqual(['2', '3', '1'])
    expect(ids(enTarjetas(container))).toEqual(['2', '3', '1'])
  })

  it('sin resultados: el texto y «Borrar la búsqueda» devuelven el foco al campo; los conteos del curso no cambian', async () => {
    const { container } = render(<SeguimientoDelCurso vista={vista({ alumnos: muchas(12) })} />)
    await userEvent.type(campo(), 'zzz')
    expect(screen.getByText('Nadie del curso coincide con «zzz».')).toBeTruthy()
    expect(container.querySelector('[data-comparten]')?.textContent).toBe('12 comparten')
    expect(ids(enTabla(container) ?? container)).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Borrar la búsqueda' }))
    expect(campo().value).toBe('')
    expect(document.activeElement).toBe(campo())
    expect(ids(enTabla(container))).toHaveLength(12)
  })

  it('«N comparten» y «Temas para reforzar» no cambian con el filtro', async () => {
    const reforzar = [{ tema: 'Derivadas', unidad: 'Unidad 2: Derivadas', unidadOrden: 2 }]
    const { container } = render(<SeguimientoDelCurso vista={vista({ alumnos: muchas(12), temasParaReforzar: reforzar } as Partial<VistaDelCurso>)} />)
    await userEvent.type(campo(), 'ana')
    expect(container.querySelector('[data-comparten]')?.textContent).toBe('12 comparten')
    expect(container.querySelector('[data-temas-para-reforzar]')).not.toBeNull()
  })

  it('quitar a una con el filtro puesto deja el filtro, y lo abierto con «Ver temas» sigue abierto', async () => {
    pedirJson.mockResolvedValue({ ok: true, data: {} })
    const { container } = render(<SeguimientoDelCurso vista={vista({ alumnos: muchas(12) })} />)
    await userEvent.type(campo(), 'a')
    const abrir = within(enTabla(container).querySelector('[data-alumno="1"]') as HTMLElement).getByRole('button', { name: 'Ver temas' })
    await userEvent.click(abrir)
    await userEvent.click(within(enTabla(container).querySelector('[data-alumno="4"]') as HTMLElement).getByRole('button', { name: /Quitar a Carla/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Solo quitar' }))
    await screen.findByText('Quitaste a Carla del curso.')
    expect(campo().value).toBe('a')
    expect(ids(enTabla(container))).not.toContain('4')
    expect(within(enTabla(container).querySelector('[data-alumno="1"]') as HTMLElement).getByRole('button', { name: 'Ocultar temas' })).toBeTruthy()
    expect(container.querySelector('[data-comparten]')?.textContent).toBe('11 comparten')
  })

  it('el primer dibujo no tiene filtro (sin texto, todas las filas)', () => {
    const { container } = render(<SeguimientoDelCurso vista={vista({ alumnos: muchas(12) })} />)
    expect(campo().value).toBe('')
    expect(ids(enTabla(container))).toHaveLength(12)
  })
})

describe('CQ4 · D6: el seguimiento real abre por nombre', () => {
  const fueraDeOrden = () => [
    alumno(1, 'Zoe', { flojos: 3 }),
    alumno(2, 'Ana', { flojos: 0 }),
  ]
  const nombres = (el: HTMLElement) => [...el.querySelectorAll('[data-alumno]')].map((f) => f.getAttribute('data-alumno'))

  it('con Zoe (3 flojos) y Ana (0), la primera fila de la tabla y la primera tarjeta son Ana, y «Alumno» está ascendente', () => {
    const { container } = render(<SeguimientoDelCurso vista={vista({ alumnos: fueraDeOrden() })} />)
    expect(nombres(enTabla(container))).toEqual(['2', '1'])
    expect(nombres(enTarjetas(container))).toEqual(['2', '1'])
    const primera = enTabla(container).querySelector('tbody tr') as HTMLElement
    expect(within(primera).getByRole('rowheader').textContent).toBe('Ana')
    expect(enTarjetas(container).querySelector('[data-alumno]')?.textContent).toContain('Ana')
    const cab = within(enTabla(container)).getAllByRole('columnheader')
    expect(cab[0].getAttribute('aria-sort')).toBe('ascending')
  })

  it('al elegir «Más temas flojos primero», la primera es Zoe', async () => {
    const { container } = render(<SeguimientoDelCurso vista={vista({ alumnos: fueraDeOrden() })} />)
    await userEvent.selectOptions(screen.getByLabelText('Ordenar por'), 'flojos')
    await waitFor(() => expect(nombres(enTabla(container))).toEqual(['1', '2']))
    expect(nombres(enTarjetas(container))).toEqual(['1', '2'])
    expect(within(enTabla(container).querySelector('tbody tr') as HTMLElement).getByRole('rowheader').textContent).toBe('Zoe')
  })
})

describe('L13.2 · «Armar una tarea con estos temas» en «Temas para reforzar»', () => {
  const conReforzar = () => vista({ temasParaReforzar: [{ tema: 'Límites', unidad: 'Unidad 1: Funciones', unidadOrden: 1 }] })
  const nombre = 'Armar una tarea con estos temas: Análisis I'

  it('sin permiso no dibuja nada nuevo', () => {
    render(<SeguimientoDelCurso vista={conReforzar()} />)
    expect(screen.queryByText('Armar una tarea con estos temas')).toBeNull()
  })

  it('con permiso va dentro de la sección, y se va con ella al «Quitar»', async () => {
    pedirJson.mockResolvedValue({ data: { ok: true } })
    const { container } = render(<SeguimientoDelCurso vista={conReforzar()} puedeArmar />)
    const boton = screen.getByRole('button', { name: nombre })
    expect(boton.closest('[data-temas-para-reforzar]')).toBeTruthy()
    await userEvent.click(within(enTabla(container)).getByRole('button', { name: 'Quitar a Ana' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Solo quitar' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: nombre })).toBeNull())
  })

  it('junto con la sugerencia vigente, los dos botones tienen nombres distintos', () => {
    const sugerir = <SugerirAlCurso cursoId={4} unidades={[]} sugerencia={{ temas: ['Derivadas'], hasta: '2026-12-27T15:00:00.000Z' }} idsActuales={[]} precargados={[]} armar={{ curso: 'Análisis I' }} />
    render(<SeguimientoDelCurso vista={conReforzar()} puedeArmar sugerir={sugerir} />)
    expect(screen.getAllByRole('button', { name: /^Armar una tarea/ }).map((b) => b.getAttribute('aria-label'))).toEqual([nombre, 'Armar una tarea con los temas sugeridos: Análisis I'])
  })

  it('con permiso y sin temas para reforzar, no hay botón', () => {
    render(<SeguimientoDelCurso vista={vista()} puedeArmar />)
    expect(screen.queryByText('Armar una tarea con estos temas')).toBeNull()
  })
})

describe('L13.4-b · solo diagnóstico y pocas que comparten', () => {
  const NOTA = 'Estos temas salen de su diagnóstico o de un simulacro.'
  const POCOS = 'Cuando compartan 5 o más, acá aparecen los temas para reforzar y podés armar una tarea con ellos.'
  const POCOS_SIN_ARMAR = 'Cuando compartan 5 o más, acá aparecen los temas para reforzar.'
  const varias = (n: number) => Array.from({ length: n }, (_, i) => alumno(i + 1, `Alumna ${i + 1}`))

  it('con 0 prácticas y temas, la tabla y la tarjeta explican de dónde salen, sobre los chips; el tramo no cambia', () => {
    const { container } = render(<SeguimientoDelCurso vista={vista({ alumnos: [alumno(1, 'Ana', { practicas: 0, tramo: 'sin_actividad' as const }), alumno(2, 'Beto')] })} />)
    for (const donde of [enTabla(container), enTarjetas(container)]) {
      const ana = donde.querySelector('[data-alumno="1"]') as HTMLElement
      const nota = within(ana).getByText(NOTA)
      expect(nota.compareDocumentPosition(ana.querySelector('[data-chips]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(ana.textContent).toContain('Sin actividad')
      expect(within(donde.querySelector('[data-alumno="2"]') as HTMLElement).queryByText(NOTA)).toBeNull()
    }
  })

  it('con 0 prácticas y sin temas no hay nota', () => {
    render(<SeguimientoDelCurso vista={vista({ alumnos: [alumno(1, 'Ana', { practicas: 0, bien: 0, flojos: 0, temas: [] })] })} />)
    expect(screen.queryByText(NOTA)).toBeNull()
  })

  it.each([1, 4])('con %i que comparten dice cuándo aparecen los temas para reforzar, sin botón de Armar', (n) => {
    render(<SeguimientoDelCurso vista={vista({ comparten: n, alumnos: varias(n) })} puedeArmar />)
    expect(screen.getByText(POCOS)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Armar una tarea/ })).toBeNull()
  })

  it('sin el puente a Armar, no promete armar una tarea', () => {
    const { container } = render(<SeguimientoDelCurso vista={vista({ comparten: 4, alumnos: varias(4) })} />)
    expect(screen.getByText(POCOS_SIN_ARMAR)).toBeTruthy()
    expect(container.textContent).not.toContain('armar una tarea')
  })

  it.each([0, 5])('con %i que comparten no lo dice', (n) => {
    const { container } = render(<SeguimientoDelCurso vista={vista({ comparten: n, alumnos: varias(n) })} puedeArmar />)
    expect(container.textContent).not.toContain('Cuando compartan')
  })

  it('al «Quitar» y pasar de 5 a 4, aparece', async () => {
    pedirJson.mockResolvedValue({ data: { ok: true } })
    const { container } = render(<SeguimientoDelCurso vista={vista({ comparten: 5, alumnos: varias(5), temasParaReforzar: [{ tema: 'Límites', unidad: 'Unidad 1: Funciones', unidadOrden: 1 }] })} puedeArmar />)
    expect(screen.queryByText(POCOS)).toBeNull()
    await userEvent.click(within(enTabla(container)).getByRole('button', { name: 'Quitar a Alumna 5' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Solo quitar' }))
    expect(await screen.findByText(POCOS)).toBeTruthy()
    expect(container.querySelector('[data-temas-para-reforzar]')).toBeNull()
  })
})

describe('L22-d (C424) · el seguimiento dice si el link del curso no sirve', () => {
  const venceEl = '2027-01-10T15:00:00.000Z'
  const LINK = CURSOS_INSTITUTO.docente.link
  const linea = (c: HTMLElement) => c.querySelector('[data-link-del-curso]') as HTMLElement | null
  const botonNuevo = () => screen.getByRole('button', { name: LINK.nuevo })
  const renovado = { data: { token: 'tok', slug: 'isfd', venceEl: '2027-02-10T15:00:00.000Z' } }

  it('por vencer: la línea con la fecha e ícono, y «Nuevo link» secundario', () => {
    const { container } = render(<SeguimientoDelCurso vista={vista()} linkDelCurso={{ estado: 'vencePronto', venceEl }} />)
    expect(linea(container)?.textContent).toBe(LINK.porVencer(fechaLargaAR(venceEl)))
    expect(linea(container)?.classList.contains('text-texto')).toBe(true)
    expect(linea(container)?.querySelector('[data-icono-link]')).toBeTruthy()
    // L23-a: el botón se describe con el curso y con el aviso de que el link anterior deja de servir.
    expect(botonNuevo().getAttribute('aria-describedby')).toBe(`${screen.getByRole('heading', { level: 2 }).id} ${screen.getByText(LINK.aviso).id}`)
  })

  it('vencido hace poco: «El link ya no sirve» con ícono; vencido hace mucho: en suave y sin ícono', () => {
    const { container, unmount } = render(<SeguimientoDelCurso vista={vista({ alumnos: [], comparten: 0 })} linkDelCurso={{ estado: 'vencido', venceEl }} />)
    expect(linea(container)?.textContent).toBe(LINK.vencido)
    expect(linea(container)?.querySelector('[data-icono-link]')).toBeTruthy()
    expect(botonNuevo()).toBeTruthy()
    unmount()
    const otra = render(<SeguimientoDelCurso vista={vista()} linkDelCurso={{ estado: 'vencidoViejo', venceEl }} />)
    expect(linea(otra.container)?.textContent).toBe(LINK.vencido)
    expect(linea(otra.container)?.classList.contains('text-texto-suave')).toBe(true)
    expect(linea(otra.container)?.querySelector('[data-icono-link]')).toBeNull()
    expect(botonNuevo()).toBeTruthy()
  })

  it('L23-a (C427) · por vencer: avisa que el link nuevo deja de servir al anterior, antes del botón', () => {
    render(<SeguimientoDelCurso vista={vista()} linkDelCurso={{ estado: 'vencePronto', venceEl }} />)
    expect(screen.getByText(LINK.aviso).compareDocumentPosition(botonNuevo()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it.each(['vencido', 'vencidoViejo'] as const)('L23-a (C427) · %s: sin el aviso, el anterior ya no sirve', (estado) => {
    render(<SeguimientoDelCurso vista={vista()} linkDelCurso={{ estado, venceEl }} />)
    expect(botonNuevo().getAttribute('aria-describedby')).toBe(screen.getByRole('heading', { level: 2 }).id)
    expect(screen.queryByText(LINK.aviso)).toBeNull()
  })

  it('vigente o sin el dato: nada', () => {
    const { container, rerender } = render(<SeguimientoDelCurso vista={vista()} linkDelCurso={{ estado: 'vigente', venceEl }} />)
    expect(linea(container)).toBeNull()
    expect(screen.queryByRole('button', { name: LINK.nuevo })).toBeNull()
    rerender(<SeguimientoDelCurso vista={vista()} />)
    expect(linea(container)).toBeNull()
  })

  it('L28-c (C453) · por vencer: pregunta antes, y recién al confirmar pide el link; el foco va al campo', async () => {
    pedirJson.mockResolvedValue(renovado)
    const { container } = render(<SeguimientoDelCurso vista={vista()} linkDelCurso={{ estado: 'vencePronto', venceEl }} />)
    await userEvent.click(botonNuevo())
    const dialogo = await screen.findByRole('alertdialog')
    expect(within(dialogo).getByText(/^¿Armar un link nuevo/)).toBeTruthy()
    expect(within(dialogo).getByText(LINK.confirmar.detalle)).toBeTruthy()
    expect(pedirJson).not.toHaveBeenCalled()
    await userEvent.click(within(dialogo).getByRole('button', { name: LINK.confirmar.si }))
    await waitFor(() => expect(container.querySelector('[data-link-nuevo]')).toBeTruthy())
    expect(pedirJson).toHaveBeenCalledTimes(1)
    const campo = container.querySelector('[data-link-nuevo] input') as HTMLInputElement
    await waitFor(() => expect(document.activeElement).toBe(campo))
  })

  it.each(['Cancelar', 'Escape'])('L28-c (C453) · al salir con %s no pide nada y el foco vuelve a «Nuevo link»', async (como) => {
    render(<SeguimientoDelCurso vista={vista()} linkDelCurso={{ estado: 'vencePronto', venceEl }} />)
    const boton = botonNuevo()
    await userEvent.click(boton)
    await screen.findByRole('alertdialog')
    if (como === 'Escape') await userEvent.keyboard('{Escape}')
    else await userEvent.click(screen.getByRole('button', { name: LINK.confirmar.no }))
    await waitFor(() => expect(document.activeElement).toBe(boton))
    expect(pedirJson).not.toHaveBeenCalled()
  })

  it.each(['vencido', 'vencidoViejo'] as const)('L28-c (C453) · %s: no pregunta', async (estado) => {
    pedirJson.mockResolvedValue(renovado)
    render(<SeguimientoDelCurso vista={vista()} linkDelCurso={{ estado, venceEl }} />)
    await userEvent.click(botonNuevo())
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(pedirJson).toHaveBeenCalledTimes(1)
  })

  it('con 200: pide renovar, muestra el link nuevo con el foco en él y la línea se va', async () => {
    pedirJson.mockResolvedValue(renovado)
    const { container } = render(<SeguimientoDelCurso vista={vista()} linkDelCurso={{ estado: 'vencido', venceEl }} />)
    await userEvent.click(botonNuevo())
    await waitFor(() => expect(container.querySelector('[data-link-nuevo]')).toBeTruthy())
    expect(pedirJson).toHaveBeenCalledTimes(1)
    expect(pedirJson.mock.calls[0][0]).toBe('/api/teacher/institucion/cursos/4')
    expect(pedirJson.mock.calls[0][1]).toMatchObject({ method: 'PATCH', body: JSON.stringify({ accion: 'renovar_link' }) })
    const campo = container.querySelector('[data-link-nuevo] input') as HTMLInputElement
    expect(campo.value).toBe(`${window.location.origin}/i/isfd/c/tok`)
    await waitFor(() => expect(document.activeElement).toBe(campo))
    expect(linea(container)).toBeNull()
    expect(screen.queryByRole('button', { name: LINK.nuevo })).toBeNull()
  })

  it('mientras genera: el botón deshabilitado dice que está armando el link', async () => {
    pedirJson.mockReturnValue(new Promise(() => {}))
    render(<SeguimientoDelCurso vista={vista()} linkDelCurso={{ estado: 'vencido', venceEl }} />)
    await userEvent.click(botonNuevo())
    expect((screen.getByRole('button', { name: LINK.generando }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('con error: alerta, sin link nuevo, la línea queda y se puede reintentar', async () => {
    pedirJson.mockResolvedValueOnce({ error: 'x' }).mockResolvedValueOnce(renovado)
    const { container } = render(<SeguimientoDelCurso vista={vista()} linkDelCurso={{ estado: 'vencido', venceEl }} />)
    await userEvent.click(botonNuevo())
    expect((await screen.findByRole('alert')).textContent).toBe(LINK.error)
    expect(container.querySelector('[data-link-nuevo]')).toBeNull()
    expect(linea(container)).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(botonNuevo()))
    await userEvent.click(botonNuevo())
    await waitFor(() => expect(container.querySelector('[data-link-nuevo]')).toBeTruthy())
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('con 200 refresca una vez y el link sigue en pantalla con la vista nueva; con error no refresca', async () => {
    pedirJson.mockResolvedValueOnce({ error: 'x' }).mockResolvedValueOnce(renovado)
    const { container, rerender } = render(<SeguimientoDelCurso vista={vista()} linkDelCurso={{ estado: 'vencido', venceEl }} />)
    await userEvent.click(botonNuevo())
    await screen.findByRole('alert')
    expect(refresh).not.toHaveBeenCalled()
    await userEvent.click(botonNuevo())
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1))
    rerender(<SeguimientoDelCurso vista={vista()} linkDelCurso={{ estado: 'vigente', venceEl: renovado.data.venceEl }} />)
    expect(container.querySelector('[data-link-nuevo]')).toBeTruthy()
    expect(linea(container)).toBeNull()
  })

  it('generado desde el encabezado, el link nuevo sale justo debajo de él, una sola vez', async () => {
    pedirJson.mockResolvedValue(renovado)
    const { container } = render(<SeguimientoDelCurso vista={vista()} linkDelCurso={{ estado: 'vencido', venceEl }} />)
    await userEvent.click(botonNuevo())
    await waitFor(() => expect(container.querySelector('[data-link-nuevo]')).toBeTruthy())
    expect(container.querySelectorAll('[data-link-nuevo]')).toHaveLength(1)
    expect(container.querySelector('[data-seguimiento-del-curso] > header + [data-link-nuevo]')).toBeTruthy()
  })

  it('el de «Quitar y armar un link nuevo» sigue junto al aviso de la fila, no en el encabezado', async () => {
    pedirJson.mockResolvedValueOnce(renovado).mockResolvedValueOnce({ data: { ok: true } })
    const { container } = render(<SeguimientoDelCurso vista={vista()} linkDelCurso={{ estado: 'vencido', venceEl }} />)
    await userEvent.click(within(enTabla(container)).getByRole('button', { name: CURSOS_INSTITUTO.docente.quitar.boton('Ana') }))
    await userEvent.click(await screen.findByRole('button', { name: CURSOS_INSTITUTO.docente.quitar.nuevoLink }))
    await waitFor(() => expect(container.querySelector('[data-link-nuevo]')).toBeTruthy())
    expect(container.querySelectorAll('[data-link-nuevo]')).toHaveLength(1)
    expect(container.querySelector('[data-seguimiento-del-curso] > [role="status"] + [data-link-nuevo]')).toBeTruthy()
  })
})
