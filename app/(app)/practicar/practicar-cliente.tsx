'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ChevronRight, GraduationCap } from 'lucide-react'
import { AUTODIDACTA, CARGANDO, PRACTICAR_DOCENTE, TIPOS_PEDIDOS, ERRORES } from '@/lib/textos'
import { avisosVigentes, frasesDeAvisos, leerAvisos } from '@/lib/tipos-garantizados'
import { ETIQUETA_DE_TIPO } from '@/lib/tipos-moodle'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { useAppStore } from '@/lib/store'
import { CurriculumSelector, type CurriculumSelection } from '@/components/curriculum-selector'
import type { Nivel } from '@/lib/nivel-options'
import { LoadingScreen } from '@/components/loading-screen'
import { useToast } from '@/hooks/use-toast'
import type { Question, StudentClassroom } from '@/lib/types'
import { BorradorDePractica } from '@/components/quiz-borrador'
import { useAntesDePracticar } from '@/components/antes-de-practicar'
import { textoDelError } from '@/lib/mensaje-de-error'
import { TemasDeTuProfe } from '@/components/alumno/temas-de-tu-profe'
import { ComoFunciona } from '@/components/sistema/como-funciona'

/** Lo que el servidor leyó para quien entra con cuenta de alumno (AQ1); sin esto la pantalla lo pide desde el navegador. */
export interface PracticarInicial {
  classrooms: StudentClassroom[]
  autodidactaDisponible: boolean
  /** BK7 · Sin grupos y con materias para el examen: el «Volver» va a «Mis materias». */
  sinGrupoConMaterias?: boolean
}

export function PracticarCliente({ inicial }: { inicial?: PracticarInicial }) {
  const { startQuiz, startQuizPreview } = useAppStore()
  const { data: session, status } = useSession()
  const { toast } = useToast()
  const router = useRouter()

  const [isGenerating, setIsGenerating] = useState(false)
  // LS454: la traba va en una ref, en el mismo evento: `isGenerating` recién se ve al volver a dibujar.
  const arrancando = useRef(false)
  const [cuantas, setCuantas] = useState<number | undefined>(undefined)
  const { antes, aviso } = useAntesDePracticar()
  // EQC15.4: desde que se toca generar, la práctica a medias la ofrece `antes`: el aviso de la entrada no se repite detrás.
  const [yaPidioOtra, setYaPidioOtra] = useState(false)

  const isDocente = session?.user?.role === 'DOCENTE'

  // AL3 (CLS): «Temas de tu profe» entra tarde y empujaba todo lo de abajo. Hasta
  // saber si hay grupos (y quién mira) se reserva el lugar y no se dibuja el resto.
  // BE6: quien llegó con el atajo «Ir a practicar por tu cuenta» no necesita el «Volver a Mis tareas» de ahí.
  const [desdeAtajo, setDesdeAtajo] = useState(false)
  const volverAMisMaterias = Boolean(inicial?.sinGrupoConMaterias)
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

  const handleStartQuiz = (selection: CurriculumSelection) => {
    // El docente practica en vista previa: no guarda avance, así que no pisa nada.
    if (isDocente) return void armarPractica(selection)
    setYaPidioOtra(true)
    antes(() => void armarPractica(selection))
  }

  const armarPractica = async (selection: CurriculumSelection) => {
    if (arrancando.current) return
    arrancando.current = true
    setCuantas(selection.questionCount)
    setIsGenerating(true)

    try {
      const questions = await generateQuiz(selection)

      const config = {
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
      }
      // AQ3: un docente que practica está en vista previa del alumno (no guarda ni suma al progreso);
      // guardar y mandar cuestionarios se hace desde /teacher, con la revisión en vivo.
      if (isDocente) startQuizPreview(config, questions)
      else startQuiz(config, questions)
    } catch (err) {
      console.error('Error generating quiz:', err)
      const errorMsg = textoDelError(err, ERRORES.generico)
      toast({
        variant: 'destructive',
        title: ERRORES.armarCuestionario.titulo,
        description: errorMsg,
      })
    } finally {
      arrancando.current = false
      setIsGenerating(false)
    }
  }

  if (isGenerating) {
    return <LoadingScreen preguntas={cuantas} />
  }

  return (
    <>
      {listo && !isDocente && (
        <div className="mx-auto flex max-w-3xl justify-end px-4 pt-2">
          <ComoFunciona guia="practicar-y-mi-progreso" />
        </div>
      )}
      {necesitaTemas && <TemasDeTuProfe alResolver={() => setTemasListos(true)} inicial={inicial?.classrooms} alIrAPorTuCuenta={() => setDesdeAtajo(true)} />}
      {!listo && (
        <div className="min-h-[70vh]">
          <p role="status" className="cuerpo-s px-4 pt-4 text-center text-texto-suave">
            {CARGANDO.practica}
          </p>
        </div>
      )}
      {listo && (
        <>
          {/* LS3: el docente practica en vista previa y no se guarda; el aviso va arriba en todos los pasos (antes sólo en el primero). */}
          {isDocente && (
            <p role="note" className="mx-auto mt-4 max-w-3xl rounded-md border border-borde bg-superficie-suave p-3 cuerpo-s text-texto" data-practicar-docente>
              {PRACTICAR_DOCENTE.aviso}
            </p>
          )}
          {/* E1/CD2: «Preparar un examen», arriba de las tarjetas de nivel y con su mismo patrón (ícono + chevron). Se muestra a un alumno con cuenta y con la migración 040; no a un docente (ni en la vista previa: crearía una materia personal real en su cuenta y gastaría IA). */}
          {session?.user && !isDocente && autodidactaDisponible && (
            <div className="mx-auto max-w-2xl px-4 pt-4">
              <Link
                href="/autodidacta"
                className="flex min-h-11 items-center gap-4 rounded-lg border border-borde bg-superficie-tarjeta p-4 transition-colors hover:border-accion"
                data-entrada-autodidacta=""
              >
                <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-lg bg-accion" aria-hidden="true">
                  <GraduationCap className="h-6 w-6 text-texto-sobre-accion" />
                </span>
                <span className="flex flex-1 flex-col">
                  <span className="font-semibold text-texto">{AUTODIDACTA.entradaPracticar.titulo}</span>
                  <span className="nota text-texto-suave">{AUTODIDACTA.entradaPracticar.detalle}</span>
                </span>
                <ChevronRight className="h-5 w-5 text-texto-suave" aria-hidden="true" />
              </Link>
            </div>
          )}
          <CurriculumSelector
            onStartQuiz={handleStartQuiz}
            // LS19: el docente en vista previa vuelve con la barra de arriba («Volver a mi panel»): no se repite acá.
            onCancel={desdeAtajo || isDocente ? undefined : () => router.push(volverAMisMaterias ? '/autodidacta' : '/')}
            volverTexto={!isDocente && volverAMisMaterias ? PRACTICAR_DOCENTE.volverAMisMaterias : undefined}
            initialNivel={!isDocente ? (session?.user?.nivel as Nivel | null) : null}
            initialGrado={!isDocente ? session?.user?.grado : null}
          />
        </>
      )}
      {/* M1: la práctica a medio hacer se ofrece antes de generar otra. */}
      {!yaPidioOtra && <BorradorDePractica />}
      {aviso}
    </>
  )
}
