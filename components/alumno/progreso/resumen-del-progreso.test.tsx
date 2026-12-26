// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { ResumenDelProgreso } from './resumen-del-progreso'
import { MI_PROGRESO } from '@/lib/textos'

afterEach(cleanup)
const base = { materia: 'all', aReforzar: 0 }

describe('BK7 · el resumen de «Mi progreso» con prácticas de «Me preparo solo»', () => {
  it('solo con prácticas: «Prácticas hechas» con el total y sin «Tareas con nota: 0»', () => {
    render(<ResumenDelProgreso {...base} total={0} practicasHechas={3} />)
    const dl = screen.getByLabelText(MI_PROGRESO.resumen.etiqueta)
    expect(dl.textContent).toContain(MI_PROGRESO.practicasHechas)
    expect(dl.textContent).toContain('3')
    expect(dl.textContent).not.toContain(MI_PROGRESO.cuestionarios)
  })
  it('con cuestionarios y prácticas: las dos, y «Tareas con nota» lleva el total de tareas', () => {
    render(<ResumenDelProgreso {...base} total={7} practicasHechas={2} />)
    const dl = screen.getByLabelText(MI_PROGRESO.resumen.etiqueta)
    expect(dl.textContent).toContain('Tareas con nota')
    expect(dl.textContent).toContain(MI_PROGRESO.practicasHechas)
  })
  it('sin prácticas: como siempre', () => {
    render(<ResumenDelProgreso {...base} total={0} />)
    const dl = screen.getByLabelText(MI_PROGRESO.resumen.etiqueta)
    expect(dl.textContent).toContain(MI_PROGRESO.cuestionarios)
    expect(dl.textContent).not.toContain(MI_PROGRESO.practicasHechas)
  })
})

describe('EQB40.1b · el resumen con la nota parcial', () => {
  it('lo dice bajo la nota de tareas', () => {
    render(<ResumenDelProgreso total={1} notaDeTareas={10} porCorregir={2} materia="Lengua" aReforzar={0} />)
    expect(screen.getByText('faltan 2 que corrige tu docente')).toBeTruthy()
  })
})

describe('L8-0a · todo sin corregir: no hay nota y lo pendiente se dice igual', () => {
  it.each([
    [0, 0],
    [0, 3],
    [1, 0],
  ])('con %i tareas con nota y %i prácticas', (total, practicasHechas) => {
    render(<ResumenDelProgreso {...base} total={total} practicasHechas={practicasHechas} porCorregir={2} />)
    expect(screen.getByText('Tu docente todavía tiene que corregir 2 respuestas.')).toBeTruthy()
  })
  it('en singular', () => {
    render(<ResumenDelProgreso {...base} total={0} porCorregir={1} />)
    expect(screen.getByText('Tu docente todavía tiene que corregir 1 respuesta.')).toBeTruthy()
  })
  it('sin nada pendiente no dice nada', () => {
    render(<ResumenDelProgreso {...base} total={0} />)
    expect(screen.queryByText(/todavía tiene que corregir/)).toBeNull()
  })
})
