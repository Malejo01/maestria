import { cookies } from 'next/headers'
import { getTeacherViewer } from '@/lib/auth-session'
import type { Modalidad } from '@/lib/modalidad'
import { leerModalidad } from '@/lib/modalidad-server'
import { COOKIE_DE_PERFIL, normalizarPerfil, type PerfilDeInicio } from '@/lib/perfil-de-inicio'

/** El perfil de inicio que viaja en la cookie (AN1), o null (sin cookie o fuera de un pedido). */
export async function inicioDelDocente(): Promise<PerfilDeInicio | null> {
  try {
    return normalizarPerfil((await cookies()).get(COOKIE_DE_PERFIL)?.value)
  } catch {
    return null
  }
}

/**
 * LS170 · Lo que decide cómo se llama el destino de la barra del docente («Alumnos» o «Cursos»): su modalidad y su perfil de inicio.
 * Las pantallas que arman migas lo leen acá para llamarlo igual que la barra. Si algo falla, sin datos (las migas de siempre).
 */
export async function modalidadEInicioDelDocente(): Promise<{ modalidad: Modalidad | null; inicio: PerfilDeInicio | null }> {
  try {
    const docente = await getTeacherViewer()
    const modalidad = docente ? await leerModalidad(docente.id) : null
    const inicio = normalizarPerfil((await cookies()).get(COOKIE_DE_PERFIL)?.value)
    return { modalidad, inicio }
  } catch {
    return { modalidad: null, inicio: null }
  }
}
