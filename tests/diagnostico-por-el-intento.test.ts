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

  // Sin su cuestionario, el intento queda sin tarea: donde «sin tarea» quiere decir práctica, además se mira la marca. Los temas de la
  // docente y la ficha se comprueban con datos (lib/alumnos-docente, la ruta del alumno del grupo y sus dos pantallas).
  const una = (ruta: string, marca: string) => {
    const halladas = consultas(readFileSync(join(RAIZ, ruta), 'utf8')).filter((q) => q.includes(marca))
    expect(halladas, `${ruta}: «${marca}»`).toHaveLength(1)
    return halladas[0]
  }
  const NO_ES_DIAGNOSTICO = "NOT ${fueDiagnostico('att')}"

  it('los contadores de práctica de «Mis alumnos» y de la ficha', () => {
    const resumen = una('lib/alumnos-docente-server.ts', 'AS practicas')
    for (const columna of ['AS practicas', 'AS correctas', 'AS calificadas']) {
      expect(resumen.split('\n').find((linea) => linea.includes(columna)), columna).toContain(NO_ES_DIAGNOSTICO)
    }
    expect(una('lib/alumnos-docente-server.ts', 'SELECT ans.topic_name, ans.is_correct, att.completed_at')).toContain(NO_ES_DIAGNOSTICO)
  })

  it('el informe del grupo: ejercicios de práctica y temas', () => {
    const ruta = 'app/api/teacher/classrooms/[id]/report/route.ts'
    expect(una(ruta, 'AS ejercicios_practica')).toContain("a.assignment_id IS NULL AND NOT ${fueDiagnostico('a')}")
    expect(una(ruta, 'v.con_sueltas')).toContain("AND (att.assignment_id IS NOT NULL OR NOT ${fueDiagnostico('att')})")
  })

  it('los ejercicios de la semana por tema', () => {
    expect(una('lib/practica-temas-server.ts', 'GROUP BY qa.topic_name')).toContain("att.assignment_id IS NULL AND NOT ${fueDiagnostico('att')}")
  })

  it.each(Object.entries(DEL_ALUMNO))('%s usa la condición compartida (%i veces o más)', (ruta, veces) => {
    const usos = consultas(readFileSync(join(RAIZ, ruta), 'utf8')).join('\n').match(/esDiagnostico\('\w+', '\w+'\)/g) ?? []
    expect(usos.length).toBeGreaterThanOrEqual(veces)
  })
})
