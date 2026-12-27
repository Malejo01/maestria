import { useState } from 'react'
import { nombreDeTemaParaAlumno } from '@/lib/tema-corto'
import { ERRORES_QUE_SE_REPITEN as E, MI_PROGRESO } from '@/lib/textos'
import Link from 'next/link'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { X, ChevronRight, Zap, Target } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { useAppStore } from '@/lib/store'
import { useAntesDePracticar } from '@/components/antes-de-practicar'
import { empezarAEsperar } from '@/lib/espera-del-cuestionario'
import type { WeakPoint } from '@/lib/types'
import { QuizModeDialog } from './quiz-mode-dialog-perezoso'

interface WeakPointsSectionProps {
  weakPoints: WeakPoint[]
  /** 'preview' shows a capped list with a link to the full view (used on Inicio). Defaults to 'full'. */
  variant?: 'preview' | 'full'
  limit?: number
}

export function WeakPointsSection({ weakPoints, variant = 'full', limit }: WeakPointsSectionProps) {
  const { removeWeakPoint, startQuiz, getUsedQuestionIds, currentQuiz, userProfile } = useAppStore()
  const [loadingSubjectId, setLoadingSubjectId] = useState<string | null>(null)
  const [practiceModalSubjectId, setPracticeModalSubjectId] = useState<string | null>(null)
  const [activeSubjectModal, setActiveSubjectModal] = useState<string | null>(null)
  // LS336: la materia cuya práctica no se pudo armar; el aviso va en su diálogo.
  const [fallaDeLaMateria, setFallaDeLaMateria] = useState<string | null>(null)
  const { antes, aviso } = useAntesDePracticar()

  // LS336: antes volvía al panel sin decir nada. Ahora el diálogo de la materia queda (o se reabre) con el aviso.
  const avisarQueNoSeArmo = (subjectId: string) => {
    setFallaDeLaMateria(subjectId)
    setPracticeModalSubjectId(null)
    setActiveSubjectModal(subjectId)
  }

  /** EQC15.4: cerrados los diálogos, si hay una práctica a medias se ofrece antes de armar esta. */
  const handlePractice = (subjectId: string, points: WeakPoint[], mode: 'teorico' | 'practico' | 'mixto') => {
    setPracticeModalSubjectId(null)
    setActiveSubjectModal(null)
    antes(() => void armarPractica(subjectId, points, mode))
  }

  const armarPractica = async (subjectId: string, points: WeakPoint[], mode: 'teorico' | 'practico' | 'mixto') => {
    if (!points || points.length === 0) return
    setFallaDeLaMateria(null)

    const subjectName = subjectId

    const firstPoint = points[0]
    const targetNivel = firstPoint.nivel || currentQuiz.config?.nivel || userProfile?.nivel || 'Primario'
    const targetGrado = firstPoint.grado || currentQuiz.config?.grado || userProfile?.grado || '2do Grado'
    const targetDifficulty = currentQuiz.config?.difficulty || 'intermedio'

    const isMicroQuiz = points.length === 1
    const questionCount = isMicroQuiz ? 3 : 10

    const topics = points.map((point) => ({
      id: point.topic,
      name: point.topicName || point.topic
    }))

    const misconceptionContext = isMicroQuiz && firstPoint.misconceptionType
      ? `El estudiante ha mostrado esta confusión histórica en ${firstPoint.topicName}: "${firstPoint.misconceptionType}". Diseña las preguntas enfocándote en desafiar y romper esta confusión específica.`
      : undefined

    setLoadingSubjectId(subjectId)
    setPracticeModalSubjectId(null)
    setActiveSubjectModal(null)
    const sigue = empezarAEsperar()

    try {
      const response = await fetch('/api/generate-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: subjectName,
          nivel: targetNivel,
          grado: targetGrado,
          difficulty: targetDifficulty,
          topics,
          mode,
          questionCount,
          pedagogyContext: misconceptionContext,
          previousQuestionIds: getUsedQuestionIds()
        })
      })

      // LS144: un 4xx/5xx (con o sin JSON) no trae preguntas: el componente no tiene aviso propio, vuelve al panel como siempre.
      const data = response.ok ? await response.json().catch(() => null) : null
      if (!sigue()) return

      if (data?.questions && data.questions.length > 0) {
        startQuiz(
          {
            subject: subjectId,
            subjectName: subjectName,
            nivel: targetNivel,
            grado: targetGrado,
            topics,
            mode,
            questionCount: data.questions.length
          },
          data.questions
        )
      } else {
        avisarQueNoSeArmo(subjectId)
      }
    } catch (error) {
      if (!sigue()) return
      console.error('Error generating practice quiz:', error)
      avisarQueNoSeArmo(subjectId)
    } finally {
      setLoadingSubjectId(null)
    }
  }

  // Group weak points by subject
  const groupedWeakPoints = weakPoints.reduce((acc, wp) => {
    if (!acc[wp.subject]) {
      acc[wp.subject] = []
    }
    acc[wp.subject].push(wp)
    return acc
  }, {} as Record<string, WeakPoint[]>)

  const allEntries = Object.entries(groupedWeakPoints)
  if (allEntries.length === 0) return aviso
  const entries = limit ? allEntries.slice(0, limit) : allEntries

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-flojo flex items-center justify-center text-texto-sobre-accion">
            <Zap className="w-4 h-4 fill-texto-sobre-accion" />
          </div>
          <h3 className="font-bold text-texto cuerpo-l">{MI_PROGRESO.pestanas.reforzar(0)}</h3>
        </div>
        {variant === 'preview' && (
          <Link href="/history?tab=reforzar" className="flex items-center gap-1 nota font-bold text-flojo dark:text-flojo hover:translate-x-0.5 transition-transform shrink-0">
            {E.verTodos}
            <ChevronRight className="w-4 h-4" />
          </Link>
        )}
      </div>

      {/* Grid of Subject Cards */}
      <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(260px,1fr))]">
        {entries.map(([subjectId, points], indice) => {
          const firstGrado = points[0]?.grado
          const idTitulo = `punto-debil-${indice}-titulo`
          return (
            // LS447: la tarjeta entera abre la materia, pero el control es el botón «Ver» (área extendida con `after:inset-0`): se llega con Tab y se activa con Enter o Espacio.
            <Card
              key={subjectId}
              className="relative p-4 border-2 border-flojo/80 bg-flojo-fondo/70 hover:border-flojo transition-all cursor-pointer group rounded-lg flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-flojo-fondo border border-flojo/20 flex items-center justify-center text-flojo group-hover:scale-105 transition-transform shrink-0">
                  <Target className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 id={idTitulo} className="font-bold text-texto cuerpo-s group-hover:text-flojo transition-colors">
                      {subjectId}
                    </h4>
                    {firstGrado && (
                      <span className="px-2 py-0.5 rounded-md bg-flojo-fondo/60 dark:bg-flojo-fondo text-flojo dark:text-flojo nota font-bold">
                        {firstGrado}
                      </span>
                    )}
                  </div>
                  <p className="nota text-texto font-medium">
                    {E.temas(points.length)}
                  </p>
                </div>
              </div>

              <Button
                variant="ghost"
                size="sm"
                id={`punto-debil-${indice}-ver`}
                aria-labelledby={`punto-debil-${indice}-ver ${idTitulo}`}
                onClick={() => setActiveSubjectModal(subjectId)}
                className="min-h-11 px-3 text-xs font-bold text-flojo dark:text-flojo gap-1 group-hover:translate-x-0.5 transition-transform after:absolute after:inset-0 after:rounded-lg after:content-['']"
              >
                <span>{E.ver}</span>
                <ChevronRight className="w-4 h-4" />
              </Button>
            </Card>
          )
        })}
      </div>

      {/* Subject Weak Points Modal */}
      {entries.map(([subjectId, points]) => {
        const isOpen = activeSubjectModal === subjectId
        const firstGrado = points[0]?.grado
        return (
          <Dialog
            key={subjectId}
            open={isOpen}
            onOpenChange={(open) => setActiveSubjectModal(open ? subjectId : null)}
          >
            {/* Sin `mx-4`: corría el diálogo 16 px fuera de la pantalla a 390 px (el
                mismo defecto que tenía el modal de explicación). */}
            <DialogContent className="max-h-[85dvh] overflow-y-auto rounded-[var(--radio-xl)] border-2 border-flojo p-5 sm:max-w-xl sm:p-6">
              <DialogHeader className="space-y-1 text-left">
                <DialogTitle className="flex items-center gap-2.5 text-xl font-bold text-texto">
                  <div className="w-9 h-9 rounded-lg bg-flojo-fondo flex items-center justify-center text-flojo shrink-0">
                    <Target className="w-5 h-5" />
                  </div>
                  <span>{E.dialogo(subjectId)}</span>
                  {firstGrado && (
                    <span className="px-2.5 py-0.5 rounded-lg bg-flojo/15 text-texto nota font-extrabold ml-1">
                      {firstGrado}
                    </span>
                  )}
                </DialogTitle>
                <DialogDescription className="text-xs text-texto-suave">
                  {E.dialogoDetalle}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 mt-2">
                {fallaDeLaMateria === subjectId && (
                  <p className="cuerpo-s font-semibold text-flojo" role="alert">
                    {E.noSePudoArmar}
                  </p>
                )}
                <div className="flex items-center justify-between p-3.5 bg-flojo-fondo rounded-lg border border-flojo/60">
                  <span className="nota font-semibold text-flojo dark:text-flojo">
                    {E.practicarLosTemas(points.length)}
                  </span>
                  <Button
                    size="sm"
                    onClick={() => {
                      setActiveSubjectModal(null)
                      setPracticeModalSubjectId(subjectId)
                    }}
                    className="min-h-11 px-3 rounded-lg bg-flojo hover:bg-flojo text-texto-sobre-accion font-bold text-xs gap-1"
                  >
                    {E.practicarTodo}
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </div>

                <div className="space-y-2.5">
                  {points.map((wp) => (
                    <div
                      key={wp.topic}
                      className="p-4 bg-superficie-tarjeta rounded-lg border-2 border-flojo/80 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h5 className="font-bold cuerpo-s text-texto">
                              {nombreDeTemaParaAlumno(wp.topicName || wp.topic)}
                            </h5>
                            {wp.grado && (
                              <span className="px-2 py-0.5 rounded-md bg-flojo-fondo dark:bg-flojo-fondo text-flojo dark:text-flojo nota font-bold">
                                {wp.grado}
                              </span>
                            )}
                          </div>
                          <p className="nota text-flojo dark:text-flojo font-medium mt-0.5">
                            {wp.misconceptionType || E.sinMotivo}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="nota bg-flojo text-texto-sobre-accion px-2 py-0.5 rounded-full font-bold">
                            {E.fallas(wp.count)}
                          </span>
                          <button
                            onClick={() => removeWeakPoint(wp.topic)}
                            className="inline-flex min-h-11 min-w-11 items-center justify-center text-texto-suave hover:text-flojo transition-colors"
                            aria-label={E.sacar}
                            title={E.sacar}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <Button
                        size="sm"
                        onClick={() => handlePractice(subjectId, [wp], 'practico')}
                        disabled={loadingSubjectId === subjectId}
                        className="w-full min-h-11 rounded-lg bg-flojo hover:bg-flojo text-texto-sobre-accion font-bold text-xs gap-1.5 active:scale-95"
                      >
                        <Zap className="w-3.5 h-3.5 fill-texto-sobre-accion" />
                        {E.entrenar}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )
      })}

      {aviso}

      {/* Practice all modal */}
      {practiceModalSubjectId && (
        <QuizModeDialog
          open={Boolean(practiceModalSubjectId)}
          onOpenChange={(open) => setPracticeModalSubjectId(open ? practiceModalSubjectId : null)}
          rol="alumno"
          showQuestionCountSelector={false}
          onSelectMode={(mode) => {
            const points = groupedWeakPoints[practiceModalSubjectId] || []
            handlePractice(practiceModalSubjectId, points, mode)
          }}
          onBack={() => {
            const subId = practiceModalSubjectId
            setPracticeModalSubjectId(null)
            setActiveSubjectModal(subId)
          }}
          isLoading={Boolean(loadingSubjectId)}
          title={E.practicar}
          description={E.practicarDetalle}
        />
      )}
    </section>
  )
}
