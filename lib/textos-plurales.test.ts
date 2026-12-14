import { describe, expect, it } from 'vitest'
import {
  AVISOS,
  BANCO,
  CALENDARIO_DE_EXAMENES,
  ENTRADA,
  FICHA_ALUMNO,
  LECTURA_DE_ARCHIVO,
  MIS_TAREAS_ALUMNO,
  MURO,
  OFERTA_PARTICULAR,
  PAGINA_DEL_GRUPO,
  PLAN,
  PRIMEROS_PASOS,
  TOPES_DOCENTE_TEXTOS,
  contar,
} from './textos'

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

/** LS448 · Las que armaban «1 alumnos», «1 días» o «1 preguntas» con un número y la palabra en plural. El recorrido de todas está en tests/textos-plurales.test.ts. */
describe('plurales de los textos (LS448)', () => {
  it('contar: 0 y varios en plural, 1 en singular', () => {
    expect([0, 1, 2].map((n) => contar(n, 'día', 'días'))).toEqual(['0 días', '1 día', '2 días'])
  })
  it('caracteres del código', () => {
    expect([0, 1, 2].map((n) => ENTRADA.codigo.incompleto(n))).toEqual([
      'El código tiene 0 caracteres. Fijate si te falta alguno.',
      'El código tiene 1 carácter. Fijate si te falta alguno.',
      'El código tiene 2 caracteres. Fijate si te falta alguno.',
    ])
  })
  it('el plan gratis y los cupos', () => {
    expect([0, 1, 2].map((n) => MURO.titulo(n))).toEqual([
      'Tu plan gratis llega hasta 0 alumnos',
      'Tu plan gratis llega hasta 1 alumno',
      'Tu plan gratis llega hasta 2 alumnos',
    ])
    expect([0, 1, 2].map((n) => PLAN.opciones.cupo(n))).toEqual(['Hasta 0 alumnos', 'Hasta 1 alumno', 'Hasta 2 alumnos'])
    expect([0, 1, 2].map((n) => OFERTA_PARTICULAR.pase(n))).toEqual(['O un pase de 0 días', 'O un pase de 1 día', 'O un pase de 2 días'])
  })
  it('hace N días', () => {
    expect([0, 1, 2].map((n) => AVISOS.relativa.dias(n))).toEqual(['hace 0 días', 'hace 1 día', 'hace 2 días'])
  })
  it('las veces de un error', () => {
    expect([0, 1, 2].map((n) => FICHA_ALUMNO.errores.veces(n))).toEqual(['0 veces', '1 vez', '2 veces'])
  })
  it('lo que falta para un examen', () => {
    expect([0, 1, 2].map((n) => CALENDARIO_DE_EXAMENES.faltan(n))).toEqual(['Faltan 0 días', 'Falta 1 día', 'Faltan 2 días'])
  })
  it('el botón de la prueba', () => {
    expect([1, 2].map((n) => PLAN.avisoDePrueba.boton(n))).toEqual(['Empezar el día', 'Empezar los 2 días'])
  })
  it('los topes de la docente', () => {
    expect([0, 1, 2].map((n) => TOPES_DOCENTE_TEXTOS.preguntas(n))).toEqual([
      'Un cuestionario lleva hasta 0 preguntas.',
      'Un cuestionario lleva hasta 1 pregunta.',
      'Un cuestionario lleva hasta 2 preguntas.',
    ])
  })
  it('los ingresos sin cuenta de un grupo', () => {
    expect(PAGINA_DEL_GRUPO.invitados.lleno(1)).toBe('Tu grupo llegó al tope de 1 ingreso sin cuenta en 24 h.')
    expect(PAGINA_DEL_GRUPO.invitados.cerca(1, 2)).toBe('Tu grupo lleva 1 de 2 ingresos sin cuenta permitidos en 24 h.')
    expect(PAGINA_DEL_GRUPO.invitados.cerca(1, 1)).toBe('Tu grupo lleva 1 de 1 ingreso sin cuenta permitido en 24 h.')
  })
  it('las preguntas del banco', () => {
    expect([0, 1, 2].map((n) => BANCO.llegaron(n))).toEqual([
      'Cargamos 0 preguntas de tu banco. Podés generar más o mandarlas así.',
      'Cargamos 1 pregunta de tu banco. Podés generar más o mandarlas así.',
      'Cargamos 2 preguntas de tu banco. Podés generar más o mandarlas así.',
    ])
    expect(BANCO.llegaronDeMas(1, 4)).toBe('Elegiste 4 preguntas y una tarea lleva hasta 1: cargamos la primera.')
  })
  it('los pasos hechos', () => {
    expect(PRIMEROS_PASOS.progresoAria(1, 1)).toBe('Hiciste 1 de 1 paso')
    expect(PRIMEROS_PASOS.progresoAria(1, 4)).toBe('Hiciste 1 de 4 pasos')
  })
})
