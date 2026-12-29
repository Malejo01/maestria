import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/** EQE5.2 · Lo errado en una pregunta que no cuenta no suma a temas, «A reforzar», «Las que más erraron» ni a las revisiones. */
const LECTURAS: [string, number][] = [
  ['app/api/quiz/history/route.ts', 1],
  ['app/api/teacher/classrooms/[id]/assignments/[assignmentId]/route.ts', 1],
  ['app/api/teacher/classrooms/[id]/report/route.ts', 2],
  ['app/api/teacher/classrooms/[id]/students/[userId]/route.ts', 1],
  ['lib/a-reforzar-server.ts', 1],
  ['lib/alumnos-docente-server.ts', 1],
  ['lib/correcciones-server.ts', 3],
  ['lib/cortas-revisadas-server.ts', 1],
  ['lib/errada-a-la-vista-sql.ts', 1],
  ['lib/evidencia-del-muro-server.ts', 1],
  ['lib/instituciones-server.ts', 2],
  ['lib/mail-practico-server.ts', 1],
  ['lib/preguntas-de-la-tarea-server.ts', 1],
  ['lib/progreso-del-alumno-server.ts', 1],
  ['lib/quienes-erraron-server.ts', 1],
  ['lib/repaso-server.ts', 2],
]

describe('las lecturas de aciertos y errores', () => {
  it.each(LECTURAS)('%s deja afuera las que no cuentan', (archivo, veces) => {
    const codigo = readFileSync(join(__dirname, '..', archivo), 'utf8')
    expect(codigo.match(/answer_payload ?-> ?'noCuenta' IS NULL/g)).toHaveLength(veces)
  })
})
