'use client'

import { CLASES_DE_DESTACADA, useDestacar } from '@/hooks/use-destacar'
import { SEGUIR_CON_EL_CURSO, SEGUIR_CON_IMPORTAR } from '@/lib/textos'

const SIGUE = { curso: SEGUIR_CON_EL_CURSO, importar: SEGUIR_CON_IMPORTAR } as const
import { useMateriaDeEjemplo } from '@/components/docente/materia-de-ejemplo'
import { ComoFunciona } from '@/components/sistema/como-funciona'
import { etiquetaDeComplejidad } from '@/lib/area-interfaz'
import { SubjectContent } from '@/components/subject-content'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Boton } from '@/components/sistema/boton'
import { CargaFallida } from '@/components/carga-fallida'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { BookOpen, Plus, Filter, Pencil, X, AlertTriangle, FilePlus, Sparkles } from 'lucide-react'
import { TeacherSubjectWizard } from '@/components/teacher-subject-wizard'
import { Anuncio } from '@/components/sistema/anuncio'
import { Aviso } from '@/components/sistema/aviso'
import { TeacherOnboardingModal } from '@/components/teacher-onboarding-modal'
import { SUBJECT_ICON_COMPONENTS } from '@/lib/subject-icons'
import { llevarALaVista } from '@/lib/llevar-a-la-vista'
import type { TeacherProgram } from '@/lib/types'
import { ASSESSMENT_STYLE_LABELS, type PanelDocente } from '@/components/docente/use-panel-docente'
import { EsqueletoTarjetasDeMateria } from '@/components/docente/esqueletos'
import { MATERIA_DEL_INSTITUTO, contar, MIS_MATERIAS, AREA_DE_LA_MATERIA, ARMAR_TAREA, ETIQUETAS_ACCESIBLES, MIS_MATERIAS_ARMAR as MMA, MATERIA_CREADA_EN_ARMAR, TAREA_SIN_TERMINAR } from '@/lib/textos'
import Link from 'next/link'
import { rutaDeRevisarYAprobar } from '@/lib/revisa-y-aproba'
import { AreaDeLaMateria, ChipDeCaracter } from '@/components/docente/area-de-la-materia'
import { SepararTema } from '@/components/docente/separar-tema'
import { LARGO_MAXIMO_DE_TEMA } from '@/lib/temas-granulares'
import { useToast } from '@/hooks/use-toast'
import { useDetalleDelBorrado } from '@/components/docente/use-detalle-del-borrado'
import type { Modalidad } from '@/lib/modalidad'
import { PERFILES, type AreaId, type Caracter } from '@/lib/areas'
import { caracterDeLaUnidad } from '@/lib/area-del-programa'
import { useEffect, useId, useRef, useState } from 'react'
import { useAppStore } from '@/lib/store'
import { SubirPrograma, useSubirPrograma } from '@/components/docente/subir-programa-diferido'
import { esMateriaPendiente } from '@/lib/materia-pendiente'
import { etiquetaDeMateria, materiaDePrograma } from '@/lib/etiqueta-materia'

/**
 * "Mis materias": el listado de materias del docente, el armado de una tarea
 * sobre la materia elegida, y los diálogos que cuelgan de una materia (crear,
 * editar, ver el detalle, borrar, y los caminos para armar el temario).
 *
 * Los diálogos se montan siempre, esté o no a la vista la sección: el primer
 * hito del onboarding los abre desde cualquier pestaña.
 *
 * Presentación movida tal cual desde app/(app)/teacher/page.tsx. El wizard de
 * temario se rehace en el bloque 4 del rediseño.
 */
export function MisMaterias({ panel, modalidad = null }: { panel: PanelDocente; modalidad?: Modalidad | null }) {
  const idPanelDeFiltros = useId()
  // EQB15.2 · Con la revisión de una tarea recién generada en pantalla, el encabezado de Armar no se dibuja.
  const [enRevision, setEnRevision] = useState(false)
  const [preguntasCargadas, setPreguntasCargadas] = useState(false)
  // AN2: la demo ilumina la tarjeta de la materia de ejemplo, no la primera que haya.
  const ejemplos = useMateriaDeEjemplo()
  const {
    dismissOnboarding,
    selectedSubject,
    handleSubjectChange,
    activeTeacherProgram,
    handleDeleteActiveProgram,
    activeSubject,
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
    teacherPrograms,
    materiasLeidas,
    materiasAlDia,
    materiasConError,
    reintentarMaterias,
    teacherProgramFilters,
    teacherSection,
    teacherQuizzes,
    seccionDeLaBarra,
    addTeacherProgram,
    updateTeacherProgram,
    setTeacherProgramFilters,
    setTeacherSection,
  } = panel

  // Ronda T · A3: cambiar el área o el carácter de una unidad, sin abrir la edición.
  const { toast } = useToast()
  // L43 · C553: la cuenta se pide recién al abrir el diálogo.
  const detalleDelBorrado = useDetalleDelBorrado(showDeleteDialog ? (activeTeacherProgram?.id ?? null) : null, modalidad)
  const [guardandoArea, setGuardandoArea] = useState(false)
  // El botón de la tarjeta que abrió un diálogo: al cerrarlo, el foco vuelve ahí y no al principio de la página.
  const disparador = useRef<HTMLElement | null>(null)
  const tituloDelDetalle = useRef<HTMLHeadingElement | null>(null)
  const devolverElFoco = (event: Event) => {
    const boton = disparador.current
    if (!boton || !boton.isConnected) return
    event.preventDefault()
    boton.focus()
  }
  // AE3: la materia sin programa cuyo temario se está subiendo.
  const subirPrograma = useSubirPrograma()
  const guardarArea = async (programId: number, cambio: { area: AreaId } | { unidadId: string; caracter: Caracter }) => {
    setGuardandoArea(true)
    try {
      const res = await fetch(`/api/teacher/programs/${programId}/area`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cambio),
      })
      if (!res.ok) throw new Error(String(res.status))
      const data = await res.json()
      updateTeacherProgram(programId, { pedagogyProfile: data.pedagogyProfile, units: data.units })
      toast({ title: AREA_DE_LA_MATERIA.guardado })
    } catch {
      toast({ title: AREA_DE_LA_MATERIA.noSeGuardo })
    } finally {
      setGuardandoArea(false)
    }
  }

  /**
   * `showCreateQuizAction` is on inside "Mis materias": starting a quiz used to
   * mean jumping to a separate section and picking the materia all over again,
   * so the action now lives on the materia itself.
   */
  // BD15: dos materias con el mismo nombre se distinguen por nivel y año (helper de BD7) en el título, el aria-label y el encabezado.
  const materiasConNivel = teacherPrograms.map(materiaDePrograma)

  // BM2h: «Materia creada» es un aviso flotante que puede quedar fuera de la vista; cuando la tarjeta nueva ya está dibujada se la lleva a la vista.
  const [materiaNuevaId, setMateriaNuevaId] = useState<TeacherProgram['id'] | null>(null)
  // EQB23.3 · La primera materia creada desde Armar la deja elegida ahí mismo: se vuelve arriba, el foco va al título y un
  // aviso dice qué sigue (no hay tarjeta que llevar a la vista). Se va con «Entendido», al cambiar de materia o de sección.
  const [avisoDeMateria, setAvisoDeMateria] = useState<TeacherProgram['id'] | null>(null)
  const creadaEnArmar = useRef(false)
  const tituloDeArmar = useRef<HTMLHeadingElement | null>(null)
  if (avisoDeMateria !== null && teacherSection !== 'crear') setAvisoDeMateria(null)
  // C507 · Los filtros que viajan en la lectura de materias (`mode` es de las tareas: no esconde ninguna).
  const { name, level, degree, createdAfter } = teacherProgramFilters
  const hayFiltro = Boolean(name || level || degree || createdAfter)
  // Cuántas materias hay de verdad (como C504): sin la cuenta del store, la lista solo vale si no está filtrada.
  const cuentaDelStore = useAppStore((s) => s.materiasDelDocente)
  const cuantasSinFiltros = cuentaDelStore ?? (hayFiltro ? null : teacherPrograms.length)
  // EQB26.2 · Ahí el aviso fijo ya lo dice: el asistente no suma el flotante, que a 390 tapa las unidades.
  const esLaPrimeraDesdeArmar = teacherSection === 'crear' && cuantasSinFiltros === 0
  // EQD7.2 · La materia que se creó viniendo de «Crear curso» o de importar: se ofrece seguir con eso.
  const [seguirDespues, setSeguirDespues] = useState<{ a: 'curso' | 'importar'; materiaId: TeacherProgram['id'] } | null>(null)
  function alCrearMateria(program: TeacherProgram) {
    addTeacherProgram(program)
    if (despuesDeCrear) {
      setSeguirDespues({ a: despuesDeCrear, materiaId: program.id })
      setDespuesDeCrear?.(null)
    }
    if (esLaPrimeraDesdeArmar) {
      creadaEnArmar.current = true
      setAvisoDeMateria(program.id)
    } else setMateriaNuevaId(program.id)
  }
  // Al cerrarse el asistente (ya no hay capa encima), en vez de devolver el foco a un botón que ya no está.
  function alCerrarElAsistente(event: Event) {
    if (!creadaEnArmar.current) return
    creadaEnArmar.current = false
    const titulo = tituloDeArmar.current
    if (!titulo) return
    event.preventDefault()
    window.scrollTo({ top: 0, behavior: 'auto' })
    titulo.focus({ preventScroll: true })
  }
  const conAvisoDeMateria = avisoDeMateria !== null && teacherSection === 'crear' && selectedSubject?.programId === avisoDeMateria
  // EQB29.3 (H11) · Lo que quedó sin terminar se avisa en Armar (con la tarea en revisión a la vista, no).
  const sinTerminar = teacherQuizzes?.find((q) => q.borrador)
  const conAvisoDeTarea = teacherSection === 'crear' && !enRevision && Boolean(sinTerminar)
  useEffect(() => {
    if (!materiaNuevaId) return
    let intentos = 0
    let cuadro = 0
    const buscar = () => {
      // El asistente tarda en cerrarse: se reintenta unos cuadros hasta que la tarjeta esté en el DOM.
      if (llevarALaVista(`[data-materia-id="${materiaNuevaId}"]`) || ++intentos >= 30) {
        setMateriaNuevaId(null)
        return
      }
      cuadro = window.requestAnimationFrame(buscar)
    }
    cuadro = window.requestAnimationFrame(buscar)
    return () => window.cancelAnimationFrame(cuadro)
  }, [materiaNuevaId])
  // EQD8.2 · La materia que se buscó: sin filtros que la escondan, con el foco y marcada.
  const todasLasMaterias = teacherSection === 'materias' && materiasAlDia && !showOnlyMySubjects && !Object.values(teacherProgramFilters).some(Boolean)
  const destacada = useDestacar('data-materia-id', 'materias', `${teacherSection}|${teacherPrograms.map((p) => p.id).join()}`, todasLasMaterias)
  function vaciarLosFiltros() {
    setTeacherProgramFilters({ name: '', level: '', degree: '', mode: '', createdAfter: '' })
    setShowOnlyMySubjects(false)
  }
  const sacarFiltros = useRef(() => {})
  useEffect(() => {
    sacarFiltros.current = vaciarLosFiltros
  })
  useEffect(() => {
    if (destacada) sacarFiltros.current()
  }, [destacada])
  const etiquetaDe = (program: TeacherProgram) => etiquetaDeMateria(materiaDePrograma(program), materiasConNivel)

  // C507 · El botón desaparece al sacar los filtros: el foco va al título de la sección.
  const tituloDeLaLista = useRef<HTMLHeadingElement | null>(null)
  const focoPendiente = useRef(false)
  function sacarLosFiltrosConElFoco() {
    vaciarLosFiltros()
    tituloDeLaLista.current?.focus()
    focoPendiente.current = true
  }
  // En «Armar» con una sola materia, al llegar la lista se elige sola y ese título se va: el foco pasa al nuevo.
  useEffect(() => {
    if (!focoPendiente.current || teacherPrograms.length === 0) return
    focoPendiente.current = false
    if (document.activeElement === document.body) tituloDeArmar.current?.focus()
  }, [teacherPrograms.length])
  // Recién sacados los filtros, la lista vacía es todavía la filtrada: no se afirma que no haya materias.
  const leyendoMaterias = teacherPrograms.length === 0 && (!materiasLeidas || (!hayFiltro && materiasAlDia === false))
  const sinMaterias = hayFiltro ? (
    <EstadoVacio
      titulo={MIS_MATERIAS.sinResultados.titulo}
      accion={<Boton variante="secundario" onClick={sacarLosFiltrosConElFoco}>{MIS_MATERIAS.sinResultados.sacar}</Boton>}
    />
  ) : (
    <EstadoVacio
      titulo={MIS_MATERIAS.vacio.titulo}
      detalle={MIS_MATERIAS.vacio.detalle}
      accion={<Boton onClick={() => setShowCreateWizard(true)}>{MIS_MATERIAS.vacio.crear}</Boton>}
    />
  )

  const renderTeacherProgramCard = (
    program: TeacherProgram,
    { showCreateQuizAction = false, alClic = 'detalle' }: { showCreateQuizAction?: boolean; alClic?: 'detalle' | 'elegir' } = {},
  ) => {
    const subjectId = `teacher-${program.id}`
    const isSelected = activeSubject === subjectId
    const Icon = SUBJECT_ICON_COMPONENTS[program.iconName] ?? BookOpen
    // Programs created before the wizard have no nivel/grado — stage 2 needs
    // both to match a classroom, so nudge the teacher to fill them in.
    const needsLevelData = !program.nivel || !program.grado
    // AE3: una materia sin unidades no puede armar tareas hasta que se suba el programa.
    const sinPrograma = esMateriaPendiente(program.units)
    const idExplicacion = `sin-programa-${program.id}`

    return (
      <Card
        key={program.id}
        data-materia-id={program.id}
        className={`${CLASES_DE_DESTACADA} relative w-full min-h-[170px] gap-0 rounded-lg border p-4 shadow-none transition-colors ${isSelected ? 'border-accion bg-accion-tenue' : 'border-borde bg-superficie-tarjeta hover:border-borde-fuerte'}`}
      >
        {/* AF3: la tarjeta es un botón de verdad que la cubre (teclado y lector
            de pantalla); los botones de adentro van encima, sin anidarse.
            En «Mis materias» UN clic (o Enter) abre el detalle; en el selector
            de «Crear» elegir la materia es el clic (y conserva aria-pressed). */}
        <button
          type="button"
          data-recorrido={ejemplos?.ejemplos?.some((e) => e.materiaId === program.id) ? 'materia' : undefined}
          className="absolute inset-0 z-0 cursor-pointer rounded-[inherit] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
          {...(alClic === 'elegir' ? { 'aria-pressed': isSelected } : { 'aria-haspopup': 'dialog' as const })}
          aria-label={alClic === 'elegir' ? MIS_MATERIAS.elegir(etiquetaDe(program)) : MIS_MATERIAS.verDetalle(etiquetaDe(program))}
          aria-describedby={sinPrograma ? idExplicacion : undefined}
          onClick={(event) => {
            event.stopPropagation()
            disparador.current = event.currentTarget
            handleSubjectChange(subjectId)
            if (alClic === 'detalle') setShowDetailDialog(true)
          }}
        />
        {/* AQ4: con el detalle abierto por la tarjeta, el lápiz y la X quedan fuera del orden de Tab (cuatro paradas por tarjeta cansaban):
            con el teclado se llega a «Editar materia» y «Eliminar materia» desde el detalle; con el mouse y el dedo siguen ahí.
        El lápiz y la X van ADENTRO de la tarjeta, en sus esquinas. Estaban
            colgados afuera (-top-3 / -left-3) y pisaban el título de la sección
            y la tarjeta de arriba. Siguen midiendo 44 px, que es el mínimo
            táctil; el ícono de la materia va centrado y no los toca. */}
        {/* L48-6 (J3): la del curso del instituto no se edita. */}
        {!program.delInstituto && (
          <button
            type="button"
            className="absolute left-1 top-1 z-10 flex size-11 items-center justify-center rounded-md border border-transparent text-texto-suave hover:border-borde-fuerte hover:text-texto focus-visible:outline focus-visible:outline-2 focus-visible:outline-foco"
            onClick={(event) => {
              event.stopPropagation()
              disparador.current = event.currentTarget
              handleSubjectChange(subjectId)
              setShowEditWizard(true)
            }}
            aria-label={MIS_MATERIAS.editar(etiquetaDe(program))}
            {...(alClic === 'detalle' ? { tabIndex: -1 } : {})}
          >
            <Pencil className="w-4 h-4" />
          </button>
        )}
        {/* L51 (J3): ni se borra (se llevaría el grupo de tareas con sus alumnos). */}
        {!program.delInstituto && (
          <button
            type="button"
            className="absolute right-1 top-1 z-10 flex size-11 items-center justify-center rounded-md border border-transparent text-texto-suave hover:border-borde-fuerte hover:text-texto focus-visible:outline focus-visible:outline-2 focus-visible:outline-foco"
            onClick={(event) => {
              event.stopPropagation()
              disparador.current = event.currentTarget
              handleSubjectChange(subjectId)
              setShowDeleteDialog(true)
            }}
            aria-label={MIS_MATERIAS.eliminar(etiquetaDe(program))}
            {...(alClic === 'detalle' ? { tabIndex: -1 } : {})}
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="pointer-events-none relative flex flex-col items-center text-center gap-2 pt-1 [&_button]:pointer-events-auto [&_button]:relative [&_button]:z-10">
          <div className="size-11 rounded-md bg-superficie-suave text-accion flex items-center justify-center">
            <Icon className="w-5 h-5" />
          </div>
          <p className="font-semibold leading-snug whitespace-normal break-words cuerpo w-full px-1">
            {alClic === 'elegir' ? etiquetaDe(program) : program.subjectName}
          </p>
          {program.delInstituto && <Badge variant="outline">{MATERIA_DEL_INSTITUTO.chip}</Badge>}
          {needsLevelData && !program.delInstituto ? (
            <button
              type="button"
              className="inline-flex min-h-11 items-center gap-1 nota font-semibold text-flojo bg-flojo-fondo rounded-sm px-2"
              onClick={(event) => {
                event.stopPropagation()
                handleSubjectChange(subjectId)
                setShowEditWizard(true)
              }}
            >
              <AlertTriangle className="w-3 h-3" />
              {MIS_MATERIAS.completarNivelYAnio}
            </button>
          ) : (
            <p className="nota text-texto-suave">
              {[program.nivel, program.grado].filter(Boolean).join(' · ')}
            </p>
          )}
          {sinPrograma ? (
            <span className="inline-flex min-h-6 items-center rounded-sm bg-flojo-fondo px-2 nota font-semibold text-flojo">
              {MIS_MATERIAS.sinPrograma}
            </span>
          ) : (
            <p className="nota text-texto-suave">{contar(program.units.length, 'unidad', 'unidades')}</p>
          )}
          {program.pedagogyProfile?.area && !sinPrograma && (
            <p className="nota text-texto-suave" data-area={program.pedagogyProfile.area}>
              {PERFILES[program.pedagogyProfile.area]?.nombre}
            </p>
          )}

          {sinPrograma && (
            <>
              <p id={idExplicacion} className="nota text-texto-suave">
                {MIS_MATERIAS.sinProgramaExplicacion}
              </p>
              <Boton
                variante="secundario"
                data-recorrido="temario"
                className="relative z-10 mt-1 w-full"
                {...subirPrograma.botonProps(program.id)}
                onClick={(event) => {
                  event.stopPropagation()
                  subirPrograma.abrir(program.id)
                }}
              >
                <FilePlus className="w-3.5 h-3.5 mr-1.5" />
                {MIS_MATERIAS.subirPrograma}
              </Boton>
            </>
          )}

          {showCreateQuizAction && !sinPrograma && (
            <Boton
              variante="secundario"
              className="mt-1 w-full"
              onClick={(event) => {
                event.stopPropagation()
                handleSubjectChange(subjectId)
                setTeacherSection('crear')
              }}
            >
              <FilePlus className="w-3.5 h-3.5 mr-1.5" />
              {MIS_MATERIAS.crearCuestionario}
            </Boton>
          )}
        </div>
      </Card>
    )
  }

  return (
    <>
        {teacherSection === 'materias' && (
          <Card className="p-4 rounded-lg border border-borde bg-superficie-tarjeta space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={() => setShowCreateWizard(true)} className="min-h-11 h-auto whitespace-normal rounded-lg font-bold" data-recorrido={cuantasSinFiltros === 0 ? 'temario' : 'crear-materia'}>
                <Plus className="w-4 h-4 mr-2" />
                {MIS_MATERIAS.crearMateria}
              </Button>
              <Button
                variant={showFilters ? 'default' : 'outline'}
                className="min-h-11 h-auto whitespace-normal"
                onClick={() => setShowFilters((prev) => !prev)}
                aria-expanded={showFilters}
                aria-controls={showFilters ? idPanelDeFiltros : undefined}
              >
                <Filter className="w-4 h-4 mr-2" />
                {MIS_MATERIAS.filtros}
              </Button>
            </div>

            {showFilters && (
              <div id={idPanelDeFiltros} className="space-y-3">
                <Button
                  variant={showOnlyMySubjects ? 'default' : 'outline'}
                  className="min-h-11 h-auto whitespace-normal"
                  onClick={() => setShowOnlyMySubjects((prev) => !prev)}
                >
                  {MMA.soloMisMaterias}
                </Button>
                <div className="grid sm:grid-cols-2 gap-2">
                  <input autoComplete="off"
                    className="h-11 rounded-md border border-borde-control bg-superficie-tarjeta px-3 cuerpo-s text-texto"
                    placeholder={ETIQUETAS_ACCESIBLES.filtrosDeMaterias.nombre}
                    aria-label={ETIQUETAS_ACCESIBLES.filtrosDeMaterias.nombre}
                    value={teacherProgramFilters.name}
                    onChange={(event) => setTeacherProgramFilters({ name: event.target.value })}
                  />
                  <input autoComplete="off"
                    className="h-11 rounded-md border border-borde-control bg-superficie-tarjeta px-3 cuerpo-s text-texto"
                    placeholder={ETIQUETAS_ACCESIBLES.filtrosDeMaterias.nivel}
                    aria-label={ETIQUETAS_ACCESIBLES.filtrosDeMaterias.nivel}
                    value={teacherProgramFilters.level}
                    onChange={(event) => setTeacherProgramFilters({ level: event.target.value })}
                  />
                  <input autoComplete="off"
                    className="h-11 rounded-md border border-borde-control bg-superficie-tarjeta px-3 cuerpo-s text-texto"
                    placeholder={ETIQUETAS_ACCESIBLES.filtrosDeMaterias.carrera}
                    aria-label={ETIQUETAS_ACCESIBLES.filtrosDeMaterias.carrera}
                    value={teacherProgramFilters.degree}
                    onChange={(event) => setTeacherProgramFilters({ degree: event.target.value })}
                  />
                  <select
                    className="h-11 rounded-md border border-borde-control bg-superficie-tarjeta px-3 cuerpo-s text-texto"
                    aria-label={ETIQUETAS_ACCESIBLES.filtrosDeMaterias.tipoDePreguntas}
                    value={teacherProgramFilters.mode}
                    onChange={(event) => setTeacherProgramFilters({ mode: event.target.value as '' | 'teorico' | 'practico' | 'mixto' })}
                  >
                    <option value="">{MMA.tipoDePreguntasTodos}</option>
                    <option value="teorico">{MMA.teoria}</option>
                    <option value="practico">{MMA.ejercicios}</option>
                    <option value="mixto">{MMA.teoriaYEjercicios}</option>
                  </select>
                  <input
                    className="h-11 rounded-md border border-borde-control bg-superficie-tarjeta px-3 cuerpo-s text-texto sm:col-span-2"
                    type="date"
                    aria-label={ETIQUETAS_ACCESIBLES.filtrosDeMaterias.creadasDesde}
                    value={teacherProgramFilters.createdAfter}
                    onChange={(event) => setTeacherProgramFilters({ createdAfter: event.target.value })}
                  />
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                {/* P8: el título de la sección es el h1 de la página (axe, page-has-heading-one). */}
                <div className="flex items-center gap-1">
                  <h1 ref={tituloDeLaLista} tabIndex={-1} className="cuerpo-s font-bold uppercase tracking-wider text-texto-suave rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco">{MMA.misMaterias}</h1>
                  <ComoFunciona guia="cargar-el-programa" soloIcono />
                </div>
                <Button variant="ghost" size="sm" onClick={() => setShowOnboardingModal(true)} className="text-xs min-h-11 h-auto whitespace-normal text-texto hover:text-texto hover:bg-accion-tenue">
                  <Sparkles className="w-3.5 h-3.5 mr-1" />
                  {MMA.ayudaParaCrear}
                </Button>
              </div>
              {/* "Todavía no cargaste materias" es un hecho: no se dice hasta
                  que la primera lectura terminó. Mientras tanto, el esqueleto. */}
              {leyendoMaterias ? (
                <EsqueletoTarjetasDeMateria />
              ) : (
                <>
                  {teacherPrograms.length === 0 && materiasConError && (
                    <CargaFallida que={MIS_MATERIAS.queCargamos} onReintentar={reintentarMaterias} />
                  )}
                  {teacherPrograms.length === 0 && !materiasConError && sinMaterias}
                  {/* LS422 · Las materias se leen como lista (`role="list"` explícito: Safari pierde el rol con `list-style: none`). */}
                  <ul role="list" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {teacherPrograms.map((program) => <li key={program.id} className="grid grid-cols-1">{renderTeacherProgramCard(program, { showCreateQuizAction: true })}</li>)}
                  </ul>
                </>
              )}
            </div>
          </Card>
        )}

        {/* EQB26.2b · Sin el toast, esta región (siempre montada) es la que anuncia «Materia creada» al lector de pantalla. */}
        {/* EQD7.2 · Venía de «Crear curso»: se ofrece seguir. La región está siempre montada, así se anuncia. */}
        <div role="status" className="empty:sr-only" data-seguir-con-el-curso>
          {seguirDespues && (
            <div className="flex flex-wrap items-center gap-2 rounded-md border border-accion-tenue-borde bg-accion-tenue p-4">
              <p className="cuerpo-s w-full text-texto">{SIGUE[seguirDespues.a].texto}</p>
              <Boton asChild>
                <Link href={seguirDespues.a === 'curso' ? `/teacher?seccion=alumnos&vista=grupos&crear=grupo&materia=${seguirDespues.materiaId}` : '/teacher/importar'} onClick={() => setSeguirDespues(null)}>
                  {SIGUE[seguirDespues.a].seguir}
                </Link>
              </Boton>
              <Boton variante="secundario" onClick={() => setSeguirDespues(null)}>
                {SIGUE[seguirDespues.a].despues}
              </Boton>
            </div>
          )}
        </div>
        <p role="status" className="sr-only" data-anuncio-materia-creada>
          {conAvisoDeMateria ? MATERIA_CREADA_EN_ARMAR.texto : ''}
        </p>
        <Aviso
          visible={conAvisoDeMateria}
          etiqueta={MATERIA_CREADA_EN_ARMAR.etiqueta}
          accion={
            <Boton
              variante="secundario"
              onClick={() => {
                setAvisoDeMateria(null)
                tituloDeArmar.current?.focus()
              }}
            >
              {MATERIA_CREADA_EN_ARMAR.entendido}
            </Boton>
          }
        >
          <p className="cuerpo-s font-semibold text-texto">{MATERIA_CREADA_EN_ARMAR.texto}</p>
        </Aviso>

        {/* EQB31.1 · El aviso se monta con su texto: lo anuncia esta región, que ya estaba. */}
        <Anuncio texto={conAvisoDeTarea && TAREA_SIN_TERMINAR.texto} data-anuncio-tarea-sin-terminar="" />
        <Aviso
          visible={conAvisoDeTarea}
          etiqueta={TAREA_SIN_TERMINAR.etiqueta}
          accion={
            sinTerminar && (
              <Boton asChild variante="secundario">
                <Link
                  href={rutaDeRevisarYAprobar(sinTerminar.id)}
                  // Con la URL ya en Tareas (la pestaña «Armar» no la cambia), la sección hay que cambiarla acá.
                  onClick={() => {
                    if (seccionDeLaBarra === 'tareas') setTeacherSection('cuestionarios')
                  }}
                >
                  {TAREA_SIN_TERMINAR.seguir}
                </Link>
              </Boton>
            )
          }
        >
          <p aria-hidden="true" className="cuerpo-s font-semibold text-texto">{TAREA_SIN_TERMINAR.texto}</p>
        </Aviso>

        {teacherSection === 'crear' && (
          <Card className="p-4 rounded-lg border border-borde bg-superficie-tarjeta space-y-4">
            {/* Arriving from a materia's own "Crear tarea" button means
                the materia is already picked — showing the picker again would
                be the extra step this was meant to remove. */}
            {!selectedSubject && (
              <div className="space-y-3">
                {/* EQB9.4 · Con la lectura caída no se pide «Elegí una materia» (no hay salida): queda solo el error, con un título para quien lee con lector. */}
                {materiasLeidas && teacherPrograms.length === 0 && materiasConError ? (
                  <h1 className="sr-only">{MMA.misMaterias}</h1>
                ) : (
                  <>
                    <h1 ref={tituloDeLaLista} tabIndex={-1} className="titulo-m rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco">{MMA.elegiUnaMateria}</h1>
                    <p className="cuerpo-s text-texto-suave">{MMA.elegiUnaDeTusMaterias}</p>
                  </>
                )}

                {/* Como en la lista: «todavía no cargaste» es un hecho recién cuando terminó la lectura. */}
                {materiasLeidas && teacherPrograms.length === 0 && materiasConError && (
                  <CargaFallida que={MIS_MATERIAS.queCargamos} onReintentar={reintentarMaterias} />
                )}
                {!leyendoMaterias && teacherPrograms.length === 0 && !materiasConError && sinMaterias}

                {teacherPrograms.length > 0 && (
                  <ul role="list" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {teacherPrograms.map((program) => <li key={program.id} className="grid grid-cols-1">{renderTeacherProgramCard(program, { alClic: 'elegir' })}</li>)}
                  </ul>
                )}
              </div>
            )}

            {selectedSubject && (
              <div className="space-y-3">
                {enRevision ? (
                  // La revisión trae su propio título (h2); queda el h1 de la página para quien lee con lector.
                  <h1 className="sr-only">{ARMAR_TAREA.pasoTemas}</h1>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h1 ref={tituloDeArmar} tabIndex={-1} className="titulo-m break-words rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco">{ARMAR_TAREA.pasoTemas}</h1>
                      <p className="cuerpo-s text-texto-suave">{preguntasCargadas ? MMA.revisaLoCargado : MMA.elegiLosTemas}</p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="min-h-11 rounded-lg px-4"
                      onClick={() => {
                        setAvisoDeMateria(null)
                        handleSubjectChange(null)
                      }}
                    >
                      {MMA.cambiarMateria}
                    </Button>
                  </div>
                )}
                {esMateriaPendiente(selectedSubject.units) ? (
                  <div className="space-y-2">
                    <p className="cuerpo-s text-texto-suave">{MIS_MATERIAS.sinProgramaExplicacion}</p>
                    {selectedSubject.programId && (
                      <Button {...subirPrograma.botonProps(selectedSubject.programId ?? null)} onClick={() => subirPrograma.abrir(selectedSubject.programId ?? null)}>{MIS_MATERIAS.subirPrograma}</Button>
                    )}
                  </div>
                ) : (
                  <SubjectContent subject={selectedSubject} etiqueta={activeTeacherProgram ? etiquetaDe(activeTeacherProgram) : undefined} alRevisar={setEnRevision} alCargarPreguntas={setPreguntasCargadas} />
                )}
              </div>
            )}
          </Card>
        )}

      <SubirPrograma
        {...subirPrograma.dialogoProps}
        programa={teacherPrograms.find((p) => p.id === subirPrograma.subiendo) ?? null}
      />

      <TeacherSubjectWizard
        open={showCreateWizard}
        onOpenChange={(open) => {
          setShowCreateWizard(open)
          if (!open) setInitialWizardPath(null)
        }}
        onProgramCreated={alCrearMateria}
        onCloseAutoFocus={alCerrarElAsistente}
        sinAvisoAlCrear={esLaPrimeraDesdeArmar}
        initialPath={initialWizardPath}
      />

      <TeacherSubjectWizard
        open={showEditWizard}
        onOpenChange={setShowEditWizard}
        onProgramCreated={addTeacherProgram}
        onProgramUpdated={(program) => updateTeacherProgram(program.id, program)}
        programToEdit={activeTeacherProgram}
        onCloseAutoFocus={devolverElFoco}
      />

      <Dialog open={showDetailDialog} onOpenChange={setShowDetailDialog}>
        <DialogContent
          className="max-w-2xl max-h-[85vh] overflow-y-auto"
          // Al abrir, el foco va al título (no a «Cambiar»); al cerrar, vuelve a la tarjeta que lo abrió.
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            tituloDelDetalle.current?.focus()
          }}
          onCloseAutoFocus={devolverElFoco}
        >
          {activeTeacherProgram && (
            <>
              <DialogHeader>
                <DialogTitle ref={tituloDelDetalle} tabIndex={-1} className="outline-none">
                  {activeTeacherProgram.subjectName}
                </DialogTitle>
                <DialogDescription>
                  {activeTeacherProgram.nivel ?? MMA.sinNivel} · {activeTeacherProgram.grado ?? MMA.sinAnio}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                {activeTeacherProgram.delInstituto && (
                  <div className="space-y-1">
                    <Badge variant="outline">{MATERIA_DEL_INSTITUTO.chip}</Badge>
                    <p className="cuerpo-s text-texto-suave">{MATERIA_DEL_INSTITUTO.noSeEdita}</p>
                  </div>
                )}
                {!activeTeacherProgram.delInstituto && activeTeacherProgram.pedagogyProfile.area && (
                  <AreaDeLaMateria
                    area={activeTeacherProgram.pedagogyProfile.area}
                    confianza={activeTeacherProgram.pedagogyProfile.areaConfianza}
                    origen={activeTeacherProgram.pedagogyProfile.areaOrigen}
                    deshabilitado={guardandoArea}
                    onCambiar={(area) => guardarArea(activeTeacherProgram.id, { area })}
                  />
                )}
                <div className="grid sm:grid-cols-3 gap-3 cuerpo-s">
                  <div className="rounded-lg border border-borde p-3">
                    <p className="nota text-texto-suave">{MMA.complejidad}</p>
                    <p className="font-semibold">{etiquetaDeComplejidad(activeTeacherProgram.pedagogyProfile.complexity) || MMA.noEspecificado}</p>
                  </div>
                  <div className="rounded-lg border border-borde p-3">
                    <p className="nota text-texto-suave">{MMA.enfoque}</p>
                    <p className="font-semibold">
                      {ASSESSMENT_STYLE_LABELS[activeTeacherProgram.pedagogyProfile.assessmentStyle] ||
                        activeTeacherProgram.pedagogyProfile.assessmentStyle ||
                        MMA.noEspecificado}
                    </p>
                  </div>
                  <div className="rounded-lg border border-borde p-3">
                    <p className="nota text-texto-suave">{MMA.unidades}</p>
                    <p className="font-semibold">{contar(activeTeacherProgram.units.length, 'unidad', 'unidades')}</p>
                  </div>
                </div>

                {activeTeacherProgram.pedagogyProfile.methodology && (
                  <div className="space-y-1">
                    <p className="nota font-semibold text-texto-suave">{MMA.metodologia}</p>
                    <p className="cuerpo-s">{activeTeacherProgram.pedagogyProfile.methodology}</p>
                  </div>
                )}

                <div className="space-y-2">
                  <p className="nota font-semibold text-texto-suave">{MMA.temarioCompleto}</p>
                  {activeTeacherProgram.units.length === 0 && <p className="cuerpo-s text-texto-suave">{MIS_MATERIAS.temarioVacio}</p>}
                  {activeTeacherProgram.units.map((unit, index) => (
                    <div key={unit.id} className="rounded-lg border border-borde p-3 space-y-2">
                      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                        <p className="min-w-0 flex-1 break-words font-semibold cuerpo-s">
                          {index + 1}. {unit.name}
                        </p>
                        {!activeTeacherProgram.delInstituto && activeTeacherProgram.pedagogyProfile.area && (
                          <ChipDeCaracter
                            unidad={unit.name}
                            caracter={caracterDeLaUnidad(unit, activeTeacherProgram.pedagogyProfile.area)}
                            deshabilitado={guardandoArea}
                            onCambiar={(caracter) => guardarArea(activeTeacherProgram.id, { unidadId: unit.id, caracter })}
                          />
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {unit.topics.map((topic) => (
                          <span key={topic.id} className="inline-flex max-w-full flex-col gap-0.5">
                            <Badge variant={topic.origin === 'curriculum' ? 'secondary' : 'outline'} className="max-w-full whitespace-normal break-words text-left text-xs">
                              {topic.name}
                            </Badge>
                            {/* D2: un tema largo se puede separar, revisando la propuesta antes de guardar. */}
                            {!activeTeacherProgram.delInstituto && topic.name.replace(/\s+/g, ' ').trim().length > LARGO_MAXIMO_DE_TEMA && (
                              <SepararTema
                                programId={activeTeacherProgram.id}
                                unidadId={unit.id}
                                tema={topic}
                                onGuardado={(units) => updateTeacherProgram(activeTeacherProgram.id, { units })}
                              />
                            )}
                          </span>
                        ))}
                        {unit.topics.length === 0 && (
                          <p className="nota text-texto-suave">{MMA.sinTemas}</p>
                        )}
                      </div>
                    </div>
                  ))}
                  {activeTeacherProgram.units.length === 0 && (
                    <p className="cuerpo-s text-texto-suave">{MMA.sinUnidades}</p>
                  )}
                </div>
              </div>

              {!activeTeacherProgram.delInstituto && (
                <div className="flex items-center justify-end gap-2 border-t pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11"
                    onClick={() => {
                      setShowDetailDialog(false)
                      setShowEditWizard(true)
                    }}
                  >
                    {MIS_MATERIAS.editarMateria}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11"
                    onClick={() => {
                      setShowDetailDialog(false)
                      setShowDeleteDialog(true)
                    }}
                  >
                    {MIS_MATERIAS.eliminarMateria}
                  </Button>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* LS444 · Borrar una materia no se deshace: nombra la materia y el foco empieza en «No borrar». */}
      <ConfirmarAccion
        abierto={showDeleteDialog}
        titulo={MIS_MATERIAS.borrarDialogo.titulo(activeTeacherProgram?.subjectName ?? '')}
        detalle={detalleDelBorrado}
        textoConfirmar={MIS_MATERIAS.borrarDialogo.confirmar}
        textoCancelar={MIS_MATERIAS.borrarDialogo.cancelar}
        alCancelar={() => setShowDeleteDialog(false)}
        alConfirmar={() => void handleDeleteActiveProgram()}
        alCerrarFoco={devolverElFoco}
      />

      <TeacherOnboardingModal
        open={showOnboardingModal}
        onOpenChange={(next) => {
          if (next) setShowOnboardingModal(true)
          else dismissOnboarding()
        }}
        onSelectPath={(path) => {
          dismissOnboarding()
          setInitialWizardPath(path)
          setShowCreateWizard(true)
        }}
      />
    </>
  )
}
