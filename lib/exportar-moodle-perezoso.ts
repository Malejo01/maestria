import { MENSAJE_CON_UN_PLAN } from '@/lib/planes'
import { ERRORES } from '@/lib/textos'
import type { TeacherQuiz } from '@/lib/types'
import type { FormatoMoodle } from '@/lib/moodle-xml'

/**
 * L59 (K13) · El archivo de Moodle lo arma el servidor, que es quien mira el plan; acá solo se pide y se baja. El exportador
 * (~70 KB, LS346) ya no viaja al navegador. Devuelve el nombre del archivo y, si falla, el error le llega a quien lo pidió.
 */
export async function exportarParaMoodleAlPedirlo(quiz: TeacherQuiz, formato: FormatoMoodle): Promise<string> {
  let respuesta: Response
  try {
    respuesta = await fetch(`/api/teacher/quizzes/${quiz.id}/moodle?formato=${formato}`)
  } catch (error) {
    throw new Error(ERRORES.generico, { cause: error })
  }
  if (respuesta.status === 402) throw new Error(MENSAJE_CON_UN_PLAN)
  const cuerpo = (await respuesta.json().catch(() => null)) as { nombre?: string; contenido?: string; tipo?: string; error?: string } | null
  if (!respuesta.ok || !cuerpo?.nombre || typeof cuerpo.contenido !== 'string') throw new Error(cuerpo?.error || ERRORES.generico)
  const url = URL.createObjectURL(new Blob([cuerpo.contenido], { type: `${cuerpo.tipo};charset=utf-8` }))
  const link = document.createElement('a')
  link.href = url
  link.download = cuerpo.nombre
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
  return cuerpo.nombre
}
