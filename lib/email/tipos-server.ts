import { sql } from '@/lib/db'

/**
 * Tanda AY · La válvula de la migración 065: ¿el CHECK de `mails_enviados.tipo`
 * acepta este tipo? Los tipos nuevos (resumen_lunes, invitado_sin_entrar,
 * examen_cerca, alerta_gasto) no se mandan hasta que la 065 los habilite: así no
 * dependemos de que el INSERT falle (`error_interno`).
 *
 * Se lee la definición del CHECK una vez y se recuerda: el sí para siempre, el
 * no unos minutos (la migración puede correr) y un fallo de la consulta, unos segundos.
 */

export const TIPOS_QUE_PIDEN_LA_065 = ['resumen_lunes', 'invitado_sin_entrar', 'examen_cerca', 'alerta_gasto'] as const

export const pideLa065 = (tipo: string): boolean => (TIPOS_QUE_PIDEN_LA_065 as readonly string[]).includes(tipo)

/** Los tipos que nombra una definición de CHECK (`pg_get_constraintdef`). */
export function tiposDeLaDefinicion(definicion: string): string[] {
  return [...definicion.matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1])
}

let aceptados: Set<string> | null = null
let hastaCuando = 0
const RECORDAR_EL_NO_MS = 5 * 60 * 1000
const RECORDAR_EL_FALLO_MS = 10 * 1000

export async function elCheckAceptaElTipo(tipo: string, ahora: number = Date.now()): Promise<boolean> {
  if (!pideLa065(tipo)) return true
  if (aceptados && ahora < hastaCuando) return aceptados.has(tipo)
  try {
    const filas = (await sql`
      SELECT pg_get_constraintdef(c.oid) AS definicion
      FROM pg_constraint c
      WHERE c.conrelid = to_regclass('mails_enviados') AND c.contype = 'c' AND pg_get_constraintdef(c.oid) LIKE '%tipo%'
    `) as { definicion: string }[]
    // Un tipo vale si TODOS los CHECK que nombran tipos lo aceptan (durante la 065 conviven el viejo y el nuevo).
    const listas = filas.map((f) => tiposDeLaDefinicion(String(f.definicion))).filter((l) => l.length > 0)
    aceptados = new Set(listas.length === 0 ? [] : listas[0].filter((t) => listas.every((l) => l.includes(t))))
    // Con la 065 aplicada (nombra todos los tipos nuevos), se recuerda para siempre; si no, unos minutos.
    hastaCuando = TIPOS_QUE_PIDEN_LA_065.every((t) => aceptados!.has(t)) ? Number.POSITIVE_INFINITY : ahora + RECORDAR_EL_NO_MS
    return aceptados.has(tipo)
  } catch (error) {
    console.warn('[mails] no se pudo leer el CHECK de mails_enviados.tipo:', error instanceof Error ? error.message : 'error')
    aceptados = new Set()
    hastaCuando = ahora + RECORDAR_EL_FALLO_MS
    return false
  }
}

/** Para los tests: olvidar lo leído. */
export function olvidarElCheckDeMails(): void {
  aceptados = null
  hastaCuando = 0
}
