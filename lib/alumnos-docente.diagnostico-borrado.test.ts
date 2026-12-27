import { describe, expect, it } from 'vitest'
import { temasDeIntentos, type IntentoParaTemas } from './alumnos-docente'

/** EQD1.4 · Un diagnóstico cuya tarea ya no está (`assignmentId` null) sigue siendo un diagnóstico, no práctica. */
const intento = (extra: Partial<IntentoParaTemas>): IntentoParaTemas => ({
  materiaId: 1,
  userId: 'ana',
  assignmentId: null,
  temas: ['Funciones'],
  respuestas: [{ topicName: 'Funciones', correcta: true, veces: 3 }],
  correctas: 3,
  calificadas: 3,
  dia: '2026-12-20',
  ...extra,
})

describe('EQD1.4 · el diagnóstico borrado en los temas', () => {
  it('suma al diagnóstico y no cuenta como práctica', () => {
    const [tema] = temasDeIntentos([intento({ diagnostico: true })], { conFuentes: true }).get('ana')!
    expect(tema.fuentes).toMatchObject({ diagnostico: { correctas: 3, calificadas: 3 }, practica: { correctas: 0, calificadas: 0 } })
    expect(tema.origen?.practicas ?? 0).toBe(0)
  })

  it('una práctica de verdad sigue igual', () => {
    const [tema] = temasDeIntentos([intento({ diagnostico: false })], { conFuentes: true }).get('ana')!
    expect(tema.fuentes).toMatchObject({ practica: { correctas: 3, calificadas: 3 } })
    expect(tema.origen?.practicas).toBe(1)
  })
})
