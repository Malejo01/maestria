import { avisosDeClave } from '@/lib/avisos-de-clave'
import { problemaDeFormato } from '@/lib/consigna-sin-formato'
import { pideMasDeUnValor } from '@/lib/consigna-multiple'
import { opcionesEquivalentes } from '@/lib/opciones-equivalentes'
import { normalizeQuestionText } from '@/lib/question-dedup'
import { isConceptualNumericQuestion } from '@/lib/quiz-scope'
import { problemaDeTipoMoodle } from '@/lib/tipos-moodle'
import { problemaDeCalidad } from '@/lib/validar-tipos-moodle'

/**
 * COM2a · El banco de preguntas por programa compartido: la parte pura (sin base ni IA).
 * Arquitectura en docs/decisiones/com2-banco-por-programa.md. La parte con base está en `programas-compartidos-banco-server.ts`.
 */

/**
 * C263 · La clave de un tema es su NOMBRE normalizado, nunca su id: el temario renumera los ids (`u-1-t-1`) en cada edición
 * (`validarTemario`). Es la misma normalización que la dedup de la generación.
 */
export function claveDeTema(nombre: string): string {
  return normalizeQuestionText(String(nombre ?? ''))
}

export interface TemaDelBanco {
  unidadClave: string
  unidadNombre: string
  temaClave: string
  temaNombre: string
}

const texto = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')

/**
 * Los temas de un temario (`programas_compartidos.temario`, o el de la copia de una alumna) como filas con clave por nombre.
 * Tolera un temario roto (devuelve lo que se pueda) y descarta el tema repetido dentro de la misma unidad.
 */
export function temasDelPrograma(temario: unknown): TemaDelBanco[] {
  if (!Array.isArray(temario)) return []
  const salida: TemaDelBanco[] = []
  for (const cruda of temario) {
    const u = (cruda ?? {}) as { name?: unknown; topics?: unknown }
    const unidadNombre = texto(u.name)
    const unidadClave = claveDeTema(unidadNombre)
    if (!unidadClave || !Array.isArray(u.topics)) continue
    const vistos = new Set<string>()
    for (const t of u.topics) {
      const temaNombre = texto((t as { name?: unknown } | null)?.name)
      const temaClave = claveDeTema(temaNombre)
      if (!temaClave || vistos.has(temaClave)) continue
      vistos.add(temaClave)
      salida.push({ unidadClave, unidadNombre, temaClave, temaNombre })
    }
  }
  return salida
}

export type MotivoDeNoApta = 'forma' | 'formato' | 'tipo' | 'calidad' | 'numerica-conceptual' | 'mas-de-un-valor' | 'opciones-equivalentes' | 'clave'

/**
 * C270 · ¿La pregunta puede entrar al banco, o seguir sirviéndose desde él? `null` si sí; si no, el primer motivo.
 * Son las mismas funciones que usa la generación (`lib/quiz-generation.ts`), no una copia de sus reglas:
 *  - BW0, `problemaDeFormato`: nada de formato invisible ni de lo que la pantalla no muestra;
 *  - los validadores de tipo de hoy (`problemaDeTipoMoodle`, `problemaDeCalidad`, numérica conceptual, más de un valor, opciones equivalentes);
 *  - CO4, `avisosDeClave`, vacío.
 * La dedup del tema (huella, firma numérica) es de `sumarAlBanco`, porque necesita lo que ya hay en el banco.
 */
export function motivoDeNoAptaParaElBanco(pregunta: unknown): MotivoDeNoApta | null {
  if (!pregunta || typeof pregunta !== 'object' || Array.isArray(pregunta)) return 'forma'
  const q = pregunta as Record<string, unknown>
  if (typeof q.type !== 'string' || !q.type) return 'forma'
  if (typeof q.question !== 'string' || !q.question.trim()) return 'forma'

  if (problemaDeFormato(q.question)) return 'formato'
  if (problemaDeTipoMoodle(q)) return 'tipo'
  if (problemaDeCalidad(q)) return 'calidad'
  if (isConceptualNumericQuestion(q)) return 'numerica-conceptual'
  if (pideMasDeUnValor(q)) return 'mas-de-un-valor'
  if (q.type === 'multiple_choice' && opcionesEquivalentes(q.options, q.question)) return 'opciones-equivalentes'
  if (avisosDeClave(q).length > 0) return 'clave'
  return null
}

export function aptaParaElBanco(pregunta: unknown): boolean {
  return motivoDeNoAptaParaElBanco(pregunta) === null
}

/** Cuántas preguntas por tema arma un lote (ADR, punto 2). */
export const PREGUNTAS_POR_TEMA_DEL_BANCO = 15

export type OrigenDeBanco = 'lote' | 'reposicion' | 'pase'
export type VerificacionDeBanco = 'ok' | 'no_aplica'

/** La variable que prende el banco: servir, reponer y sumar (todo apagado sin ella). */
export const VARIABLE_DEL_BANCO = 'MAESTRIA_BANCO_DEL_PROGRAMA'

export function bancoDelProgramaPrendido(env: Record<string, string | undefined> = process.env): boolean {
  return env[VARIABLE_DEL_BANCO] === '1'
}

export interface DatosDeLaFuente {
  variablePrendida: boolean
  tiene080: boolean
  /** `programa_compartido_id` de la materia personal. */
  programaId: number | null
  /** El programa tiene `institucion_id`. */
  programaConInstituto: boolean
  tipo: 'diagnostico' | 'practica' | 'simulacro'
  esInvitadoDelPortal: boolean
  /** Una cuenta con pase vigente en esa materia. */
  paseVigente: boolean
}

/**
 * COM2d (C265) · De dónde sale la práctica gratis: del banco del programa o de la generación de siempre.
 * Banco solo para práctica y diagnóstico, en una materia con programa de un instituto, para el invitado del portal o una cuenta sin pase.
 */
export function fuenteDeLaPractica(d: DatosDeLaFuente): 'banco' | 'generar' {
  if (!d.variablePrendida || !d.tiene080) return 'generar'
  if (d.programaId == null || !d.programaConInstituto) return 'generar'
  if (d.tipo !== 'practica' && d.tipo !== 'diagnostico') return 'generar'
  if (!d.esInvitadoDelPortal && d.paseVigente) return 'generar'
  return 'banco'
}
