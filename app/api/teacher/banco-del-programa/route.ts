import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getTeacherViewer } from '@/lib/auth-session'
import { tiposPorDefectoDeLaMateria } from '@/lib/autodidacta'
import { esIdDeLaBase } from '@/lib/id-valido'
import { captureRouteFailure } from '@/lib/observability'
import { claveDeTema } from '@/lib/programas-compartidos-banco'
import {
  bancoEnArmarPrendido,
  MAXIMO_DE_PREGUNTAS_DEL_PEDIDO,
  MAXIMO_DE_PREVIAS_DEL_PEDIDO,
  type RespuestaDelBancoEnArmar,
} from '@/lib/programas-compartidos-banco-armar'
import { enunciadosDeSusTareas, programaDeLaMateriaDeLaDocente, stockParaArmar } from '@/lib/programas-compartidos-banco-armar-server'
import { elegirDelBancoParaLaTarea } from '@/lib/programas-compartidos-banco-elegir'
import { tieneLa080 } from '@/lib/programas-compartidos-banco-server'
import { QUESTION_TYPE_VALUES } from '@/lib/quiz-generation'
import { ERRORES_API } from '@/lib/textos'
import type { QuestionType } from '@/lib/types'

export const dynamic = 'force-dynamic'

const PEDIDO = z.object({
  materiaId: z.number().refine(esIdDeLaBase),
  temas: z.array(z.object({ id: z.string().max(200), name: z.string().max(500) })).max(300),
  tipos: z.array(z.string().refine((t) => (QUESTION_TYPE_VALUES as readonly string[]).includes(t))).max(30),
  cantidad: z.number().int().min(0).max(MAXIMO_DE_PREGUNTAS_DEL_PEDIDO),
  previas: z.array(z.object({ question: z.string().max(5000) })).max(MAXIMO_DE_PREVIAS_DEL_PEDIDO),
})

const responder = (cuerpo: RespuestaDelBancoEnArmar) => NextResponse.json(cuerpo)

/**
 * L11-1 · Las preguntas del banco del programa para una tarea (C327–C333). POST que SOLO LEE: no llama a la IA, no gasta cupo,
 * no escribe y no marca servidas.
 */
export async function POST(req: Request) {
  // Antes que la sesión: con las variables apagadas no se toca la base.
  if (!bancoEnArmarPrendido()) return responder({ disponible: false })
  try {
    const docente = await getTeacherViewer()
    if (!docente) return NextResponse.json({ error: ERRORES_API.sinPermiso }, { status: 401 })
    const leido = PEDIDO.safeParse(await req.json().catch(() => null))
    if (!leido.success) return NextResponse.json({ error: ERRORES_API.revisaLosDatos }, { status: 400 })
    const pedido = leido.data
    if (!(await tieneLa080())) return responder({ disponible: false })
    const materia = await programaDeLaMateriaDeLaDocente(docente.id, pedido.materiaId)
    if (!materia) return responder({ disponible: false })

    // Del cliente solo vale el id del tema: el nombre sale de las unidades de la materia.
    const pedidos = new Set(pedido.temas.map((t) => t.id))
    const temas = materia.unidades.flatMap((u) => u.topics).filter((t) => pedidos.has(t.id)).map((t) => ({ id: t.id, name: t.name }))

    const [stock, deSusTareas] = await Promise.all([
      stockParaArmar(materia.programaId, [...new Set(temas.map((t) => claveDeTema(t.name)))]),
      enunciadosDeSusTareas(docente.id, pedido.materiaId),
    ])
    const tipos = pedido.tipos.length > 0 ? (pedido.tipos as QuestionType[]) : tiposPorDefectoDeLaMateria(materia.area)
    const elegir = (previas: typeof deSusTareas) => elegirDelBancoParaLaTarea({ stock, temas, tipos, cantidad: pedido.cantidad, previas }).preguntas
    const preguntas = elegir([...pedido.previas, ...deSusTareas])
    // C453: si no llega a lo pedido, ¿es porque ya usó algunas? Se compara con no descontar las de sus tareas.
    const usadas = preguntas.length < pedido.cantidad && deSusTareas.length > 0 && elegir(pedido.previas).length > preguntas.length
    return responder({ disponible: true, preguntas, cuantas: preguntas.length, ...(usadas ? { usadas: true as const } : {}) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/banco-del-programa', operation: 'POST' })
    return NextResponse.json({ error: ERRORES_API.noPudimosLeerElBancoProba }, { status: 503 })
  }
}
