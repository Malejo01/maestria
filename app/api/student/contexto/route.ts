import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/auth-session'
import { escribirContextoDelAlumno } from '@/lib/contexto-alumno-server'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * BJ3 · POST: recalcula la cookie de contexto del alumno (grupos / materias / nada) y la guarda. La pide una sola
 * vez el navegador que todavía no la tiene (cuenta que ya existía, otra cuenta en el mismo navegador). Sólo
 * cambia la etiqueta de la primera entrada de la barra: no toca ningún permiso. El invitado no tiene este dato.
 */
export async function POST() {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  // Sólo el alumno tiene este dato (el docente y quien no eligió rol no): sin tope propio, la pide una vez por pestaña desde el cliente y son dos EXISTS.
  if (viewer.role !== 'ALUMNO') return NextResponse.json({ error: ERRORES_API.estaPantallaEsParaAlumnos }, { status: 403 })
  const contexto = await escribirContextoDelAlumno(viewer.id)
  if (!contexto) return NextResponse.json({ error: ERRORES_API.noPudimosCargarLosDatos }, { status: 500 })
  return NextResponse.json({ contexto })
}
