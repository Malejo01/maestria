'use client'

import { useEffect, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { pedirJson } from '@/lib/pedir-json'
import { MIS_GRUPOS } from '@/lib/textos'

/**
 * AG2 · «Copiar tu link» en la cabecera de Alumnos (docente particular): el
 * link para que sus alumnos entren, sin pasar por una lista de grupos. Es el
 * del primer grupo abierto; si todavía no hay ninguno, no se dibuja.
 */
export function CopiarTuLink({ refrescarCon }: { refrescarCon?: unknown }) {
  const [codigo, setCodigo] = useState<string | null>(null)
  const [estado, setEstado] = useState<'nada' | 'copiado' | 'fallo'>('nada')

  useEffect(() => {
    let vigente = true
    void pedirJson<{ classrooms: { join_code: string; status: string }[] }>('/api/teacher/classrooms').then((res) => {
      if (!vigente || 'error' in res) return
      setCodigo(res.data.classrooms.find((g) => g.status === 'open')?.join_code ?? null)
    })
    return () => {
      vigente = false
    }
  }, [refrescarCon])

  if (!codigo) return null

  async function copiar() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/aula/${codigo}`)
      setEstado('copiado')
    } catch {
      setEstado('fallo')
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2" data-copiar-tu-link>
      <Boton variante="secundario" onClick={() => void copiar()}>
        {estado === 'copiado' ? <Check aria-hidden="true" strokeWidth={TRAZO_ICONO} /> : <Copy aria-hidden="true" strokeWidth={TRAZO_ICONO} />}
        <span aria-live="polite">{estado === 'copiado' ? MIS_GRUPOS.copiado : MIS_GRUPOS.copiarTuLink}</span>
      </Boton>
      {estado === 'fallo' && <p className="nota text-flojo">{MIS_GRUPOS.noSeCopio}</p>}
    </div>
  )
}
