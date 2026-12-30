/**
 * Mis alumnos: el panel del docente organizado por personas.
 *
 * Un profesor particular tiene ocho alumnos y cada uno prepara algo distinto;
 * la unidad mental es la persona, no la materia. Este módulo toma lo que hay
 * en la base —miembros de sus grupos, invitaciones, intentos— y arma UNA fila
 * por persona, cruzando grupos.
 *
 * Es la parte pura: reglas y cuentas, con tests. Las consultas están en
 * lib/alumnos-docente-server.ts.
 *
 * ─── De dónde sale "cómo le va en un tema" ───────────────────────────────────
 * La CLAVE es `quiz_attempts.topics[]`, los temas que se eligieron al armar el
 * cuestionario: nombres del temario, estables. `quiz_answers.topic_name` lo
 * escribe la IA pregunta por pregunta (358 valores distintos en 1.680
 * respuestas), así que sólo sirve para REPARTIR las respuestas entre los temas
 * del intento (`temasDeIntentos`, AU6a), nunca como clave. Tampoco
 * `student_misconceptions.topic_id`, ni `topic_mastery` (sólo escribe cuando el
 * alumno aprueba).
 *
 * Hasta AU6a la cuenta era por intento: un intento de tres temas con 7 de 10
 * le sumaba «7 de 10» a los tres y la ficha mentía. Ahora cada tema cuenta sus
 * respuestas; sólo los intentos viejos sin tema por respuesta usan el total.
 */

import { FICHA_ALUMNO } from '@/lib/textos'
import { diaEnAR } from '@/lib/fecha-ar'
import { armarOrigen, type OrigenDelTema } from '@/lib/origen-del-tema'
import { normalizarTema, ubicarRespuesta } from '@/lib/a-reforzar'

/** Los tres estados del chip de tema (design-reference/sistema/componentes/ChipTema). */
export type EstadoTema = 'dominado' | 'flojo' | 'sin_datos'

/**
 * Con menos respuestas calificadas que esto, el tema está "sin datos". Un tema
 * que el alumno casi no practicó no se pinta de naranja: le haría creer al
 * docente que hay un problema donde sólo hay silencio.
 *
 * Cinco alcanzan para SOSPECHAR que un tema está flojo: el costo de equivocarse
 * es mandar una tarea de más.
 */
export const RESPUESTAS_PARA_FLOJO = 5

/**
 * Para AFIRMAR que un tema está dominado hacen falta más. Con cinco respuestas,
 * cuatro aciertos son un 80 % que puede ser una buena tarde; y el costo de
 * equivocarse acá es el caro: el docente deja de mirar un tema que no estaba.
 * Hasta el 16/11/2026 las dos cosas se decidían con la misma cantidad.
 *
 * Entre las dos (5 a 7 respuestas, y le va bien) el tema sigue "sin datos":
 * todavía no se puede decir ninguna de las dos cosas.
 */
export const RESPUESTAS_PARA_DOMINADO = 8

/**
 * Desde esta proporción de aciertos el tema cuenta como dominado; por debajo,
 * flojo. Es el mismo corte con el que la app ya da por aprobado un intento
 * (nota 6 sobre 10), subido un escalón: "dominado" pide más que aprobar justo.
 * Es un criterio de producto: si Mauro quiere otro, se cambia acá y nada más.
 */
export const UMBRAL_DOMINADO = 0.7

export function estadoDeTema(correctas: number, calificadas: number): EstadoTema {
  if (calificadas < RESPUESTAS_PARA_FLOJO) return 'sin_datos'
  if (correctas / calificadas < UMBRAL_DOMINADO) return 'flojo'
  return calificadas >= RESPUESTAS_PARA_DOMINADO ? 'dominado' : 'sin_datos'
}

/**
 * CE2 · «Empieza flojo»: con menos respuestas que las necesarias para decir «Flojo», pero ya con más errores que
 * aciertos (menos de la mitad bien). Un tema con 0 de 2 no es «sin datos»: la docente lo quiere ver. NO mueve el umbral
 * de `RESPUESTAS_PARA_FLOJO`: es un estado intermedio para los primeros errores; con 5 respuestas o más manda `estadoDeTema`.
 */
export function esEmpiezaFlojo(correctas: number, calificadas: number): boolean {
  return calificadas >= 1 && calificadas < RESPUESTAS_PARA_FLOJO && correctas / calificadas < 0.5
}

/** EQB8.1 · Los temas en los que el alumno anda flojo («Flojo» y «Empieza flojo»), en el orden en que vienen. Es la regla de «Contarle cómo le fue» (ficha y planilla). */
export function temasFlojosDe(temas: readonly Pick<TemaDeAlumno, 'tema' | 'correctas' | 'calificadas' | 'estado'>[]): string[] {
  return temas.filter((t) => t.estado === 'flojo' || (t.estado === 'sin_datos' && esEmpiezaFlojo(t.correctas, t.calificadas))).map((t) => t.tema)
}

/**
 * EQB8.1b · Los temas flojos de UNA tarea (la planilla de la tarea). Distinta de la ficha: ahí un tema es «Flojo» con 5 o más respuestas
 * y «Empieza flojo» con 1 o más; en una sola tarea un tema de una pregunta mal es azar, así que acá hacen falta al menos 2 respuestas
 * calificadas con menos de la mitad bien, o que ya sea «Flojo» según `estadoDeTema` (5 o más y menos del 70 %).
 */
export function temasFlojosDeUnaTarea(temas: readonly Pick<TemaDeAlumno, 'tema' | 'correctas' | 'calificadas' | 'estado'>[]): string[] {
  return temas.filter((t) => t.estado === 'flojo' || (t.calificadas >= 2 && t.correctas / t.calificadas < 0.5)).map((t) => t.tema)
}

/** Los temas para armarle una tarea: primero los «Flojo» (el peor arriba) y después los «Empieza flojo». Nombres sin repetir. */
export function temasParaArmarle(temas: readonly Pick<TemaDeAlumno, 'tema' | 'correctas' | 'calificadas' | 'estado'>[]): string[] {
  const prop = (t: { correctas: number; calificadas: number }) => (t.calificadas > 0 ? t.correctas / t.calificadas : 0)
  const orden = (a: (typeof temas)[number], b: (typeof temas)[number]) => prop(a) - prop(b) || a.tema.localeCompare(b.tema, 'es')
  const flojos = temas.filter((t) => t.estado === 'flojo').sort(orden)
  const empiezan = temas.filter((t) => t.estado === 'sin_datos' && esEmpiezaFlojo(t.correctas, t.calificadas)).sort(orden)
  return [...new Set([...flojos, ...empiezan].map((t) => t.tema))]
}

export interface TemaDeAlumno {
  tema: string
  correctas: number
  calificadas: number
  estado: EstadoTema
  /** AO3: de dónde salieron los datos (tareas y práctica). No interviene en el estado. */
  origen?: OrigenDelTema | null
  /** EQC8.3: las mismas respuestas de `correctas` y `calificadas`, separadas por de dónde vinieron. Sólo para mostrar. */
  fuentes?: FuentesDelTema
  /** EQC8.5: las mismas respuestas, por curso (`materiaId`). */
  porMateria?: CuentaDeMateria[]
  /**
   * EQD1.3: la materia de estas respuestas: el nivel de un tema es por materia. Para mostrar, solo si el alumno tiene más de
   * una (ver `conMateriaSiHaceFalta`); sin el dato, la respuesta cuenta igual y no se dice ninguna.
   */
  materia?: string
}

/** EQD1.3 · Dos cursos con el mismo nombre de materia son la misma materia. */
const claveDeMateria = (nombre: string | undefined) => normalizarTema(nombre ?? '')

export function hayVariasMaterias(nombres: readonly (string | undefined)[]): boolean {
  return new Set(nombres.map(claveDeMateria).filter(Boolean)).size > 1
}

/** EQD1.3 · Con una sola materia (entre las que cursa y las de sus datos) los temas no la nombran: todo se ve como antes. */
export function conMateriaSiHaceFalta<T extends { materia?: string }>(temas: readonly T[], materias: readonly string[] = []): T[] {
  if (hayVariasMaterias([...materias, ...temas.map((t) => t.materia)])) return [...temas]
  return temas.map(({ materia: _materia, ...tema }) => tema as T)
}

export interface CuentaDeMateria {
  materiaId: number
  correctas: number
  calificadas: number
}

export interface FuentesDelTema {
  diagnostico: { correctas: number; calificadas: number }
  /** Lo que tenía asignación y no es diagnóstico. */
  tareas: { correctas: number; calificadas: number }
  practica: { correctas: number; calificadas: number }
}

export function armarTemas(filas: Omit<TemaDeAlumno, 'estado'>[]): TemaDeAlumno[] {
  return filas
    .map((fila) => ({ ...fila, estado: estadoDeTema(fila.correctas, fila.calificadas) }))
    .sort((a, b) => a.tema.localeCompare(b.tema, 'es') || (a.materia ?? '').localeCompare(b.materia ?? '', 'es'))
}

/** AU6a · Un intento terminado, con lo necesario para repartir su resultado entre sus temas. */
export interface IntentoParaTemas {
  userId: string
  assignmentId: number | null
  /** EQC8.3: la asignación es de un diagnóstico (sólo para mostrar de dónde sale). */
  diagnostico?: boolean
  /** EQC8.5: la materia del grupo donde se respondió. */
  materiaId?: number
  /** EQD1.3: el nombre de esa materia (el del programa del grupo). Con él, los temas se juntan por (materia, tema). */
  materiaNombre?: string
  /** AAAA-MM-DD (hora de Buenos Aires) en que se terminó. */
  dia: string
  /** `quiz_attempts.topics`. */
  temas: string[]
  /** Del intento entero: sólo respaldo para datos viejos sin tema por respuesta. */
  correctas: number
  calificadas: number
  /**
   * `correcta` null: sin corregir (no cuenta). `veces` (LS320): cuántas respuestas iguales (mismo tema y mismo acierto)
   * representa la entrada; sin él, una. La base las manda juntas para no mandar una fila por pregunta.
   */
  respuestas: { topicName: string | null; correcta: boolean | null; veces?: number; /** EQE2.1: la suma de sus puntajes; sin él, los aciertos. */ puntos?: number }[]
}

/** Lo que devuelve la consulta de intentos con sus respuestas (json_agg `{t, c}` o, juntas por tema y acierto, `{t, c, n}`), ya tipado. */
export function intentoDesdeFila(fila: Record<string, unknown>): IntentoParaTemas {
  const crudas = typeof fila.respuestas === 'string' ? JSON.parse(fila.respuestas) : fila.respuestas
  const respuestas = (Array.isArray(crudas) ? crudas : []).map((r: { t?: unknown; c?: unknown; n?: unknown; p?: unknown }) => ({
    topicName: typeof r?.t === 'string' ? r.t : null,
    correcta: typeof r?.c === 'boolean' ? r.c : null,
    // COUNT(*) llega como número o como texto (bigint) según el cliente; sin `n` es una sola.
    veces: Number.isFinite(Number(r?.n)) && Number(r?.n) >= 1 ? Math.floor(Number(r?.n)) : 1,
    ...(r?.p !== undefined && r.p !== null && Number.isFinite(Number(r.p)) ? { puntos: Number(r.p) } : {}),
  }))
  return {
    userId: String(fila.user_id),
    assignmentId: fila.assignment_id === null || fila.assignment_id === undefined ? null : Number(fila.assignment_id),
    diagnostico: fila.es_diagnostico === true,
    materiaId: fila.materia_id == null ? undefined : Number(fila.materia_id),
    materiaNombre: typeof fila.materia_nombre === 'string' && fila.materia_nombre.trim() ? fila.materia_nombre.trim() : undefined,
    dia: String(fila.dia ?? '').slice(0, 10),
    temas: Array.isArray(fila.topics) ? fila.topics.map(String) : [],
    correctas: Number(fila.correct_answers ?? 0),
    calificadas: Math.max(0, Number(fila.total_questions ?? 0) - Number(fila.ungraded_answers ?? 0)),
    respuestas,
  }
}

/** Los temas del intento sin repetir: clave normalizada (sin mayúsculas ni tildes) y primer nombre visto. */
export function temasUnicos(temas: readonly string[]): Map<string, string> {
  const unicos = new Map<string, string>()
  for (const t of temas) if (normalizarTema(t) && !unicos.has(normalizarTema(t))) unicos.set(normalizarTema(t), t)
  return unicos
}

/** Con menos de esta fracción de las respuestas corregidas ubicadas, el reparto no es confiable. */
export const FRACCION_MINIMA_UBICADA = 0.5

/** Cuántas respuestas corregidas tiene el intento y cuántas se ubican en uno de sus temas. */
export function ubicacionDeIntento(intento: IntentoParaTemas): { corregidas: number; ubicadas: number } {
  const nombres = [...temasUnicos(intento.temas).values()]
  let corregidas = 0
  let ubicadas = 0
  for (const r of intento.respuestas) {
    if (r.correcta === null) continue
    const veces = r.veces ?? 1
    corregidas += veces
    if (ubicarRespuesta(r.topicName, nombres)) ubicadas += veces
  }
  return { corregidas, ubicadas }
}

/**
 * Reparte las respuestas de UN intento entre sus temas (clave normalizada).
 * Si se ubican menos de la mitad de las respuestas corregidas (o ninguna), el
 * reparto sería una muestra sesgada: cada tema recibe el total del intento,
 * como antes (`respaldo: true`).
 */
function repartirIntento(
  intento: IntentoParaTemas,
  unicos: Map<string, string>,
): { reparto: Map<string, { correctas: number; calificadas: number; puntos: number }>; respaldo: boolean } {
  const nombres = [...unicos.values()]
  const aportes = new Map<string, { correctas: number; calificadas: number; puntos: number }>()
  let corregidas = 0
  let ubicadas = 0
  for (const r of intento.respuestas) {
    if (r.correcta === null) continue
    const veces = r.veces ?? 1
    corregidas += veces
    const ubicado = ubicarRespuesta(r.topicName, nombres)
    if (!ubicado) continue
    ubicadas += veces
    const clave = normalizarTema(ubicado)
    const actual = aportes.get(clave) ?? { correctas: 0, calificadas: 0, puntos: 0 }
    actual.calificadas += veces
    if (r.correcta) actual.correctas += veces
    actual.puntos += r.puntos ?? (r.correcta ? veces : 0)
    aportes.set(clave, actual)
  }
  if (ubicadas > 0 && ubicadas >= corregidas * FRACCION_MINIMA_UBICADA) return { reparto: aportes, respaldo: false }
  return { reparto: new Map([...unicos.keys()].map((clave) => [clave, { correctas: intento.correctas, calificadas: intento.calificadas, puntos: intento.correctas }])), respaldo: true }
}

/**
 * AU6a · Lo del alumno por materia y tema (`/api/quiz/history`): la mejor nota
 * (0 a 10) que sacó en ese tema con SUS respuestas, cuántos intentos lo
 * incluyeron y cuándo fue el último. Un tema sin respuestas corregidas en un
 * intento no se cuenta en ese intento (sin nota no hay tema que mostrar). Con
 * pocas respuestas ubicables el intento usa el total, como antes.
 */
export function dominioPorTema(
  intentos: readonly (IntentoParaTemas & { materia: string; completadoEl: string })[],
): { subject: string; topic_id: string; topic_name: string; max_score: number; attempts_count: number; last_attempt_at: string }[] {
  const acum = new Map<string, { subject: string; tema: string; max: number; n: number; ultimo: string }>()
  for (const intento of intentos) {
    const unicos = temasUnicos(intento.temas)
    const { reparto } = repartirIntento(intento, unicos)
    for (const [clave, nombre] of unicos) {
      const aporte = reparto.get(clave)
      if (!aporte || aporte.calificadas === 0) continue
      const k = `${intento.materia}|${clave}`
      const a = acum.get(k) ?? { subject: intento.materia, tema: nombre, max: 0, n: 0, ultimo: '' }
      a.max = Math.max(a.max, (10 * aporte.puntos) / aporte.calificadas)
      a.n += 1
      if (intento.completadoEl > a.ultimo) a.ultimo = intento.completadoEl
      acum.set(k, a)
    }
  }
  return [...acum.values()]
    .map((a) => ({ subject: a.subject, topic_id: a.tema, topic_name: a.tema, max_score: a.max, attempts_count: a.n, last_attempt_at: a.ultimo }))
    .sort((x, y) => x.subject.localeCompare(y.subject, 'es') || x.topic_name.localeCompare(y.topic_name, 'es'))
}

/**
 * AU6a · El acierto de cada tema sale de las RESPUESTAS, no del intento entero:
 * un intento de tres temas con 7 de 10 bien no le da «7 de 10» a cada uno.
 * Cada respuesta se ubica en un tema del intento con el puente de «A reforzar»
 * (`ubicarRespuesta`: por nombre con certeza, o el único tema del intento); la
 * que no se ubica no cuenta. Un intento sin ninguna respuesta ubicable (datos
 * viejos, sin tema guardado) conserva el cálculo anterior: el total del intento
 * para cada uno de sus temas. Los temas se juntan sin mirar mayúsculas ni tildes.
 * El origen (tareas distintas, prácticas, días) cuenta los intentos donde el
 * tema estuvo elegido, como antes. Devuelve las filas por alumno, para `armarTemas`.
 * EQB8.1b · `sinRespaldo`: descarta los intentos viejos que no se pueden repartir por tema (cada tema recibiría el total del intento: no dice nada de ese tema).
 */
export function temasDeIntentos(
  intentos: readonly IntentoParaTemas[],
  { sinRespaldo = false, conFuentes = false }: { sinRespaldo?: boolean; conFuentes?: boolean } = {},
): Map<string, { tema: string; materia?: string; correctas: number; calificadas: number; origen: OrigenDelTema | null; fuentes?: FuentesDelTema; porMateria?: CuentaDeMateria[] }[]> {
  type Acum = { materia?: string; tema: string; correctas: number; calificadas: number; fuentes: FuentesDelTema; materias: Map<number, CuentaDeMateria>; tareas: Set<number>; practicas: number; fechas: Set<string> }
  const porAlumno = new Map<string, Map<string, Acum>>()

  for (const intento of intentos) {
    const unicos = temasUnicos(intento.temas)
    if (unicos.size === 0) continue

    const { reparto, respaldo } = repartirIntento(intento, unicos)
    if (sinRespaldo && respaldo) continue

    const delAlumno = porAlumno.get(intento.userId) ?? new Map<string, Acum>()
    porAlumno.set(intento.userId, delAlumno)
    for (const [clave, nombre] of unicos) {
      const junta = `${claveDeMateria(intento.materiaNombre)}|${clave}`
      const acum = delAlumno.get(junta) ?? {
        materia: intento.materiaNombre,
        tema: nombre,
        correctas: 0,
        calificadas: 0,
        fuentes: { diagnostico: { correctas: 0, calificadas: 0 }, tareas: { correctas: 0, calificadas: 0 }, practica: { correctas: 0, calificadas: 0 } },
        materias: new Map<number, CuentaDeMateria>(),
        tareas: new Set<number>(),
        practicas: 0,
        fechas: new Set<string>(),
      }
      const aporte = reparto.get(clave) ?? { correctas: 0, calificadas: 0 }
      acum.correctas += aporte.correctas
      acum.calificadas += aporte.calificadas
      // EQD1.4: primero el diagnóstico, que puede haberse quedado sin tarea; no es práctica.
      const fuente = intento.diagnostico ? acum.fuentes.diagnostico : intento.assignmentId === null ? acum.fuentes.practica : acum.fuentes.tareas
      fuente.correctas += aporte.correctas
      fuente.calificadas += aporte.calificadas
      if (intento.materiaId !== undefined) {
        const deLaMateria = acum.materias.get(intento.materiaId) ?? { materiaId: intento.materiaId, correctas: 0, calificadas: 0 }
        deLaMateria.correctas += aporte.correctas
        deLaMateria.calificadas += aporte.calificadas
        acum.materias.set(intento.materiaId, deLaMateria)
      }
      if (intento.assignmentId !== null) acum.tareas.add(intento.assignmentId)
      else if (!intento.diagnostico) acum.practicas += 1
      if (intento.dia) acum.fechas.add(intento.dia)
      delAlumno.set(junta, acum)
    }
  }

  return new Map(
    [...porAlumno].map(([userId, temas]) => [
      userId,
      [...temas.values()].map((a) => ({
        tema: a.tema,
        ...(a.materia ? { materia: a.materia } : {}),
        correctas: a.correctas,
        calificadas: a.calificadas,
        origen: armarOrigen({ tareas: a.tareas.size, practicas: a.practicas, fechas: [...a.fechas] }),
        ...(conFuentes ? { fuentes: a.fuentes } : {}),
        ...(a.materias.size > 0 ? { porMateria: [...a.materias.values()] } : {}),
      })),
    ]),
  )
}

const proporcion = (tema: TemaDeAlumno) => (tema.calificadas > 0 ? tema.correctas / tema.calificadas : 0)

/**
 * Los chips de la fila: hasta dos, el mejor y el peor. El resto vive en la
 * ficha — una fila con cinco chips no se lee.
 */
export function chipsDeFila(temas: TemaDeAlumno[]): TemaDeAlumno[] {
  const dominados = temas.filter((tema) => tema.estado === 'dominado').sort((a, b) => proporcion(b) - proporcion(a))
  const flojos = temas.filter((tema) => tema.estado === 'flojo').sort((a, b) => proporcion(a) - proporcion(b))

  const mejor = dominados[0]
  const peor = flojos[0]
  if (mejor && peor) return [mejor, peor]
  if (peor) return flojos.slice(0, 2)
  if (mejor) return dominados.slice(0, 2)
  return []
}

/** El tema en el que peor le va, o null si no tiene ninguno flojo. */
export function temaMasFlojoDe(temas: TemaDeAlumno[]): TemaDeAlumno | null {
  return temas.filter((tema) => tema.estado === 'flojo').sort((a, b) => proporcion(a) - proporcion(b))[0] ?? null
}

/** EQD1.3 · Los de una materia (por nombre) y los que no nombran ninguna. */
export function temasDeLaMateria<T extends { materia?: string }>(temas: readonly T[], nombre: string | undefined): T[] {
  return temas.filter((t) => !t.materia || !nombre || claveDeMateria(t.materia) === claveDeMateria(nombre))
}

/** EQC8.5 · Los temas contando sólo lo respondido en una materia, con la misma regla de nivel. */
export function temasDeMateria(temas: readonly TemaDeAlumno[], materiaId: number, nombre?: string): TemaDeAlumno[] {
  return temas.flatMap((tema) => {
    let suya: { correctas: number; calificadas: number } | undefined = tema.porMateria?.find((m) => m.materiaId === materiaId)
    // EQD1.3: con la materia puesta, la fila ya es de una sola; vale entera para cualquiera de sus cursos.
    if (tema.materia) suya = suya || (nombre && claveDeMateria(nombre) === claveDeMateria(tema.materia)) ? tema : undefined
    return suya ? [{ tema: tema.tema, correctas: suya.correctas, calificadas: suya.calificadas, estado: estadoDeTema(suya.correctas, suya.calificadas) }] : []
  })
}

/** EQC8.5 · Los temas «Flojo» de cada materia, el peor arriba. */
export function flojosPorMateria(temas: readonly TemaDeAlumno[], materias: readonly number[], nombreDe?: (materiaId: number) => string | undefined): Record<number, string[]> {
  return Object.fromEntries(
    materias.map((id) => [
      id,
      temasDeMateria(temas, id, nombreDe?.(id))
        .filter((t) => t.estado === 'flojo')
        .sort((a, b) => proporcion(a) - proporcion(b) || a.tema.localeCompare(b.tema, 'es'))
        .map((t) => t.tema),
    ]),
  )
}

/** Largo a partir del cual un nombre de tema se acorta para una fila o una frase. */
const LARGO_TEMA_CORTO = 32

/**
 * El nombre de un tema para lugares angostos: un chip de fila, la sugerencia,
 * el resumen. Los temarios reales traen temas como "Clases de palabras:
 * sustantivos propios y comunes. El adjetivo calificativo…": lo que identifica
 * al tema es lo que va antes de los dos puntos. La ficha muestra el nombre
 * entero.
 */
export function temaCorto(tema: string): string {
  const titulo = tema.split(/[:.(]/)[0].trim() || tema.trim()
  if (titulo.length <= LARGO_TEMA_CORTO) return titulo
  const recorte = titulo.slice(0, LARGO_TEMA_CORTO)
  return `${recorte.slice(0, Math.max(recorte.lastIndexOf(' '), 12)).trimEnd()}…`
}

/** Cuántos temas se nombran en una celda antes de resumir el resto. */
export const TEMAS_A_LA_VISTA = 3

/**
 * Los temas de una práctica para una celda de tabla. Una tarea puede cubrir
 * siete temas de 120 caracteres cada uno: escritos enteros y separados por
 * comas eran un párrafo de cinco renglones que le comía el ancho a la columna
 * del resultado, que es la que el docente vino a mirar. Acá van los nombres
 * cortos de los primeros y la cuenta del resto; `completo` es para el `title`
 * y para quien lee con lector de pantalla.
 */
export function resumirTemas(temas: readonly unknown[]): { visibles: string[]; resto: number; completo: string; total: number } {
  // LS16: un tema sin nombre (undefined, null, vacío o que no es texto) se descarta; antes rompía la pantalla con `.trim()` de undefined.
  // LS170: dos nombres que solo difieren en mayúsculas o espacios son el mismo tema («Fracciones fracciones» a 390 px).
  const vistos = new Set<string>()
  const limpios = temas
    .filter((tema): tema is string => typeof tema === 'string')
    .map((tema) => tema.trim())
    .filter(Boolean)
    .filter((tema) => {
      const clave = tema.toLowerCase().replace(/\s+/g, ' ')
      if (vistos.has(clave)) return false
      vistos.add(clave)
      return true
    })
  return {
    visibles: limpios.slice(0, TEMAS_A_LA_VISTA).map(temaCorto),
    resto: Math.max(limpios.length - TEMAS_A_LA_VISTA, 0),
    total: limpios.length,
    // Punto y coma, no coma: los nombres de tema traen comas y puntos adentro.
    completo: limpios.map((tema) => tema.replace(/[.\s]+$/, '')).join('; '),
  }
}

// ─── Nombres ──────────────────────────────────────────────────────────────────

/**
 * Para comparar nombres: sin tildes, sin mayúsculas, sin espacios de más y
 * sin importar el orden de las palabras. J2: los alumnos que entran solos
 * escriben "ayarde sofia" donde el docente había puesto "Sofía Ayarde"; con el
 * orden importando, la invitación no se fundía y el alumno no heredaba su
 * ficha.
 */
export function normalizarNombre(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(' ')
}

// ─── Fechas ───────────────────────────────────────────────────────────────────

const MS_POR_DIA = 86_400_000

/** Días calendario enteros entre dos momentos. Hoy = 0, ayer = 1. */
export function diasDesde(fecha: Date, ahora: Date): number {
  // BD4: el día es el de Argentina, no el de la zona de quien corre esto (el servidor está en UTC).
  return Math.max(0, Math.round((diaEnAR(ahora) - diaEnAR(fecha)) / MS_POR_DIA))
}

/** "hoy", "ayer", "hace 6 d", "hace 3 sem", "hace 2 m". Sin fecha dice la frase entera («Todavía no practicó»), no un «todavía no» suelto. */
export function haceCuanto(fecha: Date | null, ahora: Date): string {
  if (!fecha) return FICHA_ALUMNO.nuncaPractico
  const dias = diasDesde(fecha, ahora)
  if (dias === 0) return 'hoy'
  if (dias === 1) return 'ayer'
  if (dias < 14) return `hace ${dias} d`
  if (dias < 60) return `hace ${Math.floor(dias / 7)} sem`
  return `hace ${Math.floor(dias / 30)} m`
}

// ─── Filas ────────────────────────────────────────────────────────────────────

export interface MiembroCrudo {
  userId: string
  nombre: string
  contexto: string | null
  grupoId: number
  grupoNombre: string
  materia: string
  materiaId: number
  esInvitadoSinCuenta: boolean
  seSumoEl: string
  /** V2: de un grupo de ejemplo (alumnos ficticios): no cuenta para el cupo. */
  ejemplo?: boolean
}

export interface InvitacionCruda {
  id: number
  nombre: string
  contexto: string | null
  grupoId: number
  grupoNombre: string
  materia: string
  materiaId: number
  codigo: string
  creadaEl: string
}

export interface ActividadCruda {
  userId: string
  ultimaVez: string | null
  intentos: number
  /** AK3 · Tareas entregadas, sin diagnósticos. */
  tareasEntregadas: number
  /** AK3 · Intentos de PRÁCTICA (sin tarea). */
  practicas?: number
  /** AK3 · Sólo de la PRÁCTICA (sin tarea). La nota de tareas va aparte, en `notaDeTareas`: nunca juntas. */
  correctas: number
  calificadas: number
  /** AK3 · La nota de tareas: promedio del mejor intento de cada una (sin diagnósticos), sobre 10. */
  notaDeTareas?: number | null
  /** EQB40.1b · Respuestas sin corregir que pueden cambiarla; solo si hay. */
  porCorregir?: number
}

export interface FilaAlumno {
  /** Estable para React y para el link a la ficha. Un pendiente no tiene ficha. */
  clave: string
  userId: string | null
  /** Invitación sin miembro: lo agregó el docente y todavía no entró. */
  pendiente: { invitacionId: number; codigo: string } | null
  nombre: string
  /** Qué prepara y para cuándo, en palabras del docente. Si no escribió nada, la materia. */
  contexto: string
  materias: { id: number; nombre: string }[]
  chips: TemaDeAlumno[]
  temaMasFlojo: string | null
  /** EQD1.3: la materia de ese tema y el curso donde armarle, solo si tiene más de una. */
  temaMasFlojoMateria?: string
  temaMasFlojoMateriaId?: number
  /** EQC8.5: los temas flojos de cada materia suya (para el calendario de exámenes). */
  flojosPorMateria?: Record<number, string[]>
  ultimaVez: string | null
  intentos: number
  tareasEntregadas: number
  /** AK3 · Intentos de práctica (sin tarea ni diagnósticos). */
  practicas?: number
  /** AK3 · Respuestas de la PRÁCTICA (sin tarea). */
  correctas: number
  calificadas: number
  /** AK3 · La «Nota de tareas»: promedio del mejor intento de cada tarea, sin diagnósticos. */
  notaDeTareas?: number | null
  /** EQB40.1b · Respuestas sin corregir que pueden cambiarla; solo si hay. */
  porCorregir?: number
  /**
   * J2: la invitación con la que entró (o la pendiente misma). Es por donde se
   * encuentra la ficha armada antes de que el alumno entrara.
   */
  invitacionId: number | null
  /** J2: la fecha del examen de su ficha (AAAA-MM-DD), para "Rinde en N días". */
  fechaExamen: string | null
  /**
   * K8: si respondió algo en MaestrIA alguna vez, dentro o fuera de los grupos
   * del docente. Sólo sí o no: cuándo y qué practicó por su cuenta es del alumno.
   * Ausente: se mira sólo `intentos`.
   */
  respondioAlgunaVez?: boolean
  /**
   * P5 (O13, propuesta 3): cuándo entró a su primer grupo del docente. Null en
   * un pendiente (todavía no entró).
   */
  seSumoEl?: string | null
  /**
   * AN0: los grupos de la persona y en cuáles es particular (la sumó el docente
   * con una invitación) o de grupo (entró con el código). Ausente: un servidor
   * viejo; el buscador la trata como particular.
   */
  pertenencias?: { grupoId: number; grupo: string; materia: string; particular: boolean }[]
}

/**
 * Cuántos lugares ocupa el docente, con la MISMA regla de fusión que
 * `armarFilas`: una persona en dos grupos es un lugar, y una invitación cuyo
 * nombre coincide con un miembro de su grupo no suma aparte. Las invitaciones
 * pendientes sí ocupan: el docente ya sumó a ese alumno. Es el número contra el
 * que se mide el cupo del plan (lib/planes.ts).
 *
 * J1: un alumno quitado no ocupa lugar, y la invitación con la que había
 * entrado tampoco: ya se usó. Sin ese cruce, quitar a alguien que entró por
 * una invitación la hacía reaparecer como "Todavía no entró" y el lugar
 * seguía ocupado.
 */
export function contarLugares(
  miembros: Pick<MiembroCrudo, 'userId' | 'nombre' | 'grupoId'>[],
  invitaciones: Pick<InvitacionCruda, 'id' | 'nombre' | 'grupoId'>[],
  quitados: Pick<MiembroCrudo, 'nombre' | 'grupoId'>[] = [],
): number {
  const personas = new Set(miembros.map((m) => m.userId)).size
  return personas + invitacionesSinUsar(miembros, invitaciones, quitados).length
}

/**
 * AT3 · Las invitaciones que todavía esperan a su alumno: ni entró (un miembro
 * con el mismo nombre en el mismo grupo) ni lo quitaron. Es la regla de
 * `contarLugares`, dicha una sola vez para la barra, el menú, la tarjeta del
 * grupo, la página del grupo y «Quién falta».
 */
export function invitacionesSinUsar<I extends Pick<InvitacionCruda, 'id' | 'nombre' | 'grupoId'>>(
  miembros: Pick<MiembroCrudo, 'userId' | 'nombre' | 'grupoId'>[],
  invitaciones: I[],
  quitados: Pick<MiembroCrudo, 'nombre' | 'grupoId'>[] = [],
): I[] {
  const usadas = invitacionesDeQuitados(invitaciones, quitados)
  const porPersona = new Map<string, Pick<MiembroCrudo, 'nombre' | 'grupoId'>[]>()
  for (const miembro of miembros) porPersona.set(miembro.userId, [...(porPersona.get(miembro.userId) ?? []), miembro])
  for (const membresias of porPersona.values()) {
    const suya = invitaciones.find((invitacion) =>
      membresias.some((m) => m.grupoId === invitacion.grupoId && normalizarNombre(m.nombre) === normalizarNombre(invitacion.nombre)),
    )
    if (suya) usadas.add(suya.id)
  }
  return invitaciones.filter((invitacion) => !usadas.has(invitacion.id))
}

export interface LugaresDeUnGrupo {
  /** Los que ya entraron (miembros activos, cada persona una vez). */
  entraron: number
  /** Los invitados que todavía no entraron. */
  invitados: number
  /** `entraron + invitados`: lo que dicen la tarjeta y la página del grupo. */
  total: number
}

/**
 * AT3 · Los lugares de cada grupo, con la misma regla que `contarLugares`. Con
 * cada persona en un solo grupo, la suma de los grupos es el total de
 * `contarLugares`; con una persona en dos grupos, el total la cuenta una vez y
 * cada grupo la suya.
 */
export function lugaresPorGrupo(
  miembros: Pick<MiembroCrudo, 'userId' | 'nombre' | 'grupoId'>[],
  invitaciones: Pick<InvitacionCruda, 'id' | 'nombre' | 'grupoId'>[],
  quitados: Pick<MiembroCrudo, 'nombre' | 'grupoId'>[] = [],
): Map<number, LugaresDeUnGrupo> {
  const grupos = new Set([...miembros.map((m) => m.grupoId), ...invitaciones.map((i) => i.grupoId)])
  const resultado = new Map<number, LugaresDeUnGrupo>()
  for (const grupoId of grupos) {
    const deEste = miembros.filter((m) => m.grupoId === grupoId)
    const entraron = new Set(deEste.map((m) => m.userId)).size
    const invitados = invitacionesSinUsar(
      deEste,
      invitaciones.filter((i) => i.grupoId === grupoId),
      quitados.filter((q) => q.grupoId === grupoId),
    ).length
    resultado.set(grupoId, { entraron, invitados, total: entraron + invitados })
  }
  return resultado
}

/**
 * Ronda T · B1 · Los lugares por tipo, para el plan gratis ("2 particulares +
 * 1 curso de hasta 35") y el Aula. **Particular**: quien tiene una invitación
 * con su nombre (lo sumó el docente) o una invitación todavía sin usar.
 * **Curso**: quien entró a un grupo con el código, sin invitación; se cuenta
 * en cada grupo en el que está así.
 */
export function lugaresPorTipo(
  miembros: Pick<MiembroCrudo, 'userId' | 'nombre' | 'grupoId'>[],
  invitaciones: Pick<InvitacionCruda, 'id' | 'nombre' | 'grupoId'>[],
  quitados: Pick<MiembroCrudo, 'nombre' | 'grupoId'>[] = [],
): { particulares: number; cursos: number[]; porGrupo: Map<number, number> } {
  const porPersona = new Map<string, Pick<MiembroCrudo, 'nombre' | 'grupoId'>[]>()
  for (const miembro of miembros) {
    porPersona.set(miembro.userId, [...(porPersona.get(miembro.userId) ?? []), miembro])
  }
  const usadas = invitacionesDeQuitados(invitaciones, quitados)
  let particulares = 0
  const porGrupo = new Map<number, number>()
  for (const membresias of porPersona.values()) {
    const suya = invitaciones.find((invitacion) =>
      membresias.some(
        (m) => m.grupoId === invitacion.grupoId && normalizarNombre(m.nombre) === normalizarNombre(invitacion.nombre),
      ),
    )
    if (suya) {
      usadas.add(suya.id)
      particulares++
      continue
    }
    for (const grupoId of new Set(membresias.map((m) => m.grupoId))) porGrupo.set(grupoId, (porGrupo.get(grupoId) ?? 0) + 1)
  }
  particulares += invitaciones.filter((invitacion) => !usadas.has(invitacion.id)).length
  return { particulares, cursos: [...porGrupo.values()], porGrupo }
}

/** La invitación que le corresponde a un miembro: mismo grupo, mismo nombre. */
export function invitacionDe<I extends Pick<InvitacionCruda, 'nombre' | 'grupoId'>>(
  membresias: Pick<MiembroCrudo, 'nombre' | 'grupoId'>[],
  invitaciones: I[],
): I | undefined {
  return invitaciones.find((invitacion) =>
    membresias.some(
      (m) => m.grupoId === invitacion.grupoId && normalizarNombre(m.nombre) === normalizarNombre(invitacion.nombre),
    ),
  )
}

/**
 * Las invitaciones que ya usó alguien que después fue quitado: mismo grupo,
 * mismo nombre. No se muestran ni ocupan lugar.
 */
function invitacionesDeQuitados(
  invitaciones: Pick<InvitacionCruda, 'id' | 'nombre' | 'grupoId'>[],
  quitados: Pick<MiembroCrudo, 'nombre' | 'grupoId'>[],
): Set<number> {
  return new Set(
    invitaciones
      .filter((invitacion) =>
        quitados.some(
          (q) => q.grupoId === invitacion.grupoId && normalizarNombre(q.nombre) === normalizarNombre(invitacion.nombre),
        ),
      )
      .map((invitacion) => invitacion.id),
  )
}

/**
 * Una fila por persona. Un alumno que está en dos grupos del mismo docente es
 * UNA fila; una invitación cuyo nombre coincide con un miembro de ese grupo no
 * se muestra aparte: el miembro hereda su contexto.
 */
export function armarFilas(
  miembros: MiembroCrudo[],
  invitaciones: InvitacionCruda[],
  actividad: ActividadCruda[],
  temasPorAlumno: Map<string, TemaDeAlumno[]>,
  quitados: Pick<MiembroCrudo, 'nombre' | 'grupoId'>[] = [],
): FilaAlumno[] {
  const actividadDe = new Map(actividad.map((fila) => [fila.userId, fila]))
  const porPersona = new Map<string, MiembroCrudo[]>()
  for (const miembro of miembros) {
    porPersona.set(miembro.userId, [...(porPersona.get(miembro.userId) ?? []), miembro])
  }

  const invitacionesUsadas = invitacionesDeQuitados(invitaciones, quitados)
  const filas: FilaAlumno[] = []

  for (const [userId, membresias] of porPersona) {
    // La invitación que le corresponde: mismo grupo, mismo nombre.
    const suInvitacion = invitaciones.find(
      (invitacion) =>
        membresias.some(
          (m) => m.grupoId === invitacion.grupoId && normalizarNombre(m.nombre) === normalizarNombre(invitacion.nombre),
        ),
    )
    if (suInvitacion) invitacionesUsadas.add(suInvitacion.id)

    const contextoEscrito = membresias.find((m) => m.contexto?.trim())?.contexto?.trim() ?? suInvitacion?.contexto?.trim()
    const materias = unicasPorId(membresias.map((m) => ({ id: m.materiaId, nombre: m.materia })))
    const deTodas = temasPorAlumno.get(userId) ?? []
    const temas = conMateriaSiHaceFalta(deTodas, materias.map((m) => m.nombre))
    const peor = temaMasFlojoDe(temas)
    // EQD1.3: para armarle la tarea, el curso actual de la materia de ese tema (el último al que se sumó; acá solo llegan los abiertos).
    const cursoDelPeor = peor?.materia ? [...membresias].reverse().find((m) => claveDeMateria(m.materia) === claveDeMateria(peor.materia)) : undefined
    const suActividad = actividadDe.get(userId)

    filas.push({
      clave: `alumno-${userId}`,
      userId,
      pendiente: null,
      nombre: membresias[0].nombre,
      contexto: contextoEscrito || materias.map((m) => m.nombre).join(' · '),
      materias,
      chips: chipsDeFila(temas),
      temaMasFlojo: peor?.tema ?? null,
      ...(peor?.materia ? { temaMasFlojoMateria: peor.materia, temaMasFlojoMateriaId: cursoDelPeor?.materiaId } : {}),
      flojosPorMateria: flojosPorMateria(deTodas, materias.map((m) => m.id), (id) => materias.find((m) => m.id === id)?.nombre),
      ultimaVez: suActividad?.ultimaVez ?? null,
      intentos: suActividad?.intentos ?? 0,
      tareasEntregadas: suActividad?.tareasEntregadas ?? 0,
      correctas: suActividad?.correctas ?? 0,
      calificadas: suActividad?.calificadas ?? 0,
      practicas: suActividad?.practicas ?? 0,
      notaDeTareas: suActividad?.notaDeTareas ?? null,
      ...(suActividad?.porCorregir ? { porCorregir: suActividad.porCorregir } : {}),
      invitacionId: suInvitacion?.id ?? null,
      fechaExamen: null,
      seSumoEl: membresias.map((m) => m.seSumoEl).filter(Boolean).sort()[0] ?? null,
      pertenencias: [...new Map(membresias.map((m) => [m.grupoId, m])).values()].map((m) => ({
        grupoId: m.grupoId,
        grupo: m.grupoNombre,
        materia: m.materia,
        particular: invitaciones.some(
          (i) => i.grupoId === m.grupoId && normalizarNombre(i.nombre) === normalizarNombre(m.nombre),
        ),
      })),
    })
  }

  for (const invitacion of invitaciones) {
    if (invitacionesUsadas.has(invitacion.id)) continue
    filas.push({
      clave: `invitacion-${invitacion.id}`,
      userId: null,
      pendiente: { invitacionId: invitacion.id, codigo: invitacion.codigo },
      nombre: invitacion.nombre,
      contexto: invitacion.contexto?.trim() || invitacion.materia,
      materias: [{ id: invitacion.materiaId, nombre: invitacion.materia }],
      chips: [],
      temaMasFlojo: null,
      ultimaVez: null,
      intentos: 0,
      tareasEntregadas: 0,
      correctas: 0,
      calificadas: 0,
      invitacionId: invitacion.id,
      fechaExamen: null,
      pertenencias: [{ grupoId: invitacion.grupoId, grupo: invitacion.grupoNombre, materia: invitacion.materia, particular: true }],
    })
  }

  // Los que practicaron hace menos, arriba; los que nunca, al final; a igual
  // fecha, por nombre. Los pendientes quedan abajo de todo.
  return filas.sort((a, b) => {
    if (Boolean(a.pendiente) !== Boolean(b.pendiente)) return a.pendiente ? 1 : -1
    if (a.ultimaVez !== b.ultimaVez) {
      if (!a.ultimaVez) return 1
      if (!b.ultimaVez) return -1
      return a.ultimaVez > b.ultimaVez ? -1 : 1
    }
    return a.nombre.localeCompare(b.nombre, 'es')
  })
}

function unicasPorId<T extends { id: number }>(items: T[]): T[] {
  return [...new Map(items.map((item) => [item.id, item])).values()]
}

// ─── Quitar alumnos (J1) ──────────────────────────────────────────────────────

/**
 * Los que entraron y nunca respondieron nada en los grupos del docente: el
 * caso exacto de fin de cuatrimestre. Los que todavía no entraron no cuentan
 * acá: no son alumnos que se fueron, son links sin usar, y se quitan con su X.
 */
/**
 * Los que nunca respondieron NADA en MaestrIA (K8): ni en los grupos del
 * docente ni por su cuenta. Antes alcanzaba con no tener intentos en el grupo,
 * y el lote se llevaba a alumnos que sí habían practicado.
 */
/**
 * P5 (O13, propuesta 3): a un alumno que entró hace menos de esto no se le
 * ofrece quitarlo por no haber respondido: recién llegó. Para un docente nuevo
 * era lo primero que veía debajo de su único alumno.
 */
export const DIAS_PARA_OFRECER_QUITAR = 7

export function nuncaRespondieron(
  filas: FilaAlumno[],
  ahora: Date = new Date(),
): { userId: string; nombre: string; ultimaVez: string | null }[] {
  const corte = ahora.getTime() - DIAS_PARA_OFRECER_QUITAR * 86_400_000
  return filas
    .filter((fila) => fila.userId && !fila.pendiente && fila.intentos === 0 && !fila.respondioAlgunaVez)
    // Sin fecha (una fila armada antes de P5), como antes: se ofrece.
    .filter((fila) => !fila.seSumoEl || new Date(fila.seSumoEl).getTime() <= corte)
    .map((fila) => ({ userId: fila.userId as string, nombre: fila.nombre, ultimaVez: fila.ultimaVez }))
}

/** K8: la última actividad, dicha para el que confirma: "nunca", "practicó hoy", "practicó hace 12 días". */
export function ultimaActividad(ultimaVez: string | null, ahora: Date): string {
  if (!ultimaVez) return 'nunca'
  const dias = diasDesde(new Date(ultimaVez), ahora)
  if (dias === 0) return 'practicó hoy'
  if (dias === 1) return 'practicó ayer'
  return `practicó hace ${dias} días`
}

export interface QuitadoCrudo {
  userId: string
  nombre: string
  materia: string
  materiaId: number
  /** `removed_at`, o `updated_at` si la 027 no corrió. */
  quitadoEl: string
}

export interface FilaQuitado {
  userId: string
  nombre: string
  materias: { id: number; nombre: string }[]
  quitadoEl: string
}

/**
 * Una fila por persona quitada. Quien sigue activo en otro grupo del docente
 * no está "quitado": sigue en el listado.
 */
export function armarQuitados(quitados: QuitadoCrudo[], activos: Set<string>): FilaQuitado[] {
  const porPersona = new Map<string, QuitadoCrudo[]>()
  for (const fila of quitados) {
    if (activos.has(fila.userId)) continue
    porPersona.set(fila.userId, [...(porPersona.get(fila.userId) ?? []), fila])
  }
  return [...porPersona.entries()]
    .map(([userId, filas]) => ({
      userId,
      nombre: filas[0].nombre,
      materias: unicasPorId(filas.map((f) => ({ id: f.materiaId, nombre: f.materia }))),
      quitadoEl: filas.map((f) => f.quitadoEl).sort().at(-1) as string,
    }))
    .sort((a, b) => (a.quitadoEl === b.quitadoEl ? a.nombre.localeCompare(b.nombre, 'es') : a.quitadoEl > b.quitadoEl ? -1 : 1))
}

// ─── Sugerencia y resumen ─────────────────────────────────────────────────────

/** A partir de cuántos días sin practicar vale la pena avisar. */
export const DIAS_PARA_SUGERIR = 3

export interface Sugerencia {
  userId: string
  nombre: string
  /** Días sin practicar, si ese es el hecho que motiva la sugerencia. */
  dias: number | null
  tema: string | null
  materiaId: number | null
  /** EQD1.3: la materia del tema, solo si tiene más de una. */
  materia?: string
}

/** Con qué materia se arma la tarea del tema flojo; null: no se sabe y la elige la docente. */
export function materiaDelTemaFlojo(fila: Pick<FilaAlumno, 'temaMasFlojoMateria' | 'temaMasFlojoMateriaId'> & { materias: readonly { id: number; nombre: string }[] }): number | null {
  // EQC9.1 · Con varias materias no se sabe de cuál es el tema: la elige la docente al armar.
  // EQD1.3: con varias, la materia del tema flojo. La única solo sirve si el tema es de ella.
  const delTema = fila.temaMasFlojoMateria
  if (fila.materias.length === 1 && (!delTema || claveDeMateria(delTema) === claveDeMateria(fila.materias[0].nombre))) return fila.materias[0].id
  return fila.temaMasFlojoMateriaId ?? null
}

/** El armado de una tarea, con la materia elegida si se sabe («Armar tarea» de Alumnos y «Armar un repaso» de «Hoy»). */
export const rutaParaArmarTarea = (materiaId: number | null | undefined) => `/teacher?seccion=tareas&armar=1${materiaId ? `&materia=${materiaId}` : ''}`

/**
 * La sugerencia que cierra el listado. UNA sola: si todo sugiere, nada sugiere.
 *
 * Gana quien lleva más días sin practicar teniendo un tema flojo; si nadie
 * está inactivo, quien tiene el tema más flojo. Si no hay ningún tema flojo y
 * nadie está inactivo, no hay sugerencia: un panel que inventa una acción
 * cuando no hace falta enseña a ignorarlo.
 */
export function elegirSugerencia(filas: FilaAlumno[], ahora: Date): Sugerencia | null {
  const laMateria = (fila: FilaAlumno) => (fila.temaMasFlojoMateria ? { materia: fila.temaMasFlojoMateria } : {})
  const conActividad = filas.filter((fila) => fila.userId && fila.ultimaVez)

  const inactivos = conActividad
    .map((fila) => ({ fila, dias: diasDesde(new Date(fila.ultimaVez as string), ahora) }))
    .filter(({ dias }) => dias >= DIAS_PARA_SUGERIR)
    .sort((a, b) => Number(Boolean(b.fila.temaMasFlojo)) - Number(Boolean(a.fila.temaMasFlojo)) || b.dias - a.dias)

  const elegido = inactivos[0]
  if (elegido) {
    return {
      userId: elegido.fila.userId as string,
      nombre: elegido.fila.nombre,
      dias: elegido.dias,
      tema: elegido.fila.temaMasFlojo,
      materiaId: materiaDelTemaFlojo(elegido.fila),
      ...laMateria(elegido.fila),
    }
  }

  const conFlojo = conActividad.find((fila) => fila.temaMasFlojo)
  if (!conFlojo) return null
  return {
    userId: conFlojo.userId as string,
    nombre: conFlojo.nombre,
    dias: null,
    tema: conFlojo.temaMasFlojo,
    materiaId: materiaDelTemaFlojo(conFlojo),
    ...laMateria(conFlojo),
  }
}

export interface ResumenAlumnos {
  /** Tareas (intentos de algo asignado) entregadas en los últimos 7 días. */
  tareasEstaSemana: number
  /** El tema flojo para más alumnos, y cuántos son sobre el total que ya practicó. */
  temaMasFlojo: { tema: string; materia?: string; alumnos: number; deCuantos: number } | null
}

export function resumir(
  temasPorAlumno: Map<string, TemaDeAlumno[]>,
  tareasEstaSemana: number,
): ResumenAlumnos {
  // EQD1.3: se cuenta por (materia, tema).
  const cuenta = new Map<string, { tema: string; materia?: string; alumnos: number }>()
  const materias: (string | undefined)[] = []
  let conDatos = 0
  for (const temas of temasPorAlumno.values()) {
    if (temas.some((tema) => tema.estado !== 'sin_datos')) conDatos++
    for (const tema of temas) {
      materias.push(tema.materia)
      if (tema.estado !== 'flojo') continue
      const clave = `${claveDeMateria(tema.materia)}|${tema.tema}`
      const suma = cuenta.get(clave) ?? { tema: tema.tema, materia: tema.materia, alumnos: 0 }
      suma.alumnos++
      cuenta.set(clave, suma)
    }
  }

  const masFlojo = [...cuenta.values()].sort((a, b) => b.alumnos - a.alumnos || a.tema.localeCompare(b.tema, 'es') || (a.materia ?? '').localeCompare(b.materia ?? '', 'es'))[0]
  const nombrar = hayVariasMaterias(materias)

  return {
    tareasEstaSemana,
    temaMasFlojo: masFlojo ? { tema: masFlojo.tema, ...(nombrar && masFlojo.materia ? { materia: masFlojo.materia } : {}), alumnos: masFlojo.alumnos, deCuantos: conDatos } : null,
  }
}

/**
 * AT3 · «Volver al listado» vuelve a la vista de donde se salió (Mis alumnos o
 * Mis grupos), no a la que toque por defecto: sin `vista` en la URL, un docente
 * de curso aterrizaba en sus grupos después de agregar un alumno.
 */
export function rutaDelListado(vista: 'alumnos' | 'grupos'): string {
  return `/teacher?seccion=alumnos&vista=${vista}`
}

// ─── Errores repetidos ────────────────────────────────────────────────────────

export interface ErrorAgrupable {
  id: number
  tema: string
  detectadoEl: string
  /** EQC8.4: errores de grupos distintos (otra materia) no se juntan: se marcan por separado. */
  grupoId?: number | null
}

export interface GrupoDeErrores<T extends ErrorAgrupable> {
  /** El más reciente del grupo: de él salen el texto y la fecha. */
  item: T
  /** Todos los `id` del grupo, para marcarlos juntos. */
  ids: number[]
  veces: number
}

/**
 * BD15 · Los errores con el mismo tema y el mismo texto se juntan en una fila («· 2 veces»). Conserva el orden de la primera aparición.
 * Ojo: se compara el texto ya truncado (`textoDe`), así que dos errores que empiezan igual y se cortan en el mismo punto se juntan. Es a propósito.
 */
export function agruparErrores<T extends ErrorAgrupable>(items: T[], textoDe: (item: T) => string): GrupoDeErrores<T>[] {
  const grupos = new Map<string, GrupoDeErrores<T>>()
  for (const item of items) {
    const clave = `${item.grupoId ?? ''}\u0000${item.tema}\u0000${textoDe(item)}`
    const actual = grupos.get(clave)
    if (!actual) {
      grupos.set(clave, { item, ids: [item.id], veces: 1 })
      continue
    }
    actual.ids.push(item.id)
    actual.veces += 1
    if (new Date(item.detectadoEl).getTime() > new Date(actual.item.detectadoEl).getTime()) actual.item = item
  }
  return [...grupos.values()]
}
