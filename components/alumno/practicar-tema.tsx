'use client'

import { useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { useAntesDePracticar } from '@/components/antes-de-practicar'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { useToast } from '@/hooks/use-toast'
import { aiCutoffMessage } from '@/lib/ai-cutoff-message'
import { parametrosDeLaPractica } from '@/lib/practica-del-grupo'
import { useAppStore } from '@/lib/store'
import { MIS_TAREAS_ALUMNO } from '@/lib/textos'
import { LARGO_TEMA_EN_BOTON, temaCortoParaAlumno, nombreDeTemaParaAlumno } from '@/lib/tema-corto'
import { pedagogyProfileToContext } from '@/lib/teacher-programs'
import type { Question, StudentClassroom } from '@/lib/types'

const T = MIS_TAREAS_ALUMNO.secciones

/** Cuántas preguntas trae la práctica de un tema: una sola generación, también para el invitado (tope de 3 por día). */
export const PREGUNTAS_POR_TEMA = 5

/**
 * AK2 · «Practicar [tema]»: un clic arma un cuestionario nuevo de ese tema del
 * temario abierto del grupo y lo empieza. Sin nota que cuente (`assignmentId`
 * queda sin definir: se guarda como práctica del grupo, `assignment_id` NULL).
 * Una sola llamada a `/api/generate-quiz`, así al invitado le cuesta una de sus 3.
 */
export function PracticarTema({
  classroom,
  tema,
  alEmpezar,
  bloqueado = false,
  alCambiar,
  soloTema = false,
}: {
  /** LS4 · El encabezado de la lista ya dice «Elegí un tema para practicar»: el botón muestra solo el tema y el nombre accesible sigue siendo «Practicar <tema>». */
  soloTema?: boolean
  classroom: StudentClassroom
  tema: { id: string; name: string }
  alEmpezar?: () => void
  /** Otro «Practicar <tema>» está armando: éste espera. */
  bloqueado?: boolean
  /** Avisa si éste está armando, para que los demás se bloqueen. */
  alCambiar?: (armando: boolean) => void
}) {
  const enCurso = useRef(false)
  const [armando, setArmando] = useState(false)
  const startQuiz = useAppStore((s) => s.startQuiz)
  const setActiveView = useAppStore((s) => s.setActiveView)
  const getUsedQuestionIds = useAppStore((s) => s.getUsedQuestionIds)
  const { toast } = useToast()
  const { antes, aviso } = useAntesDePracticar()

  async function practicar() {
    if (enCurso.current || bloqueado) return
    enCurso.current = true
    setArmando(true)
    alCambiar?.(true)
    const programa = { nivel: classroom.nivel, grado: classroom.grado, carrera: classroom.pedagogyProfile?.degree }
    const params = parametrosDeLaPractica({ classroomId: classroom.id, programa, tipos: ['multiple_choice'], tocoLosTipos: false })
    const pedagogyContext = classroom.pedagogyProfile ? pedagogyProfileToContext(classroom.pedagogyProfile) : undefined
    try {
      const respuesta = await fetch('/api/generate-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: classroom.subjectName,
          subjectSource: 'teacher',
          subjectUnits: classroom.unidadesDePractica ?? classroom.units ?? [],
          nivel: params.nivel,
          grado: params.grado,
          ...(params.carrera ? { carrera: params.carrera } : {}),
          difficulty: 'intermedio',
          topics: [{ id: tema.id, name: tema.name }],
          mode: 'practico',
          questionCount: PREGUNTAS_POR_TEMA,
          ...(params.questionTypes ? { questionTypes: params.questionTypes } : {}),
          pedagogyContext,
          previousQuestionIds: getUsedQuestionIds(),
          teacherProgramId: classroom.teacherProgramId,
          origen: 'practica-grupo',
        }),
      })
      const corte = await aiCutoffMessage(respuesta)
      const datos = (await respuesta.json().catch(() => null)) as { questions?: Question[]; error?: string } | null
      const preguntas = Array.isArray(datos?.questions) ? datos.questions : []
      if (!respuesta.ok || preguntas.length === 0) {
        // BE6: si el servidor contestó bien pero ninguna pregunta pasó la revisión, se dice por qué.
        const sinBuenas = respuesta.ok && preguntas.length === 0
        toast({ title: T.noSePudo, description: corte ?? (respuesta.status === 403 && datos?.error ? datos.error : sinBuenas ? T.ningunaBuena : T.noSePudoDetalle) })
        return
      }
      // BE6: llegaron menos preguntas que las pedidas.
      if (preguntas.length < PREGUNTAS_POR_TEMA) toast({ title: T.llegaronMenos(preguntas.length, PREGUNTAS_POR_TEMA) })
      alEmpezar?.()
      startQuiz(
        {
          subject: `classroom-${classroom.id}`,
          subjectName: classroom.subjectName,
          topics: [{ id: tema.id, name: tema.name }],
          mode: 'practico',
          questionCount: preguntas.length,
          nivel: classroom.nivel ?? undefined,
          grado: classroom.grado ?? undefined,
          pedagogyContext,
          classroomId: classroom.id,
        },
        preguntas,
      )
      setActiveView('quiz')
    } catch {
      toast({ title: T.noSePudo, description: T.noSePudoDetalle })
    } finally {
      enCurso.current = false
      setArmando(false)
      alCambiar?.(false)
    }
  }

  return (
    <>
    <Boton variante="secundario" className={cn('w-full justify-start whitespace-normal text-left', armando && 'border-accion')} disabled={armando || bloqueado} data-practicar-tema="" title={nombreDeTemaParaAlumno(tema.name)} aria-label={soloTema && !armando ? T.practicarTemaSolo(temaCortoParaAlumno(tema.name, LARGO_TEMA_EN_BOTON)) : undefined} onClick={() => antes(() => void practicar())}>
      {armando && <Cargando />}
      {armando ? T.armando : soloTema ? temaCortoParaAlumno(tema.name, LARGO_TEMA_EN_BOTON) : T.practicarTema(temaCortoParaAlumno(tema.name, LARGO_TEMA_EN_BOTON))}
    </Boton>
    {aviso}
    </>
  )
}
