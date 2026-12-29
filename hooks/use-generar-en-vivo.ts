'use client'

/**
 * Tanda AM · AM1 — Cáscara fina sobre lib/generacion-en-vivo.ts: pide el
 * cuestionario con `Accept: application/x-ndjson` y deja a la vista cada
 * pregunta apenas llega. La lógica (reducir eventos, completar faltantes) está
 * en la lib, con tests; acá sólo el fetch, el AbortController y el estado.
 */
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef } from 'react'
import type { Question } from '@/lib/types'
import { TIPO_NDJSON, idDePregunta } from '@/lib/stream-generacion'
import {
  ERROR_GENERICO_EN_VIVO,
  ESTADO_INICIAL,
  cuerpoParaCompletar,
  eventosDeRespuestaJson,
  faltantes,
  huecosLibres,
  leerStream,
  reducir,
  totalPedido,
  type EstadoEnVivo,
  type EstadoGeneracion,
  type PreguntaEnVivo,
} from '@/lib/generacion-en-vivo'

export type { EstadoGeneracion, PreguntaEnVivo }

export interface GeneracionEnVivo {
  estado: EstadoGeneracion
  /** Las pedidas. */
  total: number
  /** Ordenadas por indice; las que faltan no están. */
  preguntas: PreguntaEnVivo[]
  avisos: string[]
  error: string | null
  codigo: string | null
  /** L47 (C588): el mensaje del servidor; `null` si falló la red. */
  mensajeDelServidor: string | null
  /** L47 (C588): con 429, desde cuándo se puede volver a pedir. */
  reintentarDesde: number | null
  /** El cuerpo de un 402 (plan), tal cual, para leerBloqueo(). */
  bloqueo: unknown | null
  /** POST /api/generate-quiz con Accept ndjson. */
  generar: (cuerpo: Record<string, unknown>) => Promise<void>
  /** Pide total - recibidas con previousQuestions = las que ya llegaron. */
  completarFaltantes: () => Promise<void>
  /** AS1: vuelve a pedir con los mismos parámetros. Sin nada recibido pide todo de nuevo; con algunas, las que faltan. */
  reintentar: () => Promise<void>
  /** Editar o rehacer, sin cambiar id ni indice. */
  reemplazar: (id: string, pregunta: Question, opciones?: { sinVerificar?: boolean }) => void
  quitar: (id: string) => void
  /** «+ Agregar otra pregunta»: id nuevo, al final. */
  agregar: (pregunta: Question) => void
  /** AbortController. */
  cancelar: () => void
}

export function useGenerarEnVivo(): GeneracionEnVivo {
  const [estado, despachar] = useReducer(reducir, ESTADO_INICIAL as EstadoEnVivo)
  const estadoRef = useRef(estado)
  // El eslint de React prohíbe escribir un ref en el cuerpo del render: se sincroniza antes de pintar.
  useLayoutEffect(() => {
    estadoRef.current = estado
  }, [estado])
  const cuerpoRef = useRef<Record<string, unknown> | null>(null)
  const controlRef = useRef<AbortController | null>(null)

  const cancelar = useCallback(() => {
    if (!controlRef.current) return
    controlRef.current.abort()
    controlRef.current = null
    // Lo que llegó se queda; la pantalla ofrece «Completar las que faltan».
    despachar({ tipo: 'cortado' })
  }, [])

  // Al desmontar sólo se corta el pedido: no hay a quién avisarle.
  useEffect(
    () => () => {
      controlRef.current?.abort()
      controlRef.current = null
    },
    [],
  )

  /** Hace el pedido y reparte lo que llega. El estado de partida ya lo dejó quien llama. */
  const pedir = useCallback(async (cuerpo: Record<string, unknown>) => {
    controlRef.current?.abort()
    const control = new AbortController()
    controlRef.current = control
    const vigente = () => controlRef.current === control
    try {
      const respuesta = await fetch('/api/generate-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: TIPO_NDJSON },
        body: JSON.stringify(cuerpo),
        signal: control.signal,
      })
      const tipo = respuesta.headers.get('content-type') ?? ''
      // LS148: lo que no es 2xx no es un stream de preguntas aunque venga con ese tipo: va por el camino del error (un error antes de empezar es JSON).
      if (!respuesta.ok || !tipo.includes(TIPO_NDJSON)) {
        // Un status de error antes de empezar (400/402/403/409) o una respuesta de siempre: es JSON.
        const json = (await respuesta.json().catch(() => null)) as { questions?: unknown; error?: unknown; codigo?: unknown; avisosDeTipos?: unknown; retryAfterSeconds?: unknown } | null
        if (!vigente()) return
        if (respuesta.ok && json && Array.isArray(json.questions)) {
          for (const evento of eventosDeRespuestaJson(json)) despachar({ tipo: 'evento', evento })
          return
        }
        // Sin `error` (un 504 en HTML) no explicó nada el servidor: en pantalla va el texto de la conexión.
        const delServidor = typeof json?.error === 'string' && json.error !== ''
        const mensaje = delServidor ? (json!.error as string) : ERROR_GENERICO_EN_VIVO
        const espera = respuesta.status === 429 ? Number(respuesta.headers.get('retry-after') ?? json?.retryAfterSeconds) : 0
        despachar({ tipo: 'fallo', mensaje, delServidor, ...(espera > 0 ? { reintentarDesde: Date.now() + espera * 1000 } : {}), ...(typeof json?.codigo === 'string' ? { codigo: json.codigo } : {}), ...(respuesta.status === 402 ? { bloqueo: json } : {}) })
        return
      }
      if (!respuesta.body) {
        despachar({ tipo: 'fallo', mensaje: ERROR_GENERICO_EN_VIVO })
        return
      }
      const { terminado } = await leerStream(respuesta.body, (evento) => {
        if (vigente()) despachar({ tipo: 'evento', evento })
      })
      if (vigente() && !terminado) despachar({ tipo: 'cortado' })
    } catch {
      if (!vigente()) return
      // Sin conexión o cortada a mitad: si algo llegó, se queda y se ofrece completar.
      if (estadoRef.current.preguntas.length > 0 || control.signal.aborted) despachar({ tipo: 'cortado' })
      else despachar({ tipo: 'fallo', mensaje: ERROR_GENERICO_EN_VIVO })
    } finally {
      if (controlRef.current === control) controlRef.current = null
    }
  }, [])

  const generar = useCallback(
    async (cuerpo: Record<string, unknown>) => {
      cuerpoRef.current = cuerpo
      despachar({ tipo: 'empezar', total: totalPedido(cuerpo) })
      await pedir(cuerpo)
    },
    [pedir],
  )

  const completarFaltantes = useCallback(async () => {
    const cuerpo = cuerpoRef.current
    const actual = estadoRef.current
    const faltan = faltantes(actual)
    if (!cuerpo || faltan <= 0) return
    despachar({ tipo: 'completar', huecos: huecosLibres(actual, faltan) })
    await pedir(cuerpoParaCompletar(cuerpo, actual))
  }, [pedir])

  const reintentar = useCallback(async () => {
    const cuerpo = cuerpoRef.current
    if (!cuerpo) return
    if (estadoRef.current.preguntas.length > 0) return completarFaltantes()
    despachar({ tipo: 'empezar', total: totalPedido(cuerpo) })
    await pedir(cuerpo)
  }, [completarFaltantes, pedir])

  const reemplazar = useCallback((id: string, pregunta: Question, opciones?: { sinVerificar?: boolean }) => despachar({ tipo: 'reemplazar', id, pregunta, ...(opciones?.sinVerificar ? { sinVerificar: true } : {}) }), [])
  const quitar = useCallback((id: string) => despachar({ tipo: 'quitar', id }), [])
  const agregar = useCallback((pregunta: Question) => despachar({ tipo: 'agregar', id: idDePregunta(), pregunta }), [])

  return {
    estado: estado.estado,
    total: estado.total,
    preguntas: estado.preguntas,
    avisos: estado.avisos,
    error: estado.error,
    codigo: estado.codigo,
    mensajeDelServidor: estado.mensajeDelServidor,
    reintentarDesde: estado.reintentarDesde,
    bloqueo: estado.bloqueo,
    generar,
    completarFaltantes,
    reintentar,
    reemplazar,
    quitar,
    agregar,
    cancelar,
  }
}
