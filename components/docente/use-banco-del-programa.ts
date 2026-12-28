'use client'

/**
 * L11-2 · Las preguntas del banco del programa para lo que se está por armar (C327). Pide cuando cambia el pedido (también con
 * el diálogo cerrado, así al abrirlo ya se sabe si hay banco y el bloque no corre la pantalla) y en cada apertura, con una
 * espera corta; la respuesta de un pedido anterior se descarta. La ruta solo lee: no gasta cupo ni IA.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { RUTA_DEL_BANCO_EN_ARMAR, type PedidoDelBancoEnArmar, type RespuestaDelBancoEnArmar } from '@/lib/programas-compartidos-banco-armar'
import type { GeneratedQuestion } from '@/lib/quiz-generation'
import { useAperturas } from '@/lib/use-aperturas'

export const ESPERA_DEL_BANCO_MS = 300

export type BancoDelPrograma =
  /** No hay banco para esta materia, o todavía no se sabe: no se muestra nada. */
  | { estado: 'nada' }
  | { estado: 'falla'; reintentar: () => void }
  /** `cargando` trae lo leído antes, solo para que el diálogo no salte: no es para armar la tarea. */
  | { estado: 'cargando' | 'listo'; preguntas: GeneratedQuestion[]; cuantas: number; usadas?: true }

type Lectura = 'no-disponible' | 'falla' | { preguntas: GeneratedQuestion[]; cuantas: number; usadas?: true }

async function leer(cuerpo: string, senal: AbortSignal): Promise<Lectura> {
  try {
    const res = await fetch(RUTA_DEL_BANCO_EN_ARMAR, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: cuerpo, signal: senal })
    if (!res.ok) return 'falla'
    const datos = (await res.json()) as RespuestaDelBancoEnArmar
    if (datos?.disponible === false) return 'no-disponible'
    if (datos?.disponible !== true || !Array.isArray(datos.preguntas)) return 'falla'
    return { preguntas: datos.preguntas, cuantas: datos.preguntas.length, ...(datos.usadas ? { usadas: true as const } : {}) }
  } catch {
    return 'falla'
  }
}

/** `pedido` en `null` (nada que pedir, o la cantidad a medio escribir) conserva lo último que se leyó. */
export function useBancoDelPrograma(pedido: PedidoDelBancoEnArmar | null, abierto: boolean): BancoDelPrograma {
  const cuerpo = pedido ? JSON.stringify(pedido) : null
  // Cada apertura lee de nuevo: las preguntas de la anterior pueden estar ya en una tarea.
  const apertura = useAperturas(abierto)
  const [intento, setIntento] = useState(0)
  const reintentar = useCallback(() => setIntento((n) => n + 1), [])
  const [leido, setLeido] = useState<{ cuerpo: string; apertura: number; intento: number; materiaId: number; lectura: Lectura; conBanco: boolean } | null>(null)
  const sinBanco = useRef('')

  useEffect(() => {
    if (cuerpo === null) return
    const { materiaId } = JSON.parse(cuerpo) as PedidoDelBancoEnArmar
    const ronda = `${materiaId}:${apertura}`
    // Ya contestó que no hay banco: no se insiste hasta la próxima apertura.
    if (sinBanco.current === ronda) return
    const control = new AbortController()
    const reloj = window.setTimeout(() => {
      void leer(cuerpo, control.signal).then((lectura) => {
        // Si mientras viajaba cambió el pedido, ya es vieja.
        if (control.signal.aborted) return
        if (lectura === 'no-disponible') sinBanco.current = ronda
        setLeido((antes) => ({
          cuerpo,
          apertura,
          intento,
          materiaId,
          lectura,
          // Un error solo se muestra si en esta materia ya se supo que hay banco.
          conBanco: lectura === 'falla' ? antes?.materiaId === materiaId && antes.conBanco : lectura !== 'no-disponible',
        }))
      })
    }, ESPERA_DEL_BANCO_MS)
    return () => {
      window.clearTimeout(reloj)
      control.abort()
    }
  }, [apertura, cuerpo, intento])

  if (!leido?.conBanco || (pedido && pedido.materiaId !== leido.materiaId)) return { estado: 'nada' }
  const alDia = cuerpo === null || (cuerpo === leido.cuerpo && apertura === leido.apertura && intento === leido.intento)
  if (typeof leido.lectura === 'string') return alDia ? { estado: 'falla', reintentar } : { estado: 'cargando', preguntas: [], cuantas: 0 }
  return { estado: alDia ? 'listo' : 'cargando', ...leido.lectura }
}
