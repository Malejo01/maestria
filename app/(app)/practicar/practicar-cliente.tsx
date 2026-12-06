'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { AUTODIDACTA, CARGANDO, TIPOS_PEDIDOS, ERRORES } from '@/lib/textos'
import { avisosVigentes, frasesDeAvisos, leerAvisos } from '@/lib/tipos-garantizados'
import { ETIQUETA_DE_TIPO } from '@/lib/tipos-moodle'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { useAppStore } from '@/lib/store'
import { CurriculumSelector, type CurriculumSelection } from '@/components/curriculum-selector'
import type { Nivel } from '@/lib/nivel-options'
import { TeacherQuizGenerated } from '@/components/teacher-quiz-generated'
import { LoadingScreen } from '@/components/loading-screen'
import { useToast } from '@/hooks/use-toast'
import type { Question, StudentClassroom } from '@/lib/types'
import { BorradorDePractica } from '@/components/quiz-borrador'
import { textoDelError } from '@/lib/mensaje-de-error'
import { TemasDeTuProfe } from '@/components/alumno/temas-de-tu-profe'
import { ComoFunciona } from '@/components/sistema/como-funciona'

/** Lo que el servidor leyó para quien entra con cuenta de alumno (AQ1); sin esto la pantalla lo pide desde el navegador. */
export interface PracticarInicial {
  classrooms: StudentClassroom[]
  autodidactaDisponible: boolean
}

export function PracticarCliente({ inicial }: { inicial?: PracticarInicial }) {
  const { startQuiz, setTeacherSection } = useAppStore()
  const { data: session, status } = useSession()
  const { toast } = useToast()
  const router = useRouter()

  const [isGenerating, setIsGenerating] = useState(false)
  const [generatedQuestions, setGeneratedQuestions] = useState<Question[] | null>(null)
  const [lastSelection, setLastSelection] = useState<CurriculumSelection | null>(null)

  const isDocente = session?.user?.role === 'DOCENTE'

  // AL3 (CLS): «Temas de tu profe» entra tarde y empujaba todo lo de abajo. Hasta
  // saber si hay grupos (y quién mira) se reserva el lugar y no se dibuja el resto.
  const [temasListos, setTemasListos] = useState(Boolean(inicial))
  const necesitaTemas = Boolean(session?.user) && !isDocente
  const listo = status !== 'loading' && (!necesitaTemas || temasListos)
  // Si la lista de grupos se cuelga, a los 4 s se sigue sin ella: la pantalla no queda en blanco.
  useEffect(() => {
    if (!necesitaTemas || temasListos) return
    const id = window.setTimeout(() => setTemasListos(true), 4000)
    return () => window.clearTimeout(id)
  }, [necesitaTemas, temasListos])

  // E1: la entrada al modo autodidacta, sólo si está disponible (la válvula: sin la 040, no se muestra).
  const [autodidactaDisponible, setAutodidactaDisponible] = useState(inicial?.autodidactaDisponible ?? false)
  useEffect(() => {
    if (inicial || !session?.user || isDocente) return
    let vigente = true
    fetch('/api/autodidacta')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { disponible?: boolean } | null) => vigente && setAutodidactaDisponible(Boolean(d?.disponible)))
      .catch(() => {})
    return () => {
      vigente = false
    }
  }, [session?.user, isDocente, inicial])

  const generateQuiz = async (selection: CurriculumSelection): Promise<Question[]> => {
    const ejesMap = new Map<string, string[]>()
    for (const t of selection.selectedTopics) {
      if (!ejesMap.has(t.eje)) ejesMap.set(t.eje, [])
      ejesMap.get(t.eje)!.push(t.name)
    }
    const subjectUnits = Array.from(ejesMap.entries()).map(([eje, temas]) => ({
      id: eje, name: eje,
      topics: temas.map((n) => ({ id: n, name: n })),
    }))

    const res = await fetch('/api/generate-quiz', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subject: selection.materia,
        subjectSource: 'teacher',
        subjectUnits,
        topics: selection.selectedTopics.map((t) => ({ id: t.id, name: t.name })),
        mode: selection.mode,
        questionCount: selection.questionCount,
        nivel: selection.nivel,
        grado: selection.grado,
        // La ruta la usa para leer el contexto profesional de la carrera desde
        // `curriculum`; sin esto la generación no sabe que el alumno estudia
        // sistemas y salen ejercicios de matemática genérica.
        carrera: selection.carrera,
        difficulty: selection.difficulty,
        questionTypes: selection.questionTypes,
        pedagogyContext: [
          `Nivel: ${selection.nivel}`,
          selection.grado ? `Grado/Año: ${selection.grado}` : null,
          `Dificultad: ${selection.difficulty}`,
        ].filter(Boolean).join(' | '),
      }),
    })

    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}))
      throw new Error(errorData.error || `HTTP ${res.status}`)
    }

    const data = await res.json()
    if (!Array.isArray(data.questions) || data.questions.length === 0) {
      throw new Error('La IA no pudo estructurar preguntas válidas para los temas seleccionados.')
    }
    // U1: los tipos pedidos que no salieron, con el porqué.
    const frases = frasesDeAvisos(avisosVigentes(leerAvisos(data), data.questions), (t) => ETIQUETA_DE_TIPO[t], TIPOS_PEDIDOS)
    if (frases.length > 0) toast({ title: TIPOS_PEDIDOS.titulo, description: frases.join(' ') })
    return data.questions as Question[]
  }

  const handleStartQuiz = async (selection: CurriculumSelection) => {
    setLastSelection(selection)
    setIsGenerating(true)

    try {
      const questions = await generateQuiz(selection)

      if (isDocente) {
        setGeneratedQuestions(questions)
      } else {
        startQuiz(
          {
            subject: selection.materia,
            subjectName: selection.materia,
            nivel: selection.nivel,
            grado: selection.grado,
            difficulty: selection.difficulty,
            topics: selection.selectedTopics.map((t) => ({ id: t.id, name: t.name })),
            mode: selection.mode,
            questionCount: questions.length,
            questionTypes: selection.questionTypes,
            pedagogyContext: [
              `Nivel: ${selection.nivel}`,
              selection.grado ? `Grado/Año: ${selection.grado}` : null,
              `Dificultad: ${selection.difficulty}`,
            ].filter(Boolean).join(' | '),
          },
          questions,
        )
      }
    } catch (err) {
      console.error('Error generating quiz:', err)
      const errorMsg = textoDelError(err, ERRORES.generico)
      toast({
        variant: 'destructive',
        title: ERRORES.armarCuestionario.titulo,
        description: errorMsg,
      })
    } finally {
      setIsGenerating(false)
    }
  }

  if (isGenerating) {
    return <LoadingScreen />
  }

  if (isDocente && generatedQuestions && generatedQuestions.length > 0 && lastSelection) {
    return (
      <TeacherQuizGenerated
        questions={generatedQuestions}
        selection={lastSelection}
        onBack={() => setGeneratedQuestions(null)}
        onGoToSavedQuizzes={() => {
          setGeneratedQuestions(null)
          setTeacherSection('cuestionarios')
          router.push('/teacher')
        }}
      />
    )
  }

  return (
    <>
      {listo && !isDocente && (
        <div className="mx-auto flex max-w-3xl justify-end px-4 pt-2">
          <ComoFunciona guia="practicar-y-mi-progreso" />
        </div>
      )}
      {necesitaTemas && <TemasDeTuProfe alResolver={() => setTemasListos(true)} inicial={inicial?.classrooms} />}
      {!listo && (
        <div className="min-h-[70vh]">
          <p role="status" className="cuerpo-s px-4 pt-4 text-center text-texto-suave">
            {CARGANDO.pantalla}
          </p>
        </div>
      )}
      {listo && (
        <>
          <CurriculumSelector
            onStartQuiz={handleStartQuiz}
            onCancel={() => router.push('/')}
            initialNivel={!isDocente ? (session?.user?.nivel as Nivel | null) : null}
            initialGrado={!isDocente ? session?.user?.grado : null}
          />
          {/* E1: «Me preparo solo para un examen», una tarjeta propia bajo la elección del nivel. Se muestra a un alumno con cuenta y con la migración 040; no a un docente (ni en la vista previa: crearía una materia personal real en su cuenta y gastaría IA). */}
          {session?.user && !isDocente && autodidactaDisponible && (
            <div className="mx-auto max-w-3xl px-4 pb-6 pt-2">
              <Link
                href="/autodidacta"
                className="flex min-h-11 flex-col gap-0.5 rounded-lg border-2 border-accion-tenue-borde bg-accion-tenue p-4 hover:border-accion"
                data-entrada-autodidacta=""
              >
                <span className="cuerpo font-bold text-texto">{AUTODIDACTA.entrada}</span>
                <span className="cuerpo-s text-texto-suave">{AUTODIDACTA.entradaDetalle}</span>
              </Link>
            </div>
          )}
        </>
      )}
      {/* M1: la práctica a medio hacer se ofrece antes de generar otra. */}
      <BorradorDePractica />
    </>
  )
}
