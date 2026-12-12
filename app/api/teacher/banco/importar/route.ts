import { NextResponse } from 'next/server'
import { ID_MAXIMO_DE_LA_BASE } from '@/lib/id-valido'
import { z } from 'zod'
import { getTeacherViewer } from '@/lib/auth-session'
import { sql } from '@/lib/db'
import { huellaDePregunta } from '@/lib/banco-huella'
import { validarPregunta } from '@/lib/banco-guardadas'
import { guardarEnElBanco, materiaDe, tieneLa061 } from '@/lib/banco-guardadas-server'
import { clasificar, MAXIMO_POR_PEDIDO } from '@/lib/importar-al-banco'
import { captureRouteFailure } from '@/lib/observability'
import { IMPORTAR_MOODLE as T } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * BB2 · Importar de Moodle al banco (AP3, migración 061).
 *   POST `{ preguntas: [{ numero, nombre, tipo, pregunta }], materiaId?, confirmar }`
 *     confirmar = false → la vista previa: qué es nueva, repetida (huella del banco) o inválida, por pregunta.
 *     confirmar = true  → guarda las nuevas (idempotente) y devuelve lo mismo, más cuántas se guardaron.
 * Todo se vuelve a validar acá: lo que mande el navegador no se da por bueno. Sin la 061, 503 (la válvula).
 * Al guardar, la materia es obligatoria y tiene que ser del docente (400 sin ella, 404 si no existe o es ajena).
 */
const cuerpo = z.object({
  preguntas: z.array(z.object({ numero: z.number().int().positive(), nombre: z.string().max(200), tipo: z.string().max(60), pregunta: z.unknown() })).max(MAXIMO_POR_PEDIDO),
  materiaId: z.number().int().positive().max(ID_MAXIMO_DE_LA_BASE).optional().nullable(),
  confirmar: z.boolean().default(false),
})

/** Lo más que pesa un pedido (100 preguntas de Moodle caben de sobra). */
const MAXIMO_BYTES_DEL_PEDIDO = 3 * 1024 * 1024

export async function POST(req: Request) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: 'No tenés permiso para hacer esto.' }, { status: 401 })
  const largo = Number(req.headers.get('content-length'))
  if (Number.isFinite(largo) && largo > MAXIMO_BYTES_DEL_PEDIDO) return NextResponse.json({ error: 'El pedido es demasiado grande.' }, { status: 413 })
  // LS286: el content-length puede faltar (chunked) o mentir: el tope también vale sobre lo que se leyó de verdad.
  // LS296: en bytes, no en caracteres (con acentos o emojis, un texto de 2 M de caracteres pesa más de 3 MB).
  const crudo = await req.text().catch(() => '')
  if (Buffer.byteLength(crudo, 'utf8') > MAXIMO_BYTES_DEL_PEDIDO) return NextResponse.json({ error: 'El pedido es demasiado grande.' }, { status: 413 })
  let leido: unknown = null
  try {
    leido = JSON.parse(crudo)
  } catch {
    leido = null
  }
  const datos = cuerpo.safeParse(leido)
  if (!datos.success) return NextResponse.json({ error: 'No pudimos entender el pedido. Recargá la pantalla y probá de nuevo.' }, { status: 400 })
  // Para guardar hace falta una materia: se corta antes de tocar la base (la pantalla ya la exige; el servidor también).
  if (datos.data.confirmar && !datos.data.materiaId) return NextResponse.json({ error: T.banco.sinMateria }, { status: 400 })
  try {
    if (!(await tieneLa061())) return NextResponse.json({ error: T.banco.noDisponible }, { status: 503 })
    const { preguntas, materiaId, confirmar } = datos.data
    const huellas = preguntas.flatMap((p) => {
      const v = validarPregunta(p.pregunta)
      return v ? [huellaDePregunta(v)] : []
    })
    const filas = huellas.length
      ? ((await sql`SELECT huella FROM banco_guardadas WHERE teacher_id = ${teacher.id} AND huella = ANY(${huellas})`) as { huella: string }[])
      : []
    const { items, nuevas } = clasificar(
      preguntas.map((p) => ({ ...p, pregunta: p.pregunta as Record<string, unknown> })),
      validarPregunta,
      huellaDePregunta,
      new Set(filas.map((f) => f.huella)),
    )
    if (!confirmar) return NextResponse.json({ items, guardadas: 0 })

    // Se resuelve y valida contra el docente una sola vez: una que no existe o es ajena no guarda nada.
    const resuelta = await materiaDe(teacher.id, { materiaId })
    if (resuelta.materiaId === null) return NextResponse.json({ error: T.banco.materiaAjena }, { status: 404 })
    let guardadas = 0
    let tope = false
    for (const n of nuevas) {
      const r = await guardarEnElBanco(teacher.id, n.pregunta, { resuelta })
      if (!r.ok) {
        tope = true
        break
      }
      if (!r.yaEstaba) guardadas += 1
    }
    return NextResponse.json({ items, guardadas, tope })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/banco/importar', operation: 'POST' })
    return NextResponse.json({ error: 'No pudimos importar al banco. Probá de nuevo en un momento.' }, { status: 500 })
  }
}
