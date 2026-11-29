'use client'

import { Cargando } from '@/components/sistema/cargando'


import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { Boton } from '@/components/sistema/boton'
import { MIS_TAREAS_ALUMNO as T, PROGRAMA_PENDIENTE } from '@/lib/textos'
import { mensajeSinTareas, vistaDelAulaParaAlumno } from '@/lib/aula-pendiente'
import { SubjectContent } from '@/components/subject-content'
import { useAppStore } from '@/lib/store'
import { useToast } from '@/hooks/use-toast'
import { isValidJoinCode, normalizeJoinCode } from '@/lib/classrooms'
import { CargaFallida } from '@/components/carga-fallida'
import { RepasarHoy } from '@/components/alumno/repasar-hoy'
import { TarjetaDeTarea } from '@/components/alumno/tarjeta-de-tarea'
import { pedirJson } from '@/lib/pedir-json'
import type { AssignmentState, StudentClassroom, Subject } from '@/lib/types'

/** The aula's temario as a Subject, so SubjectContent can drive free practice. */
function classroomToSubject(classroom: StudentClassroom): Subject {
  return {
    id: `classroom-${classroom.id}`,
    name: classroom.subjectName,
    icon: classroom.iconName,
    color: classroom.colorName,
    progress: 0,
    source: 'teacher',
    programId: classroom.teacherProgramId,
    pedagogyProfile: classroom.pedagogyProfile,
    // O3: la práctica del grupo genera con el nivel y el año del programa.
    nivel: classroom.nivel,
    grado: classroom.grado,
    units: (classroom.units ?? []).map((unit) => ({
      id: unit.id,
      name: unit.name,
      topics: unit.topics.map((topic) => ({ id: topic.id, name: topic.name, completed: false })),
    })),
  }
}

export default function MisAulasPage() {
  const { status } = useSession()
  const { toast } = useToast()
  const { startQuiz, setActiveView } = useAppStore()

  const [classrooms, setClassrooms] = useState<StudentClassroom[]>([])
  const [viewer, setViewer] = useState<{ isGuest: boolean; displayName: string } | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [activeId, setActiveId] = useState<number | null>(null)
  const [joinCode, setJoinCode] = useState('')
  const [isJoining, setIsJoining] = useState(false)
  const [startingAssignmentId, setStartingAssignmentId] = useState<number | null>(null)
  const hasClaimedRef = useRef(false)

  const load = useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    // "Falló la consulta" y "no estás en ninguna aula" tienen que verse
    // distintos: el catch viejo pintaba el 500 como lista vacía (§6a).
    const res = await pedirJson<{
      classrooms?: StudentClassroom[]
      viewer?: { isGuest: boolean; displayName: string } | null
    }>('/api/student/classrooms')
    if ('error' in res) {
      setClassrooms([])
      setLoadError(res.error)
    } else {
      const list: StudentClassroom[] = Array.isArray(res.data.classrooms) ? res.data.classrooms : []
      setClassrooms(list)
      setViewer(res.data.viewer ?? null)
    }
    setIsLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])


  /**
   * K4: la tarea se rinde en el cuestionario que se abre encima de esta
   * pantalla (`startQuiz`), sin navegar: al cerrarlo, esta página sigue
   * montada con lo que leyó antes, y la tarea seguía diciendo "0 de 1 intento"
   * hasta apretar F5. Se vuelve a leer cuando se sale del cuestionario.
   */
  const vista = useAppStore((state) => state.activeView)
  const vistaAnterior = useRef(vista)
  useEffect(() => {
    const antes = vistaAnterior.current
    vistaAnterior.current = vista
    const enCuestionario = (v: typeof vista) => v === 'quiz' || v === 'results' || v === 'loading'
    if (enCuestionario(antes) && !enCuestionario(vista)) void load()
  }, [vista, load])

  // K4: una tarea que el docente manda mientras esta pestaña está abierta
  // aparece al volver a ella, sin recargar (como los hitos del docente).
  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === 'visible' && !['quiz', 'results', 'loading'].includes(useAppStore.getState().activeView)) {
        void load()
      }
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [load])

  /**
   * A student who practised as a guest and then signed in arrives here with
   * both identities. Claiming once on mount folds the guest's attempts and
   * memberships into the account; it no-ops when there's no guest cookie.
   */
  useEffect(() => {
    if (status !== 'authenticated' || hasClaimedRef.current) return
    hasClaimedRef.current = true

    fetch('/api/student/guest/claim', { method: 'POST' })
      .then((res) => res.json())
      .then((data) => {
        if (!data?.claimed) return
        toast({
          title: 'Progreso recuperado',
          description: 'Lo que practicaste como invitado quedó en tu cuenta.',
        })
        load()
      })
      .catch(() => {
        // Nothing to recover is the normal case; never bother the student.
      })
  }, [status, toast, load])

  const handleJoin = async () => {
    const code = normalizeJoinCode(joinCode)
    if (!isValidJoinCode(code)) {
      toast({ title: 'Código incompleto', description: 'Tiene que tener 6 caracteres.' })
      return
    }

    setIsJoining(true)
    try {
      const response = await fetch('/api/classrooms/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      })
      const data = await response.json()

      if (!response.ok) {
        // A brand-new guest needs to give a name; that flow lives on the join page.
        if (data?.needsName) {
          window.location.href = `/aula/${code}`
          return
        }
        throw new Error(data?.error || 'No pudimos sumarte al aula')
      }

      toast({ title: 'Listo', description: `Ya estás en ${data.classroomName}.` })
      setJoinCode('')
      await load()
      setActiveId(Number(data.classroomId))
    } catch (error) {
      toast({ title: 'No pudimos sumarte', description: error instanceof Error ? error.message : 'Error desconocido' })
    } finally {
      setIsJoining(false)
    }
  }

  const handleStartAssignment = async (assignmentId: number, classroom: StudentClassroom) => {
    setStartingAssignmentId(assignmentId)

    try {
      const response = await fetch(`/api/student/assignments/${assignmentId}`)
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data?.error || 'No se pudo abrir el cuestionario')
      }

      const assignment = data.assignment
      startQuiz(
        {
          subject: `classroom-${classroom.id}`,
          subjectName: assignment.subjectName || classroom.subjectName,
          // El nivel es el del grupo, no el del perfil del alumno: es lo que
          // decide con qué registro se le explica un error.
          nivel: classroom.nivel ?? undefined,
          grado: classroom.grado ?? undefined,
          topics: assignment.selectedTopics ?? [],
          mode: assignment.mode,
          questionCount: assignment.questions.length,
          pedagogyContext: assignment.pedagogyContext,
          classroomId: classroom.id,
          assignmentId: assignment.id,
          teacherQuizId: assignment.quizId,
          quizTitle: assignment.title,
          dueAt: assignment.dueAt ?? null,
          // J5: el diagnóstico se rinde de corrido; la devolución, al final.
          devolucion: assignment.tipo === 'diagnostico' ? 'al_final' : 'inmediata',
        },
        assignment.questions
      )
      setActiveView('quiz')
    } catch (error) {
      toast({ title: 'No se pudo abrir', description: error instanceof Error ? error.message : 'Error desconocido' })
      // The state may have changed since the page loaded (deadline passed,
      // attempts spent) — refresh so the badge tells the truth.
      load()
    } finally {
      setStartingAssignmentId(null)
    }
  }

  // Todas las tareas de todos los grupos en una sola lista: lo que hay para
  // hacer primero, y dentro de eso lo que vence antes.
  const tareas = classrooms
    .flatMap((classroom) => classroom.assignments.map((assignment) => ({ assignment, classroom })))
    .sort((a, b) => {
      const orden = (estado: AssignmentState) => (estado === 'disponible' ? 0 : estado === 'programada' ? 1 : 2)
      return (
        orden(a.assignment.state) - orden(b.assignment.state) ||
        String(a.assignment.dueAt ?? '9').localeCompare(String(b.assignment.dueAt ?? '9'))
      )
    })
  const primeraDisponible = tareas.find(({ assignment }) => assignment.state === 'disponible')?.assignment.id ?? null
  const esInvitado = Boolean(viewer?.isGuest)
  const tieneCuenta = status === 'authenticated'
  const vacio =
    classrooms.length === 0
      ? T.sinGrupo
      : {
          esperando: PROGRAMA_PENDIENTE.sinTareas.esperando,
          invitado: PROGRAMA_PENDIENTE.sinTareas.invitado,
          conPractica: T.sinTareas,
        }[mensajeSinTareas({ todosPendientes: classrooms.every((c) => c.programaPendiente), esInvitado })]

  return (
    <div className="flex flex-col gap-6">
      <h1 className="titulo-l text-texto">{T.titulo}</h1>

      {isLoading && (
        <p className="cuerpo-s flex items-center gap-2 text-texto-suave" role="status">
          <Cargando /> {T.cargando}
        </p>
      )}

      {!isLoading && loadError && (
        <div className="rounded-lg border border-borde bg-superficie-tarjeta">
          <CargaFallida que={T.queCargamos} detalle={loadError} onReintentar={load} />
        </div>
      )}

      {!isLoading && !loadError && (
        <section aria-label={T.titulo} className="flex flex-col gap-3">
          <Suspense fallback={null}>
            <IrALaTarea listo={!isLoading} />
          </Suspense>
          {tareas.length === 0 ? (
            <div className="rounded-lg border border-borde bg-superficie-tarjeta p-6">
              <h2 className="titulo-m text-texto">{vacio.titulo}</h2>
              <p className="cuerpo-s mt-1 max-w-prose text-texto-suave">{vacio.detalle}</p>
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {tareas.map(({ assignment, classroom }) => (
                <TarjetaDeTarea
                  key={assignment.id}
                  assignment={assignment}
                  materia={classroom.subjectName}
                  docente={classroom.teacherName}
                  principal={assignment.id === primeraDisponible}
                  abriendo={startingAssignmentId === assignment.id}
                  alEmpezar={() => handleStartAssignment(assignment.id, classroom)}
                  ancla={`tarea-${assignment.id}`}
                />
              ))}
            </ul>
          )}
        </section>
      )}

      {/* X2: el repaso espaciado de lo que le costó (sólo con cuenta). */}
      {tieneCuenta && !esInvitado && !isLoading && <RepasarHoy />}

      {/* Lo demás que puede hacer un alumno con cuenta. El invitado ve sólo su
          grupo: la práctica libre y el progreso necesitan cuenta. */}
      {tieneCuenta && !esInvitado && (
        <nav aria-label={T.accesos.etiqueta} className="grid gap-3 sm:grid-cols-2">
          {[
            { href: '/practicar', ...T.accesos.practicar },
            { href: '/history', ...T.accesos.progreso },
          ].map((acceso) => (
            <Link
              key={acceso.href}
              href={acceso.href}
              className="rounded-lg border border-borde bg-superficie-tarjeta p-4 transition-colors hover:border-borde-fuerte"
            >
              <span className="cuerpo block text-texto">{acceso.titulo}</span>
              <span className="nota block text-texto-suave">{acceso.detalle}</span>
            </Link>
          ))}
        </nav>
      )}

      {classrooms.length > 0 && (
        <section aria-labelledby="mis-grupos" className="flex flex-col gap-3">
          <h2 id="mis-grupos" className="titulo-m text-texto">
            {T.grupos.titulo}
          </h2>
          <ul className="flex flex-col gap-3">
            {classrooms.map((classroom) => {
              const abierto = activeId === classroom.id
              return (
                <li key={classroom.id} className="rounded-lg border border-borde bg-superficie-tarjeta p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="nota text-texto-suave">{T.grupos.teInvito(classroom.teacherName)}</p>
                      <h3 className="cuerpo text-texto">{classroom.subjectName}</h3>
                      {classroom.status === 'closed' && <p className="nota text-texto-suave">{T.grupos.cerrado}</p>}
                    </div>
                    {!esInvitado && classroom.status !== 'closed' && vistaDelAulaParaAlumno(classroom) === 'material' && (
                      <Boton
                        variante="secundario"
                        className="shrink-0"
                        aria-expanded={abierto}
                        onClick={() => setActiveId(abierto ? null : classroom.id)}
                      >
                        {abierto ? T.grupos.cerrarPractica : T.grupos.practicar}
                      </Boton>
                    )}
                  </div>

                  {vistaDelAulaParaAlumno(classroom) === 'espera' ? (
                    <div className="mt-3 border-t border-borde pt-3" role="status">
                      <p className="cuerpo text-texto">{PROGRAMA_PENDIENTE.alumno.titulo}</p>
                      <p className="nota text-texto-suave">{PROGRAMA_PENDIENTE.alumno.detalle}</p>
                    </div>
                  ) : (
                    esInvitado && <p className="nota mt-3 text-texto-suave">{T.grupos.practicaConCuenta}</p>
                  )}

                  {abierto && !esInvitado && vistaDelAulaParaAlumno(classroom) === 'material' && (
                    <div className="mt-4 border-t border-borde pt-4">
                      <p className="cuerpo-s mb-3 text-texto-suave">{T.grupos.practicaDetalle}</p>
                      <SubjectContent subject={classroomToSubject(classroom)} classroomId={classroom.id} />
                    </div>
                  )}

                  {/* El panel del docente es nominal: se dice de frente. */}
                  <p className="nota mt-3 text-texto-suave">{T.grupos.queVe(classroom.teacherName)}</p>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section className="rounded-lg border border-borde bg-superficie-tarjeta p-4">
        <label htmlFor="join-code" className="nota mb-2 block font-semibold text-texto-suave">
          {T.sumarme.etiqueta}
        </label>
        <div className="flex max-w-sm gap-2">
          <input
            id="join-code"
            placeholder={T.sumarme.ejemplo}
            value={joinCode}
            onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
            onKeyDown={(event) => {
              if (event.key === 'Enter') handleJoin()
            }}
            autoComplete="off"
            maxLength={12}
            className="h-12 min-w-0 flex-1 rounded-md border border-borde-fuerte bg-superficie-tarjeta px-3 text-[15px] uppercase tracking-[0.14em] text-texto placeholder:text-texto-suave placeholder:opacity-70"
          />
          <Boton variante="secundario" onClick={handleJoin} disabled={isJoining}>
            {isJoining && <Cargando />}
            {T.sumarme.boton}
          </Boton>
        </div>
      </section>
    </div>
  )
}

/**
 * P3: un aviso de la campanita trae `?tarea=12`. Las tareas llegan después del
 * primer pintado, así que se busca la tarjeta cuando terminan de cargar (y
 * cada vez que cambia el parámetro), se la lleva a la vista y se la destaca.
 */
function IrALaTarea({ listo }: { listo: boolean }) {
  const tarea = useSearchParams().get('tarea')
  useEffect(() => {
    if (!listo || !tarea) return
    const tarjeta = document.getElementById(`tarea-${tarea}`)
    if (!tarjeta) return
    document.querySelectorAll('[data-destacada]').forEach((el) => el.removeAttribute('data-destacada'))
    tarjeta.setAttribute('data-destacada', '')
    tarjeta.scrollIntoView({ block: 'center' })
  }, [listo, tarea])
  return null
}
