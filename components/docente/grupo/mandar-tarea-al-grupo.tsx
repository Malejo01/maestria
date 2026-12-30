'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Cargando } from '@/components/sistema/cargando'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { ShareQuizDialog } from '@/components/share-quiz-dialog'
import { usePlanDocente } from '@/components/docente/use-plan-docente'
import { tamanoDeTarea } from '@/lib/diagnostico'
import { exportarParaMoodleAlPedirlo } from '@/lib/exportar-moodle-perezoso'
import { avisoSinMoodle } from '@/lib/puede-exportar'
import { useToast } from '@/hooks/use-toast'
import type { FormatoMoodle } from '@/lib/moodle-xml'
import { pedirJson } from '@/lib/pedir-json'
import { tareaDesdeFila } from '@/lib/tarea-docente'
import { etiquetasDeTareas } from '@/lib/etiqueta-de-tarea'
import { textoDelError } from '@/lib/mensaje-de-error'
import { AVISOS_DE_EXITO, PAGINA_DEL_GRUPO, vocabularioDe } from '@/lib/textos'
import type { TeacherQuiz } from '@/lib/types'

const T = PAGINA_DEL_GRUPO.elegirTarea

/**
 * M3: "Mandar tarea" desde la página del grupo. Primero se elige una de las
 * tareas de la materia; después es el diálogo de siempre (fechas, intentos,
 * el mensaje para WhatsApp), con este grupo ya elegido.
 */
export function MandarTareaAlGrupo({
  abierto,
  onCambiar,
  grupoId,
  materiaId,
  alMandar,
}: {
  abierto: boolean
  onCambiar: (abierto: boolean) => void
  grupoId: number
  materiaId: number
  alMandar: () => void
}) {
  const [tareas, setTareas] = useState<TeacherQuiz[] | null>(null)
  // AG7: dos tareas con el mismo nombre se distinguen por la fecha y las preguntas.
  const etiquetas = etiquetasDeTareas((tareas ?? []).map((t) => ({ titulo: t.title, creada: t.createdAt, preguntas: t.questionCount })))
  const [error, setError] = useState<string | null>(null)
  const [elegida, setElegida] = useState<TeacherQuiz | null>(null)
  // EQB17.2b · La tocada en la lista, hasta que la lista termina de cerrarse.
  const [porMandar, setPorMandar] = useState<TeacherQuiz | null>(null)
  const [exportando, setExportando] = useState(false)
  const { toast } = useToast()
  // EQB16.4: la docente particular no lee «grupo». El diálogo de mandar ya lee el plan: es el mismo pedido.
  const modalidad = usePlanDocente().datos?.plan?.modalidad
  const particular = modalidad === 'particular'
  // EQB18.3: en curso se dice «curso», como en el resto del diálogo.
  const v = vocabularioDe(modalidad)

  // LS385: la lista viene sin las preguntas (`?resumen=1`); la tarea completa se pide recién al exportar.
  async function exportar(formato: FormatoMoodle) {
    if (!elegida || exportando) return
    setExportando(true)
    try {
      // L59 (K13): en el gratis no hay Moodle, como en «Mis tareas».
      const sinMoodle = await avisoSinMoodle(materiaId)
      if (sinMoodle) return void toast(sinMoodle)
      const respuesta = await pedirJson<{ quiz: Record<string, unknown> }>(`/api/teacher/quizzes/${elegida.id}`)
      if ('error' in respuesta || !respuesta.data.quiz) {
        toast({ title: T.noSePudoExportar, description: T.noSeLeyoLaTarea })
        return
      }
      const archivo = await exportarParaMoodleAlPedirlo(tareaDesdeFila(respuesta.data.quiz), formato)
      toast({ title: AVISOS_DE_EXITO.exportacion.titulo, description: AVISOS_DE_EXITO.exportacion.archivo(archivo) })
    } catch (error) {
      toast({ title: T.noSePudoExportar, description: textoDelError(error, T.noSeLeyoLaTarea) })
    } finally {
      setExportando(false)
    }
  }

  useEffect(() => {
    if (!abierto) return
    let vigente = true
    void pedirJson<{ quizzes: Record<string, unknown>[] }>(`/api/teacher/quizzes?programId=${materiaId}&resumen=1`).then((respuesta) => {
      if (!vigente) return
      if ('error' in respuesta) {
        setError(respuesta.error)
        setTareas([])
        return
      }
      setError(null)
      setTareas((respuesta.data.quizzes ?? []).map(tareaDesdeFila))
    })
    return () => {
      vigente = false
    }
  }, [abierto, materiaId])

  return (
    <>
      <Dialog open={abierto} onOpenChange={onCambiar}>
        <DialogContent
          className="rounded-lg border-borde sm:max-w-[520px]"
          // El diálogo de mandar se abre recién acá: la lista devuelve el foco a quien la abrió (después de esto, en
          // components/ui/dialog.tsx) y el de mandar lo toma de ahí para devolverlo al cerrarse.
          onCloseAutoFocus={() => {
            if (!porMandar) return
            setElegida(porMandar)
            setPorMandar(null)
          }}
        >
          <DialogTitle className="text-texto">{particular ? T.tituloParticular : v(T.titulo)}</DialogTitle>
          <DialogDescription className="text-texto-suave">{T.detalle}</DialogDescription>

          {tareas === null ? (
            <p className="cuerpo-s flex items-center gap-2 text-texto-suave" role="status">
              <Cargando /> {T.cargando}
            </p>
          ) : tareas.length === 0 ? (
            <div className="flex flex-col gap-2">
              {error && (
                <p className="nota text-flojo" role="alert">
                  {error}
                </p>
              )}
              <p className="cuerpo-s text-texto-suave">{T.vacio}</p>
              <Link href={`/teacher?seccion=tareas&armar=1&materia=${materiaId}&grupo=${grupoId}`} className="cuerpo-s font-semibold text-accion underline">
                {T.armar}
              </Link>
            </div>
          ) : (
            <ul role="list" className="flex max-h-[50vh] flex-col overflow-y-auto rounded-md border border-borde">
              {tareas.map((tarea, i) => (
                <li key={tarea.id} className="border-b border-borde last:border-b-0">
                  <button
                    type="button"
                    onClick={() => {
                      setPorMandar(tarea)
                      onCambiar(false)
                    }}
                    className="flex min-h-11 w-full items-center justify-between gap-3 p-3 text-left hover:bg-superficie-suave"
                  >
                    <span className="min-w-0">
                      <span className="cuerpo-s block break-words text-texto">{etiquetas[i]}</span>
                      <span className="nota block text-texto-suave">{tamanoDeTarea(tarea.questionCount, { sinPreguntas: etiquetas[i] !== tarea.title })}</span>
                    </span>
                    <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-texto-suave" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>

      <ShareQuizDialog
        open={elegida !== null}
        onOpenChange={(abre) => {
          if (!abre) {
            setElegida(null)
            alMandar()
          }
        }}
        quiz={elegida}
        grupoInicial={grupoId}
        // EQB16.2: la lista viene sin «mandadas»; reenviar a ciegas borraría fechas y límite de intentos.
        leerSiYaEsta
        onExportMoodle={(formato) => void exportar(formato)}
        isExporting={exportando}
      />
    </>
  )
}
