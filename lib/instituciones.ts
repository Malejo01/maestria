import { createHash, randomBytes } from 'node:crypto'
import { tokenConForma } from '@/lib/token-con-forma'
export { tokenConForma }

/**
 * BC2 · Escuelas e institutos: la parte pura (sin base, sin red).
 *
 * Tres cosas viven acá y tienen tests:
 *  - la válvula `MAESTRIA_INSTITUCIONES=1` (apagada: 404 y nada en la interfaz);
 *  - el token de invitación (se muestra una vez; en la base queda solo su hash);
 *  - el umbral de privacidad: una celda de un curso con menos de `UMBRAL_DE_ALUMNOS` alumnos
 *    nunca se muestra EXACTA. BJ8: en lugar de ocultarse, se muestra en un RANGO («de 0 a 9»);
 *    los conteos que crecen, con tope («menos de 10» / «10 o más»). La coordinación ve cursos
 *    y temas, nunca personas ni respuestas.
 */

/** Menos de cinco alumnos en una celda: no se muestra. */
export const UMBRAL_DE_ALUMNOS = 5

/**
 * CG3 · Pregunta 9 del corte 3: ¿la coordinación ve los temas flojos de CADA curso? Supuesto vigente: NO.
 * Con `false` ningún curso trae `temasFlojos`, la tabla no tiene la columna y la consulta de temas por curso
 * no se ejecuta; siguen los «temas que más cuestan» de toda la institución, con los cursos visibles.
 * Con `true` todo queda como en el corte 2 (BG2). Es la única llave de este supuesto.
 */
export const TEMAS_POR_CURSO_EN_LA_COORDINACION = false

/** Una invitación sirve una vez y vence a los 7 días. */
export const DIAS_DE_UNA_INVITACION = 7

/** BJ8 · Ancho de la banda de alumnos en rango: de 10 en 10, desde 0. */
export const ANCHO_DE_BANDA = 10
/** BJ8 · Tope de los conteos que crecen con el tiempo (entregas, temas flojos): «menos de 10» / «10 o más». */
export const TOPE_DE_RANGO = 10

export type RolEnInstitucion = 'coordinacion' | 'docente'

/** La válvula. Apagada por defecto: solo el valor exacto `1` la prende. */
export function institucionesActivas(env: Record<string, string | undefined> = process.env): boolean {
  return env.MAESTRIA_INSTITUCIONES === '1'
}

/** Un token nuevo: 32 bytes al azar, en base64url (43 caracteres). */
export function nuevoTokenDeInvitacion(): string {
  return randomBytes(32).toString('base64url')
}

/**
 * Lo único que se guarda del token. No hace falta `timingSafeEqual`: el token nunca se compara
 * en la aplicación; la base busca por igualdad del HASH (índice único), y un atacante que mide
 * tiempos solo aprende algo sobre el hash de lo que él mismo mandó, no sobre un token real.
 * Con 256 bits al azar no hay nada que adivinar poco a poco.
 */
export function hashDelToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

/** ¿Tiene la forma de un token nuestro? Corta la consulta antes de ir a la base con basura. */

export function venceElDe(ahora: Date, dias: number = DIAS_DE_UNA_INVITACION): Date {
  return new Date(ahora.getTime() + dias * 86_400_000)
}

export type EstadoDeInvitacion = 'vigente' | 'usada' | 'vencida' | 'inexistente'

export function estadoDeInvitacion(
  fila: { usadaEl: Date | null; venceEl: Date } | null,
  ahora: Date,
): EstadoDeInvitacion {
  if (!fila) return 'inexistente'
  if (fila.usadaEl) return 'usada'
  if (fila.venceEl.getTime() <= ahora.getTime()) return 'vencida'
  return 'vigente'
}

/** Lo que la base devuelve por curso: solo conteos, nunca una persona. */
export interface CursoCrudo {
  id: number
  curso: string
  materia: string
  docente: string
  alumnos: number
  tareas: number
  entregas: number
  /** Alumnos distintos que entregaron algo (para el umbral de las entregas). */
  alumnosConEntrega: number
}

/** Lo que la base devuelve por tema (de un curso o de toda la institución). */
export interface TemaCrudo {
  tema: string
  alumnos: number
  respuestas: number
  correctas: number
}

/** BG2 · Lo que la base devuelve por curso y tema (solo conteos; solo de cursos con alumnos suficientes). */
export interface TemaPorCursoCrudo extends TemaCrudo {
  cursoId: number
}

/**
 * BJ8 · Un rango con los bordes escritos e incluidos: `{ desde: 0, hasta: 9 }` es «de 0 a 9».
 * Con `conTope`, `hasta: 9` es «menos de 10» y `hasta: null` es «10 o más» (`desde: 10`).
 */
export interface RangoDeConteo {
  desde: number
  hasta: number | null
  conTope?: boolean
}

/**
 * BJ8 · Alumnos de un curso chico, a su banda fija de `ancho` desde 0 (0–9, 10–19…). Solo se usa con
 * cursos de menos de `UMBRAL_DE_ALUMNOS` alumnos, así que SIEMPRE da «de 0 a 9»: la banda no cambia con
 * el tiempo y por eso no deja deducir nada comparando días. NO sirve para conteos que crecen (ver
 * `rangoConTope`). Un valor negativo o no finito se toma como 0.
 */
export function rangoDeConteo(valor: number, ancho: number = ANCHO_DE_BANDA): RangoDeConteo {
  const v = Number.isFinite(valor) && valor > 0 ? Math.floor(valor) : 0
  const a = Math.max(2, Math.floor(ancho))
  const desde = Math.floor(v / a) * a
  return { desde, hasta: desde + a - 1 }
}

/**
 * BJ8 · Los conteos que CRECEN con el tiempo (entregas, temas flojos de un curso chico) van con tope:
 * «menos de 10» o «10 o más». Con bandas fijas de 10 se podría comparar dos días: si pasa de «de 0 a 9»
 * a «de 10 a 19», el valor era exactamente 10. Con tope, la única frontera posible es el 10 y solo se
 * cruza una vez («menos de 10» → «10 o más»); no hay más cortes que revelen el valor.
 */
export function rangoConTope(valor: number, tope: number = TOPE_DE_RANGO): RangoDeConteo {
  const v = Number.isFinite(valor) && valor > 0 ? Math.floor(valor) : 0
  return v < tope ? { desde: 0, hasta: tope - 1, conTope: true } : { desde: tope, hasta: null, conTope: true }
}

export interface CursoVisible {
  id: number
  curso: string
  materia: string
  docente: string
  tareas: number
  /** null si hay menos de `UMBRAL_DE_ALUMNOS` alumnos: no se muestra. */
  alumnos: number | null
  /** null si entregaron menos de `UMBRAL_DE_ALUMNOS` alumnos distintos. */
  entregas: number | null
  /** true si algún dato del curso quedó oculto (por el umbral o por la supresión complementaria). */
  conDatosOcultos: boolean
  /** BG2 · Temas flojos del curso: null si la celda está en rango u oculta. */
  temasFlojos: { cantidad: number; nombres: TemaVisible[] } | null
  /**
   * BJ8 · Las celdas que no se muestran exactas pero sí en rango (un curso con menos de
   * `UMBRAL_DE_ALUMNOS` alumnos). Una celda con rango tiene su valor exacto en null.
   */
  enRango: { alumnos?: RangoDeConteo; entregas?: RangoDeConteo; temasFlojos?: RangoDeConteo }
}

export interface TemaVisible {
  tema: string
  alumnos: number
  /** Porcentaje entero de respuestas correctas (0 a 100). */
  aciertos: number
}

export function sobreElUmbral(alumnos: number): boolean {
  return Number.isFinite(alumnos) && alumnos >= UMBRAL_DE_ALUMNOS
}

export function cursoParaMostrar(c: CursoCrudo): CursoVisible {
  const alumnosVisibles = sobreElUmbral(c.alumnos)
  const entregasVisibles = sobreElUmbral(c.alumnosConEntrega)
  return {
    id: c.id,
    curso: c.curso,
    materia: c.materia,
    docente: c.docente,
    tareas: c.tareas,
    alumnos: alumnosVisibles ? c.alumnos : null,
    entregas: entregasVisibles ? c.entregas : null,
    conDatosOcultos: !alumnosVisibles || !entregasVisibles,
    temasFlojos: null,
    enRango: {},
  }
}

/**
 * Los temas flojos: solo los de al menos `UMBRAL_DE_ALUMNOS` alumnos distintos, del más
 * flojo al más sólido, y hasta `limite`. Un tema sin respuestas no entra.
 */
export function temasFlojosParaMostrar(temas: TemaCrudo[], limite = 5): TemaVisible[] {
  return temas
    .filter((t) => sobreElUmbral(t.alumnos) && t.respuestas > 0)
    .map((t) => ({ tema: t.tema, alumnos: t.alumnos, aciertos: Math.round((t.correctas / t.respuestas) * 100) }))
    .sort((a, b) => a.aciertos - b.aciertos || b.alumnos - a.alumnos || a.tema.localeCompare(b.tema, 'es'))
    .slice(0, Math.max(0, limite))
}

export interface VistaDeCoordinacion {
  institucion: { id: number; nombre: string }
  cursos: CursoVisible[]
  temasFlojos: TemaVisible[]
  /** Cursos que no llegan al umbral (para decirlo sin mostrar números; con uno solo, la pantalla no dice cuántos). */
  cursosConPocosAlumnos: number
  /**
   * BG2 · Suma de lo que se muestra EXACTO (nunca de lo oculto ni de lo que está en rango, BJ8: si un
   * curso en rango entrara a la suma, restando los exactos se obtendría su número); null si no hay nada exacto.
   */
  totales: { alumnos: number | null; entregas: number | null }
}

/**
 * LA REGLA CONSERVADORA CONTRA LA RESTA: los temas (y cualquier total de la institución) se
 * calculan SOLO con los cursos visibles, es decir, los de al menos `UMBRAL_DE_ALUMNOS` alumnos.
 * Un curso oculto no aporta a ningún agregado: así nadie puede restar el total de la suma de
 * los cursos grandes para deducir qué hizo uno chico. La consulta recibe estos ids.
 */
export function idsDeCursosVisibles(cursos: CursoCrudo[]): number[] {
  return cursos.filter((c) => sobreElUmbral(c.alumnos)).map((c) => c.id)
}

/** Un tema es flojo si acierta menos de este porcentaje. */
export const PORCENTAJE_DE_TEMA_FLOJO = 60

/** Los temas flojos de un curso: al menos `UMBRAL_DE_ALUMNOS` alumnos distintos y menos de 60 % de aciertos. */
export function temasFlojosDelCurso(cursoId: number, temasPorCurso: TemaPorCursoCrudo[]): TemaVisible[] {
  return temasFlojosParaMostrar(
    temasPorCurso.filter((t) => t.cursoId === cursoId),
    Number.MAX_SAFE_INTEGER,
  ).filter((t) => t.aciertos < PORCENTAJE_DE_TEMA_FLOJO)
}

/** Suma solo lo visible; sin nada visible, null (no un 0 que parezca un dato). */
export function sumaDeVisibles(valores: (number | null)[]): number | null {
  const visibles = valores.filter((v): v is number => v !== null)
  return visibles.length === 0 ? null : visibles.reduce((a, b) => a + b, 0)
}

/**
 * BG4/BJ8 · De las celdas de datos (alumnos, entregas, temas flojos) de la tabla: cuántas están
 * ocultas de verdad (sin número ni rango) y cuántas se muestran en rango. Solo cuenta: no dice
 * cuáles ni por qué, para no delatar al curso chico.
 */
export function resumenDeOcultos(
  cursos: CursoVisible[],
  conTemasPorCurso: boolean = TEMAS_POR_CURSO_EN_LA_COORDINACION,
): { ocultos: number; enRango: number; total: number; masDeLaMitad: boolean } {
  const total = cursos.length * (conTemasPorCurso ? 3 : 2)
  let ocultos = 0
  let enRango = 0
  for (const c of cursos) {
    const celdas: [unknown, RangoDeConteo | undefined][] = [
      [c.alumnos, c.enRango?.alumnos],
      [c.entregas, c.enRango?.entregas],
      ...(conTemasPorCurso ? ([[c.temasFlojos, c.enRango?.temasFlojos]] as [unknown, RangoDeConteo | undefined][]) : []),
    ]
    for (const [exacto, rango] of celdas) {
      if (exacto !== null) continue
      if (rango) enRango++
      else ocultos++
    }
  }
  return { ocultos, enRango, total, masDeLaMitad: total > 0 && ocultos * 2 > total }
}

export function armarVistaDeCoordinacion(
  institucion: { id: number; nombre: string },
  cursos: CursoCrudo[],
  temas: TemaCrudo[],
  temasPorCurso: TemaPorCursoCrudo[] = [],
  conTemasPorCurso: boolean = TEMAS_POR_CURSO_EN_LA_COORDINACION,
): VistaDeCoordinacion {
  // BJ8 · Las celdas de un curso chico salen en rango. No hay supresión complementaria: ningún número
  // publicado incluye a un curso en rango (los totales suman solo los exactos y los temas de la
  // institución solo cuentan cursos visibles), así que no hay con qué restar para despejar un exacto.
  const visibles: CursoVisible[] = cursos.map((c) => {
    const base = cursoParaMostrar(c)
    const flojos = conTemasPorCurso ? temasFlojosDelCurso(c.id, temasPorCurso) : []
    const alumnosChico = !sobreElUmbral(c.alumnos)
    const entregasChico = !sobreElUmbral(c.alumnosConEntrega)
    const enRango: CursoVisible['enRango'] = {}
    if (alumnosChico) {
      enRango.alumnos = rangoDeConteo(c.alumnos)
      if (conTemasPorCurso) enRango.temasFlojos = rangoConTope(flojos.length)
    }
    if (entregasChico) enRango.entregas = rangoConTope(c.entregas)
    return {
      ...base,
      alumnos: alumnosChico ? null : c.alumnos,
      entregas: entregasChico ? null : c.entregas,
      temasFlojos: !conTemasPorCurso || alumnosChico ? null : { cantidad: flojos.length, nombres: flojos.slice(0, 3) },
      conDatosOcultos: alumnosChico || entregasChico,
      enRango,
    }
  })
  return {
    institucion,
    cursos: visibles,
    temasFlojos: temasFlojosParaMostrar(temas),
    cursosConPocosAlumnos: visibles.filter((c) => c.conDatosOcultos).length,
    totales: {
      alumnos: sumaDeVisibles(visibles.map((c) => c.alumnos)),
      entregas: sumaDeVisibles(visibles.map((c) => c.entregas)),
    },
  }
}

/** ¿Quién puede qué? Función pura para que la regla tenga un solo lugar y tests. */
export function puedeVerLaCoordinacion(rol: RolEnInstitucion | null | undefined): boolean {
  return rol === 'coordinacion'
}

export function puedeInvitar(rol: RolEnInstitucion | null | undefined): boolean {
  return rol === 'coordinacion'
}

/** BG2 · Quitar a un docente o revocar una invitación: solo la coordinación de ESA institución. */
export function puedeQuitar(rol: RolEnInstitucion | null | undefined): boolean {
  return rol === 'coordinacion'
}

/** La coordinación no se quita a sí misma ni a otra coordinación: solo a docentes. */
export function sePuedeQuitarA(
  quien: { userId: string; rol: RolEnInstitucion | null | undefined },
  objetivo: { userId: string; rol: RolEnInstitucion } | null,
): boolean {
  return puedeQuitar(quien.rol) && !!objetivo && objetivo.rol === 'docente' && objetivo.userId !== quien.userId
}
