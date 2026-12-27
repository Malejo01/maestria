'use client'

import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { BookOpenCheck } from 'lucide-react'
import { useAntesDePracticar } from '@/components/antes-de-practicar'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { pedirJson } from '@/lib/pedir-json'
import { useAppStore } from '@/lib/store'
import type { Question } from '@/lib/types'
import { REPASO as T } from '@/lib/textos'

/**
 * Ronda X · X2 — La tarjeta "Repasar hoy": aparece sólo si hay preguntas que
 * tocan hoy (lib/repaso.ts). El repaso es práctica: sin nota de tarea, con
 * pista y revancha, y sus respuestas vuelven a alimentar el espaciado.
 */
export function RepasarHoy({
  materia,
  nivel,
  alResolver,
  nivelTitulo = 2,
  inicial,
  version = 0,
}: {
  materia?: string
  nivel?: string
  alResolver?: () => void
  /** Nivel del título (h2 por defecto; h3 dentro de una sección que ya tiene su h2). */
  nivelTitulo?: 2 | 3
  /** CI5 · Lo que el servidor ya leyó para esta materia (o para todo): la tarjeta nace dibujada y no empuja lo de abajo. Sin esto, la pide al montar como siempre. */
  inicial?: Question[]
  /** CI5 · Cambia después de cada acción (una práctica, un repaso): vuelve a pedir lo que toca, aunque haya `inicial`. */
  version?: number
}) {
  const Titulo = nivelTitulo === 3 ? 'h3' : 'h2'
  const { startQuiz, setActiveView } = useAppStore()
  const sinMovimiento = useReducedMotion()
  const { antes, aviso } = useAntesDePracticar()
  const resolver = useRef(alResolver)
  useEffect(() => {
    resolver.current = alResolver
  })
  const [preguntas, setPreguntas] = useState<Question[]>(inicial ?? [])
  // CI5 · La combinación (materia, versión) que `inicial` ya cubre: mientras no cambie, no se pide nada. Al pedir de nuevo, deja de valer.
  const clave = `${materia ?? ''}|${version}`
  const cubierta = useRef<string | null>(inicial ? clave : null)

  useEffect(() => {
    if (cubierta.current === clave) {
      resolver.current?.()
      return
    }
    cubierta.current = null
    let vigente = true
    const url = materia ? `/api/student/repaso?materia=${encodeURIComponent(materia)}` : '/api/student/repaso'
    void pedirJson<{ preguntas: Question[] }>(url).then((r) => {
      if (vigente && 'data' in r) setPreguntas(r.data.preguntas ?? [])
      // AL3: la pantalla espera a saber si hay repaso, para no empujar lo de abajo después.
      if (vigente) resolver.current?.()
    })
    return () => {
      vigente = false
    }
  }, [materia, clave])

  if (preguntas.length === 0) return aviso

  function empezar() {
    const temas = [...new Map(preguntas.map((q) => [q.topicName, { id: q.topic || q.topicName, name: q.topicName }])).values()]
    startQuiz(
      {
        subject: materia ? `repaso-${materia}` : 'repaso',
        subjectName: materia ?? T.materia,
        topics: temas,
        mode: 'mixto',
        questionCount: preguntas.length,
        ...(nivel ? { nivel } : {}),
      },
      preguntas,
    )
    setActiveView('quiz')
  }

  return (
    <motion.section
      initial={sinMovimiento || inicial ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: sinMovimiento ? 0 : 0.2 }}
      className="flex flex-col gap-3 rounded-lg border border-borde bg-superficie-suave p-4 sm:flex-row sm:items-center"
      data-repasar-hoy={preguntas.length}
      aria-labelledby="repasar-hoy"
    >
      <div className="min-w-0 flex-1">
        <Titulo id="repasar-hoy" className="cuerpo-l text-texto">
          {T.titulo}
        </Titulo>
        <p className="cuerpo-s text-texto">{T.detalle(preguntas.length)}</p>
      </div>
      {/* Secundario: la acción principal de la pantalla es la tarea que toca. BJ9: el ícono ya no es una flecha circular (parecía «cargando»). */}
      <Boton variante="secundario" onClick={() => antes(empezar)} className="shrink-0">
        <BookOpenCheck className="size-4" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
        {T.empezar}
      </Boton>
      {aviso}
    </motion.section>
  )
}
