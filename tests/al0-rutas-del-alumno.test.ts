import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * AL0 · Una ruta nueva bajo app/api/student, app/api/quiz o app/api/classrooms
 * que toque respuestas correctas, respuestas aceptadas o explicaciones tiene
 * que estar acá, con el motivo. Es una red de seguridad barata: no prueba la
 * ruta, hace que nadie sume una que devuelva preguntas con su respuesta sin
 * que alguien lo vea.
 *
 * Lo que sirve preguntas de una TAREA (con nota) pasa por
 * lib/pregunta-alumno.ts y se prueba en tests/al0-respuestas-al-alumno.test.ts.
 */
const CARPETAS = ['app/api/student', 'app/api/quiz', 'app/api/classrooms']
const CAMPOS = /correctAnswers?|acceptedAnswers|explanation/

/** Ruta → por qué puede nombrar esos campos. */
const PERMITIDAS: Record<string, string> = {
  'app/api/student/assignments/[id]/corregir/route.ts': 'devuelve la pregunta completa DESPUÉS de responder (y nada en un diagnóstico)',
  'app/api/quiz/save-result/route.ts': 'recibe y GUARDA respuestas; no devuelve preguntas',
  'app/api/quiz/grade-short-answer/route.ts': 'recibe las aceptadas para corregir; devuelve sólo el veredicto. La tarea la corrige con las de la base (corregir)',
  'app/api/quiz/revancha/route.ts': 'genera una pregunta de práctica nueva tras un error; sin nota ni tarea (decisión de AL0: no aplica)',
  'app/api/quiz/attempt/[id]/route.ts': 'el repaso de un intento YA terminado del propio alumno; en un diagnóstico no devuelve respuestas (AK)',
}

function rutas(dir: string): string[] {
  return readdirSync(dir).flatMap((nombre) => {
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) return rutas(ruta)
    return nombre === 'route.ts' ? [ruta.replace(/\\/g, '/')] : []
  })
}

describe('las rutas del alumno y las respuestas correctas (AL0)', () => {
  const todas = CARPETAS.flatMap(rutas)

  it('hay rutas que revisar', () => {
    expect(todas.length).toBeGreaterThan(10)
  })

  it('sólo las rutas con motivo nombran respuestas correctas, aceptadas o explicaciones', () => {
    const nombran = todas.filter((r) => CAMPOS.test(readFileSync(r, 'utf8')))
    const sinMotivo = nombran.filter((r) => !(r in PERMITIDAS))
    expect(sinMotivo, `Rutas nuevas con respuestas: ${sinMotivo.join(', ')}. Pasalas por lib/pregunta-alumno.ts o anotá el motivo.`).toEqual([])
  })

  it('la lista de permitidas no quedó con rutas que ya no existen', () => {
    for (const ruta of Object.keys(PERMITIDAS)) expect(todas, ruta).toContain(ruta)
  })

  it('la entrega de la tarea pasa por preguntaParaElAlumno', () => {
    const fuente = readFileSync('app/api/student/assignments/[id]/route.ts', 'utf8')
    expect(fuente).toContain('preguntasParaElAlumno(')
  })
})
