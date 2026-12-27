import type { Almacen } from './borrador-cuestionario'
import { CODIGO_SESION_VENCIDA } from './sesion-vencida'
import { CODIGO_DE_OTRA_CUENTA } from './resultado-del-cliente'
import type { CorreccionDelServidor } from './types'
import { anotarRechazo, descartarRechazosDe, motivoDelRechazo, olvidarRechazo } from './entregas-rechazadas'

/**
 * M1 · El resultado terminado que todavía no llegó al servidor.
 *
 * Antes, `components/results-screen.tsx` marcaba el intento como guardado
 * ANTES de mandarlo, y si el `fetch` fallaba el error terminaba en
 * `console.error`: el alumno veía su nota y el docente nunca veía el intento.
 * Con conexión inestable, en clase virtual, era el peor caso posible.
 *
 * Ahora el resultado se escribe primero en `localStorage` y se borra recién
 * con el 200 del servidor. Mientras tanto se reintenta con espera creciente y
 * al volver la conexión (`online`), y cualquier pantalla del alumno reintenta
 * los que quedaron al cargar (`usePendientesDeGuardado`). El `clientAttemptId`
 * hace que reintentar no cree dos intentos (migración 029).
 *
 * La cola vive a nivel de módulo, una por persona: la pantalla de resultados y
 * el reintento global comparten la misma, así un pendiente nunca sale dos veces
 * a la vez.
 */

const PREFIJO = 'maestria:pendiente:'

/** EQC1.13 · save-result: todo lo que contestó son preguntas que el docente sacó de la tarea; no se guardó nada. */
export const CODIGO_TAREA_CAMBIADA = 'tarea_cambiada'

/** A los 2, 5, 15 y 30 segundos; después, cada 60. */
export const ESPERAS_MS = [2_000, 5_000, 15_000, 30_000] as const
export const ESPERA_FINAL_MS = 60_000

export function esperaParaIntento(fallidos: number): number {
  return ESPERAS_MS[fallidos - 1] ?? ESPERA_FINAL_MS
}

/** LS479b · Un pendiente que esperaba a que volvieran a entrar no se guarda para siempre. */
export const DIAS_DE_UN_PENDIENTE_SIN_SESION = 14

export interface Pendiente {
  clientAttemptId: string
  /** El cuerpo tal cual va a `/api/quiz/save-result` (ya trae `clientAttemptId`). */
  cuerpo: Record<string, unknown>
  creadoEl: string
  /** EQC11.1 · El título de la tarea, para poder nombrarla si se rechaza. No viaja al servidor; los viejos no lo tienen. */
  titulo?: string
  /** La tarea tiene fecha de cierre: pasada, ya no se acepta. */
  cierra?: boolean
  /** EQD4.4 · Cuándo cierra, para no pedir que vuelva «antes» de una fecha que ya pasó. Los viejos no lo tienen. */
  cierraEl?: string
  /** LS479b · Se marca cuando el servidor dijo «sesión vencida»: desde ahí corre el plazo de 14 días. */
  sinSesion?: boolean
}

export type EstadoDeGuardado =
  | { tipo: 'guardando' }
  | { tipo: 'guardado'; quizAttemptId?: number; correccion?: CorreccionDelServidor }
  | { tipo: 'sin-conexion' }
  /** LS479 · El servidor ya no conoce la sesión: el resultado sigue en el almacén y sale al volver a entrar. */
  | { tipo: 'sesion-vencida' }
  /** LS479b · 409: el pendiente es de otra cuenta; se conserva para su dueño. */
  | { tipo: 'de-otra-cuenta' }
  | { tipo: 'error'; mensaje: string; codigo?: typeof CODIGO_TAREA_CAMBIADA }

export function claveDePendiente(viewerId: string, clientAttemptId: string): string {
  return `${PREFIJO}${viewerId}:${clientAttemptId}`
}

const idsPorCorrida = new Map<string, string>()

/**
 * LS377 · El id del intento es uno por CORRIDA del cuestionario (la fecha de inicio), no uno por pantalla de
 * resultados: si se sale sin cerrar los resultados y el navegador vuelve atrás, la pantalla se monta de nuevo y
 * tiene que mandar el MISMO id, no crear un segundo intento. Sin fecha de inicio (la vista previa), uno nuevo.
 */
export function idDelIntentoDeLaCorrida(inicioDeLaCorrida: string | null): string {
  if (!inicioDeLaCorrida) return nuevoClientAttemptId()
  let id = idsPorCorrida.get(inicioDeLaCorrida)
  if (!id) {
    id = nuevoClientAttemptId()
    idsPorCorrida.set(inicioDeLaCorrida, id)
  }
  return id
}

/** Un UUID; `crypto.randomUUID` falta en contextos no seguros (http en la red local). */
export function nuevoClientAttemptId(): string {
  const c = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  const bytes = new Uint8Array(16)
  if (c && typeof c.getRandomValues === 'function') c.getRandomValues(bytes)
  else for (let i = 0; i < 16; i += 1) bytes[i] = Math.floor(Math.random() * 256)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/**
 * Qué hacer con la respuesta del servidor. 200: listo. Error de red, 5xx, 408
 * o 429: se reintenta. El resto de los 4xx (tarea vencida, cupo de intentos,
 * sesión que ya no existe) no se arregla reintentando: se muestra el error.
 */
export type Desenlace =
  | { tipo: 'guardado'; quizAttemptId?: number; correccion?: CorreccionDelServidor }
  | { tipo: 'reintentar' }
  | { tipo: 'sesion-vencida' }
  /** LS479b · 409: el pendiente es de otra cuenta; se conserva para su dueño. */
  | { tipo: 'de-otra-cuenta' }
  | { tipo: 'error'; mensaje: string; codigo?: typeof CODIGO_TAREA_CAMBIADA }

/** EQC1.10 · La corrección de una tarea, si vino entera. Sin ella, la pantalla queda con lo del navegador. */
function leerCorreccion(dato: unknown): CorreccionDelServidor | null {
  const c = dato as Partial<CorreccionDelServidor> | null | undefined
  if (!c || typeof c.preguntas !== 'object' || !c.preguntas) return null
  return [c.nota, c.correctas, c.total, c.sinCalificar].every((n) => Number.isFinite(n)) ? (c as CorreccionDelServidor) : null
}

/** EQD3.1 · Pasado este tiempo sin respuesta se corta y cuenta como sin conexión. Si el primero igual llegó, el reintento
 * lleva el mismo `clientAttemptId` y el servidor devuelve ese intento (índice único de la 029). */
export const LIMITE_DEL_ENVIO_MS = 20_000

export async function enviarPendiente(fetchImpl: typeof fetch, pendiente: Pendiente): Promise<Desenlace> {
  // El límite cubre también la lectura del cuerpo: por eso el temporizador se limpia al final.
  const corte = new AbortController()
  const limite = setTimeout(() => corte.abort(), LIMITE_DEL_ENVIO_MS)
  try {
    return await mandar(fetchImpl, pendiente, corte.signal)
  } finally {
    clearTimeout(limite)
  }
}

async function mandar(fetchImpl: typeof fetch, pendiente: Pendiente, signal: AbortSignal): Promise<Desenlace> {
  let respuesta: Response
  try {
    respuesta = await fetchImpl('/api/quiz/save-result', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pendiente.cuerpo),
      signal,
    })
  } catch {
    return { tipo: 'reintentar' }
  }
  if (respuesta.ok) {
    const datos = (await respuesta.json().catch(() => null)) as { quizAttemptId?: unknown; correccion?: unknown } | null
    // Cortado a mitad de la respuesta: se pide de nuevo, para no quedarse sin la corrección.
    if (signal.aborted) return { tipo: 'reintentar' }
    const id = Number(datos?.quizAttemptId)
    const correccion = leerCorreccion(datos?.correccion)
    return { tipo: 'guardado', ...(Number.isFinite(id) && id > 0 ? { quizAttemptId: id } : {}), ...(correccion ? { correccion } : {}) }
  }
  if (respuesta.status >= 500 || respuesta.status === 408 || respuesta.status === 429) return { tipo: 'reintentar' }
  const datos = (await respuesta.json().catch(() => null)) as { error?: unknown; codigo?: unknown } | null
  // LS479 · Un 401 `sesion_vencida` es la sesión que venció, no un error del resultado: no se descarta, se espera a que vuelva a
  // entrar. EQD4.3 · La cookie de invitado vencida también: save-result la contesta así cuando el resultado dice de quién es.
  // Cualquier otro 401 es el error definitivo.
  if (respuesta.status === 401 && (datos?.error === CODIGO_SESION_VENCIDA || datos?.codigo === CODIGO_SESION_VENCIDA)) return { tipo: 'sesion-vencida' }
  // LS479b · Es de otra cuenta: no se borra (su dueño lo manda cuando vuelva a entrar) ni se reintenta en bucle.
  if (respuesta.status === 409 && datos?.codigo === CODIGO_DE_OTRA_CUENTA) return { tipo: 'de-otra-cuenta' }
  return {
    tipo: 'error',
    mensaje: typeof datos?.error === 'string' ? datos.error : `Error ${respuesta.status}`,
    ...(datos?.codigo === CODIGO_TAREA_CAMBIADA ? { codigo: CODIGO_TAREA_CAMBIADA } : {}),
  }
}

/** EQD4.4 · Sin fecha (o con una que no se entiende), no cerró. El pendiente se manda igual: decide el servidor. */
export function yaCerro(cierraEl: unknown, ahora: number = Date.now()): boolean {
  return typeof cierraEl === 'string' && Date.parse(cierraEl) < ahora
}

/** LS479b · ¿Pasaron más de 14 días desde que se creó? */
export function vencio(pendiente: Pendiente, ahora: Date): boolean {
  const creado = Date.parse(pendiente.creadoEl)
  return Number.isFinite(creado) && ahora.getTime() - creado > DIAS_DE_UN_PENDIENTE_SIN_SESION * 86_400_000
}

/** Lo que se descarta por el plazo se avisa como una entrega rechazada (EQC11.1). Solo tareas. `false`: no se pudo anotar. */
function anotarPlazo(almacen: Almacen | null, viewerId: string, pendiente: Pendiente, ahora: Date): boolean {
  const { cuerpo } = pendiente
  if (!cuerpo.assignmentId) return true
  return anotarRechazo(
    almacen,
    viewerId,
    {
      id: pendiente.clientAttemptId,
      ...(pendiente.titulo ? { titulo: pendiente.titulo } : {}),
      ...(typeof cuerpo.subject === 'string' && cuerpo.subject ? { materia: cuerpo.subject } : {}),
      terminadoEl: pendiente.creadoEl,
      motivo: 'plazo',
    },
    ahora,
  )
}

/** LS479b · Cierre de sesión explícito: los pendientes de esa persona se borran de este dispositivo. */
export function descartarPendientesDe(almacen: (Almacen & Pick<Storage, 'length' | 'key'>) | null, viewerId: string): void {
  if (!almacen) return
  // EQC11.1: sus avisos de entregas rechazadas se van con ella.
  descartarRechazosDe(almacen, viewerId)
  const prefijo = `${PREFIJO}${viewerId}:`
  try {
    const claves: string[] = []
    for (let i = 0; i < almacen.length; i += 1) {
      const clave = almacen.key(i)
      if (clave && clave.startsWith(prefijo)) claves.push(clave)
    }
    for (const clave of claves) almacen.removeItem(clave)
  } catch {
    // Sin almacén no hay nada que borrar.
  }
}

/** EQB7.1 · ¿Quedó algún resultado sin enviar, de quien sea, en este dispositivo? Sin leer el id de nadie. */
export function hayPendientesEnElDispositivo(almacen: Pick<Storage, 'length' | 'key'> | null): boolean {
  if (!almacen) return false
  try {
    for (let i = 0; i < almacen.length; i += 1) {
      if (almacen.key(i)?.startsWith(PREFIJO)) return true
    }
  } catch {
    return true // Sin poder mirar, se hace lo de siempre.
  }
  return false
}

/** Los ya probados en esta carga de la página. */
const probadosDeOtros = new Set<string>()

/**
 * EQC6.3 · Lo que quedó bajo un id anterior (una invitada que la docente juntó con otra, o que entró con Google) no lo
 * reenvía nadie: la cola de cada persona solo mira su clave. Se prueba una vez por carga, y solo lo que dice de quién es
 * (el servidor lo acepta si ese id es de quien pide). Guardado: se borra (y los vencidos, como en la cola). Cualquier otra respuesta: queda como estaba,
 * sin reintentos ni avisos (puede ser de la otra persona del aparato, que quizás vuelve).
 */
export async function probarPendientesDeOtros(
  almacen: (Almacen & Pick<Storage, 'length' | 'key'>) | null,
  fetchImpl: typeof fetch,
  viewerId: string,
  ahora: Date = new Date(),
): Promise<void> {
  if (!almacen) return
  const duenios = new Set<string>()
  try {
    for (let i = 0; i < almacen.length; i += 1) {
      const clave = almacen.key(i)
      if (clave?.startsWith(PREFIJO)) duenios.add(clave.slice(PREFIJO.length, clave.lastIndexOf(':')))
    }
  } catch {
    return
  }
  duenios.delete(viewerId)
  for (const duenio of duenios) {
    for (const pendiente of listarPendientes(almacen, duenio)) {
      // EQC6.4 · El mismo plazo que en la cola propia (`reintentarTodos`): el que esperó una sesión más de 14 días se descarta.
      if (pendiente.sinSesion && vencio(pendiente, ahora)) {
        const anotado = anotarPlazo(almacen, duenio, pendiente, ahora)
        try {
          almacen.removeItem(claveDePendiente(duenio, pendiente.clientAttemptId))
          // Con el almacén lleno: se prueba con el lugar que dejó.
          if (!anotado) anotarPlazo(almacen, duenio, pendiente, ahora)
        } catch {
          // Queda para la próxima carga.
        }
        continue
      }
      // Sin `duenio` en el cuerpo, el servidor lo guardaría a nombre de quien está ahora.
      if (pendiente.cuerpo.duenio !== duenio || probadosDeOtros.has(pendiente.clientAttemptId)) continue
      probadosDeOtros.add(pendiente.clientAttemptId)
      if ((await enviarPendiente(fetchImpl, pendiente)).tipo !== 'guardado') continue
      olvidarRechazo(almacen, duenio, pendiente.clientAttemptId)
      try {
        almacen.removeItem(claveDePendiente(duenio, pendiente.clientAttemptId))
      } catch {
        // Queda, y la próxima carga recibe el 200 idempotente.
      }
    }
  }
}

/** Los pendientes de esta persona que quedaron en el almacén. */
export function listarPendientes(almacen: (Almacen & Pick<Storage, 'length' | 'key'>) | null, viewerId: string): Pendiente[] {
  if (!almacen) return []
  const prefijo = `${PREFIJO}${viewerId}:`
  const encontrados: Pendiente[] = []
  try {
    for (let i = 0; i < almacen.length; i += 1) {
      const clave = almacen.key(i)
      if (!clave || !clave.startsWith(prefijo)) continue
      const pendiente = leerPendiente(almacen.getItem(clave))
      if (pendiente) encontrados.push(pendiente)
    }
  } catch {
    return encontrados
  }
  return encontrados.sort((a, b) => a.creadoEl.localeCompare(b.creadoEl))
}

export function leerPendiente(crudo: string | null): Pendiente | null {
  if (!crudo) return null
  try {
    const dato = JSON.parse(crudo) as Partial<Pendiente>
    if (typeof dato?.clientAttemptId !== 'string' || !dato.cuerpo || typeof dato.cuerpo !== 'object') return null
    return { clientAttemptId: dato.clientAttemptId, cuerpo: dato.cuerpo, creadoEl: String(dato.creadoEl ?? ''), ...(typeof dato.titulo === 'string' ? { titulo: dato.titulo } : {}), ...(dato.sinSesion ? { sinSesion: true } : {}), ...(dato.cierra ? { cierra: true } : {}), ...(typeof dato.cierraEl === 'string' ? { cierraEl: dato.cierraEl } : {}) }
  } catch {
    return null
  }
}

export interface Entorno {
  almacen: (Almacen & Pick<Storage, 'length' | 'key'>) | null
  fetch: typeof fetch
  setTimeout: (fn: () => void, ms: number) => unknown
  clearTimeout: (id: unknown) => void
  ahora: () => Date
}

type Oyente = () => void

/**
 * La cola de una persona. `encolar` guarda y manda; `reintentarTodos` levanta
 * lo que quedó en el almacén (al cargar una pantalla, al volver la conexión).
 */
export class ColaDeGuardado {
  private estados = new Map<string, EstadoDeGuardado>()
  private enVuelo = new Set<string>()
  private fallidos = new Map<string, number>()
  private temporizadores = new Map<string, unknown>()
  private oyentes = new Set<Oyente>()
  /** Los que no se pudieron escribir en el almacén: viven sólo en memoria. */
  private enMemoria = new Map<string, Pendiente>()
  /** EQC11.1 · Los que alguna pantalla está mostrando: su rechazo ya se ve ahí. */
  private mirados = new Map<string, number>()

  constructor(
    private readonly viewerId: string,
    private readonly entorno: Entorno,
  ) {}

  estado(clientAttemptId: string): EstadoDeGuardado | undefined {
    return this.estados.get(clientAttemptId)
  }

  /** EQC6.2 · Los que el servidor rechazó del todo desde que se cargó la página (ya no están en el almacén). */
  rechazados(): { id: string; mensaje: string }[] {
    return [...this.estados].flatMap(([id, e]) => (e.tipo === 'error' ? [{ id, mensaje: e.mensaje }] : []))
  }

  /** EQC11.1 · «Este resultado está a la vista». Devuelve cómo dejar de mirarlo. */
  mirar(clientAttemptId: string): () => void {
    this.mirados.set(clientAttemptId, (this.mirados.get(clientAttemptId) ?? 0) + 1)
    return () => {
      this.mirados.set(clientAttemptId, (this.mirados.get(clientAttemptId) ?? 1) - 1)
    }
  }

  suscribir(oyente: Oyente): () => void {
    this.oyentes.add(oyente)
    return () => this.oyentes.delete(oyente)
  }

  /**
   * Guarda el resultado como pendiente y lo manda. Devuelve si quedó escrito en
   * el almacén (si no, sólo vive mientras la pestaña siga abierta).
   */
  encolar(clientAttemptId: string, cuerpo: Record<string, unknown>, datos: { titulo?: string; cierra?: boolean; cierraEl?: string } = {}): boolean {
    const pendiente: Pendiente = {
      clientAttemptId,
      // LS479b · `duenio`: con quién se creó, para que el servidor no lo guarde a nombre de otra persona.
      cuerpo: { ...cuerpo, clientAttemptId, duenio: this.viewerId },
      creadoEl: this.entorno.ahora().toISOString(),
      ...(datos.titulo ? { titulo: datos.titulo } : {}),
      ...(datos.cierra ? { cierra: true } : {}),
      ...(datos.cierraEl ? { cierraEl: datos.cierraEl } : {}),
    }
    let escrito = false
    try {
      if (this.entorno.almacen) {
        this.entorno.almacen.setItem(claveDePendiente(this.viewerId, clientAttemptId), JSON.stringify(pendiente))
        escrito = true
      }
    } catch {
      escrito = false
    }
    if (!escrito) this.enMemoria.set(clientAttemptId, pendiente)
    void this.enviar(pendiente)
    return escrito
  }

  /** Lo que quedó de otra vez, y lo que espera su próximo reintento: ya. */
  reintentarTodos(): void {
    const todos = new Map<string, Pendiente>()
    for (const p of listarPendientes(this.entorno.almacen, this.viewerId)) todos.set(p.clientAttemptId, p)
    for (const [id, p] of this.enMemoria) todos.set(id, p)
    // LS479b · El que esperaba una sesión nueva hace más de 14 días ya no se manda: se descarta.
    for (const [id, p] of [...todos]) {
      if (p.sinSesion && vencio(p, this.entorno.ahora())) {
        todos.delete(id)
        const anotado = anotarPlazo(this.entorno.almacen, this.viewerId, p, this.entorno.ahora())
        this.olvidar(id)
        if (!anotado) anotarPlazo(this.entorno.almacen, this.viewerId, p, this.entorno.ahora())
        this.estados.delete(id)
      }
    }
    for (const pendiente of todos.values()) {
      const temporizador = this.temporizadores.get(pendiente.clientAttemptId)
      if (temporizador !== undefined) {
        this.entorno.clearTimeout(temporizador)
        this.temporizadores.delete(pendiente.clientAttemptId)
      }
      void this.enviar(pendiente)
    }
  }

  private async enviar(pendiente: Pendiente): Promise<void> {
    const id = pendiente.clientAttemptId
    if (this.enVuelo.has(id)) return
    this.enVuelo.add(id)
    // Un reintento no vuelve a «guardando»: lo que falta (red o volver a entrar) sigue siendo cierto hasta el desenlace.
    const antes = this.estados.get(id)?.tipo
    if (antes !== 'sin-conexion' && antes !== 'sesion-vencida') this.cambiar(id, { tipo: 'guardando' })
    const desenlace = await enviarPendiente(this.entorno.fetch, pendiente)
    this.enVuelo.delete(id)

    if (desenlace.tipo === 'reintentar') {
      const fallidos = (this.fallidos.get(id) ?? 0) + 1
      this.fallidos.set(id, fallidos)
      this.cambiar(id, { tipo: 'sin-conexion' })
      const temporizador = this.entorno.setTimeout(() => {
        this.temporizadores.delete(id)
        void this.enviar(pendiente)
      }, esperaParaIntento(fallidos))
      this.temporizadores.set(id, temporizador)
      return
    }

    // LS479 · Sesión vencida: el pendiente se queda en el almacén (sin temporizador: reintentar sin sesión da lo mismo) y
    // `reintentarTodos` lo vuelve a mandar cuando la persona entra y carga cualquier pantalla del alumno.
    if (desenlace.tipo === 'sesion-vencida') {
      this.marcarSinSesion(pendiente)
      this.cambiar(id, { tipo: 'sesion-vencida' })
      return
    }
    // LS479b · De otra cuenta: queda en el almacén para su dueño, sin temporizador. La pantalla lo dice como «sin sesión».
    if (desenlace.tipo === 'de-otra-cuenta') {
      this.cambiar(id, { tipo: 'de-otra-cuenta' })
      return
    }

    // Guardado o error definitivo: ya no hay nada que reintentar.
    // EQC11.1: el rechazo que nadie está viendo se anota ANTES de borrar el pendiente. Si no entró (almacén lleno), se
    // prueba de nuevo con el lugar que deja. Guardado: si había un aviso de este intento (otro envío lo rechazó), sobra.
    const otraVez = desenlace.tipo === 'error' ? this.anotarSiNadieLoVe(pendiente, desenlace) : null
    if (desenlace.tipo === 'guardado') olvidarRechazo(this.entorno.almacen, this.viewerId, id)
    this.olvidar(id)
    otraVez?.()
    this.cambiar(
      id,
      desenlace.tipo === 'guardado'
        ? { tipo: 'guardado', ...(desenlace.quizAttemptId ? { quizAttemptId: desenlace.quizAttemptId } : {}), ...(desenlace.correccion ? { correccion: desenlace.correccion } : {}) }
        : { tipo: 'error', mensaje: desenlace.mensaje, ...(desenlace.codigo ? { codigo: desenlace.codigo } : {}) },
    )
  }

  /** Solo tareas: la práctica suelta no es una entrega que la docente espere. */
  private anotarSiNadieLoVe(pendiente: Pendiente, desenlace: { mensaje: string; codigo?: string }): (() => void) | null {
    const { clientAttemptId: id, cuerpo } = pendiente
    const motivo = motivoDelRechazo(desenlace.mensaje, desenlace.codigo)
    // Una pantalla montada pero oculta no la está viendo nadie: repetir el aviso es menos grave que perderlo.
    const aLaVista = (this.mirados.get(id) ?? 0) > 0 && (typeof document === 'undefined' || document.visibilityState === 'visible')
    if (!motivo || !cuerpo.assignmentId || aLaVista) return null
    try {
      // Como en `marcarSinSesion`: si ya se descartó (cerró sesión, otra pestaña), no se anota nada.
      if (!this.enMemoria.has(id) && this.entorno.almacen?.getItem(claveDePendiente(this.viewerId, id)) == null) return null
    } catch {
      return null
    }
    const anotar = () =>
      anotarRechazo(
        this.entorno.almacen,
        this.viewerId,
        {
        id,
        ...(pendiente.titulo ? { titulo: pendiente.titulo } : {}),
        ...(typeof cuerpo.subject === 'string' && cuerpo.subject ? { materia: cuerpo.subject } : {}),
        terminadoEl: pendiente.creadoEl,
        motivo,
        },
        this.entorno.ahora(),
      )
    return anotar() ? null : () => void anotar()
  }

  /** Deja anotado en el almacén desde cuándo espera una sesión nueva (el plazo corre por `creadoEl`). */
  private marcarSinSesion(pendiente: Pendiente) {
    const marcado = { ...pendiente, sinSesion: true }
    if (this.enMemoria.has(pendiente.clientAttemptId)) this.enMemoria.set(pendiente.clientAttemptId, marcado)
    try {
      // LS479c · Solo si todavía está: un reintento en vuelo (otra pestaña) no resucita un pendiente que se descartó al cerrar sesión.
      if (this.entorno.almacen?.getItem(claveDePendiente(this.viewerId, pendiente.clientAttemptId)) == null) return
      this.entorno.almacen?.setItem(claveDePendiente(this.viewerId, pendiente.clientAttemptId), JSON.stringify(marcado))
    } catch {
      // Sin almacén queda en memoria, sin plazo: vive lo que la pestaña.
    }
  }

  private olvidar(id: string) {
    this.fallidos.delete(id)
    this.enMemoria.delete(id)
    try {
      this.entorno.almacen?.removeItem(claveDePendiente(this.viewerId, id))
    } catch {
      // Si no se puede borrar, el próximo reintento recibe el 200 idempotente.
    }
  }

  private cambiar(id: string, estado: EstadoDeGuardado) {
    this.estados.set(id, estado)
    for (const oyente of this.oyentes) oyente()
  }
}
