'use client'

import { useContext, useState } from 'react'
import { ClipboardCheck } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { TeacherQuizReview } from '@/components/docente/revision-perezosa'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { TextoSinAlumnosDelReparto } from '@/components/docente/reparto/texto-sin-alumnos'
import { useToast } from '@/hooks/use-toast'
import { pedirJson } from '@/lib/pedir-json'
import { tareaDesdeFila } from '@/lib/tarea-docente'
import { REPARTO, FUERA_DEL_CUPO } from '@/lib/textos'
import type { TeacherQuiz } from '@/lib/types'
import { errorParaMostrar } from '@/lib/sesion-vencida'

const T = REPARTO.revisar

/**
 * AD3: «Revisá y aprobá» de UNA práctica del reparto. Es la MISMA compuerta de
 * AC2 (`TeacherQuizReview` con «Aprobar y mandar»), que deja el
 * cuestionario aprobado (`saved`). Recién entonces se llama a
 * POST /api/teacher/grupos/[id]/reparto/[repartoId]/aprobar, que lo manda SÓLO
 * a los alumnos de esa práctica. Antes de eso, a ningún alumno le llega nada.
 */
export function AprobarPractica({
  grupoId,
  repartoId,
  practicaId,
  quizId,
  unidad,
  alAprobar,
}: {
  grupoId: number
  repartoId: number
  practicaId: number
  quizId: number
  unidad: string
  /** Ya quedó aprobada y mandada: que la pantalla se vuelva a leer. */
  alAprobar: () => void
}) {
  const [tarea, setTarea] = useState<TeacherQuiz | null>(null)
  const [abriendo, setAbriendo] = useState(false)
  // LS371: «Aprobar y mandar» no se manda dos veces mientras el pedido viaja.
  const [mandando, setMandando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { toast } = useToast()
  const sinAlumnos = useContext(TextoSinAlumnosDelReparto)

  async function abrir() {
    setError(null)
    setAbriendo(true)
    const respuesta = await pedirJson<{ quiz: Record<string, unknown> }>(`/api/teacher/quizzes/${quizId}`)
    setAbriendo(false)
    if ('error' in respuesta) {
      setError(T.noSeAbrio)
      return
    }
    setTarea(tareaDesdeFila(respuesta.data.quiz))
  }

  async function mandar(aprobado: TeacherQuiz) {
    if (mandando) return
    setMandando(true)
    setError(null)
    const respuesta = await pedirJson<{ ok: boolean; fueraDelCupo?: number }>(`/api/teacher/grupos/${grupoId}/reparto/${repartoId}/aprobar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ practicaId }),
    })
    setMandando(false)
    if ('error' in respuesta) {
      // Quedó aprobada pero no se mandó: se queda el diálogo para volver a intentar.
      setTarea(aprobado)
      const mensaje = errorParaMostrar(respuesta, T.noSeMando)
      // EQB20.1: el 409 no trae código; se reconoce por el mismo texto que usa la ruta.
      setError(mensaje === REPARTO.errores.sinAlumnos ? sinAlumnos : mensaje)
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
        <Boton variante="secundario" disabled={abriendo} aria-label={T.aprobarAria(unidad)} onClick={abrir}>
          {abriendo ? <Cargando /> : <ClipboardCheck aria-hidden="true" strokeWidth={TRAZO_ICONO} />}
          {T.aprobar}
        </Boton>
        {error && !tarea && (
          <span className="nota text-flojo" role="alert">
            {error}
          </span>
        )}
      </span>

      <Dialog open={tarea !== null} onOpenChange={(abierto) => !abierto && setTarea(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto rounded-lg border-borde sm:max-w-3xl">
          <DialogTitle className="text-texto">{T.dialogoTitulo}</DialogTitle>
          <DialogDescription className="text-texto-suave">{T.dialogoDetalle(unidad)}</DialogDescription>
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
