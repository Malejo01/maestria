import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * EQD8.2 · La docente sumada a su propio grupo no es una alumna: cada lectura de `classroom_members` que arma una lista
 * o una cuenta para ella la deja afuera. Por archivo, cuántas veces tiene que aparecer la exclusión.
 */
const EXCLUSION = /\.user_id <> (\$\{teacherId\}|\$\{teacher\.id\}|\$\{docenteId\}|c\.teacher_id|\(SELECT teacher_id FROM classrooms WHERE id = )/g

const ESPERADAS: [string, number][] = [
  ['app/api/teacher/classrooms/route.ts', 1],
  ['app/api/teacher/classrooms/[id]/members/route.ts', 1],
  ['app/api/teacher/classrooms/[id]/assignments/[assignmentId]/route.ts', 1],
  ['app/api/teacher/classrooms/[id]/quien-falta/route.ts', 1],
  ['app/api/teacher/classrooms/[id]/report/route.ts', 4],
  ['lib/classrooms-server.ts', 2],
  ['lib/en-vivo-server.ts', 1],
  ['lib/entregas-por-curso-server.ts', 1],
  ['lib/preguntas-de-la-tarea-server.ts', 1],
  ['lib/quienes-erraron-server.ts', 2],
  ['lib/correcciones-server.ts', 2],
  ['lib/cortas-revisadas-server.ts', 1],
  ['lib/reparto-practica-server.ts', 1],
  ['lib/avisos-docente-server.ts', 2],
  ['lib/mails-seguimiento-server.ts', 1],
  ['lib/instituciones-server.ts', 5],
]

describe('EQD8.2 · las cuentas no incluyen a la dueña', () => {
  it.each(ESPERADAS)('%s', (archivo, veces) => {
    const texto = readFileSync(join(process.cwd(), archivo), 'utf8')
    expect(texto.match(EXCLUSION)?.length ?? 0).toBeGreaterThanOrEqual(veces)
  })
})
