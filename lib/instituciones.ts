import { createHash, randomBytes } from 'node:crypto'

/**
 * BC2 · Escuelas e institutos: la parte pura (sin base, sin red).
 *
 * Tres cosas viven acá y tienen tests:
 *  - la válvula `MAESTRIA_INSTITUCIONES=1` (apagada: 404 y nada en la interfaz);
 *  - el token de invitación (se muestra una vez; en la base queda solo su hash);
 *  - el umbral de privacidad: una celda con menos de `UMBRAL_DE_ALUMNOS` alumnos no se
 *    muestra, ni su número ni su porcentaje. La coordinación ve cursos y temas, nunca
 *    personas ni respuestas.
 */

/** Menos de cinco alumnos en una celda: no se muestra. */
export const UMBRAL_DE_ALUMNOS = 5

/** Una invitación sirve una vez y vence a los 7 días. */
export const DIAS_DE_UNA_INVITACION = 7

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
  /** true si algún dato del curso quedó oculto por el umbral. */
  conDatosOcultos: boolean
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

export function armarVistaDeCoordinacion(
  institucion: { id: number; nombre: string },
  cursos: CursoCrudo[],
  temas: TemaCrudo[],
): VistaDeCoordinacion {
  const visibles = cursos.map(cursoParaMostrar)
  return {
    institucion,
    cursos: visibles,
    temasFlojos: temasFlojosParaMostrar(temas),
    cursosConPocosAlumnos: visibles.filter((c) => c.alumnos === null).length,
  }
}

/** ¿Quién puede qué? Función pura para que la regla tenga un solo lugar y tests. */
export function puedeVerLaCoordinacion(rol: RolEnInstitucion | null | undefined): boolean {
  return rol === 'coordinacion'
}

export function puedeInvitar(rol: RolEnInstitucion | null | undefined): boolean {
  return rol === 'coordinacion'
}
