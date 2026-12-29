import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

/**
 * Guardia de LS443: las consultas de `app/` y `lib/` que leen tablas que crecen
 * con el uso (intentos, respuestas, reportes, mails, tareas, uso de IA…) y no
 * tienen tope: ni `LIMIT`, ni ventana de tiempo, ni agregado, ni clave que las
 * acote a una fila o a una lista corta.
 *
 * No dice que esté mal que una consulta traiga todo (el informe de un grupo
 * necesita todas las filas para promediar). Dice que cada una de éstas fue
 * mirada, está anotada en `docs/calidad/ls443-consultas-sin-tope.md` con el
 * tamaño que puede alcanzar, y que no se suma una nueva sin decidir qué pasa
 * cuando la tabla crezca. Es un «trinquete»: el número por archivo no puede
 * subir (una consulta nueva sin tope falla) ni quedar viejo (si una consulta
 * pasa a tener tope, hay que bajar la cuenta acá).
 */
const RAIZ = process.cwd()

/** Tablas que crecen con el uso, no con la cantidad de docentes. */
const TABLAS_QUE_CRECEN = [
  'quiz_attempts',
  'quiz_answers',
  'ai_usage_log',
  'feedback_reports',
  'mails_enviados',
  'student_misconceptions',
  'avisos_guardados',
  'respuestas_reveladas',
  'progreso_en_vivo',
  'autodidacta_resultados',
  'pagos',
  'teacher_quizzes',
  'classroom_assignments',
  'diagnosticos',
  'pistas_en_tareas',
]

/** Consultas sin tope que se dejan, por archivo: cuántas y por qué (el detalle está en el informe). */
export const SIN_TOPE_CONOCIDAS: Record<string, { cuantas: number; motivo: string }> = {
  'lib/esta-semana-server.ts': {
    cuantas: 1,
    motivo: 'L14-d · Notas bajas en «Hoy»: todos los intentos de quien entregó una tarea del docente en los últimos 7 días (grupos abiertos). El mejor intento puede ser viejo: un LIMIT lo perdería.',
  },
  'app/api/quiz/history/route.ts': {
    cuantas: 3,
    motivo: 'Resumen de Mi progreso: el dominio por tema, la nota media y los temas a reforzar se calculan sobre todos los intentos de la persona; no admiten corte (la lista de intentos sí está paginada, de a 20).',
  },
  'app/api/teacher/quizzes/[id]/duplicar/route.ts': {
    cuantas: 1,
    motivo: 'Solo títulos de las tareas de una materia, para numerar la copia («… (copia 2)»): necesita ver todos.',
  },
  'app/api/user/tips/route.ts': {
    cuantas: 1,
    motivo: 'Pestaña Tips de Mi progreso: la pantalla muestra todos los tips de la persona.',
  },
  'lib/alumnos-docente-server.ts': {
    cuantas: 1,
    motivo: 'Temas por alumno, resumen de la ficha y tarea pendiente: los dos primeros se calculan sobre todos los intentos (la planilla de la ficha ya corta a 50); la tercera filtra a quién va cada tarea en JavaScript y un LIMIT podría dejar afuera la que corresponde.',
  },
  'lib/autodidacta-server.ts': {
    cuantas: 1,
    motivo: 'Resultados de una materia personal: el progreso y el simulacro se calculan sobre todos.',
  },
  'lib/destinatarios-server.ts': {
    cuantas: 1,
    motivo: 'Ids de las tareas de un grupo que van a varios alumnos: solo ids, y hacen falta todos para marcar la lista.',
  },
  'lib/diagnostico-alumno-server.ts': {
    cuantas: 1,
    motivo: 'Tareas diagnósticas de un grupo para una persona: pocas por diagnóstico.',
  },
  'lib/diagnostico-grupo-server.ts': {
    cuantas: 1,
    motivo: 'Diagnósticos y prácticas de un grupo: la pantalla del seguimiento los muestra todos.',
  },
  'lib/diagnostico-resultados-server.ts': {
    cuantas: 1,
    motivo: 'Diagnósticos de un grupo para cargar resultados impresos: la pantalla los muestra todos.',
  },
  'lib/embudo-mails-server.ts': {
    cuantas: 1,
    motivo: 'Panel de administración: todos los mails registrados; el embudo se mide desde el primero.',
  },
  'lib/evidencia-del-muro-server.ts': {
    cuantas: 1,
    motivo: 'Tema más flojo de todos los grupos de la docente: necesita todos los intentos.',
  },
  'lib/mails-bienvenida-server.ts': {
    cuantas: 1,
    motivo: 'Quiénes ya recibieron un mail con una clave dada: se acota por la clave de la semana.',
  },
  'lib/mandar-a-alumno-server.ts': {
    cuantas: 1,
    motivo: 'Selector «mandar una tarea»: la pantalla lista todas las tareas de la docente (sin las preguntas).',
  },
  'lib/pagos-server.ts': {
    cuantas: 1,
    motivo: 'Canjes de un código de una persona: a lo sumo uno por materia.',
  },
  'lib/pistas-en-tareas-server.ts': {
    cuantas: 1,
    motivo: 'Pistas pedidas en las tareas de la docente, para el aviso: se acota por tarea y alumno.',
  },
  'lib/practica-extra-server.ts': {
    cuantas: 1,
    motivo: 'Notas de las prácticas extra de un grupo: se promedian todas.',
  },
  // EQB9.1: la lectura de la ruta GET /api/teacher/quizzes se movió acá (la comparte con la página del panel).
  'lib/tareas-del-docente-server.ts': {
    cuantas: 1,
    motivo: 'Lista de tareas de la docente; las pantallas muestran todas (con ?resumen=1 sin las preguntas). Las acota el plan.',
  },
}

function archivos(dir: string, salida: string[] = []): string[] {
  if (!existsSync(dir)) return salida
  for (const nombre of readdirSync(dir)) {
    const completo = join(dir, nombre)
    if (statSync(completo).isDirectory()) archivos(completo, salida)
    else if (/\.(ts|tsx)$/.test(nombre) && !/\.test\.tsx?$/.test(nombre)) salida.push(completo)
  }
  return salida
}

/** Los textos de cada `sql\`…\``, con los `${…}` reemplazados por `?`. */
export function consultas(texto: string): string[] {
  const salida: string[] = []
  const re = /sql`((?:[^`\\]|\\.|\$\{(?:[^{}]|\{[^{}]*\})*\})*)`/g
  for (const m of texto.replace(/\r/g, '').matchAll(re)) {
    salida.push(m[1].replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, '?').replace(/\s+/g, ' ').trim())
  }
  return salida
}

/** Sin las subconsultas entre paréntesis: un `COUNT` o un `GROUP BY` de adentro no acota las filas de afuera. */
function sinSubconsultas(consulta: string): string {
  let salida = ''
  let i = 0
  while (i < consulta.length) {
    const resto = consulta.slice(i)
    const abre = /^\(\s*SELECT\b/i.exec(resto)
    if (!abre) {
      salida += consulta[i]
      i += 1
      continue
    }
    let hondo = 0
    let k = i
    for (; k < consulta.length; k += 1) {
      if (consulta[k] === '(') hondo += 1
      else if (consulta[k] === ')') {
        hondo -= 1
        if (hondo === 0) break
      }
    }
    salida += '(…)'
    i = k + 1
  }
  return salida
}

export function esSinTope(consulta: string): boolean {
  const q = sinSubconsultas(consulta)
  if (!/\bSELECT\b/i.test(q)) return false
  if (/^\s*(INSERT|UPDATE|DELETE)\b/i.test(q)) return false
  if (/\bLIMIT\b/i.test(q)) return false
  if (/\bGROUP BY\b/i.test(q)) return false
  if (/\b(COUNT|SUM|AVG|MAX|MIN|BOOL_OR)\s*\(/i.test(q)) return false
  if (/NOW\(\)\s*-|make_interval|\bINTERVAL\b|FOR UPDATE/i.test(q)) return false
  // Acotada a una fila o a una lista corta por una clave.
  if (/(?<![\w])(?:\w+\.)?(?:id|quiz_attempt_id|assignment_id|token_hash)\s*=\s*\?/i.test(q)) return false
  if (/=\s*ANY\(/i.test(q)) return false
  const tablas = [...q.matchAll(/\b(?:FROM|JOIN)\s+([a-z_]+)/gi)].map((m) => m[1].toLowerCase())
  return tablas.some((t) => TABLAS_QUE_CRECEN.includes(t))
}

function cuentaPorArchivo(): Record<string, number> {
  const cuenta: Record<string, number> = {}
  for (const f of [...archivos(join(RAIZ, 'app')), ...archivos(join(RAIZ, 'lib'))]) {
    const n = consultas(readFileSync(f, 'utf8')).filter(esSinTope).length
    if (n > 0) cuenta[relative(RAIZ, f).replace(/\\/g, '/')] = n
  }
  return cuenta
}

describe('LS443 · consultas sin tope sobre tablas que crecen', () => {
  const cuenta = cuentaPorArchivo()

  it('no aparece una consulta nueva sin tope', () => {
    const nuevas = Object.entries(cuenta)
      .filter(([f, n]) => n > (SIN_TOPE_CONOCIDAS[f]?.cuantas ?? 0))
      .map(([f, n]) => `${f} (${n}, anotadas ${SIN_TOPE_CONOCIDAS[f]?.cuantas ?? 0})`)
    expect(
      nuevas,
      `Consulta sin LIMIT ni ventana sobre una tabla que crece: ${nuevas.join(', ')}. Ponele un tope, o anotala en SIN_TOPE_CONOCIDAS y en docs/calidad/ls443-consultas-sin-tope.md con el tamaño que puede alcanzar.`,
    ).toEqual([])
  })

  it('la lista no guarda consultas que ya tienen tope', () => {
    const viejas = Object.entries(SIN_TOPE_CONOCIDAS)
      .filter(([f, v]) => (cuenta[f] ?? 0) < v.cuantas)
      .map(([f, v]) => `${f} (anotadas ${v.cuantas}, hoy ${cuenta[f] ?? 0})`)
    expect(viejas, `Bajá la cuenta de: ${viejas.join(', ')}.`).toEqual([])
  })

  it('cada entrada de la lista dice por qué', () => {
    for (const [f, v] of Object.entries(SIN_TOPE_CONOCIDAS)) expect(v.motivo.length, f).toBeGreaterThan(20)
  })

  it('el clasificador reconoce lo acotado y lo que no', () => {
    expect(esSinTope('SELECT id FROM quiz_attempts WHERE user_id = ?')).toBe(true)
    expect(esSinTope('SELECT id FROM quiz_attempts WHERE user_id = ? ORDER BY completed_at DESC LIMIT 50')).toBe(false)
    expect(esSinTope("SELECT id FROM quiz_attempts WHERE completed_at > NOW() - make_interval(days => ?)")).toBe(false)
    expect(esSinTope('SELECT COUNT(*) FROM quiz_attempts WHERE user_id = ?')).toBe(false)
    expect(esSinTope('SELECT a FROM quiz_answers WHERE quiz_attempt_id = ?')).toBe(false)
    expect(esSinTope('SELECT a FROM quiz_answers WHERE quiz_attempt_id = ANY(?)')).toBe(false)
    expect(esSinTope('SELECT id FROM users WHERE role = ?')).toBe(false)
    expect(esSinTope('SELECT a.id, (SELECT COUNT(*) FROM quiz_answers q WHERE q.quiz_attempt_id = a.id) AS n FROM quiz_attempts a WHERE a.user_id = ?')).toBe(true)
    expect(esSinTope('UPDATE quiz_attempts SET x = 1 WHERE user_id = ?')).toBe(false)
  })

  it('extrae el texto de las consultas y reemplaza los valores', () => {
    const cod = 'const r = await sql`SELECT a FROM t WHERE x = ${y} AND z = ${f({ a: 1 })}`'
    expect(consultas(cod)).toEqual(['SELECT a FROM t WHERE x = ? AND z = ?'])
  })
})
