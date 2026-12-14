/**
 * LS94 · Seguimiento en vivo, la parte que sólo corre en el SERVIDOR: arma las filas con lo que cada alumno vio.
 *
 * Vive aparte de `lib/en-vivo.ts` porque lee las respuestas contra `preguntaParaElAlumno`, que baraja con una HMAC de
 * `node:crypto` y el secreto del servidor: si estuviera en `en-vivo.ts`, el panel del docente (cliente) bajaría ese
 * código al navegador. Lo único que el cliente necesita está en `en-vivo.ts` (estados, tiempos, conteos).
 */
import type { Question } from '@/lib/types'
import { preguntaParaElAlumno } from '@/lib/pregunta-alumno'
import { MINUTOS_PARA_DEJAR_A_MEDIAS, TR, cortar, ordenDelAlumno, type CasillaEnVivo, type EntradaDeEnVivo, type EstadoDeAlumno, type FilaEnVivo } from '@/lib/en-vivo'

/**
 * La respuesta del alumno en palabras, tal como la vio él: `selectionAlumno` es
 * una selección hecha sobre la pregunta del alumno (con los pasos y las palabras
 * barajados), así que se lee contra `preguntaParaElAlumno`, no contra la completa.
 * `null` si no hay nada que mostrar.
 */
export function textoDeLaRespuesta(pregunta: Question, seleccion: unknown): string | null {
  if (!seleccion || typeof seleccion !== 'object') return null
  const q = preguntaParaElAlumno(pregunta) as Question & Record<string, unknown>
  const s = seleccion as { type?: unknown; value?: unknown; texto?: unknown }
  const valor = s.value
  const opcion = (i: unknown) => (typeof i === 'number' && Array.isArray(q.options) ? String((q.options as string[])[i] ?? '') : '')
  let texto: string | null = null
  switch (s.type) {
    case 'multiple_choice':
    case 'missing_word':
      texto = opcion(valor) || null
      break
    case 'true_false':
      texto = valor === true ? TR.verdadero : valor === false ? TR.falso : null
      break
    case 'numeric':
    case 'calculated':
      texto = typeof s.texto === 'string' && s.texto.trim() ? s.texto.trim() : typeof valor === 'number' ? String(valor) : null
      break
    case 'short_answer':
    case 'essay':
      texto = typeof valor === 'string' && valor.trim() ? valor.trim() : null
      break
    case 'multiple_response':
      texto = Array.isArray(valor) ? valor.map(opcion).filter(Boolean).join(', ') || null : null
      break
    case 'matching': {
      const pares = (q.pairs as { left: string }[] | undefined) ?? []
      texto = Array.isArray(valor) ? valor.map((v, i) => `${pares[i]?.left ?? i + 1} → ${v ?? TR.vacio}`).join(' · ') : null
      break
    }
    case 'ordering': {
      const items = (q.items as string[] | undefined) ?? []
      texto = Array.isArray(valor) ? valor.map((i) => (typeof i === 'number' ? items[i] ?? '' : '')).filter(Boolean).join(' → ') || null : null
      break
    }
    case 'gapselect':
    case 'ddwtos': {
      const palabras = (q.choices as string[] | undefined) ?? []
      texto = Array.isArray(valor) ? valor.map((i, n) => `(${n + 1}) ${typeof i === 'number' ? palabras[i] ?? TR.vacio : TR.vacio}`).join(' · ') : null
      break
    }
  }
  return texto ? cortar(texto) : null
}

/**
 * AO7 · La respuesta correcta en palabras, sólo para el docente (esta lectura es
 * de él). Se lee contra la pregunta completa, no la del alumno. `null` si no
 * hay una única correcta que mostrar (ensayo, huecos).
 */
export function textoDeLaCorrecta(pregunta: Question): string | null {
  const q = pregunta as Question & Record<string, unknown>
  const opcion = (i: unknown) => (typeof i === 'number' && Array.isArray(q.options) ? String((q.options as string[])[i] ?? '') : '')
  let texto: string | null = null
  switch (pregunta.type) {
    case 'multiple_choice':
    case 'missing_word':
      texto = opcion(q.correctAnswer) || null
      break
    case 'true_false':
      texto = q.correctAnswer === true ? TR.verdadero : q.correctAnswer === false ? TR.falso : null
      break
    case 'numeric':
    case 'calculated':
      texto = typeof q.correctAnswer === 'number' ? String(q.correctAnswer) : null
      break
    case 'short_answer':
      texto = Array.isArray(q.acceptedAnswers) ? (q.acceptedAnswers as string[]).filter(Boolean).slice(0, 3).join(' / ') || null : null
      break
    case 'multiple_response':
      texto = Array.isArray(q.correctAnswers) ? (q.correctAnswers as number[]).map(opcion).filter(Boolean).join(', ') || null : null
      break
    case 'matching':
      texto = Array.isArray(q.pairs) ? (q.pairs as { left: string; right: string }[]).map((p) => `${p.left} → ${p.right}`).join(' · ') || null : null
      break
    case 'ordering':
      texto = Array.isArray(q.items) ? (q.items as string[]).join(' → ') || null : null
      break
  }
  return texto ? cortar(texto) : null
}

const masReciente = (a: string | null, b: string | null) => (a === null ? b : b === null ? a : a >= b ? a : b)

/**
 * La fila de cada alumno. Un alumno «rindiendo» tiene filas del intento en
 * curso; «terminó» si sólo tiene las de un intento ya guardado; «sin empezar» si
 * no tiene ninguna ni intentos. En un diagnóstico nunca hay ✓/✗.
 */
export function armarFilas({ preguntas, tipo, alumnos, reveladas, progreso, pistas = [], ahora = Date.now() }: EntradaDeEnVivo): FilaEnVivo[] {
  const ordenadas = ordenDelAlumno(preguntas)
  return alumnos.map((alumno) => {
    const suyasR = reveladas.filter((r) => r.userId === alumno.userId)
    const suyasP = progreso.filter((p) => p.userId === alumno.userId)
    const enCurso = alumno.intentosGuardados + 1
    const claves = [...suyasR.map((r) => r.intentoClave), ...suyasP.map((p) => p.intentoClave)]
    const hayEnCurso = claves.includes(enCurso)
    const intento = hayEnCurso ? enCurso : claves.length > 0 ? Math.max(...claves) : alumno.intentosGuardados > 0 ? alumno.intentosGuardados : null

    if (intento === null) {
      return { userId: alumno.userId, nombre: alumno.nombre, estado: 'sin_empezar', intento: null, casillas: [], abierta: null, ultimaActividad: null }
    }

    const rev = new Map(suyasR.filter((r) => r.intentoClave === intento).map((r) => [r.questionId, r]))
    const conPista = new Set(pistas.filter((x) => x.userId === alumno.userId && x.intentoClave === intento).map((x) => x.questionId))
    const prog = new Map(suyasP.filter((p) => p.intentoClave === intento).map((p) => [p.questionId, p]))
    const estado: EstadoDeAlumno = hayEnCurso ? 'rindiendo' : 'termino'

    let abierta: FilaEnVivo['abierta'] = null
    let ultima: string | null = null
    const casillas: CasillaEnVivo[] = []
    for (const [i, q] of ordenadas.entries()) {
      const r = rev.get(q.id)
      const p = prog.get(q.id)
      const respondida = Boolean(r) || Boolean(p?.respondida)
      if (p) ultima = masReciente(ultima, p.actualizadaEl)
      if (r) ultima = masReciente(ultima, r.creadoEl)
      if (p && !respondida && hayEnCurso && (abierta === null || p.abiertaDesde > abierta.desde)) abierta = { numero: i + 1, desde: p.abiertaDesde }
      // Lo que quedó fijado en la 057 vale más que el latido (es la primera respuesta, ya corregida).
      casillas.push({
        numero: i + 1,
        id: q.id,
        estado: respondida ? 'respondida' : 'sin_responder',
        acierto: tipo === 'tarea' && r ? r.isCorrect : null,
        respuesta: textoDeLaRespuesta(q, r ? r.seleccion : p?.respondida ? p.respuesta : null),
        correcta: tipo === 'tarea' ? textoDeLaCorrecta(q) : null,
        pidioPista: conPista.has(q.id),
      })
    }
    if (abierta !== null) casillas[abierta.numero - 1] = { ...casillas[abierta.numero - 1], estado: 'abierta' }
    const parada = estado === 'rindiendo' && ultima !== null && ahora - new Date(ultima).getTime() > MINUTOS_PARA_DEJAR_A_MEDIAS * 60_000
    return { userId: alumno.userId, nombre: alumno.nombre, estado: parada ? 'a_medias' : estado, intento, casillas, abierta: parada ? null : abierta, ultimaActividad: ultima }
  })
}

