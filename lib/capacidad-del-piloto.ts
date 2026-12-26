/**
 * CX4 · Cuántos alumnos aguanta un día del piloto. Lógica pura: costos medidos + topes del código → escenarios.
 *
 * Los topes se IMPORTAN del código (no se copian): el pozo de invitados (`ai-usage.ts`), el tope por invitado
 * (`AI_LIMITS.autodidacta.guest`, el cubo de la práctica del portal, BV5) y el tope de altas por IP
 * (`reglaDeTope` de `/api/i/<slug>/entrar`, C6). El pozo de producción es una variable de Vercel
 * (`AI_GUEST_DAILY_BUDGET_USD`): va como parámetro.
 *
 * No cambia ningún tope: los decide Mauro (C188).
 */
import { AI_LIMITS } from '@/lib/ai-rate-limit'
import { DEFAULT_DAILY_BUDGET_USD, DEFAULT_GUEST_DAILY_BUDGET_USD } from '@/lib/ai-usage'
import { reglaDeTope } from '@/lib/tope-de-escrituras'
import { esSoloLectura } from '@/lib/topes-por-plan'

export { esSoloLectura }

/** Endpoint de `ai_usage_log` de la práctica de un invitado del portal (bucket `autodidacta`). */
export const ENDPOINT_DE_GENERACION = 'autodidacta'
/** Endpoint de las generaciones de cuestionarios: también pasan por el verificador, así que cuentan para la razón. */
export const ENDPOINT_DE_CUESTIONARIOS = 'quiz_generation'
/** Endpoint del verificador de claves (AS0): no es un bucket, pero cuesta y va con cada generación. */
export const ENDPOINT_DEL_VERIFICADOR = 'verificar_pregunta'

export interface Percentiles { mediana: number; p90: number }

export interface CostosPorUso {
  /** USD de una llamada de generación. */
  generacion: Percentiles
  /** USD de una llamada del verificador. */
  verificador: Percentiles
  /** Llamadas del verificador por cada generación (medido: llamadas del verificador / llamadas de generación de `autodidacta` y `quiz_generation`, que son las que se verifican). */
  verificacionesPorGeneracion: number
}

export interface TopesDelPortal {
  /** Pozo diario de invitados (D1). */
  pozoInvitadosUsd: number
  /** Pozo diario de todo el proyecto: los invitados también suman acá. */
  pozoGlobalUsd: number
  porInvitadoPorDia: number
  porInvitadoPorHora: number
  altasPorHoraPorIp: number
}

export interface DefinicionDeEscenario {
  nombre: string
  invitados: number
  /** Generaciones que intenta cada invitado en el día. */
  generacionesPorInvitado: number
  /** En cuántas horas se reparte ese uso (ritmo parejo). Todos entran en la primera hora. */
  horasDeClase: number
  /** Hora del día en que empieza (0 a 24). */
  horaDeInicio: number
}

export type Corte = 'ninguno' | 'ip' | 'por-invitado-hora' | 'pozo' | 'por-invitado-dia'

export interface Escenario {
  nombre: string
  invitados: number
  generacionesPorInvitado: number
  horasDeClase: number
  horaDeInicio: number
  costoPorGeneracion: Percentiles
  /** Generaciones que cada invitado llega a hacer (tope por día aplicado). */
  generacionesQueHace: number
  gastoDelDiaUsd: Percentiles
  invitadosQueAlcanzaElPozo: Percentiles
  alcanzaElPozo: { mediana: boolean; p90: boolean }
  alcanzaElGlobal: { mediana: boolean; p90: boolean }
  /** Hora del día en que se agota el pozo de invitados, o null si no se agota. */
  horaDeCorte: { mediana: number | null; p90: number | null }
  cortaLaIp: boolean
  invitadosQueQuedanAfuera: number
  /** Qué tope corta primero, con los costos medianos. */
  cortaPrimero: Corte
  /** Generaciones que le quedan a cada invitado de su cupo del día. */
  generacionesQueLeQuedan: number
}

const redondear = (n: number) => Math.round(n * 1e9) / 1e9

function costoPorGeneracion(costos: CostosPorUso): Percentiles {
  return {
    mediana: redondear(costos.generacion.mediana + costos.verificacionesPorGeneracion * costos.verificador.mediana),
    p90: redondear(costos.generacion.p90 + costos.verificacionesPorGeneracion * costos.verificador.p90),
  }
}

export function escenarios(costos: CostosPorUso, topes: TopesDelPortal, definiciones: DefinicionDeEscenario[]): Escenario[] {
  const costo = costoPorGeneracion(costos)
  return definiciones.map((d) => {
    const hace = Math.min(d.generacionesPorInvitado, topes.porInvitadoPorDia)
    const gasto = { mediana: redondear(d.invitados * hace * costo.mediana), p90: redondear(d.invitados * hace * costo.p90) }
    const alcanza = (usd: number, tope: number) => usd >= tope
    const alcanzaElPozo = { mediana: alcanza(gasto.mediana, topes.pozoInvitadosUsd), p90: alcanza(gasto.p90, topes.pozoInvitadosUsd) }
    const alcanzaElGlobal = { mediana: alcanza(gasto.mediana, topes.pozoGlobalUsd), p90: alcanza(gasto.p90, topes.pozoGlobalUsd) }
    const horasHastaElPozo = (usd: number) => (usd >= topes.pozoInvitadosUsd ? (d.horasDeClase * topes.pozoInvitadosUsd) / usd : null)
    const hMediana = horasHastaElPozo(gasto.mediana)
    const hP90 = horasHastaElPozo(gasto.p90)
    const cortaLaIp = d.invitados > topes.altasPorHoraPorIp

    // Cuándo corta cada tope (horas desde que empieza la clase), con el costo mediano. El primero en cortar gana.
    const ritmo = d.generacionesPorInvitado / d.horasDeClase
    const candidatos: [Corte, number][] = []
    if (cortaLaIp) candidatos.push(['ip', 0])
    if (ritmo > topes.porInvitadoPorHora) candidatos.push(['por-invitado-hora', topes.porInvitadoPorHora / ritmo])
    if (hMediana !== null) candidatos.push(['pozo', hMediana])
    if (d.generacionesPorInvitado > topes.porInvitadoPorDia) candidatos.push(['por-invitado-dia', topes.porInvitadoPorDia / ritmo])
    const primero = candidatos.reduce<[Corte, number] | null>((mejor, c) => (mejor === null || c[1] < mejor[1] ? c : mejor), null)

    return {
      nombre: d.nombre,
      invitados: d.invitados,
      generacionesPorInvitado: d.generacionesPorInvitado,
      horasDeClase: d.horasDeClase,
      horaDeInicio: d.horaDeInicio,
      costoPorGeneracion: costo,
      generacionesQueHace: hace,
      gastoDelDiaUsd: gasto,
      invitadosQueAlcanzaElPozo: {
        mediana: Math.floor(topes.pozoInvitadosUsd / (hace * costo.mediana) + 1e-9),
        p90: Math.floor(topes.pozoInvitadosUsd / (hace * costo.p90) + 1e-9),
      },
      alcanzaElPozo,
      alcanzaElGlobal,
      horaDeCorte: { mediana: hMediana === null ? null : d.horaDeInicio + hMediana, p90: hP90 === null ? null : d.horaDeInicio + hP90 },
      cortaLaIp,
      invitadosQueQuedanAfuera: Math.max(0, d.invitados - topes.altasPorHoraPorIp),
      cortaPrimero: primero ? primero[0] : 'ninguno',
      generacionesQueLeQuedan: Math.max(0, topes.porInvitadoPorDia - d.generacionesPorInvitado),
    }
  })
}

/** Los topes tal como están en el código. `pozoInvitadosUsd` es el de Vercel (prod: 6); sin él, el del código. */
export function topesDelCodigo(pozoInvitadosUsd: number = DEFAULT_GUEST_DAILY_BUDGET_USD): TopesDelPortal {
  const ip = reglaDeTope('POST', '/api/i/x/entrar', false)
  if (!ip) throw new Error('No encuentro la regla de altas por IP del portal.')
  return {
    pozoInvitadosUsd,
    pozoGlobalUsd: DEFAULT_DAILY_BUDGET_USD,
    porInvitadoPorDia: AI_LIMITS.autodidacta.guest.perDay,
    porInvitadoPorHora: AI_LIMITS.autodidacta.guest.perHour,
    altasPorHoraPorIp: ip.max,
  }
}

/** Los tres escenarios del documento. Cada práctica es una generación (con su verificación). */
export function escenariosDelPiloto(costos: CostosPorUso, topes: TopesDelPortal): Escenario[] {
  return escenarios(costos, topes, [
    { nombre: 'Un curso de 30, una práctica cada uno', invitados: 30, generacionesPorInvitado: 1, horasDeClase: 2, horaDeInicio: 8 },
    { nombre: 'Tres cursos de 30 en la misma mañana, detrás de una IP', invitados: 90, generacionesPorInvitado: 2, horasDeClase: 4, horaDeInicio: 8 },
    { nombre: 'El peor caso: los 90 agotan sus 8 generaciones', invitados: 90, generacionesPorInvitado: topes.porInvitadoPorDia, horasDeClase: 4, horaDeInicio: 8 },
  ])
}

export interface FilaDeCosto {
  endpoint: string
  model: string
  llamadas: number
  mediana: number
  p90: number
  total: number
}

/** De las filas agregadas de `ai_usage_log` a los costos por uso. Con varios modelos toma el más usado de cada endpoint. */
export function costosDeFilas(filas: FilaDeCosto[]): CostosPorUso | null {
  const masUsada = (endpoint: string) =>
    filas.filter((f) => f.endpoint === endpoint).reduce<FilaDeCosto | null>((m, f) => (m === null || f.llamadas > m.llamadas ? f : m), null)
  const gen = masUsada(ENDPOINT_DE_GENERACION)
  if (!gen || gen.llamadas === 0) return null
  const ver = masUsada(ENDPOINT_DEL_VERIFICADOR)
  const generaciones = filas.filter((f) => f.endpoint === ENDPOINT_DE_GENERACION || f.endpoint === ENDPOINT_DE_CUESTIONARIOS).reduce((s, f) => s + f.llamadas, 0)
  const verificaciones = filas.filter((f) => f.endpoint === ENDPOINT_DEL_VERIFICADOR).reduce((s, f) => s + f.llamadas, 0)
  return {
    generacion: { mediana: gen.mediana, p90: gen.p90 },
    verificador: ver ? { mediana: ver.mediana, p90: ver.p90 } : { mediana: 0, p90: 0 },
    verificacionesPorGeneracion: ver ? verificaciones / generaciones : 0,
  }
}

/**
 * UNA sentencia SELECT. `$1` = días hacia atrás. Agregados por endpoint y modelo: ni ids de personas, ni
 * nombres, ni mails, ni contenido de pedidos.
 */
export const CONSULTA_DE_COSTOS = `
SELECT endpoint,
       model,
       COUNT(*)::int AS llamadas,
       COALESCE(percentile_cont(0.5) WITHIN GROUP (ORDER BY estimated_cost_usd), 0)::float8 AS mediana,
       COALESCE(percentile_cont(0.9) WITHIN GROUP (ORDER BY estimated_cost_usd), 0)::float8 AS p90,
       COALESCE(SUM(estimated_cost_usd), 0)::float8 AS total
FROM ai_usage_log
WHERE created_at > NOW() - make_interval(days => $1::int)
  AND estimated_cost_usd IS NOT NULL
GROUP BY endpoint, model
ORDER BY endpoint, model
`

/** Para comprobar que el script no escribió: cuenta de filas. */
export const CONSULTA_DE_CUENTA = `SELECT COUNT(*)::int AS filas FROM ai_usage_log`

// ─── CY3 · Los topes de los links ─────────────────────────────────────────────────────────────────────────────
// Dos topes por IP que están en el camino del piloto y CX4 no contó: el link del curso (`/i/<slug>/c/<token>`) y las escrituras
// sin cuenta (todas las del invitado del portal). Se LEEN con `reglaDeTope`, no se copian. No cambia ningún tope ni la respuesta
// en texto de `responderSiSePaso` (C197): son números para que Mauro decida.

export interface ReglaLeida { grupo: string; max: number; ventanaMs: number }

function leerRegla(metodo: string, ruta: string, nombre: string): ReglaLeida {
  const regla = reglaDeTope(metodo, ruta, false)
  if (!regla) throw new Error(`No encuentro la regla de ${nombre}.`)
  return { grupo: regla.grupo, max: regla.max, ventanaMs: regla.ventanaMs }
}

/** El link del curso: vistas por hora por IP. */
export const reglaDelLinkDeCurso = () => leerRegla('GET', '/i/x/c/y', 'el link del curso')
/** Las escrituras de quien no tiene cuenta (el invitado del portal): por minuto por IP. */
export const reglaDeEscriturasSinCuenta = () => leerRegla('POST', '/api/i/x/materias', 'las escrituras sin cuenta')

/**
 * Los pedidos de escritura que hace hoy una práctica de un invitado del portal, leídos del código (archivo de cada
 * `fetch`; sin número de línea, que se corría con cada tanda: ver `pedidoEstaEn`). `porCorta`: se repite por cada respuesta corta. Sin `/api/autodidacta/<id>/uso`: solo lo manda el diagnóstico (+1).
 * Cada `ruta` es un ejemplo con ids de mentira, para pasarla por `reglaDeTope`.
 */
export interface EscrituraDeUnaPractica { que: string; ruta: string; archivo: string; porCorta: boolean }
export const ESCRITURAS_DE_UNA_PRACTICA: EscrituraDeUnaPractica[] = [
  { que: 'el alta de la materia', ruta: '/api/i/x/materias', archivo: 'components/portal/portada.tsx', porCorta: false },
  { que: 'la generación', ruta: '/api/generate-quiz', archivo: 'app/(app)/autodidacta/[id]/page.tsx', porCorta: false },
  { que: 'el resultado', ruta: '/api/autodidacta/1/resultados', archivo: 'components/results-screen.tsx', porCorta: false },
  { que: 'la corrección de una respuesta corta', ruta: '/api/quiz/grade-short-answer', archivo: 'components/quiz-engine.tsx', porCorta: true },
]

/**
 * ¿La fuente tiene un `fetch(` cuyo primer argumento contiene la ruta? En la ruta, un segmento `x` o numérico es un id: en la
 * fuente puede ser cualquier `${...}` (con `encodeURIComponent` o no). Las líneas de comentario (`//`, `*`) no cuentan, ni un
 * `href` o un texto que nombre la ruta sin pedirla.
 */
export function pedidoEstaEn(fuente: string, ruta: string): boolean {
  const codigo = fuente.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n')
  const patron = ruta
    .split('/')
    .map((seg) => (seg === 'x' || /^\d+$/.test(seg) ? '\\$\\{[^`\'"]*?\\}' : seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    .join('/')
  // EQC1.2: el resultado sale por `enviarResultado(clave, ruta, …)`, que hace el `fetch` una sola vez por cuestionario.
  return new RegExp(`(?:fetch\\(\\s*|enviarResultado\\([^\`'";]*)[\`'"][^\`'"]*?${patron}(?![\\w-])`).test(codigo)
}

/** Escrituras sin cuenta de una práctica con `cortas` respuestas cortas. */
export function escriturasPorPractica(cortas: number): number {
  return ESCRITURAS_DE_UNA_PRACTICA.reduce((s, e) => s + (e.porCorta ? cortas : 1), 0)
}

export interface EntradaDeLosLinks {
  alumnas: number
  cursos: number
  /** Veces que cada alumna abre el link en la hora: 2 si llega sin sesión (antes de Google y a la vuelta). */
  vistasPorAlumna: number
  /** Veces que la docente abre el link de cada curso. */
  vistasDeLaDocente: number
}

export interface EscenarioDeLink {
  entrada: EntradaDeLosLinks
  tope: ReglaLeida
  /** Todas las vistas que caen en la hora, detrás de una IP. */
  vistasEnLaHora: number
  /** Vistas que pasan del tope. */
  vistasDeMas: number
  /** Número de la primera vista que se corta (tope + 1), o null si ninguna. */
  vistaDelCorte: number | null
  /** Alumnas con al menos una vista cortada. */
  alumnasAfuera: number
  /** De ésas, las que ni siquiera ven el link la primera vez. */
  alumnasSinLaPrimeraVista: number
}

/**
 * Orden supuesto de las vistas, que es el peor para la última: primero las de las docentes, después la primera de cada
 * alumna, después la vuelta de Google de cada una. Con ese orden las últimas `vistasDeMas` son de alumnas distintas
 * (hasta que se acaban las alumnas).
 */
export function escenariosDeLosLinks(entradas: EntradaDeLosLinks[]): EscenarioDeLink[] {
  const tope = reglaDelLinkDeCurso()
  return entradas.map((entrada) => {
    const totalAlumnas = entrada.alumnas * entrada.cursos
    const vistasDeDocentes = entrada.vistasDeLaDocente * entrada.cursos
    const vistasEnLaHora = totalAlumnas * entrada.vistasPorAlumna + vistasDeDocentes
    const vistasDeMas = Math.max(0, vistasEnLaHora - tope.max)
    return {
      entrada,
      tope,
      vistasEnLaHora,
      vistasDeMas,
      vistaDelCorte: vistasDeMas > 0 ? tope.max + 1 : null,
      alumnasAfuera: Math.min(totalAlumnas, vistasDeMas),
      alumnasSinLaPrimeraVista: Math.min(totalAlumnas, Math.max(0, vistasDeDocentes + totalAlumnas - tope.max)),
    }
  })
}

export interface EscenarioDeEscrituras {
  alumnas: number
  cortasPorPractica: number
  tope: ReglaLeida
  escrituraPorPractica: number
  /** Escrituras si todas empiezan y terminan en el mismo minuto (cota alta: en una clase real se reparten). */
  escriturasEnElMinuto: number
  practicasQueEntran: number
  practicasQueNoEntran: number
}

/** Una clase que arranca a practicar a la vez: cuántas prácticas completas entran en el minuto del tope. */
export function escenariosDeEscrituras(entradas: { alumnas: number; cortasPorPractica: number }[]): EscenarioDeEscrituras[] {
  const tope = reglaDeEscriturasSinCuenta()
  return entradas.map(({ alumnas, cortasPorPractica }) => {
    const por = escriturasPorPractica(cortasPorPractica)
    const entran = Math.min(alumnas, Math.floor(tope.max / por))
    return {
      alumnas,
      cortasPorPractica,
      tope,
      escrituraPorPractica: por,
      escriturasEnElMinuto: alumnas * por,
      practicasQueEntran: entran,
      practicasQueNoEntran: alumnas - entran,
    }
  })
}

/** Los escenarios del documento de CY3. */
export function escenariosDeLosLinksDelPiloto() {
  return {
    links: escenariosDeLosLinks([
      { alumnas: 30, cursos: 1, vistasPorAlumna: 2, vistasDeLaDocente: 1 },
      { alumnas: 30, cursos: 2, vistasPorAlumna: 2, vistasDeLaDocente: 1 },
      { alumnas: 90, cursos: 1, vistasPorAlumna: 2, vistasDeLaDocente: 1 },
    ]),
    escrituras: escenariosDeEscrituras([
      { alumnas: 30, cortasPorPractica: 0 },
      { alumnas: 30, cortasPorPractica: 8 },
      { alumnas: 90, cortasPorPractica: 0 },
    ]),
  }
}
