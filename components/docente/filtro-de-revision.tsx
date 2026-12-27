'use client'

import { useEffect, useId, useState } from 'react'
import Link from 'next/link'
import { LecturaDelAlumnoFallida } from '@/components/docente/lectura-del-alumno-fallida'
import { ID_DE_LO_QUE_ERRO } from '@/lib/preguntas-erradas'
import { REVISION_DEL_ALUMNO as T } from '@/lib/textos'

const ENLACE = 'cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion hover:text-accion-hover hover:underline'

/** L17-a · «Volver a la ficha de Ana»: en el encabezado del filtro y junto al aviso final. */
export function VolverALaFicha({ href, alumno }: { href: string; alumno: string }) {
  return (
    <Link href={href} className={ENLACE} data-volver-a-la-ficha="">
      {T.volverALaFicha(alumno)}
    </Link>
  )
}

/** Las largas sin confirmar y las cortas en espera que hay en pantalla (las de «Ya revisadas» no cuentan). */
const quedanEnPantalla = () =>
  [...document.querySelectorAll('[data-ensayo], [data-corta]')].some((tarjeta) => !tarjeta.closest('[data-ya-revisadas]'))

/**
 * L17-a · `true` cuando ya no queda ninguna tarjeta por corregir. Las listas guardan su estado cada una y la página es del
 * servidor: se mira la pantalla, que es lo que ve la docente, sin recargar ni volver a leer.
 */
function useSeCorrigioTodo(mirar: boolean): boolean {
  const [todo, setTodo] = useState(false)
  useEffect(() => {
    if (!mirar) return
    const observador = new MutationObserver(() => setTodo(!quedanEnPantalla()))
    observador.observe(document.body, { childList: true, subtree: true })
    return () => observador.disconnect()
  }, [mirar])
  return mirar && todo
}

/**
 * CE5 · El encabezado de la revisión cuando se filtra por un alumno y una tarea: de quién son las respuestas
 * y cómo volver a ver las de todos.
 */
export function FiltroDeRevision({ alumno, tarea, hayAlgo, erradas = 0, fichaHref }: { alumno: string | null; tarea: string | null; hayAlgo: boolean; erradas?: number; fichaHref?: string }) {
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
      <div className="flex flex-wrap gap-x-6">
        {conocido && fichaHref && <VolverALaFicha href={fichaHref} alumno={alumno} />}
        <Link href="/teacher/correcciones" className={ENLACE}>
          {T.verTodas}
        </Link>
      </div>
    </section>
  )
}

/** L15-a · El mismo encabezado cuando se filtra solo por alumno. `alumno: null`: no es de esta docente, o (`falloDeLectura`) no se pudo leer. */
export function FiltroDeAlumno({ alumno, hayPendiente, falloDeLectura = false, sinSaber = false, fichaHref }: { alumno: string | null; hayPendiente: boolean; falloDeLectura?: boolean; sinSaber?: boolean; fichaHref?: string }) {
  const idDelTitulo = useId()
  // L17-a · Con una lista sin leer (`sinSaber`) no se puede dar nada por terminado.
  const seCorrigioTodo = useSeCorrigioTodo(alumno !== null && hayPendiente && !sinSaber)
  const titulo = alumno === null ? T.alumnoSinResultado : seCorrigioTodo ? T.yaCorregisteTodo(alumno) : hayPendiente ? T.tituloDelAlumno(alumno) : T.todoCorregido(alumno)
  return (
    <section aria-labelledby={falloDeLectura ? undefined : idDelTitulo} className="space-y-1 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-filtro-de-revision>
      {falloDeLectura ? <LecturaDelAlumnoFallida /> : <h2 id={idDelTitulo} className="cuerpo font-bold text-texto">{titulo}</h2>}
      <div className="flex flex-wrap gap-x-6">
        {alumno !== null && fichaHref && <VolverALaFicha href={fichaHref} alumno={alumno} />}
        <Link href="/teacher/correcciones" className={ENLACE}>
          {T.verTodo}
        </Link>
      </div>
    </section>
  )
}
