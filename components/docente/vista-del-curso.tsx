'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { TarjetaDeTarea } from '@/components/alumno/tarjeta-de-tarea'
import { ListaDeTareas } from '@/components/alumno/tareas-cerradas'
import { Boton } from '@/components/sistema/boton'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { useToast } from '@/hooks/use-toast'
import { etiquetasDeTareas } from '@/lib/etiqueta-de-tarea'
import { pedirJson } from '@/lib/pedir-json'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { useAppStore } from '@/lib/store'
import { configDeTarea, tareaDesdeFila } from '@/lib/tarea-docente'
import { ACCIONES_DE_CUESTIONARIO, MIS_TAREAS_ALUMNO, VISTA_DEL_CURSO as T } from '@/lib/textos'
import type { VistaDelCurso as Vista } from '@/lib/vista-del-curso-server'

/**
 * EQE6.3 (J11) · «Ver como alumno»: Mis tareas de un curso propio, como las ve quien recién entra. Abrir una tarea es la vista
 * previa de siempre (`startQuizPreview`): no guarda nada.
 */
export function VistaDelCurso({ cursos, curso, tareas }: Vista) {
  const { startQuizPreview } = useAppStore()
  const { toast } = useToast()
  const [abriendo, setAbriendo] = useState<number | null>(null)
  const ocupada = useRef(false)
  const titulos = etiquetasDeTareas(tareas.map((t) => ({ titulo: t.title, creada: t.createdAt, preguntas: t.questionCount })), { sinPreguntas: true })
  const abiertas = tareas.filter((t) => t.state === 'disponible' || t.state === 'programada').length
  const primera = tareas.find((t) => t.state === 'disponible')?.id

  async function abrir(tarea: Vista['tareas'][number]) {
    if (ocupada.current) return
    ocupada.current = true
    setAbriendo(tarea.id)
    const res = await pedirJson<{ quiz: Record<string, unknown> }>(`/api/teacher/quizzes/${tarea.teacherQuizId}`)
    ocupada.current = false
    setAbriendo(null)
    if ('error' in res) {
      if (errorParaMostrar(res) !== null) toast({ title: ACCIONES_DE_CUESTIONARIO.noSeAbrio, description: res.error })
      return
    }
    const cuestionario = tareaDesdeFila(res.data.quiz)
    startQuizPreview(configDeTarea(cuestionario), cuestionario.questions)
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="titulo-l text-texto">{MIS_TAREAS_ALUMNO.titulo}</h1>
        <p className="cuerpo-s text-texto-suave">{T.detalle(curso.nombre)}</p>
      </div>
      {cursos.length > 1 && (
        <nav aria-label={T.elegir} className="flex flex-wrap gap-2">
          {cursos.map((c) => (
            <Boton key={c.id} asChild variante="secundario">
              <Link href={`/aulas?curso=${c.id}`} aria-current={c.id === curso.id ? 'page' : undefined} className="max-w-full aria-[current=page]:border-texto [overflow-wrap:anywhere]">
                {c.nombre}
              </Link>
            </Boton>
          ))}
        </nav>
      )}
      <section aria-label={curso.nombre} className="flex flex-col gap-3">
        <h2 className="titulo-m text-texto">{MIS_TAREAS_ALUMNO.secciones.tareas}</h2>
        {tareas.length === 0 ? (
          <EstadoVacio
            nivel="h3"
            titulo={T.vacio.titulo}
            detalle={T.vacio.detalle}
            accion={
              <Boton asChild>
                <Link href={`/teacher/grupos/${curso.id}`}>{T.vacio.accion}</Link>
              </Boton>
            }
          />
        ) : (
          <ListaDeTareas abiertas={abiertas} cerradas={0} intentos={[]}>
            {tareas.map((tarea, i) => (
              <TarjetaDeTarea
                key={tarea.id}
                assignment={{ ...tarea, title: titulos[i] }}
                materia={curso.materia}
                docente={curso.docente}
                principal={tarea.id === primera}
                abriendo={abriendo === tarea.id}
                otraAbriendo={abriendo !== null}
                alEmpezar={() => void abrir(tarea)}
                ancla={`tarea-${tarea.id}`}
              />
            ))}
          </ListaDeTareas>
        )}
      </section>
    </div>
  )
}
