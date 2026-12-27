'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Check, Target } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { useToast } from '@/hooks/use-toast'
import { aiCutoffMessage } from '@/lib/ai-cutoff-message'
import { pedirJson } from '@/lib/pedir-json'
import { useAntesDePracticar } from '@/components/antes-de-practicar'
import { parametrosDeLaPractica } from '@/lib/practica-del-grupo'
import { useAppStore } from '@/lib/store'
import { RESULTADO_DEL_DIAGNOSTICO as T } from '@/lib/textos'
import { temaCortoParaAlumno, nombreDeTemaParaAlumno } from '@/lib/tema-corto'
import { pedagogyProfileToContext } from '@/lib/teacher-programs'
import type { Question, StudentClassroom } from '@/lib/types'

interface Lectura {
  cerrado: boolean
  bien?: { temaId: string; nombre: string }[]
  aReforzar?: { temaId: string; nombre: string }[]
  practicables?: { id: string; name: string }[]
}

/** Cuántas preguntas por tema a reforzar, con un tope: una sola generación, también para el invitado. */
const PREGUNTAS_POR_TEMA = 3
const TOPE_DE_PREGUNTAS = 10

/**
 * AO2 · Cómo le fue al alumno en un diagnóstico CERRADO por el docente: los
 * temas que tiene bien y los que tiene que reforzar, con «Practicar lo que me
 * falta». Sin nota, sin porcentaje, sin aciertos: cada estado lleva su palabra
 * (no sólo el color). Mientras el diagnóstico está abierto el servidor no manda
 * nada y esto no dibuja nada.
 */
export function ResultadoDelDiagnostico({ asignacionId, classroom, alGenerar }: { asignacionId: number; classroom: StudentClassroom; alGenerar?: () => void }) {
  const sinMovimiento = useReducedMotion()
  const idDelTitulo = useId()
  const [lectura, setLectura] = useState<Lectura | null>(null)
  const [armando, setArmando] = useState(false)
  const enCurso = useRef(false)
  const startQuiz = useAppStore((s) => s.startQuiz)
  const setActiveView = useAppStore((s) => s.setActiveView)
  const getUsedQuestionIds = useAppStore((s) => s.getUsedQuestionIds)
  const { toast } = useToast()
  const { antes, aviso } = useAntesDePracticar()

  useEffect(() => {
    let vigente = true
    void pedirJson<Lectura>(`/api/student/diagnosticos/${asignacionId}/resultado`).then((res) => {
      if (vigente && !('error' in res) && res.data.cerrado) setLectura(res.data)
    })
    return () => {
      vigente = false
    }
  }, [asignacionId])

  if (!lectura) return null
  const bien = lectura.bien ?? []
  const aReforzar = lectura.aReforzar ?? []
  const practicables = lectura.practicables ?? []
  if (bien.length === 0 && aReforzar.length === 0) return null

  async function practicar() {
    if (enCurso.current || practicables.length === 0) return
    enCurso.current = true
    setArmando(true)
    const programa = { nivel: classroom.nivel, grado: classroom.grado, carrera: classroom.pedagogyProfile?.degree }
    const params = parametrosDeLaPractica({ classroomId: classroom.id, programa, tipos: ['multiple_choice'], tocoLosTipos: false })
    const pedagogyContext = classroom.pedagogyProfile ? pedagogyProfileToContext(classroom.pedagogyProfile) : undefined
    const cantidad = Math.min(TOPE_DE_PREGUNTAS, practicables.length * PREGUNTAS_POR_TEMA)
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
          topics: practicables,
          mode: 'practico',
          questionCount: cantidad,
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
        toast({ title: T.noSePudo, description: corte ?? (respuesta.status === 403 && datos?.error ? datos.error : T.noSePudoDetalle) })
        return
      }
      alGenerar?.()
      startQuiz(
        {
          subject: `classroom-${classroom.id}`,
          subjectName: classroom.subjectName,
          topics: practicables,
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
    }
  }

  return (
    <motion.section
      aria-labelledby={idDelTitulo}
      data-resultado-diagnostico=""
      className="flex flex-col gap-3 rounded-lg border border-borde bg-superficie-tarjeta p-4"
      initial={sinMovimiento ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
    >
      <div>
        <h4 id={idDelTitulo} className="cuerpo font-semibold text-texto">{T.titulo}</h4>
        <p className="nota text-texto-suave">{T.detalle}</p>
      </div>
      <Grupo titulo={T.bien} vacio={T.sinBien} temas={bien} marca={T.marcaBien} tono="logrado" />
      <Grupo titulo={T.aReforzar} vacio={T.sinReforzar} temas={aReforzar} marca={T.marcaReforzar} tono="flojo" />
      {practicables.length > 0 && (
        <Boton className="w-full sm:w-auto sm:self-start" disabled={armando} onClick={() => antes(() => void practicar())}>
          {armando && <Cargando />}
          {armando ? T.armando : T.practicar}
        </Boton>
      )}
      {aviso}
    </motion.section>
  )
}

function Grupo({
  titulo,
  vacio,
  temas,
  marca,
  tono,
}: {
  titulo: string
  vacio: string
  temas: { temaId: string; nombre: string }[]
  marca: string
  tono: 'logrado' | 'flojo'
}) {
  const Icono = tono === 'logrado' ? Check : Target
  const color = tono === 'logrado' ? 'bg-logrado-fondo text-logrado' : 'bg-flojo-fondo text-flojo'
  return (
    <div>
      <h5 className="nota font-semibold text-texto-suave">{titulo}</h5>
      {temas.length === 0 ? (
        <p className="nota text-texto-suave">{vacio}</p>
      ) : (
        <ul role="list" className="mt-1 flex flex-col gap-1">
          {temas.map((t) => (
            <li key={t.temaId} className="flex flex-wrap items-center gap-2">
              <span className={`etiqueta inline-flex shrink-0 items-center gap-1 rounded-sm px-2 py-1 ${color}`}>
                <Icono aria-hidden="true" className="size-3.5" strokeWidth={TRAZO_ICONO} />
                {marca}
              </span>
              <span className="cuerpo-s min-w-0 text-texto" title={nombreDeTemaParaAlumno(t.nombre)}>{temaCortoParaAlumno(t.nombre)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
