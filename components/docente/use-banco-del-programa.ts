'use client'

/**
 * L11-2 · Las preguntas del banco del programa para lo que se está por armar (C327). Pide al abrir el diálogo y cuando cambia
 * el pedido, con una espera corta; la respuesta de un pedido anterior se descarta. La ruta solo lee: no gasta cupo ni IA.
 */
import { useEffect, useState } from 'react'
import { RUTA_DEL_BANCO_EN_ARMAR, type PedidoDelBancoEnArmar, type RespuestaDelBancoEnArmar } from '@/lib/programas-compartidos-banco-armar'
import type { GeneratedQuestion } from '@/lib/quiz-generation'

export const ESPERA_DEL_BANCO_MS = 300

export type BancoDelPrograma =
  /** No hay banco para esta materia, o todavía no se sabe: no se muestra nada. */
  | { estado: 'nada' }
  | { estado: 'falla' }
  /** `cargando` trae lo del pedido anterior, para que el diálogo no salte. */
  | { estado: 'cargando' | 'listo'; preguntas: GeneratedQuestion[]; cuantas: number }

type Lectura = 'no-disponible' | 'falla' | { preguntas: GeneratedQuestion[]; cuantas: number }

async function leer(cuerpo: string, senal: AbortSignal): Promise<Lectura> {
  try {
    const res = await fetch(RUTA_DEL_BANCO_EN_ARMAR, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: cuerpo, signal: senal })
    if (!res.ok) return 'falla'
    const datos = (await res.json()) as RespuestaDelBancoEnArmar
    if (datos?.disponible === false) return 'no-disponible'
    if (datos?.disponible !== true || !Array.isArray(datos.preguntas)) return 'falla'
    return { preguntas: datos.preguntas, cuantas: datos.preguntas.length }
  } catch {
    return 'falla'
  }
}

/** `pedido` en `null` (nada que pedir, o la cantidad a medio escribir) conserva lo último que se leyó. */
export function useBancoDelPrograma(pedido: PedidoDelBancoEnArmar | null, abierto: boolean): BancoDelPrograma {
  const cuerpo = pedido ? JSON.stringify(pedido) : null
  const [leido, setLeido] = useState<{ cuerpo: string; materiaId: number; lectura: Lectura } | null>(null)

  useEffect(() => {
    if (!abierto || cuerpo === null) return
    const control = new AbortController()
    const reloj = window.setTimeout(() => {
      void leer(cuerpo, control.signal).then((lectura) => {
        // Si mientras viajaba cambió el pedido (o se cerró el diálogo), ya es vieja.
        if (!control.signal.aborted) setLeido({ cuerpo, materiaId: (JSON.parse(cuerpo) as PedidoDelBancoEnArmar).materiaId, lectura })
      })
    }, ESPERA_DEL_BANCO_MS)
    return () => {
      window.clearTimeout(reloj)
      control.abort()
    }
  }, [abierto, cuerpo])

  if (!leido || leido.lectura === 'no-disponible' || (pedido && pedido.materiaId !== leido.materiaId)) return { estado: 'nada' }
  const alDia = cuerpo === null || cuerpo === leido.cuerpo
  if (leido.lectura === 'falla') return alDia ? { estado: 'falla' } : { estado: 'cargando', preguntas: [], cuantas: 0 }
  return { estado: alDia ? 'listo' : 'cargando', ...leido.lectura }
}
