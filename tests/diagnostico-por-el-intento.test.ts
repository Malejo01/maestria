import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * EQD1.4 (decisión F4) · Que un intento fue de un diagnóstico lo dice el intento (migración 084), no solo el cuestionario, que se puede
 * borrar. Toda consulta que lea intentos decide con `lib/fue-diagnostico-sql`: ninguna escribe la condición a mano.
 */
const RAIZ = join(__dirname, '..')

function fuentes(carpeta: string): string[] {
  return readdirSync(join(RAIZ, carpeta), { withFileTypes: true }).flatMap((e) => {
    const ruta = `${carpeta}/${e.name}`
    if (e.isDirectory()) return fuentes(ruta)
    return /\.tsx?$/.test(e.name) && !e.name.includes('.test.') ? [ruta] : []
  })
}

/** Las consultas `sql\`…\`` de un archivo, sin comentarios SQL ni los «todavía no la empezó» (`NOT EXISTS` de intentos: deciden sobre la tarea, que existe). */
const consultas = (texto: string) =>
  (texto.match(/\bsql`[^`]*`/g) ?? []).map((q) => q.replace(/--.*$/gm, '').replace(/NOT EXISTS \(SELECT 1 FROM quiz_attempts [^)]*\)/g, ''))

/** Las lecturas del alumno que muestran algo de sus intentos: cada una tiene que usar la condición compartida. */
const DEL_ALUMNO: Record<string, number> = {
  'app/api/quiz/history/route.ts': 4,
  'lib/intento-del-alumno-server.ts': 1,
  'lib/a-reforzar-server.ts': 1,
  'lib/progreso-del-alumno-server.ts': 1,
  'lib/repaso-server.ts': 2,
}

describe('EQD1.4 · el diagnóstico se reconoce por el intento', () => {
  it('ninguna consulta de intentos decide «es diagnóstico» mirando solo el cuestionario', () => {
    const aMano = [...fuentes('app'), ...fuentes('lib')].flatMap((ruta) =>
      consultas(readFileSync(join(RAIZ, ruta), 'utf8'))
        .filter((q) => /\b(FROM|JOIN)\s+quiz_attempts\b/.test(q) && /(=|<>)\s*'diagnostico'/.test(q) && !/autodidacta_/.test(q))
        .map(() => relative(RAIZ, join(RAIZ, ruta)).replace(/\\/g, '/')),
    )
    expect(aMano).toEqual([])
  })

  // Sin su cuestionario, el intento queda sin tarea: los contadores de práctica no lo pueden sumar.
  it.each([
    ['lib/alumnos-docente-server.ts', 4],
    ['app/api/teacher/classrooms/[id]/report/route.ts', 1],
  ])('%s no cuenta como práctica el diagnóstico borrado', (ruta, veces) => {
    const usos = consultas(readFileSync(join(RAIZ, ruta), 'utf8')).join('\n').match(/NOT \$\{fueDiagnostico\('\w+'\)\}/g) ?? []
    expect(usos.length).toBeGreaterThanOrEqual(veces)
  })

  it.each(Object.entries(DEL_ALUMNO))('%s usa la condición compartida (%i veces o más)', (ruta, veces) => {
    const usos = consultas(readFileSync(join(RAIZ, ruta), 'utf8')).join('\n').match(/esDiagnostico\('\w+', '\w+'\)/g) ?? []
    expect(usos.length).toBeGreaterThanOrEqual(veces)
  })
})
