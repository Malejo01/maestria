'use client'

import { urlDeMateriasDelDocente } from '@/lib/url-de-materias-del-docente'
import { filtroVigente } from '@/lib/filtro-de-cuestionarios'
import { puedeExportarAMoodle } from '@/lib/puede-exportar'
import { MENSAJE_CON_UN_PLAN } from '@/lib/planes'
import { textoDelError } from '@/lib/mensaje-de-error'
import { AVISOS_DE_EXITO, ERRORES, PLANES_GRATIS as PLAN_TEXTOS } from '@/lib/textos'
import { useRouter, useSearchParams } from 'next/navigation'
import { useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef } from 'react'
import { EVENTO_EJEMPLO } from '@/components/docente/materia-de-ejemplo'
import { useAppStore } from '@/lib/store'
import { seccionDocenteDeLaUrl, type SeccionDocente } from '@/lib/navegacion'
import { teacherProgramToSubject } from '@/lib/teacher-programs'
import { useSession } from 'next-auth/react'
import { useToast } from '@/hooks/use-toast'
import type { FormatoMoodle } from '@/lib/moodle-xml'
import { exportarParaMoodleAlPedirlo } from '@/lib/exportar-moodle-perezoso'
import { parseCreatedFrom, parseNivel } from '@/lib/teacher-programs'
import type { TeacherProgram, TeacherQuiz } from '@/lib/types'
import { configDeTarea, tareaDesdeFila } from '@/lib/tarea-docente'
import { conPreguntas } from '@/lib/tarea-completa'
import { materiaInicialParaArmar } from '@/lib/primer-uso-docente'
import { temasParaTildar } from '@/lib/calendario-examenes'
import { fetchCompartido } from '@/lib/pedir-json'
import { EVENTO_TAREA_MANDADA } from '@/lib/eventos'
import { pedidoDeArmado, validarAlumnoParaArmar, type AlumnoParaValidar } from '@/lib/tarea-para-alumno'

type TeacherProgramApiShape = TeacherProgram & {
  user_id?: string
  subject_name?: string
  icon_name?: TeacherProgram['iconName']
  color_name?: TeacherProgram['colorName']
  pedagogy_profile?: TeacherProgram['pedagogyProfile']
  source_file_name?: string | null
  created_at?: string
  created_from?: TeacherProgram['createdFrom']
}

function normalizeTeacherProgram(program: TeacherProgramApiShape): TeacherProgram {
  return {
    id: Number(program.id),
    userId: program.userId ?? program.user_id ?? '',
    subjectName: program.subjectName ?? program.subject_name ?? 'Materia docente',
    iconName: program.iconName ?? program.icon_name ?? 'book-open',
    colorName: program.colorName ?? program.color_name ?? 'teal',
    pedagogyProfile: program.pedagogyProfile ?? program.pedagogy_profile ?? {
      level: 'No especificado',
      degree: 'No especificado',
      academicYear: 'No especificado',
      complexity: 'No especificado',
      assessmentStyle: 'mixto',
      methodology: 'No especificado',
    },
    units: Array.isArray(program.units) ? program.units : [],
    sourceFileName: program.sourceFileName ?? program.source_file_name ?? null,
    createdAt: program.createdAt ?? program.created_at ?? new Date().toISOString(),
    nivel: parseNivel(program.nivel),
    grado: program.grado ? String(program.grado) : null,
    jurisdiccion: program.jurisdiccion ? String(program.jurisdiccion) : null,
    createdFrom: parseCreatedFrom(program.createdFrom ?? program.created_from),
    ...(program.delInstituto ? { delInstituto: true } : {}),
  }
}

export const ASSESSMENT_STYLE_LABELS: Record<string, string> = {
  teorico: 'Teoría',
  practico: 'Ejercicios',
  mixto: 'Teoría y ejercicios',
}

/**
 * En qué pestañas de la barra puede estar a la vista cada sección del store.
 * "Armar tarea" ('crear') se abre desde Mis tareas y también desde la tarjeta
 * de una materia, sin cambiar de pestaña.
 */
const PESTANAS_DE: Record<'materias' | 'crear' | 'cuestionarios' | 'aulas', SeccionDocente[]> = {
  aulas: ['hoy', 'alumnos'],
  materias: ['materias'],
  cuestionarios: ['tareas'],
  crear: ['tareas', 'materias'],
}

/** La sección del store que corresponde a la pestaña de la URL (la misma regla que aplica el efecto que la sincroniza). */
function seccionDelStoreDeLaUrl(seccionDeLaBarra: SeccionDocente, armar: boolean): 'materias' | 'crear' | 'cuestionarios' | 'aulas' {
  return seccionDeLaBarra === 'alumnos' || seccionDeLaBarra === 'hoy' ? 'aulas' : seccionDeLaBarra === 'materias' ? 'materias' : armar ? 'crear' : 'cuestionarios'
}

/** La consulta de tareas que la página ya leyó en el servidor (sin filtros): si la del panel es ésta, no se vuelve a pedir al montar. */
const CONSULTA_DE_LAS_TAREAS_INICIALES = ''

/**
 * El estado y los datos del panel del docente: materias, tareas guardadas,
 * la materia elegida, los filtros y los diálogos abiertos.
 *
 * Es la orquestación que antes vivía mezclada con la presentación en
 * app/(app)/teacher/page.tsx (994 líneas). Se movió tal cual, sin cambiar
 * lógica; la presentación quedó en mis-materias.tsx y mis-tareas.tsx, que
 * reciben lo que devuelve este hook.
 *
 * Los tres comparten un solo estado a propósito: la materia elegida en
 * "Mis materias" es la que usa "Armar tarea", y decide qué tareas guardadas
 * se piden al servidor.
 *
 * EQB9.1 · `tareasIniciales`: la lista que la página leyó en el servidor (`?seccion=tareas`). En el primer render (servidor y
 * navegador, igual) el panel dibuja ESA lista y la sección que dice la URL; el store de zustand no se escribe en el servidor (es un
 * singleton del proceso). En el navegador, un `useLayoutEffect` vuelca la lista y la sección al store antes de pintar, y desde ahí
 * manda el store. Si esa lista es la de la consulta por defecto, no se pide `/api/teacher/quizzes` al montar.
 */
export function usePanelDocente({ tareasIniciales, ahoraDelServidor }: { tareasIniciales?: readonly unknown[] | null; ahoraDelServidor?: string } = {}) {
  const {
    userProfile,
    teacherPrograms,
    teacherQuizzes: tareasDelStore,
    teacherProgramFilters,
    teacherSection: seccionDelStore,
    setSelectedSubject,
    setTeacherPrograms,
    addTeacherProgram,
    updateTeacherProgram,
    removeTeacherProgram,
    setTeacherQuizzes,
    removeTeacherQuiz,
    setTeacherProgramFilters,
    setTeacherSection,
    startQuiz,
    startQuizPreview,
  } = useAppStore()
  const { data: session, status } = useSession()
  const isSignedIn = status === 'authenticated'
  const { toast } = useToast()
  const router = useRouter()

  // El rol sale del perfil cuando ya llegó, y mientras tanto de la sesión.
  // Antes era sólo el perfil, así que las materias y las tareas no se
  // empezaban a pedir hasta que terminara OTRO pedido (/api/user/profile): un
  // viaje de ida y vuelta entero de pantalla vacía. El proxy ya no deja llegar
  // acá a un alumno, y si el perfil dice otra cosa cuando llega, gana el perfil.
  const isTeacher = (userProfile?.role ?? session?.user?.role) === 'DOCENTE'

  // La sección la manda la URL (?seccion=), que es lo que marcan las pestañas
  // de la barra: Mis alumnos / Mis materias / Mis tareas. Sin parámetro, la
  // pantalla de inicio del docente es Mis alumnos.
  const parametros = useSearchParams()
  const seccionDeLaUrl = parametros.get('seccion')
  // `?seccion=tareas&armar=1` abre directo el armado de una tarea nueva.
  const armarDesdeLaUrl = parametros.get('armar') === '1'
  // `?agregar=1` abre el diálogo de agregar alumno (el botón "+ Alumno" de la barra).
  const agregarDesdeLaUrl = parametros.get('agregar') === '1'
  // `&materia=<id>` deja elegida la materia al armar una tarea para un alumno.
  const materiaDesdeLaUrl = Number(parametros.get('materia')) || null
  // AP5: `&temas=` (uno por parámetro, ids o nombres) llega del calendario: el armado arranca con esos temas tildados.
  const temasDesdeLaUrl = parametros.getAll('temas').filter(Boolean)
  const temasYaTildados = useRef(false)
  const [agregarAlumno, setAgregarAlumno] = useState(false)
  // AG2: la lista de alumnos y la de grupos viven en el mismo destino de la barra (Alumnos o Grupos,
  // según la modalidad). `?vista=` la fija; sin él, el docente de curso ve sus grupos y el resto, sus alumnos.
  const vistaDeLaUrl: 'alumnos' | 'grupos' | null = parametros.get('vista') === 'grupos' ? 'grupos' : parametros.get('vista') === 'alumnos' ? 'alumnos' : null
  // `?crear=grupo` abre el diálogo de «+ Grupo» (la acción de la barra del docente de curso).
  const crearGrupoDesdeLaUrl = parametros.get('crear') === 'grupo'
  const [agregarVisto, setAgregarVisto] = useState(false)
  if (agregarVisto !== agregarDesdeLaUrl) {
    setAgregarVisto(agregarDesdeLaUrl)
    if (agregarDesdeLaUrl) setAgregarAlumno(true)
  }
  // P5: "Primero creá una materia" de la barra abre el asistente de materia.
  const crearMateriaDesdeLaUrl = parametros.get('crear') === 'materia'
  /** La pestaña que marca la barra. Se sabe desde el primer render: sale de la URL. */
  const seccionDeLaBarra: SeccionDocente = seccionDocenteDeLaUrl(seccionDeLaUrl, vistaDeLaUrl, agregarDesdeLaUrl ? '1' : null)
  /**
   * Falso mientras la sección del store no corresponde a la pestaña de la URL.
   * El store arranca en 'materias': sin esto, entrar a Mis alumnos dibujaba un
   * instante Mis materias. Se deduce en vez de guardarse: no hay un "ya
   * sincronizó" que pueda quedar marcado de más.
   */
  // EQB9.1 · La semilla se fija al montar (las props que lleguen después no pisan lo que la docente ya hizo).
  // EQB9.1b · «Ahora» fijo al montar: el del servidor si vino (mismo en HTML e hidratación), si no el del navegador.
  const [ahora] = useState(() => (ahoraDelServidor ? new Date(ahoraDelServidor) : new Date()))
  const [semilla] = useState(() => (tareasIniciales ? tareasIniciales.map((fila) => tareaDesdeFila(fila as Record<string, unknown>)) : null))
  /** Se vuelve verdadera, y ya no vuelve a falso, cuando el store tiene la semilla: desde ahí manda el store. */
  const [semillaEnElStore, setSemillaEnElStore] = useState(false)
  if (semilla && !semillaEnElStore && tareasDelStore === semilla) setSemillaEnElStore(true)
  const porSembrar = semilla !== null && !semillaEnElStore
  const teacherQuizzes = porSembrar ? semilla : tareasDelStore
  const teacherSection = porSembrar ? seccionDelStoreDeLaUrl(seccionDeLaBarra, armarDesdeLaUrl) : seccionDelStore
  // Antes de pintar (no corre en el servidor): la lista y la sección pasan al store; así el re-render que sigue ya dibuja lo mismo desde el store.
  const yaSembrada = useRef(false)
  useLayoutEffect(() => {
    if (!semilla || yaSembrada.current) return
    yaSembrada.current = true
    const estado = useAppStore.getState()
    estado.setTeacherQuizzes(semilla)
    estado.setTeacherSection(seccionDelStoreDeLaUrl(seccionDeLaBarra, armarDesdeLaUrl))
  }, [semilla, seccionDeLaBarra, armarDesdeLaUrl])
  const seccionLista = PESTANAS_DE[teacherSection].includes(seccionDeLaBarra)
  useEffect(() => {
    setTeacherSection(seccionDelStoreDeLaUrl(seccionDeLaBarra, armarDesdeLaUrl))
  }, [seccionDeLaBarra, armarDesdeLaUrl, setTeacherSection])

  const [activeSubject, setActiveSubject] = useState<string | null>(null)
  const [showCreateWizard, setShowCreateWizard] = useState(false)
  const [showEditWizard, setShowEditWizard] = useState(false)
  const [showOnboardingModal, setShowOnboardingModal] = useState(false)
  // LS27: el modal se abre al aparecer `?crear=materia` (derivado en el render, como `agregarVisto`); el efecto queda sólo para lo externo.
  const [crearMateriaVisto, setCrearMateriaVisto] = useState(false)
  // EQD7.2 · `&despues=`: venía de «Crear curso» o de importar sin materia. Se anota acá porque la URL se limpia enseguida.
  const [despuesDeCrear, setDespuesDeCrear] = useState<'curso' | 'importar' | null>(null)
  if (crearMateriaVisto !== crearMateriaDesdeLaUrl) {
    setCrearMateriaVisto(crearMateriaDesdeLaUrl)
    if (crearMateriaDesdeLaUrl) {
      setShowOnboardingModal(true)
      const despues = parametros.get('despues')
      setDespuesDeCrear(despues === 'curso' || despues === 'importar' ? despues : null)
    }
  }
  // LS27b: StrictMode corre el efecto dos veces; el ref (que sobrevive a esa segunda corrida) hace que el replace salga una sola vez por aparición del parámetro.
  const urlLimpiada = useRef(false)
  useEffect(() => {
    if (!crearMateriaDesdeLaUrl) {
      urlLimpiada.current = false
      return
    }
    if (urlLimpiada.current) return
    urlLimpiada.current = true
    // Fuera de la URL: si no, recargar lo vuelve a abrir.
    router.replace('/teacher?seccion=materias')
  }, [crearMateriaDesdeLaUrl, router])
  const [initialWizardPath, setInitialWizardPath] = useState<'import' | 'curriculum' | 'manual' | null>(null)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [showDetailDialog, setShowDetailDialog] = useState(false)
  const [showOnlyMySubjects, setShowOnlyMySubjects] = useState(false)
  const [showFilters, setShowFilters] = useState(false)
  const [quizSubjectFilter, setQuizSubjectFilter] = useState<string>('all')
  const [performedQuizzes, setPerformedQuizzes] = useState<Record<string, unknown>[]>([])
  const [expandedQuizId, setExpandedQuizId] = useState<number | null>(null)
  /** Cuestionario abierto en la vista de revisión, o null. */
  const [revisandoQuiz, setRevisandoQuiz] = useState<TeacherQuiz | null>(null)
  const [exportingQuizId, setExportingQuizId] = useState<number | null>(null)
  // Saved quizzes can be published to an aula at any time, not only right
  // after generating them.
  const [sharingQuiz, setSharingQuiz] = useState<TeacherQuiz | null>(null)
  /** Sube cuando algo cambió fuera de este estado (se mandó una tarea): la tarjeta de primeros pasos relee. */
  const [version, setVersion] = useState(0)
  /**
   * Falso hasta que la primera lectura de tareas terminó. Sin esto, la lista
   * vacía inicial se dibuja como "todavía no armaste ninguna tarea" durante el
   * instante de carga: un estado que todavía no se sabe, mostrado como un hecho.
   */
  const [tareasLeidas, setTareasLeidas] = useState(semilla !== null)
  /** EQB7.1b · Falso hasta que se leyó el historial (sólo se lee en Mis tareas): sin esto se vería «Hechas (0)» al pasar de Hoy. */
  const [historialLeido, setHistorialLeido] = useState(false)
  /** Lo mismo para las materias: falso hasta que terminó la primera lectura, haya salido bien o mal. */
  const [materiasLeidas, setMateriasLeidas] = useState(false)
  /** EQD8.2 · Con qué consulta se hizo la última lectura de cada lista: tras cambiar un filtro, la de antes no está al día. */
  const [consultaLeidaDeTareas, setConsultaLeidaDeTareas] = useState<string | null>(semilla ? CONSULTA_DE_LAS_TAREAS_INICIALES : null)
  const [filtrosLeidosDeMaterias, setFiltrosLeidosDeMaterias] = useState<string | null>(null)
  const filtrosDeMaterias = JSON.stringify([teacherProgramFilters.name, teacherProgramFilters.level, teacherProgramFilters.degree, teacherProgramFilters.createdAfter])
  /** CE6 · La lectura de materias falló: no es «todavía no cargaste ninguna», es «no pudimos leerlas» (con «Reintentar»). */
  const [materiasConError, setMateriasConError] = useState(false)
  /** AQ7 · Sube cuando el ejemplo cambia (la demo del menú lo arma): las materias se vuelven a leer. */
  const [relecturaDeMaterias, setRelecturaDeMaterias] = useState(0)
  useEffect(() => {
    const releer = () => setRelecturaDeMaterias((n) => n + 1)
    window.addEventListener(EVENTO_EJEMPLO, releer)
    return () => window.removeEventListener(EVENTO_EJEMPLO, releer)
  }, [])


  // Non-teachers shouldn't land here directly
  useEffect(() => {
    if (isSignedIn && userProfile && !isTeacher) {
      router.replace('/')
    }
  }, [isSignedIn, userProfile, isTeacher, router])

  // Los caminos para armar el temario ya no se abren solos en la primera
  // visita: los abre el docente desde el primer paso de «Tus primeros pasos»
  // (components/docente/primeros-pasos.tsx). `teacher_tour_seen_at` se sigue
  // estampando al cerrarlos — ver `dismissOnboarding`.

  /**
   * Cierra el tour y lo da por visto. Se llama tanto si el docente elige un
   * camino como si sale por "Explorar por mi cuenta" o con la X: en los tres
   * casos vio las pantallas, que es lo que la marca representa.
   */
  const dismissOnboarding = useCallback(() => {
    setShowOnboardingModal(false)
    // Fire-and-forget: si falla, el tour vuelve en la próxima visita. Es el
    // fallo barato, y no vale trabar la UI con un await ni un spinner.
    fetch('/api/teacher/tour', { method: 'POST' }).catch(() => {})
  }, [setShowOnboardingModal])

  useEffect(() => {
    if (!isSignedIn || !isTeacher) {
      setTeacherPrograms([])
      return
    }

    let isMounted = true

    const loadPrograms = async () => {
      if (isMounted) setMateriasConError(false)
      try {
        // Sólo los cuatro filtros que la URL lee (los mismos de la lista de dependencias).
        const response = await fetchCompartido(
          urlDeMateriasDelDocente({
            name: teacherProgramFilters.name,
            level: teacherProgramFilters.level,
            degree: teacherProgramFilters.degree,
            createdAfter: teacherProgramFilters.createdAfter,
          }),
        )
        const data = await response.json()

        if (!isMounted) return
        if (!response.ok) {
          setMateriasConError(true)
          return
        }

        const normalizedPrograms = (Array.isArray(data.programs) ? data.programs : [])
          .map((program: unknown) => normalizeTeacherProgram(program as TeacherProgramApiShape))

        setTeacherPrograms(normalizedPrograms)
        // P5: sin filtros, ésta es la cuenta real (la barra la usa para "+ Alumno").
        const conFiltros = Boolean(
          teacherProgramFilters.name || teacherProgramFilters.level || teacherProgramFilters.degree || teacherProgramFilters.createdAfter,
        )
        if (!conFiltros) useAppStore.getState().setMateriasDelDocente(normalizedPrograms.length)
      } catch {
        if (isMounted) {
          setTeacherPrograms([])
          setMateriasConError(true)
        }
      } finally {
        if (isMounted) {
          setMateriasLeidas(true)
          setFiltrosLeidosDeMaterias(JSON.stringify([teacherProgramFilters.name, teacherProgramFilters.level, teacherProgramFilters.degree, teacherProgramFilters.createdAfter]))
        }
      }
    }

    loadPrograms()

    return () => {
      isMounted = false
    }
  }, [isSignedIn, isTeacher, teacherProgramFilters.name, teacherProgramFilters.level, teacherProgramFilters.degree, teacherProgramFilters.createdAfter, setTeacherPrograms, relecturaDeMaterias])

  const teacherSubjects = useMemo(
    () => teacherPrograms.map((program) => teacherProgramToSubject(program)),
    [teacherPrograms]
  )

  const selectedSubject = teacherSubjects.find((subject) => subject.id === activeSubject)

  // P5 (O13, propuesta 1): con una sola materia, "Armar tarea" entra directo
  // a ella en lugar de pedir "Elegí una materia" con una sola opción.
  const materiaParaArmar = materiaInicialParaArmar({
    materiaDeLaUrl: materiaDesdeLaUrl,
    armando: teacherSection === 'crear',
    yaElegida: Boolean(activeSubject),
    materias: teacherSubjects.map((subject) => subject.programId).filter((id): id is number => typeof id === 'number'),
  })
  // LS27 / LS27b: la materia elegida desde la URL (o la única) se aplica UNA vez por valor de `materiaParaArmar`, en cuanto esa materia está
  // en la lista; releer la lista (`relecturaDeMaterias`) no la vuelve a aplicar, así que no pisa lo que elija el docente después.
  // Sin materia pedida se olvida la aplicada: si más tarde vuelve a pedirse la misma, se aplica de nuevo.
  const [materiaAplicada, setMateriaAplicada] = useState<number | null>(null)
  if (materiaParaArmar === null) {
    if (materiaAplicada !== null) setMateriaAplicada(null)
  } else if (materiaAplicada !== materiaParaArmar) {
    const materia = teacherSubjects.find((subject) => subject.programId === materiaParaArmar)
    if (materia) {
      setMateriaAplicada(materiaParaArmar)
      setActiveSubject(materia.id)
    }
  }

  // AP5: una sola vez, con la materia ya elegida, se tildan los temas pedidos. No genera nada solo.
  const claveDeTemas = temasDesdeLaUrl.join('|')
  useEffect(() => {
    if (temasYaTildados.current || !armarDesdeLaUrl || !claveDeTemas || !selectedSubject) return
    if (materiaDesdeLaUrl && selectedSubject.programId !== materiaDesdeLaUrl) return
    temasYaTildados.current = true
    const aTildar = temasParaTildar(claveDeTemas.split('|'), selectedSubject.units)
    if (aTildar.length > 0) useAppStore.setState({ selectedTopics: aTildar })
  }, [armarDesdeLaUrl, claveDeTemas, materiaDesdeLaUrl, selectedSubject])

  // CE2 · `&alumno=` llega de la ficha de un alumno. No se confía en la URL: el alumno tiene que estar en la lista de ESTA docente y
  // en esa materia (si no, se descarta en silencio), y los temas ya se cruzan con el temario de la materia (`temasParaTildar`).
  const alumnoDeLaUrl = armarDesdeLaUrl ? pedidoDeArmado(parametros).alumnoId : null
  const claveDelAlumno = alumnoDeLaUrl && materiaDesdeLaUrl ? `${alumnoDeLaUrl}|${materiaDesdeLaUrl}` : null
  const [alumnoLeido, setAlumnoLeido] = useState<{ clave: string; alumno: { userId: string; nombre: string } | null } | null>(null)
  useEffect(() => {
    if (!claveDelAlumno || !alumnoDeLaUrl || !materiaDesdeLaUrl) return
    let vigente = true
    fetch('/api/teacher/alumnos')
      .then((res) => (res.ok ? res.json() : null))
      .then((datos: { alumnos?: AlumnoParaValidar[] } | null) => {
        if (vigente) setAlumnoLeido({ clave: claveDelAlumno, alumno: validarAlumnoParaArmar(alumnoDeLaUrl, materiaDesdeLaUrl, datos?.alumnos ?? []) })
      })
      .catch(() => {
        if (vigente) setAlumnoLeido({ clave: claveDelAlumno, alumno: null })
      })
    return () => {
      vigente = false
    }
  }, [claveDelAlumno, alumnoDeLaUrl, materiaDesdeLaUrl])
  const alumnoValidado = alumnoLeido && alumnoLeido.clave === claveDelAlumno ? alumnoLeido.alumno : null
  const setTareaParaAlumno = useAppStore((estado) => estado.setTareaParaAlumno)
  useEffect(() => {
    setTareaParaAlumno(alumnoValidado && materiaDesdeLaUrl ? { userId: alumnoValidado.userId, nombre: alumnoValidado.nombre, materiaId: materiaDesdeLaUrl } : null)
  }, [alumnoValidado, materiaDesdeLaUrl, setTareaParaAlumno])
  // CE2: al mandarse la tarea, la URL deja de pedir ese alumno y esos temas: la próxima que se arme no sale marcada ni con el cartel.
  // EQB28.1: el curso (`&grupo=`) también es de este pedido; la próxima tarea no lo hereda.
  const hayPedidoEnLaUrl = Boolean(alumnoDeLaUrl) || temasDesdeLaUrl.length > 0 || (armarDesdeLaUrl && parametros.has('grupo'))
  useEffect(() => {
    if (!hayPedidoEnLaUrl) return
    const alMandar = () => {
      const resto = new URLSearchParams(window.location.search)
      resto.delete('alumno')
      resto.delete('temas')
      resto.delete('grupo')
      router.replace(`/teacher?${resto.toString()}`)
    }
    window.addEventListener(EVENTO_TAREA_MANDADA, alMandar)
    return () => window.removeEventListener(EVENTO_TAREA_MANDADA, alMandar)
  }, [hayPedidoEnLaUrl, router])
  useEffect(() => () => setTareaParaAlumno(null), [setTareaParaAlumno])

  // LS44 · El nombre de la materia del filtro de «Cuestionarios» (sólo se usa para filtrar el historial). Se pasa el NOMBRE al
  // efecto y no la lista de materias entera: cuando la lista llega (o se relee) y el nombre es el mismo, la URL es la misma y
  // no hay por qué volver a pedir las tareas y el historial.
  const materiaDelFiltro =
    teacherSection === 'cuestionarios' && quizSubjectFilter.startsWith('teacher-')
      ? (teacherPrograms.find((program) => program.id === Number(quizSubjectFilter.replace('teacher-', '')))?.subjectName ?? null)
      : null

  // EQB7.1b · El efecto depende de la consulta ya armada, no de la sección: pasar de Hoy a Mis tareas (y volver) no repite el pedido si la consulta es la misma.
  const quizzesQuery = new URLSearchParams()
  if (teacherProgramFilters.mode) quizzesQuery.set('mode', teacherProgramFilters.mode)
  if (teacherProgramFilters.createdAfter) quizzesQuery.set('createdAfter', teacherProgramFilters.createdAfter)
  if (teacherSection !== 'cuestionarios' && selectedSubject?.programId) {
    quizzesQuery.set('programId', String(selectedSubject.programId))
  } else if (teacherSection === 'cuestionarios' && quizSubjectFilter.startsWith('teacher-')) {
    quizzesQuery.set('programId', quizSubjectFilter.replace('teacher-', ''))
  }
  const consultaDeTareas = quizzesQuery.toString()
  // EQB9.1 · La consulta que ya llegó del servidor; apenas la consulta es otra se olvida y se pide como siempre (también si vuelve a ésta).
  const consultaYaLeida = useRef<string | null>(semilla ? CONSULTA_DE_LAS_TAREAS_INICIALES : null)
  useEffect(() => {
    if (!isSignedIn || !isTeacher) return
    if (consultaYaLeida.current === consultaDeTareas) return
    consultaYaLeida.current = null

    let isMounted = true

    const loadData = async () => {
      try {
        const savedRes = await fetchCompartido(`/api/teacher/quizzes?${consultaDeTareas}${consultaDeTareas ? '&' : ''}resumen=1&mandadas=1`)
        const savedData = await savedRes.json().catch(() => ({}))

        if (!isMounted) return

        if (savedRes.ok) {
          const normalizedQuizzes = (Array.isArray(savedData.quizzes) ? savedData.quizzes : []).map((quiz: unknown) => tareaDesdeFila(quiz as Record<string, unknown>))
          setTeacherQuizzes(normalizedQuizzes)
        } else {
          setTeacherQuizzes([])
        }
      } catch {
        if (isMounted) setTeacherQuizzes([])
      } finally {
        if (isMounted) {
          setTareasLeidas(true)
          setConsultaLeidaDeTareas(consultaDeTareas)
        }
      }
    }

    loadData()

    return () => {
      isMounted = false
    }
  }, [isSignedIn, isTeacher, consultaDeTareas, setTeacherQuizzes])

  // EQB7.1 · El historial (lo que la persona rindió) es sólo de la pestaña «Hechas» de Mis tareas: Hoy, Alumnos y Materias no lo piden.
  // Va en su propio efecto: cambiar de sección no vuelve a pedir las tareas. `historialLeido` evita «Hechas (0)» mientras llega.
  const necesitaElHistorial = seccionDeLaBarra === 'tareas'
  useEffect(() => {
    if (!isSignedIn || !isTeacher || !necesitaElHistorial) return
    let isMounted = true
    const historyQuery = new URLSearchParams()
    if (teacherProgramFilters.mode) historyQuery.set('mode', teacherProgramFilters.mode)
    if (teacherProgramFilters.createdAfter) historyQuery.set('createdAfter', teacherProgramFilters.createdAfter)
    if (teacherSection !== 'cuestionarios' && selectedSubject?.programId) {
      historyQuery.set('subject', selectedSubject.name)
    } else if (teacherSection === 'cuestionarios' && quizSubjectFilter !== 'all') {
      if (quizSubjectFilter.startsWith('teacher-')) {
        if (materiaDelFiltro) historyQuery.set('subject', materiaDelFiltro)
      }
    }
    const leerHistorial = async () => {
      try {
        const res = await fetchCompartido(`/api/quiz/history?${historyQuery.toString()}`)
        const datos = await res.json().catch(() => ({}))
        if (!isMounted) return
        setPerformedQuizzes(res.ok && Array.isArray(datos.attempts) ? datos.attempts : [])
      } catch {
        if (isMounted) setPerformedQuizzes([])
      } finally {
        if (isMounted) setHistorialLeido(true)
      }
    }
    void leerHistorial()
    return () => {
      isMounted = false
    }
  }, [isSignedIn, isTeacher, necesitaElHistorial, teacherSection, quizSubjectFilter, selectedSubject?.programId, selectedSubject?.name, teacherProgramFilters.mode, teacherProgramFilters.createdAfter, materiaDelFiltro])

  // Un filtro que apunta a una materia que ya no está vuelve a «todas»: se corrige en render, sin efecto.
  const filtroCorregido = filtroVigente(quizSubjectFilter, teacherPrograms.map((program) => program.id))
  if (filtroCorregido !== quizSubjectFilter) setQuizSubjectFilter(filtroCorregido)

  const handleSubjectChange = (subjectId: string | null) => {
    setActiveSubject(subjectId)
    setSelectedSubject(subjectId)
    setExpandedQuizId(null)
  }


  const activeTeacherProgram = useMemo(
    () => teacherPrograms.find((program) => `teacher-${program.id}` === activeSubject) ?? null,
    [teacherPrograms, activeSubject]
  )

  const handleDeleteActiveProgram = async () => {
    if (!activeTeacherProgram) return

    try {
      const response = await fetch(`/api/teacher/programs/${activeTeacherProgram.id}`, {
        method: 'DELETE',
      })

      // LS401: un 404 es que ya estaba borrada (otra pestaña, otro dispositivo): se saca de la lista y se cierra el diálogo, con un aviso suave.
      if (response.status === 404) toast({ title: ERRORES.yaNoEstaba.materia })
      else if (response.ok) toast({ title: ERRORES.borrada.materia(activeTeacherProgram.subjectName) })
      else {
        // LS392: antes no pasaba nada y el diálogo quedaba abierto, como si el botón no anduviera.
        toast({ variant: 'destructive', title: ERRORES.borrarMateria.titulo, description: ERRORES.borrarMateria.detalle })
        return
      }

      removeTeacherProgram(activeTeacherProgram.id)
      setShowDeleteDialog(false)
      setActiveSubject(null)
      setSelectedSubject(null)
    } catch {
      toast({ variant: 'destructive', title: ERRORES.borrarMateria.titulo, description: ERRORES.sinConexion })
    }
  }

  const handleDeleteQuiz = async (quizId: number) => {
    try {
      const response = await fetch(`/api/teacher/quizzes/${quizId}`, { method: 'DELETE' })
      if (response.status === 404) toast({ title: ERRORES.yaNoEstaba.cuestionario })
      else if (response.ok) toast({ title: ERRORES.borrada.tarea(teacherQuizzes.find((q) => q.id === quizId)?.title ?? '') })
      else {
        toast({ variant: 'destructive', title: ERRORES.borrarCuestionario.titulo, description: ERRORES.borrarCuestionario.detalle })
        return
      }
      removeTeacherQuiz(quizId)
    } catch {
      toast({ variant: 'destructive', title: ERRORES.borrarCuestionario.titulo, description: ERRORES.sinConexion })
    }
  }

  // L1: la misma configuración que usan la ficha y el diálogo del diagnóstico.
  const handleRunQuiz = (quiz: TeacherQuiz) => {
    conPreguntas(quiz, (completa) => startQuiz(configDeTarea(completa), completa.questions), (error) => toast({ variant: 'destructive', title: error }))
  }

  const handlePreviewQuiz = (quiz: TeacherQuiz) => {
    conPreguntas(quiz, (completa) => startQuizPreview(configDeTarea(completa), completa.questions), (error) => toast({ variant: 'destructive', title: error }))
  }

  const handleExportQuiz = async (quiz: TeacherQuiz, formato: FormatoMoodle = 'xml') => {
    // B1: en el plan gratis, la exportación a Moodle viene con un plan pago.
    if (!(await puedeExportarAMoodle(quiz.teacherProgramId))) {
      toast({ title: MENSAJE_CON_UN_PLAN, description: PLAN_TEXTOS.verPlanes })
      return
    }
    try {
      setExportingQuizId(quiz.id)
      const completa = await new Promise<TeacherQuiz>((lista, fallo) => conPreguntas(quiz, lista, (error) => fallo(new Error(error))))
      const fileName = await exportarParaMoodleAlPedirlo(completa, formato)
      toast({ title: AVISOS_DE_EXITO.exportacion.titulo, description: AVISOS_DE_EXITO.exportacion.archivo(fileName) })
    } catch (error) {
      toast({
        title: ERRORES.exportar,
        description: textoDelError(error, ERRORES.generico),
      })
    } finally {
      setExportingQuizId(null)
    }
  }

  return {
    isSignedIn,
    router,
    isTeacher,
    sesionCargando: status === 'loading',
    seccionDeLaBarra,
    seccionLista,
    ahora,
    materiasLeidas,
    materiasAlDia: filtrosLeidosDeMaterias === filtrosDeMaterias,
    materiasConError,
    // EQB30.2b · Mientras relee vuelve a «sin leer»: una lista vacía no se toma por «sin materias».
    reintentarMaterias: () => {
      setMateriasLeidas(false)
      setRelecturaDeMaterias((n) => n + 1)
    },
    parametros,
    seccionDeLaUrl,
    armarDesdeLaUrl,
    agregarDesdeLaUrl,
    materiaDesdeLaUrl,
    dismissOnboarding,
    teacherSubjects,
    selectedSubject,
    handleSubjectChange,
    activeTeacherProgram,
    handleDeleteActiveProgram,
    handleDeleteQuiz,
    handleRunQuiz,
    handlePreviewQuiz,
    handleExportQuiz,
    agregarAlumno,
    setAgregarAlumno,
    vistaDeLaUrl,
    crearGrupoDesdeLaUrl,
    activeSubject,
    setActiveSubject,
    showCreateWizard,
    setShowCreateWizard,
    showEditWizard,
    setShowEditWizard,
    showOnboardingModal,
    setShowOnboardingModal,
    despuesDeCrear,
    setDespuesDeCrear,
    initialWizardPath,
    setInitialWizardPath,
    showDeleteDialog,
    setShowDeleteDialog,
    showDetailDialog,
    setShowDetailDialog,
    showOnlyMySubjects,
    setShowOnlyMySubjects,
    showFilters,
    setShowFilters,
    quizSubjectFilter,
    setQuizSubjectFilter,
    performedQuizzes,
    setPerformedQuizzes,
    expandedQuizId,
    setExpandedQuizId,
    revisandoQuiz,
    setRevisandoQuiz,
    exportingQuizId,
    setExportingQuizId,
    sharingQuiz,
    setSharingQuiz,
    version,
    setVersion,
    tareasLeidas,
    tareasAlDia: consultaLeidaDeTareas === consultaDeTareas,
    historialLeido,
    userProfile,
    teacherPrograms,
    teacherQuizzes,
    teacherProgramFilters,
    teacherSection,
    setSelectedSubject,
    setTeacherPrograms,
    addTeacherProgram,
    updateTeacherProgram,
    removeTeacherProgram,
    setTeacherQuizzes,
    removeTeacherQuiz,
    setTeacherProgramFilters,
    setTeacherSection,
    startQuiz,
    startQuizPreview,
    status,
    toast,
  }
}

export type PanelDocente = ReturnType<typeof usePanelDocente>
