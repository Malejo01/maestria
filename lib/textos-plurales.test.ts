import { describe, expect, it } from 'vitest'
import { FICHA_ALUMNO, LECTURA_DE_ARCHIVO, MIS_TAREAS_ALUMNO } from './textos'

/** LS367 · Con 1 va en singular («1 intento», no «1 intentos»); con 0 o varios, en plural. */
describe('plurales de los textos (LS367)', () => {
  it('FICHA_ALUMNO.planilla.intentos', () => {
    expect(FICHA_ALUMNO.planilla.intentos(1)).toBe('1 intento')
    expect(FICHA_ALUMNO.planilla.intentos(3)).toBe('3 intentos')
  })
  it('FICHA_ALUMNO.planilla.verTodo', () => {
    expect(FICHA_ALUMNO.planilla.verTodo(1)).toBe('Ver todo (1 intento)')
    expect(FICHA_ALUMNO.planilla.verTodo(12)).toBe('Ver todo (12 intentos)')
  })
  it('LECTURA_DE_ARCHIVO.vistaPrevia', () => {
    expect(LECTURA_DE_ARCHIVO.avisos.vistaPrevia(1, 1)).toBe('1 unidad y 1 tema listos para revisar.')
    expect(LECTURA_DE_ARCHIVO.avisos.vistaPrevia(1, 4)).toBe('1 unidad y 4 temas listos para revisar.')
    expect(LECTURA_DE_ARCHIVO.avisos.vistaPrevia(3, 1)).toBe('3 unidades y 1 tema listos para revisar.')
    expect(LECTURA_DE_ARCHIVO.avisos.vistaPrevia(3, 9)).toBe('3 unidades y 9 temas listos para revisar.')
  })
  it('LECTURA_DE_ARCHIVO.resumen', () => {
    expect(LECTURA_DE_ARCHIVO.guia.resumen(1, 1)).toBe('Vista previa: 1 unidad y 1 tema. Revisala antes de aplicar.')
    expect(LECTURA_DE_ARCHIVO.guia.resumen(2, 5)).toBe('Vista previa: 2 unidades y 5 temas. Revisala antes de aplicar.')
  })
  it('MIS_TAREAS_ALUMNO.secciones.armandoAviso', () => {
    expect(MIS_TAREAS_ALUMNO.secciones.armandoAviso(1)).toBe('Armando tu pregunta y revisando que la respuesta esté bien. Tarda unos segundos.')
    expect(MIS_TAREAS_ALUMNO.secciones.armandoAviso(5)).toBe('Armando tus 5 preguntas y revisando que las respuestas estén bien. Tarda unos segundos.')
  })
  it('MIS_TAREAS_ALUMNO.secciones.llegaronMenos', () => {
    expect(MIS_TAREAS_ALUMNO.secciones.llegaronMenos(1, 5)).toBe('Te armamos 1 pregunta de 5: las demás no pasaron la revisión.')
    expect(MIS_TAREAS_ALUMNO.secciones.llegaronMenos(3, 5)).toBe('Te armamos 3 preguntas de 5: las demás no pasaron la revisión.')
  })
})
