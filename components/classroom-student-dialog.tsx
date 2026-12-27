'use client'

import { Cargando } from '@/components/sistema/cargando'


import { useCallback, useState } from 'react'
import { useCargaInicial, type Vigencia } from '@/lib/use-carga-inicial'
import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import { Boton } from '@/components/sistema/boton'
import { pedirJson } from '@/lib/pedir-json'
import { ETIQUETAS_ACCESIBLES, A_REFORZAR, PRACTICA_EXTRA, FICHA_A_REFORZAR, REGIONES, CARGANDO, FICHA_DEL_ALUMNO_EN_EL_GRUPO as FAG, FALTA_CORREGIR, MI_PROGRESO, NOTA_PARCIAL, FICHA_ALUMNO } from '@/lib/textos'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { BadgeCheck, Lightbulb, Target } from 'lucide-react'
import { lecturaDelError } from '@/lib/lectura-docente'
import { AccuracyBar, formatDateTime, formatScore } from '@/components/classroom-report-parts'
import { errorParaMostrar } from '@/lib/sesion-vencida'

interface StudentAttempt {
  /** P4: salió de "Practicar otra vez" de una tarea. */
  practicaExtra?: boolean
  /** EQD1.4: aun sin su cuestionario. */
  diagnostico?: boolean
  id: number
  mode: string
  score: number | null
  /** EQB36.1b · Sin ninguna respuesta calificada: no hay nota ni aciertos. */
  sinCalificar?: boolean
  porCorregir?: number
  passed: boolean
  totalQuestions: number
  correctAnswers: number
  attemptNumber: number | null
  completedAt: string
  assignmentTitle: string | null
}

interface StudentTopic {
  topicName: string
  total: number
  correct: number
  accuracy: number
}

interface StudentTip {
  id: number
  topicName: string
  misconceptionType: string
  resolved: boolean
}

interface ClassroomStudentDialogProps {
  classroomId: number
  student: { userId: string; displayName: string; isVerified: boolean } | null
  onOpenChange: (open: boolean) => void
}

/**
 * One student's file inside an aula: what they did, where they fail, and the
 * tips the AI already gave them. Everything shown here is scoped to this aula
 * (see the API) — the teacher never sees the student's activity elsewhere.
 */
export function ClassroomStudentDialog({ classroomId, student, onOpenChange }: ClassroomStudentDialogProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [attempts, setAttempts] = useState<StudentAttempt[]>([])
  const [topics, setTopics] = useState<StudentTopic[]>([])
  const [tips, setTips] = useState<StudentTip[]>([])
  // P7: "A reforzar" con la misma función que Mi progreso del alumno.
  const [aReforzar, setAReforzar] = useState<{ topic: string; topicName: string; count: number }[]>([])
  const [practicasExtra, setPracticasExtra] = useState<{ cantidad: number; promedio: number | null } | null>(null)
  const [error, setError] = useState<string | null>(null)
  // O2: el docente marca un tema como superado (o lo devuelve a reforzar).
  const [marcando, setMarcando] = useState<number | null>(null)

  async function marcar(tip: StudentTip, superado: boolean) {
    if (!student) return
    setMarcando(tip.id)
    const respuesta = await pedirJson(`/api/teacher/classrooms/${classroomId}/students/${encodeURIComponent(student.userId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ misconceptionId: tip.id, superado }),
    })
    setMarcando(null)
    if ('error' in respuesta) {
      setError(errorParaMostrar(respuesta))
      return
    }
    setTips((prev) => prev.map((t) => (t.id === tip.id ? { ...t, resolved: superado } : t)))
  }

  // LS8: la ficha se lee al abrirse (y de nuevo si cambia el alumno o el grupo); una respuesta vieja no pisa a la nueva.
  const cargar = useCallback(
    async ({ vigente }: Required<Vigencia>) => {
      if (!student) return
      setIsLoading(true)
      setError(null)
      try {
        const res = await fetch(`/api/teacher/classrooms/${classroomId}/students/${encodeURIComponent(student.userId)}`)
        const data = await res.json()
        if (!vigente()) return
        if (!res.ok) {
          setError(data?.error || 'No se pudo abrir la ficha')
          return
        }
        setAttempts(Array.isArray(data.attempts) ? data.attempts : [])
        setTopics(Array.isArray(data.topics) ? data.topics : [])
        setTips(Array.isArray(data.tips) ? data.tips : [])
        setAReforzar(Array.isArray(data.aReforzar) ? data.aReforzar : [])
        setPracticasExtra(data.practicasExtra && Number(data.practicasExtra.cantidad) > 0 ? data.practicasExtra : null)
      } catch {
        if (vigente()) setError('No se pudo abrir la ficha')
      } finally {
        if (vigente()) setIsLoading(false)
      }
    },
    [classroomId, student],
  )
  useCargaInicial(cargar)

  return (
    <Dialog open={Boolean(student)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="text-left">
          <DialogTitle className="flex items-center gap-2">
            {student?.displayName}
            {student?.isVerified ? (
              <BadgeCheck className="w-4 h-4 text-logrado" aria-label={ETIQUETAS_ACCESIBLES.cuentaVerificada} />
            ) : (
              <Badge variant="outline" className="h-5 text-[0.625rem] px-1.5">
                {FAG.entroConSuNombre}
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription>{FAG.actividad}</DialogDescription>
        </DialogHeader>

        {isLoading && (
          <p className="cuerpo-s text-texto-suave flex items-center gap-2">
            <Cargando className="w-4 h-4" /> {CARGANDO.ficha}
          </p>
        )}

        {error && <p className="cuerpo-s text-flojo">{error}</p>}

        {!isLoading && !error && (
          <div className="space-y-4">
            <Card className="p-4 space-y-3">
              <h3 className="font-semibold cuerpo-s flex items-center gap-2">
                <Target className="w-4 h-4" />
                {FAG.precisionPorTema}
              </h3>

              {topics.length === 0 ? (
                <p className="cuerpo-s text-texto-suave">
                  {FAG.sinRespuestas}
                </p>
              ) : (
                <ul role="list" className="space-y-2">
                  {topics.map((topic) => (
                    <li key={topic.topicName} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-2 cuerpo-s">
                        <span className="min-w-0 break-words">{topic.topicName}</span>
                        <span className="nota text-texto-suave shrink-0">
                          {topic.correct}/{topic.total}
                        </span>
                      </div>
                      <AccuracyBar accuracy={topic.accuracy} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {aReforzar.length > 0 && (
              <Card className="p-4 space-y-2" data-a-reforzar="">
                <h3 className="font-semibold cuerpo-s">{FICHA_A_REFORZAR.titulo(aReforzar.length)}</h3>
                <ul role="list" className="flex flex-wrap gap-2">
                  {aReforzar.map((t) => (
                    <li key={t.topic} className="nota rounded-full bg-flojo-fondo px-3 py-1 text-texto">
                      {t.topicName}
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            <Card className="p-4 space-y-2">
              <h3 className="font-semibold cuerpo-s">{FAG.cuestionariosResueltos(attempts.length)}</h3>
              {/* P4: las prácticas extra de sus tareas, aparte: no cambian la nota de la tarea. */}
              {practicasExtra && (
                <p className="nota text-texto-suave">{PRACTICA_EXTRA.resumen(practicasExtra.cantidad, practicasExtra.promedio)}</p>
              )}

              {attempts.length === 0 ? (
                <p className="cuerpo-s text-texto-suave">{FAG.sinResueltos}</p>
              ) : (
                <TablaConScroll etiqueta={REGIONES.intentosDelAlumno}>
                  <table className="w-full cuerpo-s">
                    <caption className="sr-only">{REGIONES.intentosDelAlumno}</caption>
                    <thead>
                      <tr className="text-left etiqueta uppercase text-texto-suave border-b border-borde">
                        <th scope="col" className="py-2 pr-3">{FAG.cuestionario}</th>
                        <th scope="col" className="py-2 pr-3">{FAG.nota}</th>
                        <th scope="col" className="py-2 pr-3">{FAG.aciertos}</th>
                        <th scope="col" className="py-2">{FAG.fecha}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {attempts.map((attempt) => (
                        <tr key={attempt.id} className="border-b border-borde last:border-0">
                          <th scope="row" className="py-2 pr-3 text-left font-normal">
                            <span className="break-words">{attempt.practicaExtra ? PRACTICA_EXTRA.etiqueta : attempt.assignmentTitle ?? (attempt.diagnostico ? FICHA_ALUMNO.planilla.diagnostico : 'Práctica libre')}</span>
                            {attempt.attemptNumber ? (
                              <span className="nota text-texto-suave">{FAG.intento(attempt.attemptNumber)}</span>
                            ) : null}
                          </th>
                          {attempt.sinCalificar ? (
                            // EQB36.1b: una práctica no la corrige nadie; solo la tarea «falta corregir».
                            <td className="py-2 pr-3 text-texto">{attempt.assignmentTitle ? FALTA_CORREGIR : MI_PROGRESO.quedoSinCalificar}</td>
                          ) : (
                            // EQB40.1: parcial, sin color: todavía no está aprobado ni desaprobado.
                            <td className={`py-2 pr-3 font-semibold ${attempt.porCorregir ? 'text-texto' : attempt.passed ? 'text-logrado' : 'text-flojo'}`}>
                              {formatScore(attempt.score)}
                              {attempt.porCorregir ? <span className="nota block font-normal text-texto">{NOTA_PARCIAL.porCorregir(attempt.porCorregir)}</span> : null}
                            </td>
                          )}
                          <td className="py-2 pr-3 text-texto-suave">
                            {attempt.sinCalificar ? '—' : `${attempt.correctAnswers}/${attempt.totalQuestions}`}
                          </td>
                          <td className="py-2 text-texto-suave">{formatDateTime(attempt.completedAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TablaConScroll>
              )}
            </Card>

            {tips.length > 0 && (
              <Card className="p-4 space-y-2">
                <h3 className="font-semibold cuerpo-s flex items-center gap-2">
                  <Lightbulb className="w-4 h-4" />
                  {FAG.errores}
                </h3>
                <ul role="list" className="space-y-2">
                  {tips.map((tip, index) => (
                    <li key={tip.id ?? index} className="cuerpo-s border-l-2 border-borde pl-3 py-0.5">
                      <p className="font-medium">
                        {tip.topicName}
                        {tip.resolved && <span className="nota font-semibold text-logrado"> · {A_REFORZAR.superado}</span>}
                      </p>
                      {/* BD1: la pista del alumno (`tip`) no se le muestra a la docente: se lee la etiqueta de la confusión, en tercera persona. */}
                      <p className="text-texto-suave">{lecturaDelError({ tema: tip.topicName, tipo: tip.misconceptionType })}</p>
                      {typeof tip.id === 'number' && (
                        <Boton
                          variante="secundario"
                          className="mt-1 min-h-11 px-2 text-xs"
                          disabled={marcando === tip.id}
                          onClick={() => void marcar(tip, !tip.resolved)}
                        >
                          {tip.resolved ? A_REFORZAR.volverAReforzar : A_REFORZAR.marcarSuperado}
                        </Boton>
                      )}
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
