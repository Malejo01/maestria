'use client'

import { useCallback, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CargaFallida } from '@/components/carga-fallida'
import { LISTA_DE_LA_DOCENTE, PaginaNoEncontrada } from '@/components/layout/pagina-no-encontrada'
import { Cargando } from '@/components/sistema/cargando'
import { TeacherQuizReview } from '@/components/teacher-quiz-review'
import { pedirJson } from '@/lib/pedir-json'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { rutaDeRevision, tareaDesdeFila } from '@/lib/tarea-docente'
import { NO_ENCONTRADA_DOCENTE, REVISAR_TAREA as T } from '@/lib/textos'
import type { TeacherQuiz } from '@/lib/types'
import { sigueVigente, useCargaInicial, type Vigencia } from '@/lib/use-carga-inicial'

/**
 * L1: la revisión de una tarea en su propia pantalla, para llegar desde la
 * ficha de un alumno. Es el mismo TeacherQuizReview de *Mis tareas*, sin
 * duplicarlo: edita en el lugar y, si alguien ya respondió, guarda una copia y
 * mueve las asignaciones (las preguntas ya contestadas no cambian por debajo).
 * Cerrar vuelve a donde se estaba.
 */
export function RevisarTarea({ quizId, volver, editarPregunta }: { quizId: number; volver: string; editarPregunta?: number }) {
  const router = useRouter()
  const [tarea, setTarea] = useState<TeacherQuiz | null>(null)
  const [error, setError] = useState<string | null>(null)
  // LS267b: la tarea no existe o es de otra docente (para la API es lo mismo): la 404 de siempre, sin «Reintentar».
  const [noEncontrada, setNoEncontrada] = useState(false)

  const leer = useCallback(async (v?: Vigencia) => {
    setError(null)
    setNoEncontrada(false)
    const respuesta = await pedirJson<{ quiz: Record<string, unknown> }>(`/api/teacher/quizzes/${quizId}`)
    if (!sigueVigente(v)) return
    if ('error' in respuesta) {
      if (respuesta.noEncontrado) setNoEncontrada(true)
      else setError(errorParaMostrar(respuesta))
    } else setTarea(tareaDesdeFila(respuesta.data.quiz))
  }, [quizId])

  useCargaInicial(leer)

  if (noEncontrada) return <PaginaNoEncontrada inicio={LISTA_DE_LA_DOCENTE.tarea} propia={NO_ENCONTRADA_DOCENTE.tarea} />

  if (error) {
    return (
      <div className="rounded-lg border border-borde bg-superficie-tarjeta">
        <CargaFallida titular que={T.queCargamos} detalle={error} onReintentar={leer} />
      </div>
    )
  }

  if (!tarea) {
    return (
      <p className="cuerpo-s flex items-center gap-2 text-texto-suave" role="status">
        <Cargando /> {T.cargando}
      </p>
    )
  }

  return (
    <section className="rounded-lg border border-borde bg-superficie-tarjeta p-4">
      <TeacherQuizReview
        tituloComoPagina
        enfocarTitulo
        editarPregunta={editarPregunta}
        quiz={tarea}
        onClose={() => router.push(volver)}
        onSaved={(guardado, info) => {
          setTarea(guardado)
          // Si se guardó como copia, la URL pasa a la copia: recargar no vuelve al original congelado.
          if (info.copiado) window.history.replaceState(null, '', rutaDeRevision(guardado.id, volver))
        }}
      />
    </section>
  )
}
