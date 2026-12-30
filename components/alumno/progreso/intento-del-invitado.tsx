'use client'

import { useState } from 'react'
import { BookOpen } from 'lucide-react'
import { fechaHoraCortaAR } from '@/lib/fecha-ar'
import { MI_PROGRESO } from '@/lib/textos'
import type { AttemptAnswer, QuizAttempt } from '@/lib/types'
import { NotacionDeLaMateria } from '@/components/notacion-decimal'
import { DetalleDelIntento } from './detalle-del-intento'
import { IntentoDelHistorial } from './intento-del-historial'
import { formatAttemptAnswerText } from './texto-de-respuesta'

/** EQB33.1 · «Ver cómo me fue» del invitado: su intento, abierto, con los mismos componentes que la cuenta. */
export function IntentoDelInvitado({ attempt, answers }: { attempt: QuizAttempt; answers: AttemptAnswer[] }) {
  const [abierto, setAbierto] = useState(true)
  const [explicaciones, setExplicaciones] = useState<Record<string, string>>({})
  const [explicando, setExplicando] = useState<string | null>(null)

  const explicar = async (respuesta: AttemptAnswer) => {
    const clave = String(respuesta.id)
    setExplicando(clave)
    try {
      const res = await fetch('/api/explain-error', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: respuesta.question_text,
          questionType: respuesta.question_type,
          selectedText: formatAttemptAnswerText(respuesta, 'selected'),
          correctText: formatAttemptAnswerText(respuesta, 'correct'),
          topic: respuesta.topic_name,
          subject: attempt.subject,
        }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      setExplicaciones((prev) => ({ ...prev, [clave]: data.explanation }))
    } catch (error) {
      console.error('Error al pedir la explicación:', error)
      setExplicaciones((prev) => ({ ...prev, [clave]: MI_PROGRESO.noSePudoExplicar }))
    } finally {
      setExplicando(null)
    }
  }

  return (
    <ul role="list">
      <IntentoDelHistorial intento={attempt} Icono={BookOpen} fecha={fechaHoraCortaAR(attempt.completed_at)} abierto={abierto} alAlternar={() => setAbierto((a) => !a)}>
        <NotacionDeLaMateria materia={attempt.subject}>
          <DetalleDelIntento respuestas={answers} esPractica={attempt.assignment_id === null} cargando={false} explicaciones={explicaciones} explicando={explicando} alExplicar={explicar} />
        </NotacionDeLaMateria>
      </IntentoDelHistorial>
    </ul>
  )
}
