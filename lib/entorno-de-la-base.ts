import { sql } from '@/lib/db'

/** La marca de la fila `deployment_env`, o `null` si no se puede leer. De esto depende que salgan mails. */
export async function entornoDeLaBase(): Promise<string | null> {
  try {
    const rows = (await sql`SELECT environment FROM deployment_env LIMIT 1`) as { environment: string }[]
    return rows[0]?.environment ?? null
  } catch {
    return null
  }
}
