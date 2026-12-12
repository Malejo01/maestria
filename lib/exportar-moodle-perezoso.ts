import type { TeacherQuiz } from '@/lib/types'
import type { FormatoMoodle } from '@/lib/moodle-xml'

/**
 * LS346 · Exportar a Moodle desde el navegador sin cargar el exportador (~70 KB de fuente: GIFT, XML,
 * validador, gráficos) con la pantalla. Se baja recién al tocar «Exportar»; hace lo mismo que
 * `exportarParaMoodle`: devuelve el nombre del archivo y, si falla, el error le llega a quien lo pidió.
 */
export async function exportarParaMoodleAlPedirlo(quiz: TeacherQuiz, formato: FormatoMoodle): Promise<string> {
  const { exportarParaMoodle } = await import('@/lib/moodle-xml')
  return exportarParaMoodle(quiz, formato)
}
