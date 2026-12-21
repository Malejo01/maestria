/**
 * AG8: la práctica del invitado (quien entró a un grupo con su nombre, sin cuenta).
 *
 * Funciones puras. El tope es el que ya rige en lib/ai-rate-limit.ts
 * (`guest.quiz_generation`): acá no se define ninguno nuevo, se lee de ahí.
 * Lo que sí se decide acá es qué puede pedir un invitado: sólo el temario de
 * un grupo suyo, y sólo si el docente no apagó la práctica de invitados.
 */
import { AI_LIMITS } from '@/lib/ai-rate-limit'
import { PRACTICA_SIN_CUENTA } from '@/lib/textos'

/** Prácticas por día del invitado: el mismo número que el guard de IA. */
export const PRACTICAS_POR_DIA_DEL_INVITADO = AI_LIMITS.quiz_generation.guest.perDay

/** Cuántas le quedan hoy, con `usadas` las del último día (nunca negativo). */
export function practicasQueQuedan(usadas: number, limite: number = PRACTICAS_POR_DIA_DEL_INVITADO): number {
  const usadasValidas = Number.isFinite(usadas) && usadas > 0 ? Math.floor(usadas) : 0
  return Math.max(0, limite - usadasValidas)
}

/** El texto del tope a la vista. */
export function textoDeTope(quedan: number): string {
  return quedan > 0 ? PRACTICA_SIN_CUENTA.invitado.quedan(quedan) : PRACTICA_SIN_CUENTA.invitado.sinCupo
}

/** Un grupo del invitado, con el programa del que sale su temario y si la práctica de invitados está prendida. */
export interface GrupoDelInvitado {
  teacherProgramId: number
  /** Los grupos cerrados no dan práctica. */
  abierto: boolean
  /** Sin la 055 es siempre true (la válvula). */
  practicaInvitados: boolean
  /** AK1 · Ids de los temas que el docente abrió a la práctica; null o ausente = todo el temario (sin la 056, siempre). */
  temasAbiertos?: string[] | null
  /** Lo que el servidor usa en lugar de lo que mande el navegador. */
  subjectName?: string
  nivel?: string | null
  grado?: string | null
  units: { id?: unknown; name?: unknown; topics?: { id?: unknown; name?: unknown }[] }[]
}

export interface PedidoDePractica {
  teacherProgramId?: number | null
  topics?: { id?: unknown; name?: unknown }[]
}

type Tema = { id: string; name: string }
type Unidad = { id: string; name: string; topics: Tema[] }

export type PermisoDelInvitado =
  | { permitida: true; materia: string; nivel: string | null; grado: string | null; temas: Tema[]; unidades: Unidad[] }
  | { permitida: false; motivo: 'sin_programa' | 'no_es_de_su_grupo' | 'apagada' | 'fuera_del_temario' }

const cadena = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

/**
 * ¿Puede este invitado pedir esta práctica? Sólo si el programa es el de un
 * grupo abierto del que es miembro, la práctica de invitados no está apagada
 * y cada tema pedido está en el temario de ese programa, **por id**. El nombre
 * del tema, la materia y las unidades salen del programa guardado, nunca de
 * lo que mande el navegador (esos textos van al prompt).
 */
export function permisoDePracticaDelInvitado(pedido: PedidoDePractica, grupos: GrupoDelInvitado[]): PermisoDelInvitado {
  const programa = Number(pedido.teacherProgramId)
  if (!Number.isInteger(programa) || programa <= 0) return { permitida: false, motivo: 'sin_programa' }

  const delPrograma = grupos.filter((g) => g.teacherProgramId === programa && g.abierto)
  if (delPrograma.length === 0) return { permitida: false, motivo: 'no_es_de_su_grupo' }

  const prendidos = delPrograma.filter((g) => g.practicaInvitados)
  if (prendidos.length === 0) return { permitida: false, motivo: 'apagada' }

  const grupo = prendidos[0]
  // Un programa sin nombre de materia no tiene con qué generar: se trata como si no hubiera programa.
  if (!cadena(grupo.subjectName)) return { permitida: false, motivo: 'sin_programa' }
  // AK1: los temas abiertos son la unión de los de sus grupos prendidos; si alguno abre todo, todo.
  let abiertos: Set<string> | null = new Set()
  for (const g of prendidos) {
    if (!g.temasAbiertos) {
      abiertos = null
      break
    }
    g.temasAbiertos.forEach((id) => abiertos!.add(id))
  }
  const unidades: Unidad[] = []
  const porId = new Map<string, Tema>()
  for (const [n, unidad] of (grupo.units ?? []).entries()) {
    const temas: Tema[] = []
    for (const tema of unidad.topics ?? []) {
      const id = cadena(tema.id)
      const name = cadena(tema.name)
      if (!id || !name) continue
      if (abiertos && !abiertos.has(id)) continue
      temas.push({ id, name })
      if (!porId.has(id)) porId.set(id, { id, name })
    }
    unidades.push({ id: cadena(unidad.id) || `u${n + 1}`, name: cadena(unidad.name) || `Unidad ${n + 1}`, topics: temas })
  }

  const pedidos = Array.isArray(pedido.topics) ? pedido.topics : []
  if (pedidos.length === 0) return { permitida: false, motivo: 'fuera_del_temario' }
  const temas: Tema[] = []
  for (const tema of pedidos) {
    const encontrado = porId.get(cadena(tema?.id))
    if (!encontrado) return { permitida: false, motivo: 'fuera_del_temario' }
    if (!temas.some((t) => t.id === encontrado.id)) temas.push(encontrado)
  }

  return {
    permitida: true,
    materia: cadena(grupo.subjectName),
    nivel: grupo.nivel ? cadena(grupo.nivel) : null,
    grado: grupo.grado ? cadena(grupo.grado) : null,
    temas,
    unidades,
  }
}

/** Cuántas preguntas previas (y de cuántos caracteres) se le aceptan a un invitado. */
export const PREVIAS_DEL_INVITADO = { cantidad: 10, largo: 120 } as const

/** Lo máximo que pide un invitado de una vez. */
export const MAXIMO_DE_PREGUNTAS_DEL_INVITADO = 10

/** BW2 · Lo máximo que pide el invitado de una materia del portal (la misma tope que la práctica a medida). */
export const MAXIMO_DE_PREGUNTAS_DEL_PORTAL = 30

/** Los tipos que un invitado no puede pedir: el ensayo necesita a su docente. */
const TIPOS_QUE_NO_PUEDE = ['essay']

/** Las dificultades y modos que existen; lo demás vuelve al valor de siempre. */
const DIFICULTADES = ['basico', 'intermedio', 'avanzado']
const MODOS = ['teorico', 'practico', 'mixto']

/** Lo que de `QuizRequestParams` se reescribe (sin importarlo: este módulo es puro). */
interface ParamsAcotables {
  subject: string
  subjectUnits: unknown[]
  topics: { id: string; name: string }[]
  mode: string
  previousQuestions: { question?: string }[]
  pedagogyContext?: string
  questionCount: number
  nivel?: string
  grado?: string
  carrera: string
  difficulty: string
  explicitQuestionTypes: string[]
  tiposAGarantizar?: string[]
  rejectionNote?: string
}

/**
 * Lo que llega al prompt de un invitado. Del navegador sólo se conservan
 * decisiones de una lista cerrada (dificultad, modo, cantidad hasta 10, tipos);
 * todo texto libre (materia, temas, unidades, contexto, carrera, nota) se
 * reemplaza por lo que sale del programa del grupo o se descarta.
 */
export function acotarPedidoDelInvitado<T extends ParamsAcotables>(params: T, permiso: Extract<PermisoDelInvitado, { permitida: true }>, maximo: number = MAXIMO_DE_PREGUNTAS_DEL_INVITADO): T {
  const explicitQuestionTypes = params.explicitQuestionTypes.filter((t) => !TIPOS_QUE_NO_PUEDE.includes(t))
  return {
    ...params,
    subject: permiso.materia,
    subjectUnits: permiso.unidades,
    topics: permiso.temas,
    mode: MODOS.includes(params.mode) ? params.mode : 'practico',
    difficulty: DIFICULTADES.includes(params.difficulty) ? params.difficulty : 'intermedio',
    questionCount: Math.min(Math.max(1, params.questionCount), maximo),
    explicitQuestionTypes,
    ...(params.tiposAGarantizar ? { tiposAGarantizar: params.tiposAGarantizar.filter((t) => explicitQuestionTypes.includes(t)) } : {}),
    pedagogyContext: undefined,
    nivel: permiso.nivel ?? undefined,
    grado: permiso.grado ?? undefined,
    carrera: '',
    rejectionNote: undefined,
    // Para no repetir preguntas alcanzan unas pocas, cortas (sigue siendo texto que llega al prompt).
    previousQuestions: params.previousQuestions
      .slice(0, PREVIAS_DEL_INVITADO.cantidad)
      .map((q) => ({ question: typeof q?.question === 'string' ? q.question.slice(0, PREVIAS_DEL_INVITADO.largo) : '' })),
  } as T
}

/** El mensaje de cada rechazo. */
export function mensajeDeRechazo(motivo: Exclude<PermisoDelInvitado, { permitida: true }>['motivo']): string {
  if (motivo === 'apagada') return PRACTICA_SIN_CUENTA.invitado.apagada
  if (motivo === 'sin_programa') return PRACTICA_SIN_CUENTA.invitado.sinGrupo
  return PRACTICA_SIN_CUENTA.invitado.soloTemario
}

/**
 * La válvula de la 055: sin la columna, la práctica de invitados está prendida
 * en todos los grupos y la opción del docente no aparece.
 */
export function practicaDeInvitadosPrendida(valorDeLaColumna: unknown, tieneLa055: boolean): boolean {
  if (!tieneLa055) return true
  return valorDeLaColumna !== false
}
