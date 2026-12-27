import { useId } from 'react'
import Link from 'next/link'
import { LecturaDelAlumnoFallida } from '@/components/docente/lectura-del-alumno-fallida'
import { ID_DE_LO_QUE_ERRO } from '@/lib/preguntas-erradas'
import { REVISION_DEL_ALUMNO as T } from '@/lib/textos'

/**
 * CE5 · El encabezado de la revisión cuando se filtra por un alumno y una tarea: de quién son las respuestas
 * y cómo volver a ver las de todos. Sin estado: lo arma el servidor.
 */
export function FiltroDeRevision({ alumno, tarea, hayAlgo, erradas = 0 }: { alumno: string | null; tarea: string | null; hayAlgo: boolean; erradas?: number }) {
  const idDelTitulo = useId()
  const conocido = alumno !== null && tarea !== null
  return (
    <section aria-labelledby={idDelTitulo} className="space-y-1 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-filtro-de-revision>
      <h2 id={idDelTitulo} className="cuerpo font-bold text-texto">{conocido ? T.titulo(alumno, tarea) : T.sinResultado}</h2>
      {conocido && !hayAlgo && <p className="cuerpo-s text-texto-suave">{T.vacio(alumno)}</p>}
      {conocido && erradas > 0 && (
        <a href={`#${ID_DE_LO_QUE_ERRO}`} className="cuerpo-s flex min-h-11 items-center font-semibold text-accion hover:text-accion-hover hover:underline" data-ir-a-lo-que-erro>
          {T.irALoQueError(erradas)}
        </a>
      )}
      <Link href="/teacher/correcciones" className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion hover:text-accion-hover hover:underline">
        {T.verTodas}
      </Link>
    </section>
  )
}

/** L15-a · El mismo encabezado cuando se filtra solo por alumno. `alumno: null`: no es de esta docente, o (`falloDeLectura`) no se pudo leer. */
export function FiltroDeAlumno({ alumno, hayPendiente, falloDeLectura = false }: { alumno: string | null; hayPendiente: boolean; falloDeLectura?: boolean }) {
  const idDelTitulo = useId()
  const titulo = alumno === null ? T.alumnoSinResultado : hayPendiente ? T.tituloDelAlumno(alumno) : T.todoCorregido(alumno)
  return (
    <section aria-labelledby={falloDeLectura ? undefined : idDelTitulo} className="space-y-1 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-filtro-de-revision>
      {falloDeLectura ? <LecturaDelAlumnoFallida /> : <h2 id={idDelTitulo} className="cuerpo font-bold text-texto">{titulo}</h2>}
      <Link href="/teacher/correcciones" className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion hover:text-accion-hover hover:underline">
        {T.verTodo}
      </Link>
    </section>
  )
}
