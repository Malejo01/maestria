// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { TablaDeCursos } from './tabla-de-cursos'
import { INSTITUCION, REGIONES, TITULOS } from '@/lib/textos'
import type { CursoVisible } from '@/lib/instituciones'

afterEach(cleanup)

const curso = (id: number, alumnos: number | null): CursoVisible => ({
  id, curso: `Curso ${id}`, materia: 'M', docente: 'Docente Ejemplo', tareas: 1, alumnos, entregas: alumnos,
  conDatosOcultos: alumnos === null, temasFlojos: alumnos === null ? null : { cantidad: 0, nombres: [] },
  enRango: {},
})

const c = INSTITUCION.coordinacion
const NAVEGACION_UNIRSE = TITULOS.unirseAUnaInstitucion

describe('TablaDeCursos', () => {
  it('con 0 ocultos no hay conteo ni details', () => {
    const { container } = render(<TablaDeCursos vista={{ cursos: [curso(1, 8)], totales: { alumnos: 8, entregas: 8 } }} />)
    expect(container.querySelector('details:not([data-total-visible])')).toBeNull()
    expect(container.querySelector('[data-ocultos-conteo]')).toBeNull()
  })

  it('con ocultos: conteo, details, sr-only corto y total con colSpan', () => {
    const { container } = render(<TablaDeCursos vista={{ cursos: [curso(1, null), curso(2, 8)], totales: { alumnos: 8, entregas: 8 } }} conTemasPorCurso />)
    expect(container.querySelector('details:not([data-total-visible])')).not.toBeNull()
    expect(container.querySelector('[data-ocultos-conteo]')?.textContent).toBe('3 de 6 datos ocultos')
    expect(container.querySelector('td .sr-only')?.textContent).toBe('Oculto por privacidad')
    expect(container.querySelector('[title]')).toBeNull()
    const fila = container.querySelector('tfoot tr')!
    expect(fila.querySelector('th[colspan="3"]')?.className).toContain('sm:table-cell')
    expect(fila.textContent).toContain('ni es el total del instituto')
  })

  it('un curso en rango muestra «de 0 a 9», sin la palabra oculto, y cuenta aparte (BJ8)', () => {
    const chico: CursoVisible = {
      ...curso(1, null),
      enRango: { alumnos: { desde: 0, hasta: 9 }, entregas: { desde: 10, hasta: null, conTope: true }, temasFlojos: { desde: 0, hasta: 9, conTope: true } },
    }
    const { container } = render(<TablaDeCursos vista={{ cursos: [chico, curso(2, 8)], totales: { alumnos: 8, entregas: 8 } }} conTemasPorCurso />)
    const celdas = container.querySelectorAll('[data-curso="1"] [data-en-rango]')
    expect(celdas).toHaveLength(3)
    expect(celdas[0].textContent).toContain('de 0 a 9')
    expect(celdas[1].textContent).toContain('10 o más')
    expect(celdas[2].textContent).toContain('menos de 10')
    expect(container.querySelector('[data-curso="1"]')?.textContent).not.toContain('Oculto')
    expect(container.querySelector('[data-en-rango-conteo]')?.textContent).toBe('3 de 6 datos en rango')
    expect(container.querySelector('[data-ocultos-conteo]')).toBeNull()
  })

  it('C515 · el subtítulo de celular (aria-hidden) dice materia y docente', () => {
    const { container } = render(<TablaDeCursos vista={{ cursos: [curso(1, 8)], totales: { alumnos: 8, entregas: 8 } }} />)
    expect(container.querySelector('tbody th [aria-hidden="true"]')?.textContent).toBe('M · Docente Ejemplo')
  })

  it('CG3 · sin temas por curso (el valor de la constante): no hay columna ni celda, y el conteo cuenta 2 datos por curso', () => {
    const { container } = render(<TablaDeCursos vista={{ cursos: [curso(1, null), curso(2, 8)], totales: { alumnos: 8, entregas: 8 } }} />)
    const encabezados = [...container.querySelectorAll('thead th')].map((th) => th.textContent)
    expect(encabezados).toEqual(['Grupo', 'Materia', 'Docente', 'Alumnos', 'Tareas', 'Entregas'])
    expect(container.textContent).not.toContain('Temas flojos')
    expect(container.querySelectorAll('[data-curso="2"] > *')).toHaveLength(6)
    expect(container.querySelector('[data-ocultos-conteo]')?.textContent).toBe('2 de 4 datos ocultos')
    expect(container.querySelector('details:not([data-total-visible])')?.textContent).not.toContain('temas flojos')
  })

  it('CG7c · el total dice «Total visible» y su ayuda va en un desplegable', () => {
    const { container } = render(<TablaDeCursos vista={{ cursos: [curso(1, 8)], totales: { alumnos: 8, entregas: 8 } }} />)
    const d = container.querySelector('tfoot details[data-total-visible]')!
    expect(d.querySelector('summary')?.textContent).toBe('Total visible')
    expect(d.textContent).toContain('Suma de los números exactos')
    expect(d.hasAttribute('open')).toBe(false)
  })

  it('CP2 · con `filas` dibuja solo esas, sin la fila de totales, y resume la vista entera', () => {
    const todos = [curso(1, null), curso(2, 8), curso(3, 8)]
    const { container } = render(<TablaDeCursos vista={{ cursos: todos, totales: { alumnos: 16, entregas: 16 } }} conTemasPorCurso filas={[todos[1]]} />)
    expect(container.querySelectorAll('tbody tr')).toHaveLength(1)
    expect(container.querySelector('tfoot')).toBeNull()
    expect(container.querySelector('[data-ocultos-conteo]')?.textContent).toBe('3 de 9 datos ocultos')
  })

  it('L29 (C455) · los textos de la coordinación dicen «grupo», no «curso»', () => {
    const textos = [
      c.detalle, c.soloLectura, c.buscar.etiqueta, c.buscar.ayuda, c.buscar.mostrando(1, 1), c.buscar.mostrando(2, 9), c.buscar.ninguno('x'),
      c.columnasAgregadas.curso, c.porQueOcultos.detalle, c.porQueOcultosSinTemas.detalle, c.casiTodoOculto, c.totalVisibleAyuda, c.temasDetalle,
    ]
    // L54 (C664): «cursos con link» sí se nombran así: son lo que no está en esta pantalla.
    for (const texto of textos) expect(texto.replace(/cursos con link/g, '')).not.toMatch(/curso/i)
  })

  it('CG3 · con la llave en true la columna vuelve', () => {
    const { container } = render(<TablaDeCursos conTemasPorCurso vista={{ cursos: [curso(2, 8)], totales: { alumnos: 8, entregas: 8 } }} />)
    expect([...container.querySelectorAll('thead th')].map((th) => th.textContent)).toContain('Temas flojos')
    expect(container.querySelectorAll('[data-curso="2"] > *')).toHaveLength(7)
  })

  it('C515 · la columna «Tareas» muestra el número, también en un grupo chico, y el total no la suma', () => {
    const { container } = render(<TablaDeCursos vista={{ cursos: [{ ...curso(1, null), tareas: 3 }], totales: { alumnos: 8, entregas: 9 } }} />)
    expect(container.querySelectorAll('[data-curso="1"] td')[3].textContent).toBe('3')
    const total = [...container.querySelectorAll('tfoot td')].map((td) => td.textContent)
    expect(total).toEqual(['8', c.sinTotal, '9'])
  })

  it('C513 · los textos de la coordinación, «Mi instituto», la tarjeta de Hoy y la invitación no dicen «institución»', () => {
    const i = INSTITUCION
    const textos = [
      i.enCuenta.titulo, i.enCuenta.detalle, i.coordinacion.cursosTitulo, i.coordinacion.casiTodoOculto, i.coordinacion.irATemas,
      i.coordinacion.totalVisibleAyuda, i.coordinacion.temasTitulo, i.gestion.docentes.titulo, i.unirse.detalle, i.unirse.yaIntegra,
      REGIONES.cursosDeLaInstitucion, NAVEGACION_UNIRSE,
    ]
    for (const texto of textos) expect(texto).not.toMatch(/instituci[oó]n/i)
    for (const texto of [i.enCuenta.detalle, i.unirse.detalle]) expect(texto).not.toMatch(/curso/i)
  })
})
