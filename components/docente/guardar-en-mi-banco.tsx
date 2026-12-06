'use client'

import { useState } from 'react'
import { BookmarkCheck, BookmarkPlus } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { pedirJson } from '@/lib/pedir-json'
import { useBancoDisponible } from '@/lib/use-banco-disponible'
import { BANCO_GUARDADAS as T } from '@/lib/textos'

/**
 * AP3 · «Guardar en mi banco» en cada pregunta. Sin la migración 061 no se
 * dibuja nada. Guardar dos veces la misma pregunta no la duplica.
 *
 * `materiaId` o `quizId` dicen de qué materia es (el servidor los valida
 * contra el docente); `resolverMateria` la resuelve recién al tocar, para la
 * revisión de un cuestionario que todavía no tiene materia.
 */
export function GuardarEnMiBanco({
  pregunta,
  numero,
  quizId,
  materiaId,
  resolverMateria,
}: {
  pregunta: unknown
  numero: number
  quizId?: number | null
  materiaId?: number | null
  resolverMateria?: () => Promise<number | null>
}) {
  const disponible = useBancoDisponible()
  const [estado, setEstado] = useState<'libre' | 'guardando' | 'guardada' | 'yaEstaba'>('libre')
  const [error, setError] = useState(false)
  if (!disponible) return null

  async function guardar() {
    if (estado === 'guardando' || estado === 'guardada' || estado === 'yaEstaba') return
    setEstado('guardando')
    setError(false)
    const materia = materiaId ?? (resolverMateria ? await resolverMateria().catch(() => null) : null)
    const r = await pedirJson<{ id: number; yaEstaba: boolean }>('/api/teacher/banco/guardadas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pregunta, ...(quizId ? { quizId } : {}), ...(materia ? { materiaId: materia } : {}) }),
    })
    if ('error' in r) {
      setError(true)
      setEstado('libre')
      return
    }
    setEstado(r.data.yaEstaba ? 'yaEstaba' : 'guardada')
  }

  const lista = estado === 'guardada' || estado === 'yaEstaba'
  const textoVisible = estado === 'guardando' ? T.guardando : estado === 'guardada' ? T.guardada : estado === 'yaEstaba' ? T.yaEstaba : T.guardar
  return (
    <div className="flex flex-col items-start gap-1" data-guardar-en-banco>
      <Boton
        variante="secundario"
        aria-label={T.conNumero(textoVisible, numero)}
        disabled={estado === 'guardando'}
        aria-disabled={lista || estado === 'guardando' ? true : undefined}
        className={lista ? 'cursor-default hover:border-borde-fuerte' : undefined}
        onClick={() => void guardar()}
      >
        {lista ? <BookmarkCheck aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} /> : <BookmarkPlus aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />}
        {textoVisible}
      </Boton>
      <p className="nota text-flojo" role="alert" hidden={!error}>
        {error ? T.noSePudo : ''}
      </p>
    </div>
  )
}
