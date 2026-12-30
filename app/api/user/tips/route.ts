import { ERRORES_DE_RUTA, ERRORES_API } from '@/lib/textos'
import { errorParaLog } from '@/lib/log-seguro'
import { captureRouteFailure } from '@/lib/observability'
import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { getViewer } from '@/lib/auth-session'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { LARGOS_DEL_PEDIDO, textoDentroDelLargo } from '@/lib/datos-del-pedido'
import { esIdDeLaBase } from '@/lib/id-valido'
import { esPreguntaQueNoCuenta } from '@/lib/no-contar-server'
import { esPantallaDeQuienPide } from '@/lib/duenio-del-pedido-server'
import { CODIGO_DE_OTRA_CUENTA } from '@/lib/resultado-del-cliente'

export async function GET() {
  try {
    const viewer = await getViewer()
    const userId = viewer && !viewer.isGuest ? viewer.id : null

    if (!userId) {
      return NextResponse.json({ tips: [] })
    }

    const rows = await sql`
      SELECT 
        id,
        user_id AS "userId",
        subject,
        topic_id AS "topicId",
        topic_name AS "topicName",
        misconception_type AS "misconceptionType",
        tip,
        resolved,
        created_at AS "createdAt"
      FROM student_misconceptions
      WHERE user_id = ${userId}
        AND tip <> ''
      ORDER BY created_at DESC
    `

    return NextResponse.json({ tips: rows })
  } catch (error) {
    console.error('[GET /api/user/tips] Error:', errorParaLog(error))
    captureRouteFailure(error, { endpoint: '/api/user/tips', operation: 'GET' })
    // EQJ2: con una lista vacía, la pantalla decía «Todavía no tenés consejos» a quien sí tiene.
    return NextResponse.json({ error: ERRORES_API.noPudimosCargarLosDatos }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const viewer = await getViewer()
    const userId = viewer && !viewer.isGuest ? viewer.id : null

    const body = await leerCuerpoJson(req)
    if (!body) return pedidoIlegible()
    const { subject, topicId, topicName, misconceptionType, tip } = body

    if (!subject || !topicName || !tip) {
      return NextResponse.json({ error: ERRORES_API.faltanDatosRevisaYProbaDe }, { status: 400 })
    }
    // LS280: son textos y tienen tope (un apunte vuelve a entrar al prompt de «A reforzar»). Un número o un objeto, o un
    // texto desmedido, es un 400: no se guarda ni se devuelve.
    if (
      !textoDentroDelLargo(subject, LARGOS_DEL_PEDIDO.tema) || typeof subject !== 'string' ||
      !textoDentroDelLargo(topicName, LARGOS_DEL_PEDIDO.tema) || typeof topicName !== 'string' ||
      !textoDentroDelLargo(topicId, LARGOS_DEL_PEDIDO.tema) ||
      !textoDentroDelLargo(misconceptionType, LARGOS_DEL_PEDIDO.tema) ||
      !textoDentroDelLargo(tip, LARGOS_DEL_PEDIDO.contexto) || typeof tip !== 'string'
    ) {
      return NextResponse.json({ error: ERRORES_API.noEntendimosEso }, { status: 400 })
    }

    if (!userId) {
      // For guest/offline mode, echo back payload for local Zustand store persistence
      return NextResponse.json({
        tip: {
          id: Date.now(),
          subject,
          topicId: topicId || topicName.toLowerCase().replace(/\s+/g, '-'),
          topicName,
          misconceptionType: misconceptionType || 'Confusión conceptual',
          tip,
          resolved: false,
          createdAt: new Date().toISOString(),
        }
      })
    }

    // EQC6.6: el apunte de una pantalla que quedó de otra persona no entra en la cuenta de quien está ahora.
    if (!(await esPantallaDeQuienPide(body.duenio, userId))) {
      return NextResponse.json({ error: ERRORES_API.entroOtraPersona, codigo: CODIGO_DE_OTRA_CUENTA }, { status: 409 })
    }

    // EQE5.2: una pregunta que la docente sacó de la cuenta no suma a «A reforzar».
    if (esIdDeLaBase(body.assignmentId) && typeof body.questionId === 'string' && (await esPreguntaQueNoCuenta(body.assignmentId, body.questionId))) {
      return NextResponse.json({ tip: null })
    }

    const safeTopicId = topicId || topicName.toLowerCase().replace(/\s+/g, '-')
    const safeMisconception = misconceptionType || 'Confusión conceptual detectada'

    const rows = await sql`
      INSERT INTO student_misconceptions (
        user_id, subject, topic_id, topic_name, misconception_type, tip
      ) VALUES (
        ${userId}, ${subject}, ${safeTopicId}, ${topicName}, ${safeMisconception}, ${tip}
      )
      RETURNING 
        id,
        user_id AS "userId",
        subject,
        topic_id AS "topicId",
        topic_name AS "topicName",
        misconception_type AS "misconceptionType",
        tip,
        resolved,
        created_at AS "createdAt"
    `

    return NextResponse.json({ tip: rows[0] })
  } catch (error: unknown) {
    console.error('[POST /api/user/tips] Error:', errorParaLog(error))
    captureRouteFailure(error, { endpoint: '/api/user/tips', operation: 'POST' })
    return NextResponse.json({ error: ERRORES_DE_RUTA.apunte }, { status: 500 })
  }
}
