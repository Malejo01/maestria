import { cookies } from 'next/headers'
import { sql } from '@/lib/db'
import { tieneMateriasPersonales } from '@/lib/autodidacta-server'
import { captureRouteFailure } from '@/lib/observability'
import { codificarContexto, contextoDelAlumno, COOKIE_CONTEXTO_ALUMNO, OPCIONES_COOKIE_CONTEXTO, type ContextoAlumno } from '@/lib/contexto-alumno'

/** BJ3 · ¿Pertenece a algún grupo activo? Un EXISTS. */
async function tieneGrupos(userId: string): Promise<boolean> {
  const [fila] = (await sql`
    SELECT EXISTS (SELECT 1 FROM classroom_members WHERE user_id = ${userId} AND status = 'active') AS tiene
  `) as { tiene: boolean }[]
  return Boolean(fila?.tiene)
}

/** Lo que tiene hoy el alumno: dos EXISTS (la materia, con su válvula si falta la migración). Lanza si la base falla. */
export async function calcularContextoAlumno(userId: string): Promise<ContextoAlumno> {
  const [grupos, materias] = await Promise.all([tieneGrupos(userId), tieneMateriasPersonales(userId)])
  return contextoDelAlumno({ grupos, materias })
}

/**
 * Recalcula y guarda la cookie de contexto. Sólo desde route handlers (los Server Components no escriben cookies).
 * Nunca rompe la ruta que la llama: si falla, la barra queda como estaba.
 */
export async function escribirContextoDelAlumno(userId: string): Promise<ContextoAlumno | null> {
  try {
    const contexto = await calcularContextoAlumno(userId)
    ;(await cookies()).set(COOKIE_CONTEXTO_ALUMNO, codificarContexto(userId, contexto), OPCIONES_COOKIE_CONTEXTO)
    return contexto
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'contexto-alumno', operation: 'escribir' })
    return null
  }
}
