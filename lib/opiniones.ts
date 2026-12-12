/**
 * BR4 · La encuesta de «Me preparo solo»: la parte pura (validar lo que llega, promediar, armar el CSV).
 * Lo que toca la base vive en lib/opiniones-server.ts.
 */
import { neutralizarFormula } from '@/lib/csv-seguro'
export const MOMENTOS = ['segunda_practica', 'post_examen'] as const
export type Momento = (typeof MOMENTOS)[number]
export const RECOMENDARIA = ['si', 'tal_vez', 'no'] as const
export type Recomendaria = (typeof RECOMENDARIA)[number]
export const COMENTARIO_MAX = 500
/** Menos respuestas que esto por materia y no se muestra el promedio (sería la opinión de una o dos personas). */
export const MINIMO_PARA_PROMEDIO = 3
/** Desde cuántas prácticas o TP aparece la tarjeta de la 2.ª práctica. */
export const PRACTICAS_PARA_LA_ENCUESTA = 2

export const esMomento = (v: unknown): v is Momento => typeof v === 'string' && (MOMENTOS as readonly string[]).includes(v)

/** Aparece cuando hizo 2 o más prácticas (los TP cuentan como práctica) y todavía no la contestó ni la cerró. */
export function debeMostrarseLaEncuesta(momento: Momento, practicas: number, yaRespondida: boolean): boolean {
  if (yaRespondida) return false
  return momento === 'post_examen' ? true : practicas >= PRACTICAS_PARA_LA_ENCUESTA
}

export interface OpinionNueva {
  momento: Momento
  /** true: la cerró sin contestar. */
  cerrada: boolean
  puntaje: number | null
  recomendaria: Recomendaria | null
  comentario: string | null
}

/** Valida el cuerpo del pedido. null si no sirve. Cerrar no lleva respuestas; contestar exige el puntaje. */
export function opinionValida(crudo: unknown): OpinionNueva | null {
  if (!crudo || typeof crudo !== 'object') return null
  const c = crudo as Record<string, unknown>
  if (!esMomento(c.momento)) return null
  if (c.cerrada === true) return { momento: c.momento, cerrada: true, puntaje: null, recomendaria: null, comentario: null }
  const puntaje = c.puntaje
  if (typeof puntaje !== 'number' || !Number.isInteger(puntaje) || puntaje < 1 || puntaje > 5) return null
  let recomendaria: Recomendaria | null = null
  if (c.recomendaria !== undefined && c.recomendaria !== null) {
    if (c.momento !== 'segunda_practica' || !(RECOMENDARIA as readonly unknown[]).includes(c.recomendaria)) return null
    recomendaria = c.recomendaria as Recomendaria
  }
  let comentario: string | null = null
  if (c.comentario !== undefined && c.comentario !== null) {
    if (typeof c.comentario !== 'string') return null
    const limpio = c.comentario.trim()
    if (limpio.length > COMENTARIO_MAX) return null
    comentario = limpio === '' ? null : limpio
  }
  return { momento: c.momento, cerrada: false, puntaje, recomendaria, comentario }
}

export interface FilaDeOpinion {
  materia: string
  momento: Momento
  puntaje: number | null
  recomendaria: Recomendaria | null
  comentario: string | null
  cerrada: boolean
  /** ISO. */
  fecha: string
  /** Nombre del alumno; solo se muestra si decidieron compartirlo (BR3, ver `nombreVisible`). */
  alumno: string | null
  alumnoId: string
  materiaId: number
}

/**
 * ¿Se muestra el nombre del alumno? Lo decide una función que BR3 conecta al consentimiento de
 * «compartir mi progreso». Por defecto (sin consentimiento conocido) no se muestra: queda anónimo.
 */
export type DecideNombre = (alumnoId: string, materiaId: number) => boolean
export const NUNCA_EL_NOMBRE: DecideNombre = () => false

export function nombreVisible(fila: Pick<FilaDeOpinion, 'alumno' | 'alumnoId' | 'materiaId'>, decide: DecideNombre = NUNCA_EL_NOMBRE): string | null {
  return fila.alumno && decide(fila.alumnoId, fila.materiaId) ? fila.alumno : null
}

const promedio = (xs: number[]): number | null => (xs.length === 0 ? null : Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10)

export interface ResumenDeOpiniones {
  /** Promedio (1 decimal) por pregunta; null si contestaron menos de `MINIMO_PARA_PROMEDIO` (BR10b). */
  porPregunta: { sirvio: number | null; ayudoAPrepararse: number | null }
  recomendaria: Record<Recomendaria, number>
  /** BR10: cuántas personas contestaron cada pregunta. */
  respuestasPorPregunta: { sirvio: number; ayudoAPrepararse: number }
  contestadas: number
  cerradas: number
  /** Cada promedio es null con menos de `MINIMO_PARA_PROMEDIO` respuestas DE ESA pregunta; `respuestasSirvio` y `respuestasAyudo` dicen cuántas fueron. */
  porMateria: { materia: string; sirvio: number | null; ayudoAPrepararse: number | null; respuestasSirvio: number; respuestasAyudo: number; contestadas: number; pocas: boolean }[]
}

export function resumirOpiniones(filas: FilaDeOpinion[]): ResumenDeOpiniones {
  const contestadas = filas.filter((f) => !f.cerrada && f.puntaje != null)
  // Un promedio de una o dos personas es la opinión de esas personas: por pregunta, no sobre el total.
  const de = (m: Momento, fs: FilaDeOpinion[]) => {
    const puntajes = fs.filter((f) => f.momento === m).map((f) => f.puntaje as number)
    return puntajes.length < MINIMO_PARA_PROMEDIO ? null : promedio(puntajes)
  }
  const cuantas = (m: Momento, fs: FilaDeOpinion[]) => fs.filter((f) => f.momento === m).length
  const recomendaria: Record<Recomendaria, number> = { si: 0, tal_vez: 0, no: 0 }
  for (const f of contestadas) if (f.recomendaria) recomendaria[f.recomendaria]++
  const materias = [...new Set(contestadas.map((f) => f.materia))].sort((a, b) => a.localeCompare(b, 'es'))
  return {
    porPregunta: { sirvio: de('segunda_practica', contestadas), ayudoAPrepararse: de('post_examen', contestadas) },
    recomendaria,
    respuestasPorPregunta: {
      sirvio: cuantas('segunda_practica', contestadas),
      ayudoAPrepararse: cuantas('post_examen', contestadas),
    },
    contestadas: contestadas.length,
    cerradas: filas.length - contestadas.length,
    porMateria: materias.map((materia) => {
      const fs = contestadas.filter((f) => f.materia === materia)
      const pocas = fs.length < MINIMO_PARA_PROMEDIO
      return {
        materia,
        sirvio: de('segunda_practica', fs),
        ayudoAPrepararse: de('post_examen', fs),
        respuestasSirvio: cuantas('segunda_practica', fs),
        respuestasAyudo: cuantas('post_examen', fs),
        contestadas: fs.length,
        pocas,
      }
    }),
  }
}

/** Una celda de CSV: comillas dobles escapadas y, contra las fórmulas de planilla, un apóstrofo delante de = + - @. */
export function celdaCsv(valor: string | number | null): string {
  if (valor === null) return ''
  let s = String(valor)
  s = neutralizarFormula(s)
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function opinionesACsv(filas: FilaDeOpinion[], decide: DecideNombre = NUNCA_EL_NOMBRE): string {
  const cab = ['fecha', 'materia', 'momento', 'puntaje', 'recomendaria', 'comentario', 'alumno']
  const lineas = filas
    .filter((f) => !f.cerrada)
    .map((f) => [f.fecha.slice(0, 10), f.materia, f.momento, f.puntaje, f.recomendaria, f.comentario, nombreVisible(f, decide)].map(celdaCsv).join(';'))
  // BOM y «;» para que Excel en es-AR lo abra con tildes y en columnas.
  return '\uFEFF' + [cab.join(';'), ...lineas].join('\r\n') + '\r\n'
}
