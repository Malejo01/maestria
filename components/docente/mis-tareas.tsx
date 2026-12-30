'use client'

import { fechaCompletaAR, fechaCortaAR } from '@/lib/fecha-ar'
import { useSearchParams } from 'next/navigation'
import { useUltimo } from '@/hooks/use-ultimo'
import { useOlvidarAprobadas } from '@/hooks/use-borrador-local'
import { conIdsUnicos } from '@/lib/ids-de-preguntas'
import { EVENTO_TAREA_MANDADA } from '@/lib/eventos'
import { caminoAlMandar, necesitaRevision } from '@/lib/revisa-y-aproba'
import { REVISA_Y_APROBA } from '@/lib/textos'
import { notaConEscala } from '@/lib/nota'
import { PestanasDeTareas } from '@/components/docente/pestanas-de-tareas'
import { lineaMandada, tareaDesdeFila, yaSeMando, type MandadaA } from '@/lib/tarea-docente'
import { estaCerrada } from '@/lib/classrooms'
import { pedirJson } from '@/lib/pedir-json'
import { DUPLICAR_TAREA } from '@/lib/textos'
import { EXAMEN_IMPRESO, EXPORTAR_MOODLE, TAREA_IMPRESA } from '@/lib/textos'
import { ChevronDown, MoreHorizontal } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import Link from 'next/link'
import { ComoFunciona } from '@/components/sistema/como-funciona'
import { Fragment, useEffect, useRef, useState } from 'react'
import { usePlanDocente } from '@/components/docente/use-plan-docente'
import { moodleConPlanPago } from '@/lib/puede-exportar'
import { MIS_TAREAS as T, vocabularioDe, type Vocabulario } from '@/lib/textos'

import { Boton, BOTONES_QUE_PARTEN } from '@/components/sistema/boton'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { PANEL_DOCENTE } from '@/lib/textos'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { RevisionEnVivo, TeacherQuizReview } from '@/components/docente/revision-perezosa'
import { ShareQuizDialog } from '@/components/share-quiz-dialog'
import type { PanelDocente } from '@/components/docente/use-panel-docente'
import { EsqueletoListaDeTareas } from '@/components/docente/esqueletos'
import { resumirTemas } from '@/lib/alumnos-docente'
import { cn } from '@/lib/utils'
import { etiquetaDeMateria, materiaDePrograma } from '@/lib/etiqueta-materia'
import { filtrarPorTipo, separarBorradores, type FiltroDeTipo } from '@/lib/tarea-docente'
import { CorregirTiposDialog } from '@/components/docente/corregir-tipos-dialog.lazy'
import { DialogoDeLimite } from '@/components/docente/pantalla-de-limite'
import { useToast } from '@/hooks/use-toast'
import { conPreguntas, marcadasDe } from '@/lib/tarea-completa'
import { guardarPreguntas } from '@/lib/guardar-preguntas'
import type { CuerpoDeBloqueo } from '@/lib/planes'
import { BORRADOR, CORREGIR_TIPOS, ERRORES, ETIQUETAS_ACCESIBLES } from '@/lib/textos'
import { useGenerarEnVivo } from '@/hooks/use-generar-en-vivo'
import { useAppStore } from '@/lib/store'
import { cuerpoParaAgregarAlBorrador } from '@/lib/revision-en-vivo'
import { tituloEnLista } from '@/lib/titulo-de-borrador'
import { CLASES_DE_DESTACADA, useDestacar } from '@/hooks/use-destacar'
import { cursosMandados, hrefDeQuienHizo } from '@/lib/quien-hizo'
import { esTemaDeRelleno } from '@/lib/importar-moodle-constantes'
import { formatScore } from '@/components/classroom-report-parts'
import { NOTA_PARCIAL, PAGINA_DEL_GRUPO, SIN_DESTINATARIOS } from '@/lib/textos'
import { listaDespuesDeGuardar } from '@/lib/duplicar-tarea'
import type { TeacherQuiz } from '@/lib/types'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { useMateriasSoloImprimir } from '@/components/docente/use-solo-imprimir'

/**
 * "Mis tareas": las tareas guardadas y las realizadas, con revisar, editar,
 * previsualizar, exportar y mandar a un grupo.
 *
 * Presentación movida tal cual desde app/(app)/teacher/page.tsx. El envío de
 * tareas se rehace en el bloque 5 del rediseño.
 */
export function MisTareas({ panel }: { panel: PanelDocente }) {
  const {
    handleDeleteQuiz,
    handleRunQuiz,
    handlePreviewQuiz,
    handleExportQuiz,
    quizSubjectFilter,
    setQuizSubjectFilter,
    performedQuizzes,
    revisandoQuiz,
    setRevisandoQuiz,
    exportingQuizId,
    sharingQuiz,
    setSharingQuiz,
    setVersion,
    tareasLeidas,
    tareasAlDia,
    setTeacherProgramFilters,
    teacherProgramFilters,
    historialLeido,
    teacherPrograms,
    teacherQuizzes,
    teacherSection,
    setTeacherQuizzes,
    setTeacherSection,
  } = panel
  // EQB9.1b · La misma hora en el servidor y en la hidratación; sin ella (tests, otras entradas) la de este render.
  const [ahora] = useState(() => panel.ahora ?? new Date())

  // H6: con dos materias del mismo nombre, el filtro y la tarjeta suman nivel y año.
  const materias = teacherPrograms.map(materiaDePrograma)
  const materiaDeTarea = (quiz: (typeof teacherQuizzes)[number]) => {
    const programa = teacherPrograms.find((p) => p.id === quiz.teacherProgramId)
    return programa ? etiquetaDeMateria(materiaDePrograma(programa), materias) : quiz.subjectName
  }

  // BM2b: «Mandar a mi alumno» / «a mis alumnos» / «a mi curso» según la modalidad (neutral mientras se lee el plan).
  const { datos: planDelDocente, cargado: planCargado } = usePlanDocente()
  const modalidadDelPlan = planCargado && planDelDocente?.plan ? (planDelDocente.plan.modalidad === 'particular' ? 'particular' : 'curso') : null
  const alumnosDelPlan = planDelDocente?.plan?.alumnos ?? 0

  /** La tarea que está pidiendo confirmación para borrarse, o null. */
  const [borrando, setBorrando] = useState<number | null>(null)
  const soloImprimir = useMateriasSoloImprimir(teacherQuizzes.length > 0)
  const rotuloDeMandar = (quiz: (typeof teacherQuizzes)[number]) =>
    soloImprimir.has(quiz.teacherProgramId) ? T.imprimirOExportar : yaSeMando(quiz.mandadas) ? T.mandarDeNuevo : T.mandarSegun(modalidadDelPlan, alumnosDelPlan)
  const aBorrar = teacherQuizzes.find((q) => q.id === borrando)
  const tituloBorrando = aBorrar ? tituloEnLista(aBorrar) : ''
  // C554 · El diálogo no tiene disparador propio (la opción del menú ya no está): se guarda el botón y el foco vuelve ahí.
  const disparadorDeBorrar = useRef<HTMLElement | null>(null)
  const borradaRef = useRef(false)
  function pedirBorrado(id: number, disparador: HTMLElement | null) {
    disparadorDeBorrar.current = disparador
    borradaRef.current = false
    setBorrando(id)
  }

  // W2: duplicar una tarea (sin generar) y abrir el envío con la copia.
  const [duplicando, setDuplicando] = useState<number | null>(null)
  async function duplicarYMandar(quizId: number) {
    setDuplicando(quizId)
    const res = await pedirJson<{ quiz: Record<string, unknown> }>(`/api/teacher/quizzes/${quizId}/duplicar`, { method: 'POST' })
    setDuplicando(null)
    if ('error' in res) {
      if (errorParaMostrar(res) !== null) toast({ title: DUPLICAR_TAREA.noSePudo, description: res.error })
      return
    }
    const copia = tareaDesdeFila(res.data.quiz)
    setTeacherQuizzes([copia, ...teacherQuizzes])
    mandarOAprobar(copia)
  }

  // AC2: «Mandar» abre la revisión si la tarea está sin aprobar.
  function mandarOAprobar(quiz: (typeof teacherQuizzes)[number]) {
    if (caminoAlMandar(quiz) === 'revision') abrirRevision(quiz)
    else setSharingQuiz(quiz)
  }

  // L69-5: la lista viene sin preguntas; lo que las necesita las pide antes de abrirse.
  function conSusPreguntas(quiz: TeacherQuiz, hacer: (completa: TeacherQuiz) => void) {
    conPreguntas(quiz, hacer, (error) => toast({ variant: 'destructive', title: error }))
  }
  function abrirRevision(quiz: TeacherQuiz) {
    conSusPreguntas(quiz, setRevisandoQuiz)
  }

  const { toast } = useToast()
  /** AM5: el borrador que se retoma con «Seguir revisando». */
  const [retomando, setRetomando] = useState<TeacherQuiz | null>(null)
  const [abriendoBorrador, setAbriendoBorrador] = useState<number | null>(null)
  const vivo = useGenerarEnVivo()

  // Se pide el cuestionario a la base antes de mostrarlo: la lista puede traer datos viejos de esta sesión.
  async function seguirRevisando(quiz: TeacherQuiz) {
    setAbriendoBorrador(quiz.id)
    const res = await pedirJson<{ quiz: Record<string, unknown> }>(`/api/teacher/quizzes/${quiz.id}`)
    setAbriendoBorrador(null)
    if ('error' in res) {
      if (errorParaMostrar(res) !== null) toast({ variant: 'destructive', title: BORRADOR.noSePudoAbrir, description: res.error })
      return
    }
    const fresco = tareaDesdeFila(res.data.quiz)
    useAppStore.getState().updateTeacherQuiz(fresco.id, { ...fresco, borrador: Boolean(fresco.borrador) })
    setRetomando({ ...fresco, borrador: Boolean(fresco.borrador) })
  }

  const mandarRef = useUltimo(mandarOAprobar)
  // AC2: `?revisar=<id>` (desde el diálogo de mandar o desde «Compartir») abre su revisión.
  const parametros = useSearchParams()
  const revisarCrudo = parametros?.get('revisar') ?? ''
  const revisarId = Number(revisarCrudo)
  // Sólo corre cuando llega un `?revisar=` nuevo: la lista y el setter se leen en ese momento.
  const tareasRef = useUltimo(teacherQuizzes)
  const revisarRef = useUltimo(abrirRevision)
  const toastRef = useUltimo(toast)
  const seguirRef = useUltimo(seguirRevisando)
  useEffect(() => {
    if (!revisarCrudo) return
    // EQB15.2 · No existe o no es de la docente: se avisa y se saca de la URL, para que no vuelva a avisar al navegar.
    const avisarQueNoEsta = () => {
      toastRef.current({ title: T.noEncontrada })
      const url = new URL(window.location.href)
      url.searchParams.delete('revisar')
      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
    }
    if (!Number.isInteger(revisarId) || revisarId <= 0) {
      avisarQueNoEsta()
      return
    }
    // EQB29.3 (H11) · Un borrador se abre como con «Seguir revisando», y se saca `revisar` para que volver a pedirlo lo reabra.
    const sacarRevisar = () => {
      const url = new URL(window.location.href)
      url.searchParams.delete('revisar')
      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
    }
    const tarea = tareasRef.current.find((q) => q.id === revisarId)
    if (tarea) {
      if (tarea.borrador) {
        sacarRevisar()
        void seguirRef.current(tarea)
      } else revisarRef.current(tarea)
      return
    }
    // Recién guardada (todavía no está en la lista del panel): se pide.
    let vigente = true
    void pedirJson<{ quiz: Record<string, unknown> }>(`/api/teacher/quizzes/${revisarId}`).then((res) => {
      if (!vigente) return
      if (!('error' in res)) {
        const pedida = tareaDesdeFila(res.data.quiz)
        if (pedida.borrador) {
          sacarRevisar()
          void seguirRef.current(pedida)
        } else revisarRef.current(pedida)
      }
      else if (res.noEncontrado) avisarQueNoEsta()
    })
    return () => {
      vigente = false
    }
  }, [revisarCrudo, revisarId, tareasRef, revisarRef, toastRef, seguirRef])

  // EQD7.2 · `?mandar=<id>` (al terminar de importar) abre el envío; sin aprobar, la revisión, como el botón «Mandar».
  const mandarCrudo = parametros?.get('mandar') ?? ''
  useEffect(() => {
    if (!mandarCrudo) return
    const id = Number(mandarCrudo)
    const abrir = (tarea: TeacherQuiz | null) => {
      const url = new URL(window.location.href)
      url.searchParams.delete('mandar')
      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
      if (!tarea) toastRef.current({ title: T.noEncontrada })
      else if (!tarea.borrador) mandarRef.current(tarea)
    }
    const enLaLista = tareasRef.current.find((q) => q.id === id)
    if (enLaLista || !Number.isInteger(id) || id <= 0) {
      abrir(enLaLista ?? null)
      return
    }
    let vigente = true
    void pedirJson<{ quiz: Record<string, unknown> }>(`/api/teacher/quizzes/${id}`).then((res) => {
      if (!vigente) return
      if ('error' in res) {
        if (res.noEncontrado) abrir(null)
        return
      }
      const pedida = tareaDesdeFila(res.data.quiz)
      abrir({ ...pedida, borrador: Boolean(pedida.borrador) })
    })
    return () => {
      vigente = false
    }
  }, [mandarCrudo, tareasRef, toastRef, mandarRef])

  // N2: corregir en lote las preguntas cuyo tipo no encaja con la consigna.
  const [corrigiendo, setCorrigiendo] = useState<(typeof teacherQuizzes)[number] | null>(null)
  /** EQB11.2 · La última tarea que se abrió: el diálogo la sigue mostrando mientras se cierra. */
  const [ultimoCorregido, setUltimoCorregido] = useState<(typeof teacherQuizzes)[number] | null>(null)
  const [bloqueoPlan, setBloqueoPlan] = useState<CuerpoDeBloqueo | null>(null)

  // L1: los cuestionarios del diagnóstico salían mezclados con las tareas.
  const [tipo, setTipo] = useState<FiltroDeTipo>('todas')
  const hayDiagnosticos = teacherQuizzes.some((quiz) => quiz.tipo === 'diagnostico')
  const filtradas = filtrarPorTipo(teacherQuizzes, hayDiagnosticos ? tipo : 'todas')
  // EQB1.3 · Los borradores van juntos al final, plegados bajo «Sin terminar (N)».
  const { listas, borradores } = separarBorradores(filtradas)
  const [sinTerminarAbierto, setSinTerminarAbierto] = useState(false)
  const [borrandoBorradores, setBorrandoBorradores] = useState(false)
  const [ocupadoBorrando, setOcupadoBorrando] = useState(false)
  const pestanaListasRef = useRef<HTMLButtonElement>(null)
  const focoALasListas = useRef(false)
  const visibles = sinTerminarAbierto ? [...listas, ...borradores] : listas
  // EQD8.2 · Lo que se buscó tiene que quedar a la vista: en su pestaña, sin filtros y, si es un borrador, desplegado.
  const [pestana, setPestana] = useState('guardados')
  // Con un filtro puesto o la lista todavía sin releer, que no esté no dice que no exista.
  const todasLasTareas = teacherSection === 'cuestionarios' && tareasAlDia && quizSubjectFilter === 'all' && !teacherProgramFilters?.mode && !teacherProgramFilters?.createdAfter
  const destacada = useDestacar('data-tarea-id', 'tareas', `${pestana}|${tipo}|${sinTerminarAbierto}|${visibles.map((q) => q.id).join()}`, todasLasTareas)
  const [destacarVisto, setDestacarVisto] = useState('')
  if (destacada !== destacarVisto) {
    setDestacarVisto(destacada)
    if (destacada) {
      setPestana('guardados')
      setTipo('todas')
    }
  }
  if (destacada && !sinTerminarAbierto && borradores.some((q) => String(q.id) === destacada)) setSinTerminarAbierto(true)
  const filtrarPorMateria = useUltimo(setQuizSubjectFilter)
  // Los filtros de «Materias» que también acotan la lista de tareas.
  const sacarFiltrosDeMaterias = useUltimo(() => {
    if (teacherProgramFilters?.mode || teacherProgramFilters?.createdAfter) setTeacherProgramFilters({ mode: '', createdAfter: '' })
  })
  useEffect(() => {
    if (!destacada) return
    filtrarPorMateria.current('all')
    sacarFiltrosDeMaterias.current()
  }, [destacada, filtrarPorMateria, sacarFiltrosDeMaterias])
  const cabeceraSinTerminar = borradores.length > 0 && (
    <li data-sin-terminar className="flex flex-wrap items-center justify-between gap-2 lg:col-span-2">
      <button
        type="button"
        aria-expanded={sinTerminarAbierto}
        aria-label={sinTerminarAbierto ? T.sinTerminar.cerrar(borradores.length) : T.sinTerminar.abrir(borradores.length)}
        className="cuerpo-s flex min-h-11 items-center gap-2 rounded-md px-1 font-semibold text-texto"
        onClick={() => setSinTerminarAbierto(!sinTerminarAbierto)}
      >
        {T.sinTerminar.titulo(borradores.length)}
        <ChevronDown aria-hidden="true" strokeWidth={TRAZO_ICONO} className={`size-5 shrink-0 motion-safe:transition-transform ${sinTerminarAbierto ? 'rotate-180' : ''}`} />
      </button>
      <Boton variante="secundario" onClick={() => setBorrandoBorradores(true)}>
        {T.sinTerminar.borrarTodos}
      </Boton>
    </li>
  )
  async function borrarLosBorradores() {
    setOcupadoBorrando(true)
    const res = await pedirJson<{ ids: number[] }>('/api/teacher/quizzes/borradores', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: borradores.map((q) => q.id) }) })
    setOcupadoBorrando(false)
    setBorrandoBorradores(false)
    if ('error' in res) {
      toast({ variant: 'destructive', title: ERRORES.borrarCuestionario.titulo, description: res.error })
      return
    }
    const ids = new Set(res.data.ids)
    setTeacherQuizzes(teacherQuizzes.filter((q) => !ids.has(q.id)))
    setSinTerminarAbierto(false)
    // Lo que se tocó ya no existe: el foco va a «Las que armé» (ver `alCerrarFoco` del diálogo).
    focoALasListas.current = true
    toast({ title: T.sinTerminar.borrados(ids.size) })
  }

  return (
    <>
      {/* "Mis tareas" junta dos cosas que todavía son secciones separadas:
          las tareas ya armadas y el armado de una nueva. El bloque 3 del
          rediseño parte esta página; hasta entonces se alterna con estos dos. */}
      {(teacherSection === 'cuestionarios' || teacherSection === 'crear') && (
        <PestanasDeTareas
          activa={teacherSection === 'crear' ? 'armar' : 'guardadas'}
          alElegir={(cual) => setTeacherSection(cual === 'armar' ? 'crear' : 'cuestionarios')}
        />
      )}

        {teacherSection === 'cuestionarios' && (
          <section className="space-y-4 rounded-lg border-0 bg-superficie-tarjeta p-0 sm:border sm:border-borde sm:p-4">
            <div className="space-y-3">
              <div className="flex items-center gap-1">
                <h1 className="titulo-l text-texto">{T.titulo}</h1>
                <ComoFunciona guia="armar-una-tarea" soloIcono />
              </div>
              {teacherPrograms.length > 1 && (
                <div role="group" aria-label={T.filtro} className={cn('flex flex-wrap gap-2', BOTONES_QUE_PARTEN)}>
                  <Boton
                    variante="secundario"
                    aria-pressed={quizSubjectFilter === 'all'}
                    className="aria-pressed:border-texto"
                    onClick={() => setQuizSubjectFilter('all')}
                  >
                    {T.todas}
                  </Boton>
                  {teacherPrograms.map((program) => (
                    <Boton
                      key={program.id}
                      variante="secundario"
                      aria-pressed={quizSubjectFilter === `teacher-${program.id}`}
                      className="aria-pressed:border-texto"
                      onClick={() => setQuizSubjectFilter(`teacher-${program.id}`)}
                    >
                      {etiquetaDeMateria(materiaDePrograma(program), materias)}
                    </Boton>
                  ))}
                </div>
              )}
              {hayDiagnosticos && (
                <div role="group" aria-label={T.tipos.etiqueta} className="flex flex-wrap gap-2">
                  {(['todas', 'tarea', 'diagnostico'] as const).map((opcion) => (
                    <Boton
                      key={opcion}
                      variante="secundario"
                      aria-pressed={tipo === opcion}
                      className="aria-pressed:border-texto"
                      onClick={() => setTipo(opcion)}
                    >
                      {T.tipos[opcion]}
                    </Boton>
                  ))}
                </div>
              )}
            </div>

            {retomando ? (
              <RevisionEnVivo
                vivo={vivo}
                fuente={{ tipo: 'borrador', quiz: retomando }}
                resolverMateria={async () => retomando.teacherProgramId}
                cuerpoParaAgregar={cuerpoParaAgregarAlBorrador(
                  retomando,
                  teacherPrograms.find((p) => p.id === retomando.teacherProgramId),
                )}
                alCerrar={() => setRetomando(null)}
                alCambiar={(cambiado) => useAppStore.getState().updateTeacherQuiz(cambiado.id, cambiado)}
                alGuardar={(guardado) => useAppStore.getState().updateTeacherQuiz(guardado.id, { ...guardado, borrador: false })}
                alBloquear={setBloqueoPlan}
                alMandar={(guardado) => {
                  setRetomando(null)
                  setSharingQuiz(guardado)
                }}
                alProbar={(guardado) => handleRunQuiz(guardado)}
              />
            ) : revisandoQuiz ? (
              <TeacherQuizReview
                enfocarTitulo
                quiz={revisandoQuiz}
                onClose={() => setRevisandoQuiz(null)}
                onSaved={(guardado, info) => {
                  // Si el servidor devolvió una COPIA, el id cambió: hay un cuestionario más y las asignaciones se movieron.
                  setTeacherQuizzes(listaDespuesDeGuardar(teacherQuizzes, revisandoQuiz.id, guardado, info))
                  setRevisandoQuiz(guardado)
                }}
                // AB7: «Aprobar y mandar» abre el diálogo de mandar de siempre.
                onAprobarYMandar={(aprobado) => {
                  setRevisandoQuiz(null)
                  setSharingQuiz(aprobado)
                }}
              />
            ) : (
            <Tabs value={pestana} onValueChange={setPestana}>
              {/* LS38: el base del trigger mide 36 px; para el dedo, 44. */}
              <TabsList>
                <TabsTrigger ref={pestanaListasRef} value="guardados" className="min-h-11">
                  {tareasLeidas ? T.guardadas(separarBorradores(teacherQuizzes).listas.length) : T.guardadasSinContar}
                </TabsTrigger>
                <TabsTrigger value="realizados" className="min-h-11">
                  {tareasLeidas && historialLeido ? T.hechas(performedQuizzes.length) : T.hechasSinContar}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="guardados" className="space-y-3">
                {!tareasLeidas && teacherQuizzes.length === 0 && <EsqueletoListaDeTareas />}
                {tareasLeidas && teacherQuizzes.length === 0 && (
                  <EstadoVacio
                    titulo={T.vacio.titulo}
                    detalle={T.vacio.detalle}
                    accion={<Boton onClick={() => setTeacherSection('crear')}>{PANEL_DOCENTE.tareas.armar}</Boton>}
                  />
                )}
                {tareasLeidas && teacherQuizzes.length > 0 && filtradas.length === 0 && (
                  <EstadoVacio
                    nivel="p"
                    titulo={T.sinDelTipo}
                    accion={
                      <Boton variante="secundario" onClick={() => setTipo('todas')}>
                        {T.verTodas}
                      </Boton>
                    }
                  />
                )}
                <ul role="list" className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {visibles.map((quiz, i) => {
                    const rotulo = rotuloDeMandar(quiz)
                    return (
                    <Fragment key={quiz.id}>
                      {quiz.borrador && (i === 0 || !visibles[i - 1].borrador) && cabeceraSinTerminar}
                      <li data-tarea-id={quiz.id} className={cn('flex min-w-0 flex-col gap-3 break-words rounded-lg border border-borde p-4 [overflow-wrap:anywhere]', CLASES_DE_DESTACADA)}>
                        <div>
                          {quiz.borrador && (
                            <span className="etiqueta mb-1 mr-1 inline-block rounded-sm border border-flojo bg-flojo-fondo px-2 py-0.5 font-bold text-texto">
                              {BORRADOR.etiqueta}
                            </span>
                          )}
                          {quiz.tipo === 'diagnostico' && (
                            <span className="etiqueta mb-1 inline-block rounded-sm border border-accion-tenue-borde bg-accion-tenue px-2 py-0.5 text-accion">
                              {T.diagnostico}
                            </span>
                          )}
                          <h2 className="cuerpo text-texto">{tituloEnLista(quiz)}</h2>
                          <p className="nota text-texto-suave">
                            {materiaDeTarea(quiz)} · {T.preguntas(quiz.questionCount)} · {T.modo[quiz.mode]}
                          </p>
                          <TemasDeTarea temas={quiz.selectedTopics.filter((topic) => !esTemaDeRelleno(topic)).map((topic) => topic?.name)} />
                          {lineaDeEnvio(quiz.mandadas, ahora, vocabularioDe(planDelDocente?.plan?.modalidad)) && (
                            <p className="cuerpo-s mt-1 text-texto" data-mandada-a>
                              {lineaDeEnvio(quiz.mandadas, ahora, vocabularioDe(planDelDocente?.plan?.modalidad))}
                            </p>
                          )}
                          {/* EQB1.2 · Una tarea mandada se sigue desde su tarjeta: lleva a «Quién hizo» de esa tarea. */}
                          {/* EQD7.2 · En varios cursos, uno por curso, cada uno con sus cuentas. */}
                          {!quiz.borrador && cursosMandados(quiz.mandadas, quiz.id).length > 1 && (
                            <ul role="list" className="mt-1" data-por-curso>
                              {cursosMandados(quiz.mandadas, quiz.id).map((curso) => {
                                const datos = datosDelCurso(curso, ahora, planDelDocente?.plan?.modalidad)
                                return (
                                  <li key={curso.classroomId}>
                                    <Link
                                      href={curso.href}
                                      aria-label={ETIQUETAS_ACCESIBLES.conContexto(curso.grupo, quiz.title)}
                                      className="cuerpo-s inline-flex min-h-11 max-w-full items-center font-semibold text-accion underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
                                    >
                                      <span className="min-w-0 break-words [overflow-wrap:anywhere]">{curso.grupo}</span>
                                    </Link>
                                    {datos.length > 0 && <p className="cuerpo-s pb-1 text-texto-suave">{datos.join(' · ')}</p>}
                                  </li>
                                )
                              })}
                            </ul>
                          )}
                          {!quiz.borrador && cursosMandados(quiz.mandadas, quiz.id).length < 2 && hrefDeQuienHizo(quiz.mandadas, quiz.id) && (
                            <Link
                              href={hrefDeQuienHizo(quiz.mandadas, quiz.id)!}
                              aria-label={ETIQUETAS_ACCESIBLES.conContexto(T.verQuienLaHizo, quiz.title)}
                              data-ver-quien-la-hizo
                              className="cuerpo-s mt-1 inline-flex min-h-11 items-center font-semibold text-accion underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
                            >
                              {T.verQuienLaHizo}
                            </Link>
                          )}
                        </div>

                        {/* N2: lo marcado se corrige de una vez, con antes → después. */}
                        {marcadasDe(quiz) > 0 && (
                          <>
                          <p className="nota text-texto-suave" data-pista-corregir>{CORREGIR_TIPOS.pistaTarjeta}</p>
                          <Boton variante="secundario" className="self-start border-flojo text-flojo hover:border-flojo hover:text-flojo" aria-label={ETIQUETAS_ACCESIBLES.conContexto(CORREGIR_TIPOS.boton(marcadasDe(quiz)), quiz.title)} onClick={() => conSusPreguntas(quiz, (completa) => { setUltimoCorregido(completa); setCorrigiendo(completa) })}>
                            {CORREGIR_TIPOS.boton(marcadasDe(quiz))}
                          </Boton>
                          </>
                        )}

                        {/* AM5: un borrador no se manda ni se comparte: se sigue revisando. */}
                        {quiz.borrador ? (
                          <Boton className="self-start" aria-label={ETIQUETAS_ACCESIBLES.conContexto(BORRADOR.seguirRevisando, quiz.title)} disabled={abriendoBorrador === quiz.id} onClick={() => void seguirRevisando(quiz)}>
                            {BORRADOR.seguirRevisando}
                          </Boton>
                        ) : (
                          /* Una sola acción principal por tarea: mandarla. */
                          /* EQB9.7 · «Mandar de nuevo» pesa como principal sólo en la primera tarjeta: en una lista larga, las demás van en contorno. */
                          <Boton
                            variante={i > 0 && !necesitaRevision(quiz) && yaSeMando(quiz.mandadas) ? 'secundario' : 'principal'}
                            className="self-start"
                            data-recorrido="asignar"
                            aria-label={necesitaRevision(quiz) ? ETIQUETAS_ACCESIBLES.conContexto(REVISA_Y_APROBA.revisarParaMandar, quiz.title) : ETIQUETAS_ACCESIBLES.conContexto(rotulo, quiz.title)}
                            onClick={() => mandarOAprobar(quiz)}
                          >
                            {necesitaRevision(quiz) ? REVISA_Y_APROBA.revisarParaMandar : rotulo}
                          </Boton>
                        )}

                        <div className="flex flex-wrap gap-2">
                          {quiz.borrador ? (
                            /* Borrar no se deshace: pide confirmación con el nombre (ConfirmarAccion, al final). */
                            <Boton variante="secundario" aria-label={ETIQUETAS_ACCESIBLES.conContexto(BORRADOR.borrar, quiz.title)} onClick={(e) => pedirBorrado(quiz.id, e.currentTarget)}>
                              {BORRADOR.borrar}
                            </Boton>
                          ) : (
                            <>
                              {/* Una sola acción principal: sin aprobar, «Revisá y aprobá para mandar» ya abre la revisión. */}
                              <MasAccionesDeTarea
                                quiz={quiz}
                                onRevisar={necesitaRevision(quiz) ? undefined : () => abrirRevision(quiz)}
                                mandada={(quiz.mandadas?.length ?? 0) > 0}
                                duplicando={duplicando === quiz.id}
                                exportando={exportingQuizId === quiz.id}
                                onVerComoAlumno={() => handlePreviewQuiz(quiz)}
                                onDuplicar={() => void duplicarYMandar(quiz.id)}
                                onProbar={() => handleRunQuiz(quiz)}
                                onExportar={(formato) => handleExportQuiz(quiz, formato)}
                                conPlanPago={moodleConPlanPago(planDelDocente, quiz.teacherProgramId)}
                                onBorrar={(boton) => pedirBorrado(quiz.id, boton)}
                              />
                            </>
                          )}
                        </div>
                      </li>
                    </Fragment>
                  )})}
                  {!sinTerminarAbierto && borradores.length > 0 && cabeceraSinTerminar}
                </ul>
              </TabsContent>
              <TabsContent value="realizados" className="space-y-3">
                {tareasLeidas && historialLeido && performedQuizzes.length === 0 && (
                  <EstadoVacio
                    titulo={T.sinHechas.titulo}
                    detalle={T.sinHechas.detalle}
                    accion={<Boton onClick={() => setTeacherSection('crear')}>{T.sinHechas.armar}</Boton>}
                  />
                )}
                <ul role="list" className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {performedQuizzes.map((attempt) => (
                    <li key={String(attempt.id)} className="rounded-lg border border-borde p-4">
                      <p className="cuerpo text-texto">{String(attempt.subject)}</p>
                      <p className="nota text-texto-suave">
                        {notaConEscala(attempt.score as number | string) ? `${T.nota(notaConEscala(attempt.score as number | string))} · ` : ''}
                        {fechaCompletaAR(String(attempt.completed_at))}
                      </p>
                    </li>
                  ))}
                </ul>
              </TabsContent>
            </Tabs>
            )}
          </section>
        )}

      {/* EQB11.2 · Siempre montado: al cerrar se ve la animación de salida con el último contenido. */}
      {ultimoCorregido && (() => {
        // `ultimoCorregido` es una foto de cuando se abrió: se muestra la versión vigente de la lista.
        const tarea = teacherQuizzes.find((q) => q.id === ultimoCorregido.id) ?? ultimoCorregido
        return (
        <CorregirTiposDialog
          quizId={tarea.id}
          preguntas={tarea.questions}
          abierto={Boolean(corrigiendo)}
          guarda
          onOpenChange={(abierto) => !abierto && setCorrigiendo(null)}
          alBloquear={setBloqueoPlan}
          alAplicar={async (nuevas, cambios) => {
            const resultado = await guardarPreguntas(tarea, nuevas)
            if (!resultado.ok) {
              if ('bloqueo' in resultado) {
                setCorrigiendo(null)
                setBloqueoPlan(resultado.bloqueo)
                return
              }
              return resultado.error
            }
            // Con copia, el id cambió: la copia entra a la lista y el original
            // (que sostiene los intentos viejos) se queda.
            setTeacherQuizzes(listaDespuesDeGuardar(teacherQuizzes, tarea.id, resultado.quiz, resultado))
            toast({
              title: CORREGIR_TIPOS.aplicado(cambios),
              description: resultado.copiado ? CORREGIR_TIPOS.aplicadoCopia : undefined,
            })
          }}
        />
        )
      })()}
      <DialogoDeLimite bloqueo={bloqueoPlan} onCerrar={() => setBloqueoPlan(null)} />

      {/* LS444 · Borrar una tarea no se deshace: se pregunta con su nombre y el foco empieza en «No borrar». */}
      <ConfirmarAccion
        abierto={borrando !== null}
        titulo={T.borrarDialogo.titulo(tituloBorrando)}
        detalle={T.borrarDialogo.detalle}
        textoConfirmar={T.confirmarBorrado}
        textoCancelar={T.noBorrar}
        alCancelar={() => setBorrando(null)}
        alConfirmar={() => {
          const id = borrando
          borradaRef.current = true
          setBorrando(null)
          if (id !== null) void handleDeleteQuiz(id)
        }}
        alCerrarFoco={(e) => {
          // Borrada, la tarjeta (y su botón) se van: el foco va a «Las que armé».
          const destino = borradaRef.current ? pestanaListasRef.current : disparadorDeBorrar.current
          if (!destino?.isConnected) return
          e.preventDefault()
          destino.focus()
        }}
      />

      {/* EQB1.3 · Borrar todos los borradores no se deshace: se pregunta cuántos. */}
      <ConfirmarAccion
        abierto={borrandoBorradores}
        titulo={T.sinTerminar.dialogo.titulo(borradores.length)}
        detalle={T.sinTerminar.dialogo.detalle}
        textoConfirmar={T.sinTerminar.confirmar}
        textoCancelar={T.sinTerminar.noBorrar}
        ocupado={ocupadoBorrando}
        alCancelar={() => setBorrandoBorradores(false)}
        alConfirmar={() => void borrarLosBorradores()}
        alCerrarFoco={(e) => {
          if (!focoALasListas.current) return
          focoALasListas.current = false
          e.preventDefault()
          pestanaListasRef.current?.focus()
        }}
      />

      {sharingQuiz && <OlvidarAprobadasAlMandar quiz={sharingQuiz} />}
      <ShareQuizDialog
        open={Boolean(sharingQuiz)}
        onOpenChange={(open) => {
          if (open) return
          setSharingQuiz(null)
          // Puede haberse mandado una tarea: que los primeros pasos se pongan al día.
          setVersion((actual) => actual + 1)
        }}
        quiz={sharingQuiz}
        // EQB16.2b: «Seguir revisando» y `?revisar=` la traen sin «mandadas».
        leerSiYaEsta
        onExportMoodle={(formato) => sharingQuiz && handleExportQuiz(sharingQuiz, formato)}
        moodleConPlanPago={sharingQuiz ? moodleConPlanPago(planDelDocente, sharingQuiz.teacherProgramId) : false}
        isExporting={exportingQuizId === sharingQuiz?.id}
      />
    </>
  )
}

/**
 * EQB19.2 · Mandar desde la tarjeta (sin pasar por la revisión) también borra las aprobaciones locales, como «Aprobar y mandar».
 * Vive sólo mientras el diálogo de esa tarea está abierto.
 */
function OlvidarAprobadasAlMandar({ quiz }: { quiz: TeacherQuiz }) {
  const olvidar = useOlvidarAprobadas()
  useEffect(() => {
    const alMandar = () => conPreguntas(quiz, (completa) => olvidar(conIdsUnicos(completa.questions)), () => {})
    window.addEventListener(EVENTO_TAREA_MANDADA, alMandar)
    return () => window.removeEventListener(EVENTO_TAREA_MANDADA, alMandar)
  }, [quiz, olvidar])
  return null
}

/** EQB17.3 · «Mandada a…», o «Cerrada…» cuando ya cerró en TODOS los envíos (con uno abierto o sin límite, sigue «Mandada a…»). */
function lineaDeEnvio(mandadas: MandadaA[] | undefined, ahora: Date, v: Vocabulario): string | null {
  const linea = lineaMandada(mandadas, ahora, v)
  if (!linea || !mandadas?.every((m) => estaCerrada({ dueAt: m.hasta }, ahora.getTime()))) {
    // EQB26.2 · La materia de la particular sin nadie (ni alumnos ni invitaciones): no está «mandada» a ninguna persona.
    // Solo si la línea es la de «Mandada a {materia}»: la programada conserva la suya.
    const [unica] = mandadas ?? []
    const sinNadie = mandadas?.length === 1 && unica.oculto && unica.total === 0 && unica.alumnos === null
    return sinNadie && linea === T.mandadaA([unica.grupo], 0) ? T.listaSinAlumnos(unica.grupo) : linea
  }
  // Solo a grupos enteros se dice «en»; con alumnos sueltos (o la materia de la particular) se conserva a quiénes.
  const aGruposEnteros = mandadas.every((m) => m.alumnos === null && !(m.oculto && (m.total ?? 0) > 0))
  return aGruposEnteros ? T.cerradaEn(mandadas.map((m) => m.grupo), v) : T.cerradaMandada(linea)
}

/** EQD7.2 · «2° A: Entregaron 3 de 8 · Promedio (mejor intento): 7 de 10», como la tarjeta de la página del curso. */
function datosDelCurso(curso: MandadaA, ahora: Date, modalidad: Parameters<typeof vocabularioDe>[0] | undefined): string[] {
  const P = PAGINA_DEL_GRUPO.tareas
  const motivo = curso.entregas?.sinDestinatarios
  if (motivo) return [textoSinDestinatarios(motivo, modalidad ?? null)]
  if (curso.desde && new Date(curso.desde) > ahora) return [P.programadaAbre(fechaCortaAR(curso.desde))]
  const e = curso.entregas
  if (!e) return []
  return [
    // Si quienes la tienen llegaron después del cierre no hay cuenta, como en la tarjeta del curso.
    ...(e.de > 0 ? [P.entregaronDe(e.entregaron, e.de)] : []),
    ...(e.promedio === null ? [] : [P.promedio(formatScore(e.promedio))]),
    ...(e.porCorregir ? [NOTA_PARCIAL.porCorregir(e.porCorregir)] : []),
  ]
}

function textoSinDestinatarios(motivo: NonNullable<NonNullable<MandadaA['entregas']>['sinDestinatarios']>, modalidad: Parameters<typeof vocabularioDe>[0]): string {
  const particular = modalidad === 'particular'
  const v = vocabularioDe(modalidad)
  if (motivo === 'elAlumnoNoEsta') return particular ? SIN_DESTINATARIOS.elAlumnoNoEstaParticular : SIN_DESTINATARIOS.elAlumnoNoEsta(v)
  if (motivo === 'losAlumnosNoEstan') return particular ? SIN_DESTINATARIOS.losAlumnosNoEstanParticular : SIN_DESTINATARIOS.losAlumnosNoEstan(v)
  if (motivo === 'seFueron') return particular ? SIN_DESTINATARIOS.seFueronParticular : SIN_DESTINATARIOS.seFueron(v)
  return particular ? SIN_DESTINATARIOS.particular : SIN_DESTINATARIOS.grupo(v)
}

/**
 * Los temas de una tarea, en su tarjeta: los primeros con su nombre corto y el
 * resto contado. Escritos enteros y separados por coma eran nueve renglones a
 * 390 px antes de llegar al botón de mandarla, que es para lo que está la
 * tarjeta. El detalle queda en `title` y para lector de pantalla.
 */
function TemasDeTarea({ temas }: { temas: string[] }) {
  const { visibles, resto, completo } = resumirTemas(temas)
  if (visibles.length === 0) return null
  const resumen = `${visibles.join(' · ')}${resto > 0 ? ` ${T.masTemas(resto)}` : ''}`
  if (resto === 0) return <p className="nota mt-1 text-texto-suave">{resumen}</p>
  // Con más temas de los que entran, el detalle se despliega: la tarjeta no repite la lista entera.
  return (
    <details className="nota mt-1 text-texto-suave">
      <summary className="cursor-pointer">{resumen}</summary>
      <p className="mt-1">{completo}</p>
    </details>
  )
}

/** El resto de las acciones de una tarea, en un menú «…»: en la tarjeta quedan «Mandar» y «Revisá y aprobá». */
function MasAccionesDeTarea({
  quiz,
  onRevisar,
  mandada,
  duplicando,
  exportando,
  onVerComoAlumno,
  onDuplicar,
  onProbar,
  onExportar,
  conPlanPago,
  onBorrar,
}: {
  quiz: { id: number; title: string }
  /** Sólo si se puede mandar sin aprobar: entonces «Revisá y aprobá» es una acción más. */
  onRevisar?: () => void
  /** C496 · Ya mandada a algún grupo: esa acción es «Editar preguntas». */
  mandada: boolean
  duplicando: boolean
  exportando: boolean
  onVerComoAlumno: () => void
  onDuplicar: () => void
  onProbar: () => void
  onExportar: (formato: 'xml' | 'gift') => void
  /** L43 · C560. */
  conPlanPago: boolean
  onBorrar: (boton: HTMLButtonElement | null) => void
}) {
  const botonRef = useRef<HTMLButtonElement>(null)
  // LS228: ninguna entrada lleva ícono (el texto queda alineado) y un texto largo se parte en dos líneas sin apretar la fila.
  const ITEM = 'min-h-11 cursor-pointer gap-3 rounded-sm px-3 py-2 cuerpo-s text-texto focus:bg-superficie-suave focus:text-texto'
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Boton ref={botonRef} variante="secundario" aria-label={T.masAria(quiz.title)}>
          <MoreHorizontal aria-hidden="true" strokeWidth={TRAZO_ICONO} />
          {T.mas}
        </Boton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72 rounded-lg border-borde-fuerte p-2">
        {onRevisar && (
          <DropdownMenuItem className={ITEM} onSelect={onRevisar}>
            {mandada ? T.editarPreguntas : T.revisar}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem className={ITEM} onSelect={onVerComoAlumno}>
          {T.verComoAlumno}
        </DropdownMenuItem>
        <DropdownMenuItem className={ITEM} disabled={duplicando} onSelect={onDuplicar}>
          {duplicando ? DUPLICAR_TAREA.duplicando : DUPLICAR_TAREA.boton}
        </DropdownMenuItem>
        <DropdownMenuItem className={ITEM} onSelect={onProbar}>
          {T.probar}
        </DropdownMenuItem>
        <DropdownMenuItem asChild className={ITEM}>
          <Link href={`/teacher/tareas/${quiz.id}/imprimir-una`} aria-label={TAREA_IMPRESA.abrirAria(quiz.title)}>
            {TAREA_IMPRESA.abrir}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className={ITEM}>
          <Link href={`/teacher/tareas/${quiz.id}/imprimir`}>{EXAMEN_IMPRESO.abrir}</Link>
        </DropdownMenuItem>
        <DropdownMenuItem className={ITEM} disabled={exportando} onSelect={() => onExportar('xml')} data-formato-moodle="xml">
          {EXPORTAR_MOODLE.boton}: {EXPORTAR_MOODLE.xml}
          {conPlanPago && <span className="nota ml-auto text-texto-suave">{EXPORTAR_MOODLE.conPlanPago}</span>}
        </DropdownMenuItem>
        <DropdownMenuItem className={ITEM} disabled={exportando} onSelect={() => onExportar('gift')} data-formato-moodle="gift">
          {EXPORTAR_MOODLE.boton}: {EXPORTAR_MOODLE.gift}
          {conPlanPago && <span className="nota ml-auto text-texto-suave">{EXPORTAR_MOODLE.conPlanPago}</span>}
        </DropdownMenuItem>
        <DropdownMenuItem className={`${ITEM} text-flojo focus:text-flojo`} onSelect={() => onBorrar(botonRef.current)}>
          {T.borrar}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
