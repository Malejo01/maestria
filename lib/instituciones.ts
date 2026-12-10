import { createHash, randomBytes } from 'node:crypto'

/**
 * BC2 · Escuelas e institutos: la parte pura (sin base, sin red).
 *
 * Tres cosas viven acá y tienen tests:
 *  - la válvula `MAESTRIA_INSTITUCIONES=1` (apagada: 404 y nada en la interfaz);
 *  - el token de invitación (se muestra una vez; en la base queda solo su hash);
 *  - el umbral de privacidad: una celda de un curso con menos de `UMBRAL_DE_ALUMNOS` alumnos
 *    nunca se muestra EXACTA. BJ8: en lugar de ocultarse, se muestra en un RANGO («de 0 a 9»);
 *    los porcentajes, en bandas de 20 puntos («entre 60 % y 80 %»). La coordinación ve cursos
 *    y temas, nunca personas ni respuestas.
 */

/** Menos de cinco alumnos en una celda: no se muestra. */
export const UMBRAL_DE_ALUMNOS = 5

/** Una invitación sirve una vez y vence a los 7 días. */
export const DIAS_DE_UNA_INVITACION = 7

/** BJ8 · Ancho de la banda de un conteo en rango (alumnos, entregas, temas): de 10 en 10, desde 0. */
export const ANCHO_DE_BANDA = 10
/** BJ8 · Ancho de la banda de un porcentaje: de 20 puntos. */
export const ANCHO_DE_BANDA_PORCENTUAL = 20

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
export function tokenConForma(token: unknown): token is string {
  return typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token)
}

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

/** BJ8 · Un rango con los dos bordes escritos e incluidos: `{ desde: 0, hasta: 9 }` es «de 0 a 9». */
export interface RangoDeConteo {
  desde: number
  hasta: number
}

/**
 * BJ8 · De un conteo a su banda fija: de `ancho` en `ancho` desde 0 (0–9, 10–19, 20–29…). Un valor
 * negativo o no finito se toma como 0. La banda no depende de otros datos: dos cursos con el mismo
 * conteo muestran la misma banda, y la banda de un conteo no dice dónde cae dentro de ella.
 */
export function rangoDeConteo(valor: number, ancho: number = ANCHO_DE_BANDA): RangoDeConteo {
  const v = Number.isFinite(valor) && valor > 0 ? Math.floor(valor) : 0
  const a = Math.max(2, Math.floor(ancho))
  const desde = Math.floor(v / a) * a
  return { desde, hasta: desde + a - 1 }
}

/**
 * BJ8 · De un porcentaje (0 a 100) a su banda de 20 puntos con los bordes a la vista: 60 a 80 %.
 * El borde compartido pertenece a la banda de arriba (60 → 60–80; 80 → 80–100); 100 queda en 80–100.
 */
export function rangoDePorcentaje(porcentaje: number): RangoDeConteo {
  const p = Number.isFinite(porcentaje) ? Math.min(100, Math.max(0, porcentaje)) : 0
  const desde = Math.min(100 - ANCHO_DE_BANDA_PORCENTUAL, Math.floor(p / ANCHO_DE_BANDA_PORCENTUAL) * ANCHO_DE_BANDA_PORCENTUAL)
  return { desde, hasta: desde + ANCHO_DE_BANDA_PORCENTUAL }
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

/**
 * BG2 · SUPRESIÓN COMPLEMENTARIA. Recibe una grilla de números y cuáles ya se ocultan por el
 * umbral (primarias) y devuelve qué celdas quedan ocultas al final.
 *
 * Una sola celda oculta en una fila o columna se despeja por resta (con un total, o sabiendo
 * que los demás suman tanto). Por eso, si una fila o columna queda con EXACTAMENTE una celda
 * oculta, se oculta además otra de la misma línea: la de menor valor positivo (la que menos
 * información pierde; un 0 se adivina y no protegería), y a igual valor la primera. Como ocultar
 * una puede dejar otra línea con una sola oculta, se repite hasta que no cambie nada. Termina:
 * solo se agregan celdas ocultas, nunca se quitan.
 */
export function suprimirComplementarias(valores: number[][], primarias: boolean[][]): boolean[][] {
  const ocultas = primarias.map((fila) => [...fila])
  const filas = ocultas.length
  const columnas = filas === 0 ? 0 : ocultas[0].length
  const ocultarUna = (celdas: [number, number][]) => {
    const ocultasEnLinea = celdas.filter(([f, c]) => ocultas[f][c]).length
    if (ocultasEnLinea !== 1) return false
    const candidatas = celdas.filter(([f, c]) => !ocultas[f][c])
    if (candidatas.length === 0) return false
    candidatas.sort(([f1, c1], [f2, c2]) => {
      const v1 = valores[f1][c1]
      const v2 = valores[f2][c2]
      return (v1 === 0 ? 1 : 0) - (v2 === 0 ? 1 : 0) || v1 - v2 || f1 - f2 || c1 - c2
    })
    const [f, c] = candidatas[0]
    ocultas[f][c] = true
    return true
  }
  let cambio = true
  while (cambio) {
    cambio = false
    for (let f = 0; f < filas; f++) {
      if (ocultarUna(Array.from({ length: columnas }, (_, c) => [f, c] as [number, number]))) cambio = true
    }
    for (let c = 0; c < columnas; c++) {
      if (ocultarUna(Array.from({ length: filas }, (_, f) => [f, c] as [number, number]))) cambio = true
    }
  }
  return ocultas
}

/**
 * La grilla de la coordinación: una fila por curso y tres columnas (alumnos, entregas, temas
 * flojos). Primarias: alumnos con menos de 5 alumnos; entregas con menos de 5 alumnos que
 * entregaron; temas flojos si el curso tiene menos de 5 alumnos.
 */
export function grillaDeCursos(cursos: CursoCrudo[], temasPorCurso: TemaPorCursoCrudo[]): { valores: number[][]; ocultas: boolean[][] } {
  const valores = cursos.map((c) => [c.alumnos, c.entregas, temasFlojosDelCurso(c.id, temasPorCurso).length])
  const primarias = cursos.map((c) => [!sobreElUmbral(c.alumnos), !sobreElUmbral(c.alumnosConEntrega), !sobreElUmbral(c.alumnos)])
  return { valores, ocultas: suprimirComplementarias(valores, primarias) }
}

/**
 * BJ8 · ¿La banda de este valor deja deducir el exacto? Una banda de `ANCHO_DE_BANDA` valores nunca lo
 * hace por sí sola; el caso que sí es el de una banda de un solo valor (ancho 1), que es el número.
 * Además los totales de la tabla excluyen a los cursos en rango, así que no hay con qué restar.
 */
export function rangoNoProtege(valor: number, ancho: number = ANCHO_DE_BANDA): boolean {
  void valor
  return Math.floor(ancho) < 2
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
export function resumenDeOcultos(cursos: CursoVisible[]): { ocultos: number; enRango: number; total: number; masDeLaMitad: boolean } {
  const total = cursos.length * 3
  let ocultos = 0
  let enRango = 0
  for (const c of cursos) {
    const celdas: [unknown, RangoDeConteo | undefined][] = [
      [c.alumnos, c.enRango?.alumnos],
      [c.entregas, c.enRango?.entregas],
      [c.temasFlojos, c.enRango?.temasFlojos],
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
): VistaDeCoordinacion {
  // BJ8 · Las celdas de un curso chico salen en rango. La grilla de la supresión complementaria solo
  // oculta de verdad las que un rango no protege (`rangoNoProtege`); hoy ninguna, pero la regla queda
  // puesta: si alguna vez la banda deja deducir el exacto, la celda se oculta y arrastra a su línea.
  const valores = cursos.map((c) => [c.alumnos, c.entregas, temasFlojosDelCurso(c.id, temasPorCurso).length])
  const primarias = valores.map((fila) => fila.map((v) => rangoNoProtege(v)))
  const ocultasDeVerdad = suprimirComplementarias(valores, primarias)
  const visibles: CursoVisible[] = cursos.map((c, i) => {
    const base = cursoParaMostrar(c)
    const [alumnosOculto, entregasOculto, temasOculto] = ocultasDeVerdad[i]
    const flojos = temasFlojosDelCurso(c.id, temasPorCurso)
    const alumnosChico = !sobreElUmbral(c.alumnos)
    const entregasChico = !sobreElUmbral(c.alumnosConEntrega)
    const enRango: CursoVisible['enRango'] = {}
    if (alumnosChico && !alumnosOculto) enRango.alumnos = rangoDeConteo(c.alumnos)
    if (entregasChico && !entregasOculto) enRango.entregas = rangoDeConteo(c.entregas)
    if (alumnosChico && !temasOculto) enRango.temasFlojos = rangoDeConteo(flojos.length)
    return {
      ...base,
      alumnos: alumnosChico || alumnosOculto ? null : c.alumnos,
      entregas: entregasChico || entregasOculto ? null : c.entregas,
      temasFlojos: alumnosChico || temasOculto ? null : { cantidad: flojos.length, nombres: flojos.slice(0, 3) },
      // «Con datos ocultos»: cualquier celda que no se muestra exacta (en rango u oculta).
      conDatosOcultos: alumnosChico || entregasChico || alumnosOculto || entregasOculto || temasOculto,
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
