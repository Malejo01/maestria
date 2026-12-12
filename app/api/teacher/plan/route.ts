import { NextResponse } from 'next/server'
import { getTeacherViewer } from '@/lib/auth-session'
import { planDelPanel } from '@/lib/plan-del-panel-server'
import { iniciarPrueba } from '@/lib/planes-server'

export const dynamic = 'force-dynamic'

/**
 * GET /api/teacher/plan — el plan del docente que mira el panel: estado,
 * alumnos contados (invitados incluidos), cupo, vencimiento y si le falta ver
 * el aviso de la prueba. Con la 026 sin correr, o para la cuenta exenta,
 * devuelve `exento` y la UI no muestra nada. La lectura es la misma que usa la
 * página del docente en el servidor (lib/plan-del-panel-server.ts).
 */
export async function GET() {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: 'Esto es solo para docentes. Entrá con tu cuenta de docente.' }, { status: 403 })

  // La válvula está adentro: un error leyendo el plan nunca cierra el panel.
  return NextResponse.json(await planDelPanel(teacher.id, teacher.email))
}

/**
 * POST /api/teacher/plan — { accion: 'empezar-prueba' }
 *
 * G2: el docente vio el aviso. Arranca la prueba de 30 días si todavía no
 * arrancó; si ya arrancó, o es la cuenta exenta, o la 026 no corrió, no hace
 * nada y responde igual. Por eso el aviso aparece una vez y no dos.
 */
export async function POST(req: Request) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: 'Esto es solo para docentes. Entrá con tu cuenta de docente.' }, { status: 403 })

  const body = await req.json().catch(() => null)
  if (body?.accion !== 'empezar-prueba') {
    return NextResponse.json({ error: 'No reconocemos esa acción.' }, { status: 400 })
  }
  const arranco = await iniciarPrueba(teacher.id, teacher.email)
  return NextResponse.json({ arranco })
}
