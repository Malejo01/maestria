'use client'

import { useState } from 'react'
import { ClipboardCheck } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { TeacherQuizReview } from '@/components/docente/revision-perezosa'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { pedirJson } from '@/lib/pedir-json'
import { tareaDesdeFila } from '@/lib/tarea-docente'
import { DIAGNOSTICO, FUERA_DEL_CUPO } from '@/lib/textos'
import type { TeacherQuiz } from '@/lib/types'

const T = DIAGNOSTICO.aprobar

/**
 * AD1: «Revisá y aprobá» de un cuestionario del diagnóstico. Es la MISMA
 * compuerta de AC2: `TeacherQuizReview` con «Aprobar y mandar», que deja
 * el cuestionario aprobado (`saved`). Recién entonces se llama a
 * POST /api/teacher/diagnosticos/[id]/aprobar, que lo asigna. Antes de eso el
 * cuestionario existe pero no le llega a ningún alumno.
 *
 * Se usa donde el diagnóstico se ve: la pestaña del grupo, la ficha del alumno
 * y el final de «Armar diagnóstico».
 */
export function AprobarDiagnostico({
  quizId,
  diagnosticoId,
  titulo,
  alAprobar,
  antesDeAbrir,
}: {
  quizId: number
  diagnosticoId: number
  titulo: string
  /** Ya quedó aprobado y mandado: que la pantalla se vuelva a leer. */
  alAprobar: () => void
  /** Si lo abre otro diálogo, que se cierre antes (uno abierto lo taparía). */
  antesDeAbrir?: () => void
}) {
  const [tarea, setTarea] = useState<TeacherQuiz | null>(null)
  const [abriendo, setAbriendo] = useState(false)
  // LS371: «Aprobar y mandar» no se manda dos veces mientras el pedido viaja.
  const [mandando, setMandando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { toast } = useToast()

  async function abrir() {
    setError(null)
    setAbriendo(true)
    const respuesta = await pedirJson<{ quiz: Record<string, unknown> }>(`/api/teacher/quizzes/${quizId}`)
    setAbriendo(false)
    if ('error' in respuesta) {
      setError(T.noSeAbrio)
      return
    }
    antesDeAbrir?.()
    setTarea(tareaDesdeFila(respuesta.data.quiz))
  }

  async function mandar(aprobado: TeacherQuiz) {
    if (mandando) return
    setMandando(true)
    setError(null)
    const respuesta = await pedirJson<{ ok: boolean; fueraDelCupo?: number }>(`/api/teacher/diagnosticos/${diagnosticoId}/aprobar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quizId: aprobado.id }),
    })
    setMandando(false)
    if ('error' in respuesta) {
      // Quedó aprobado pero no se asignó: se queda el diálogo para volver a intentar.
      setTarea(aprobado)
      // L59 (K11): con el plan vencido (o nadie con cupo) se dice eso, no «no se mandó».
      setError(respuesta.codigo === 'planVencido' || respuesta.codigo === 'fueraDelCupo' ? respuesta.error : T.noSeMando)
      return
    }
    // L59 (O3): el aviso va en un toast porque esta fila se vuelve a leer.
    if (respuesta.data.fueraDelCupo) toast({ description: FUERA_DEL_CUPO.aviso(respuesta.data.fueraDelCupo) })
    setTarea(null)
    alAprobar()
  }

  return (
    <>
      <span className="flex flex-col items-start gap-1">
        <Boton variante="secundario" disabled={abriendo} aria-label={T.botonAria(titulo)} onClick={abrir}>
          {abriendo ? <Cargando /> : <ClipboardCheck aria-hidden="true" strokeWidth={TRAZO_ICONO} />}
          {T.boton}
        </Boton>
        {error && !tarea && (
          <span className="nota text-flojo" role="alert">
            {error}
          </span>
        )}
      </span>

      <Dialog open={tarea !== null} onOpenChange={(abierto) => !abierto && setTarea(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto rounded-lg border-borde sm:max-w-3xl">
          <DialogTitle className="sr-only">{T.titulo}</DialogTitle>
          <DialogDescription className="text-texto-suave">{T.detalle(titulo)}</DialogDescription>
          {error && tarea && (
            <p className="nota text-flojo" role="alert">
              {error}
            </p>
          )}
          {tarea && (
            <TeacherQuizReview
              enDialogo
              quiz={tarea}
              onClose={() => setTarea(null)}
              onSaved={(guardado) => setTarea(guardado)}
              onAprobarYMandar={mandar}
              mandando={mandando}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
