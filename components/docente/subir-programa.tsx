'use client'

import { useEffect, useState } from 'react'
import { TeacherSubjectWizard } from '@/components/teacher-subject-wizard'
import { useToast } from '@/hooks/use-toast'
import { aPrograma } from '@/lib/programa-desde-api'
import { useAppStore } from '@/lib/store'
import { SUBIR_PROGRAMA as T } from '@/lib/textos'
import type { TeacherProgram } from '@/lib/types'

/**
 * AE3 · Subir el programa de una materia que se cargó sin temario («Otra
 * materia»). Monta el armado de temario de siempre (PDF, Word o foto) sobre ESA
 * misma materia, por id: al guardar se completan sus unidades, no se crea otra.
 *
 * Se usa desde el modal «Listo», Mis alumnos, la ficha y Mis materias. Con
 * `programa` (Mis materias ya lo tiene) no hace falta pedirlo.
 */
export function SubirPrograma({
  programaId,
  programa,
  abierto,
  onCambiar,
  alSubir,
}: {
  programaId: number | null
  programa?: TeacherProgram | null
  abierto: boolean
  onCambiar: (abierto: boolean) => void
  /** El programa quedó guardado: releer lo que dependa de él. */
  alSubir?: (programa: TeacherProgram) => void
}) {
  const { toast } = useToast()
  const [leido, setLeido] = useState<TeacherProgram | null>(null)

  useEffect(() => {
    if (!abierto || !programaId || programa) return
    let vigente = true
    ;(async () => {
      try {
        const res = await fetch(`/api/teacher/programs/${programaId}`)
        const datos = await res.json().catch(() => null)
        if (!res.ok || !datos?.program) throw new Error()
        if (vigente) setLeido(aPrograma(datos.program))
      } catch {
        if (!vigente) return
        toast({ title: T.noSePudoAbrir })
        onCambiar(false)
      }
    })()
    return () => {
      vigente = false
    }
  }, [abierto, programaId, programa, toast, onCambiar])

  const aEditar = programa ?? (leido && leido.id === programaId ? leido : null)
  if (!aEditar) return null

  return (
    <TeacherSubjectWizard
      open={abierto}
      onOpenChange={(siguiente) => {
        if (!siguiente) setLeido(null)
        onCambiar(siguiente)
      }}
      onProgramCreated={() => undefined}
      onProgramUpdated={(actualizado) => {
        useAppStore.getState().updateTeacherProgram(actualizado.id, actualizado)
        setLeido(null)
        alSubir?.(actualizado)
      }}
      programToEdit={aEditar}
      initialPath="import"
    />
  )
}
