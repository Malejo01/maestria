import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { pedidoAutorizado } from '@/lib/respaldo'
import { ERRORES_API } from '@/lib/textos'

export async function POST(req: Request) {
  // LS375: la misma comparación de largo fijo (sin cortar en el primer carácter distinto) que usan los cron.
  if (!pedidoAutorizado(req.headers.get('authorization'), process.env.CRON_SECRET?.trim())) {
    return NextResponse.json({ error: ERRORES_API.sinPermiso }, { status: 401 })
  }

  try {
    const deleted = await sql`
      DELETE FROM teacher_program_uploads
      WHERE expires_at <= NOW()
      RETURNING id
    `

    return NextResponse.json({ deleted: deleted.length })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/programs/cleanup-temp', operation: 'POST' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosLimpiarLosArchivosTemporales },
      { status: 500 }
    )
  }
}
