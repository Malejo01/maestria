import type { AiSdkUsage } from '@/lib/ai-usage'
import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { guardAiCall } from '@/lib/ai-guard'
import { getTeacherViewer } from '@/lib/auth-session'
import { sql } from '@/lib/db'
import { candidatasDe, firmaCoincide, MIMES_DEL_EXAMEN, PESO_MAXIMO_EXAMEN_BYTES, temasDeLasUnidades } from '@/lib/extraer-preguntas'
import { leerExamen, llamadaDeExtraccion, textoDelExamen } from '@/lib/extraer-preguntas-server'
import { MIME_DOCX, normalizarMimeDePrograma, revisarZip } from '@/lib/lectura-programa'
import { modeloPara } from '@/lib/modelos-ia'
import { captureRouteFailure } from '@/lib/observability'
import { EXAMEN_VIEJO as T } from '@/lib/textos'
import { pedidoDeclaraMasDe } from '@/lib/peso-del-pedido'

export const runtime = 'nodejs'
export const maxDuration = 90

/**
 * BB1 · POST /api/teacher/banco/examen-viejo/leer (multipart: `archivo`, `materiaId`).
 * Lee el examen con la IA (uso `extraer_preguntas`, cupo `extraccion_examen`) y devuelve las
 * preguntas como candidatas editables, con el tema sugerido. No guarda nada.
 */
export async function POST(req: Request) {
  const docente = await getTeacherViewer()
  if (!docente) return NextResponse.json({ error: T.errores.soloDocentes }, { status: 403 })

  // LS381: el pedido que ya declara más de lo que cabe no se junta en memoria.
  if (pedidoDeclaraMasDe(req, PESO_MAXIMO_EXAMEN_BYTES)) return NextResponse.json({ error: T.errores.pesa }, { status: 413 })
  const form = await req.formData().catch(() => null)
  const archivo = form?.get('archivo')
  const materiaId = Number(form?.get('materiaId'))
  if (!(archivo instanceof File) || archivo.size === 0) return NextResponse.json({ error: T.errores.archivo }, { status: 400 })
  if (!esIdDeLaBase(materiaId)) return NextResponse.json({ error: T.errores.materia }, { status: 400 })
  if (archivo.size > PESO_MAXIMO_EXAMEN_BYTES) return NextResponse.json({ error: T.errores.pesa }, { status: 413 })
  const mimeType = normalizarMimeDePrograma(archivo.name, archivo.type)
  if (!MIMES_DEL_EXAMEN.includes(mimeType)) return NextResponse.json({ error: T.errores.archivo }, { status: 415 })
  // Lo ilegible se corta antes del cupo y de la IA: los primeros bytes tienen que ser los del tipo que dice ser.
  const bytes = Buffer.from(await archivo.arrayBuffer())
  if (!firmaCoincide(bytes.subarray(0, 8), mimeType)) return NextResponse.json({ error: T.errores.ilegible }, { status: 422 })
  // LS381: un Word es un zip, y «PK» al principio lo dice cualquier zip (o una bomba): se mira su directorio ANTES del cupo.
  if (mimeType === MIME_DOCX && !revisarZip(bytes).ok) return NextResponse.json({ error: T.errores.ilegible }, { status: 422 })

  const [materia] = (await sql`
    SELECT id, units FROM teacher_programs WHERE id = ${materiaId} AND user_id = ${docente.id} LIMIT 1
  `) as { id: number; units: unknown }[]
  if (!materia) return NextResponse.json({ error: T.errores.materia }, { status: 404 })

  // L26-b: el texto se lee antes del cupo (BI7a). Lo que no se puede leer, o pasa los topes, no abre el uso de IA.
  const leido = await textoDelExamen(bytes, mimeType)
  if (!leido.ok) return NextResponse.json({ error: leido.motivo === 'pdf_grande' ? leido.mensaje : T.errores.ilegible }, { status: 422 })

  const guard = await guardAiCall({ bucket: 'extraccion_examen', uso: 'extraer_preguntas', actor: 'docente' })
  if (!guard.ok) return guard.response

  // LS414: lo que gastó la llamada al modelo, haya salido bien o no.
  let gastado: AiSdkUsage | undefined
  try {
    const temas = temasDeLasUnidades(materia.units)
    const llamar = llamadaDeExtraccion(modeloPara('extraer_preguntas', { alRespaldo: guard.alRespaldo }).modelo, (u) => (gastado = u))
    const r = await leerExamen({ buffer: bytes, mimeType, temas, llamar, leido })
    if (!r.ok) {
      await guard.fail(gastado)
      const [mensaje, estado] = r.motivo === 'pdf_grande' ? [r.mensaje, 422] : r.motivo === 'ilegible' ? [T.errores.ilegible, 422] : r.motivo === 'tiempo' ? [T.errores.tiempo, 504] : [T.errores.sinRespuesta, 502]
      return NextResponse.json({ error: mensaje }, { status: estado })
    }
    await guard.finish(r.usage)
    const { candidatas, salteadas } = candidatasDe(r.salida, temas)
    return NextResponse.json({ candidatas, salteadas, temas })
  } catch (error) {
    await guard.fail(gastado)
    captureRouteFailure(error, { endpoint: '/api/teacher/banco/examen-viejo/leer', operation: 'POST' })
    return NextResponse.json({ error: T.errores.fallo }, { status: 502 })
  }
}
