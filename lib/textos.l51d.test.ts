import { describe, expect, it } from 'vitest'
import { CURSOS_INSTITUTO, MAILS_SEGUIMIENTO, MIS_MATERIAS } from './textos'

/** L51 (C614, C617, C620). */
describe('textos L51', () => {
  it('C614 · al cerrar, dice en qué grupo siguen, en singular y plural', () => {
    expect(CURSOS_INSTITUTO.docente.cerrar.pasanAlPlan(6, 'Didáctica eqa')).toBe('6 alumnos siguen en el grupo de tareas de Didáctica eqa y pasan a contar en tu plan.')
    expect(CURSOS_INSTITUTO.docente.cerrar.pasanAlPlan(1, 'Didáctica eqa')).toBe('1 alumno sigue en el grupo de tareas de Didáctica eqa y pasa a contar en tu plan.')
  })
  it('C620 · el aviso y el mail nombran a los alumnos y las tareas, no «lo de esos cursos»', () => {
    const frase = 'Desde el 16 de marzo, los alumnos de esos cursos cuentan en tu plan, y también las tareas que generes para ellos.'
    expect(CURSOS_INSTITUTO.docente.finDelPiloto.detalle('15 de marzo', '16 de marzo')).toBe(`Son gratis hasta el 15 de marzo. ${frase}`)
    expect(MAILS_SEGUIMIENTO.institutoAlPlan.parrafos('15 de marzo', '16 de marzo')[1]).toBe(`${frase} Mirá si el tuyo te alcanza.`)
  })
  it('C617 · el borrado dice qué se va (lo que borra el DELETE en cascada) y, si es la de un curso, qué queda', () => {
    const t = MIS_MATERIAS.borrarDialogo.detalleConContenido
    const queda = 'El curso del instituto y su link quedan. No se puede deshacer.'
    const curso = { modalidad: 'curso' as const, deCurso: true }
    expect(t({ tareas: 2, grupos: 1, alumnos: 6, ...curso })).toBe(`Se borra con su temario, sus 2 tareas y su grupo de tareas, y dejás de ver las entregas de sus 6 alumnos. ${queda}`)
    expect(t({ tareas: 1, grupos: 2, alumnos: 1, ...curso })).toBe(`Se borra con su temario, su tarea y sus 2 grupos de tareas, y dejás de ver las entregas de su alumno. ${queda}`)
    expect(t({ tareas: 0, grupos: 0, alumnos: 0, ...curso })).toBe(`Se borra con su temario. ${queda}`)
    expect(t({ tareas: 2, grupos: 1, alumnos: 6, modalidad: 'curso' })).not.toContain('instituto')
    expect(t({ tareas: 0, grupos: 0, alumnos: 0, modalidad: 'particular', deCurso: true })).toBe(`Se borra con su temario. ${queda}`)
  })
})
