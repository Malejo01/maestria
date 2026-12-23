// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { TareaImpresa } from './tarea-impresa'
import { armarTareaImpresa } from '@/lib/tarea-impresa'
import { TAREA_IMPRESA as T } from '@/lib/textos'

afterEach(cleanup)

const preguntas = armarTareaImpresa(
  [
    { type: 'numeric', question: 'Cuánto es 6 por 7', correctAnswer: 42, tolerance: 0 },
    { type: 'multiple_choice', question: 'Cuál es par', options: ['3', '8'], correctAnswer: 1 },
  ],
  'tarea-1',
)

describe('TareaImpresa (AP2)', () => {
  it('la hoja del alumno lleva nombre, fecha y preguntas numeradas, sin respuestas; la clave va en otra hoja', () => {
    render(<TareaImpresa titulo="Tabla del 7" materia="Matemática" preguntas={preguntas} />)
    const hojas = [...document.querySelectorAll('article')]
    expect(hojas).toHaveLength(2)
    const [alumno, clave] = hojas
    expect(alumno.textContent).toContain(T.alumno)
    // EQB30.1 (H13): como en la de temas A y B.
    expect(alumno.textContent).toContain(`${T.alumno}\u00a0${T.curso}\u00a0${T.fecha}`)
    expect(alumno.textContent).toContain(T.fecha)
    expect(alumno.textContent).toContain('1.')
    expect(alumno.textContent).toContain('2.')
    expect(alumno.textContent).not.toContain('42')
    expect(alumno.textContent).not.toContain(T.hojaDocente)
    expect(clave.className).toContain('break-before-page')
    expect(clave.textContent).toContain(T.hojaDocente)
    expect(clave.textContent).toContain('42')
    expect(clave.textContent).toContain('B. 8')
  })

  it('EQB30.1b · con clases particulares no hay renglón «Curso»; en un curso o sin dato, sí', () => {
    const hoja = (modalidad?: 'particular' | 'curso' | null) => {
      const { container, unmount } = render(<TareaImpresa titulo="x" materia="y" preguntas={preguntas} modalidad={modalidad} />)
      const texto = container.querySelector('[data-hoja-del-alumno] header')!.textContent!
      unmount()
      return texto
    }
    expect(hoja('particular')).not.toContain(T.curso)
    expect(hoja('particular')).toContain(T.fecha)
    expect(hoja('curso')).toContain(T.curso)
    expect(hoja(null)).toContain(T.curso)
    expect(hoja()).toContain(T.curso)
  })

  it('la interfaz no sale en el papel', () => {
    render(<TareaImpresa titulo="x" materia="y" preguntas={preguntas} />)
    expect(screen.getByRole('button', { name: T.imprimir }).parentElement!.className).toContain('print:hidden')
  })

  it('LS206 · todo el contenido va dentro de un solo bloque raíz, sin perder las clases de impresión (LS411: el <main> único es el de `app/(focus)/layout.tsx`, así que la hoja es un <div>)', () => {
    const { container } = render(<TareaImpresa titulo="Tabla del 7" materia="Matemática" preguntas={preguntas} />)
    expect(container.querySelectorAll('main')).toHaveLength(0)
    expect(container.children).toHaveLength(1)
    expect(container.firstElementChild?.tagName).toBe('DIV')
    expect(container.firstElementChild?.className).toContain('print:max-w-none')
    expect(container.firstElementChild?.querySelector('[data-hoja-del-alumno]')).toBeTruthy()
    expect(container.firstElementChild?.querySelector('[data-hoja-de-respuestas]')).toBeTruthy()
  })
})
