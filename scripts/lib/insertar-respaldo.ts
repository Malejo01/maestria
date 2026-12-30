/** La carga de un respaldo en la base (la usa scripts/restaurar-respaldo.ts). Corre dentro de la transacción de quien llama. */
export interface ClienteDeBase {
  query(texto: string, valores?: unknown[]): Promise<{ rows: unknown[] }>
}

/** Cada columna con clave foránea y si puede quedar vacía. */
export const CLAVES_FORANEAS = `
  SELECT c.conrelid::regclass::text AS hija, a.attname AS columna, c.confrelid::regclass::text AS madre, NOT a.attnotnull AS "puedeQuedarVacia"
  FROM pg_constraint c
  JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
  WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace`

/** Inserta las tablas en orden. Devuelve lo que no pudo entrar porque le falta su madre. */
export async function insertarPorVueltas(
  cliente: ClienteDeBase,
  tablas: readonly string[],
  filasDe: Record<string, Record<string, unknown>[]>,
): Promise<{ tabla: string; filas: Record<string, unknown>[] }[]> {
  // Por tandas; lo que choca con una clave de otra tabla (o de sí misma, como users → users) se reintenta después.
  let pendientes: { tabla: string; filas: Record<string, unknown>[] }[] = tablas.map((t) => ({ tabla: t, filas: filasDe[t] }))
  for (let vuelta = 1; vuelta <= 6 && pendientes.length; vuelta++) {
    const siguen: typeof pendientes = []
    for (const { tabla, filas } of pendientes) {
      const quedan: Record<string, unknown>[] = []
      for (let i = 0; i < filas.length; i += 500) {
        const tanda = filas.slice(i, i + 500)
        await cliente.query('SAVEPOINT tanda')
        try {
          await cliente.query(`INSERT INTO "${tabla}" SELECT * FROM json_populate_recordset(NULL::"${tabla}", $1::json) ON CONFLICT DO NOTHING`, [JSON.stringify(tanda)])
          await cliente.query('RELEASE SAVEPOINT tanda')
        } catch (error) {
          await cliente.query('ROLLBACK TO SAVEPOINT tanda')
          if ((error as { code?: string }).code !== '23503') throw error
          // Fila por fila: las que todavía no tienen su madre, para la próxima vuelta.
          for (const fila of tanda) {
            await cliente.query('SAVEPOINT fila')
            try {
              await cliente.query(`INSERT INTO "${tabla}" SELECT * FROM json_populate_recordset(NULL::"${tabla}", $1::json) ON CONFLICT DO NOTHING`, [JSON.stringify([fila])])
              await cliente.query('RELEASE SAVEPOINT fila')
            } catch (e) {
              await cliente.query('ROLLBACK TO SAVEPOINT fila')
              if ((e as { code?: string }).code !== '23503') throw e
              quedan.push(fila)
            }
          }
        }
      }
      if (quedan.length) siguen.push({ tabla, filas: quedan })
    }
    pendientes = siguen
  }
  return pendientes
}
