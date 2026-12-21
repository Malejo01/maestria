import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/auth-session'
import { leerAutodidacta } from '@/lib/autodidacta-server'
import { escribirContextoDelAlumno } from '@/lib/contexto-alumno-server'
import { crearMateriaDelPrograma, materiaDelProgramaDe } from '@/lib/materia-del-programa-server'
import { captureRouteFailure } from '@/lib/observability'
import { fechaDeRendir, programaDelLink } from '@/lib/preparar-programa'
import { obtenerPublicadoPorSlug } from '@/lib/programas-compartidos-server'
import { PREPARAR } from '@/lib/textos'
import { TOPE_DE_MATERIAS } from '@/lib/tope-de-materias'

export const dynamic = 'force-dynamic'

/**
 * BR2 · POST: el alumno que entró por `/preparar?programa=<slug>` arma su materia de «Me preparo solo» con una COPIA del
 * temario del programa compartido. Sin IA y sin costo. Idempotente: si ya tiene la materia de ese programa, devuelve esa
 * (no se duplica). Hace falta una cuenta (no invitado); la edad no se declara acá (BO2: se pide al pagar el pase).
 *
 * Cuerpo: `{ programa: slug, fechaExamen: 'AAAA-MM-DD' | null, compartir: boolean }`. `compartir` es el consentimiento de BR3.
 */
export async function POST(req: Request) {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) return NextResponse.json({ error: PREPARAR.programa.necesitaCuenta }, { status: 401 })
  const cuerpo = (await req.json().catch(() => null)) as { programa?: unknown; fechaExamen?: unknown; compartir?: unknown } | null
  const slug = programaDelLink(cuerpo?.programa)
  if (!slug) return NextResponse.json({ error: PREPARAR.programa.linkInactivo }, { status: 404 })
  const fecha = fechaDeRendir(cuerpo?.fechaExamen)
  if (!fecha.ok) return NextResponse.json({ error: PREPARAR.programa.fechaInvalida }, { status: 400 })
  try {
    const programa = await obtenerPublicadoPorSlug(slug)
    if (!programa) return NextResponse.json({ error: PREPARAR.programa.linkInactivo }, { status: 404 })
    const yaTiene = await materiaDelProgramaDe(viewer.id, programa.id)
    if (yaTiene !== null) return NextResponse.json({ id: yaTiene, creada: false })
    const estado = await leerAutodidacta(viewer.id)
    if (!estado.disponible) return NextResponse.json({ error: PREPARAR.programa.noDisponible }, { status: 409 })
    // Solo un `true` explícito es un sí: la casilla nunca viene marcada de antemano.
    const materia = await crearMateriaDelPrograma(viewer.id, programa, { fechaExamen: fecha.fecha, compartir: cuerpo?.compartir === true }, { conTope: TOPE_DE_MATERIAS })
    // CQ2: después de `yaTiene`, así volver a una materia que ya tiene sigue andando con el tope lleno.
    if (materia === 'tope') return NextResponse.json({ error: PREPARAR.programa.topeDeMaterias, tope: true }, { status: 409 })
    if (!materia) return NextResponse.json({ error: PREPARAR.programa.linkInactivo }, { status: 404 })
    // BJ3: sin grupos, la barra pasa a «Mis materias».
    if (materia.creada) await escribirContextoDelAlumno(viewer.id)
    return NextResponse.json({ id: materia.id, creada: materia.creada })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/autodidacta/programa', operation: 'POST' })
    return NextResponse.json({ error: PREPARAR.programa.noSePudo }, { status: 500 })
  }
}
