import { sql } from '@/lib/db'
import { avisarFalloDeValvula, recordarElSi } from '@/lib/valvula-de-migracion'

/**
 * EQE6.1 (J11) · Otro intento a un solo alumno (migración 089).
 *
 * Lo que la docente le dio a esa persona se suma acá, sobre la fila de la tarea, y de ahí en más todo sigue igual: `assignmentState`
 * recibe la ventana que le toca. Lo tienen que usar TODOS los lugares que deciden si el alumno puede rendir (o ver la clave); el
 * guardián `tests/intentos-de-mas.guardia.test.ts` lo exige.
 *
 * LA VÁLVULA: sin la 089 (o si no se pudo saber) las filas quedan como vienen.
 */
const leerSiEsta = recordarElSi(async () => {
  const [f] = (await sql`SELECT to_regclass('intentos_de_mas') IS NOT NULL AS esta`) as { esta: boolean }[]
  return f?.esta === true
})

export async function tieneLa089(): Promise<boolean> {
  try {
    return await leerSiEsta()
  } catch (error) {
    avisarFalloDeValvula('tieneLa089', error)
    return false
  }
}

interface Ventana {
  id?: unknown
  max_attempts?: unknown
  due_at?: unknown
}

/** La ventana de la tarea con lo que se le dio a esa persona: más intentos, y el cierre más tardío de los dos. Pura. */
export function conLoDeMas<T extends Ventana>(fila: T, deMas: { cuantos: number; hasta: Date | string | null } | undefined): T {
  if (!deMas) return fila
  const tope = fila.max_attempts === null || fila.max_attempts === undefined ? fila.max_attempts : Number(fila.max_attempts) + Number(deMas.cuantos)
  const cierre = fila.due_at ? new Date(fila.due_at as string | Date) : null
  const suyo = deMas.hasta ? new Date(deMas.hasta) : null
  return { ...fila, max_attempts: tope, due_at: cierre && suyo && suyo > cierre ? suyo : fila.due_at }
}

/** Las filas de tareas (con `id`, `max_attempts` y `due_at`) como le tocan a este alumno. Una consulta por llamada. */
export async function conIntentosDeMas<T extends Ventana>(filas: T[], userId: string): Promise<T[]> {
  if (filas.length === 0 || !(await tieneLa089())) return filas
  const dados = (await sql`
    SELECT assignment_id, cuantos, hasta FROM intentos_de_mas WHERE user_id = ${userId} AND assignment_id = ANY(${filas.map((f) => Number(f.id))}::int[])
  `) as { assignment_id: number; cuantos: number; hasta: Date | string | null }[]
  if (dados.length === 0) return filas
  const porTarea = new Map(dados.map((d) => [Number(d.assignment_id), d]))
  return filas.map((f) => conLoDeMas(f, porTarea.get(Number(f.id))))
}
