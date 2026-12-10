'use client'

import { Cargando } from '@/components/sistema/cargando'
import { pedirJson } from '@/lib/pedir-json'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useUltimo } from '@/hooks/use-ultimo'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { Check } from 'lucide-react'
import { useReducedMotion } from 'framer-motion'
import { DEFAULT_JURISDICTION } from '@/lib/curriculum-config'
import { normalizeTopicKey } from '@/components/temario/clave-de-tema'
import { PasoNivel } from '@/components/temario/paso-nivel'
import { PasoMateria } from '@/components/temario/paso-materia'
import { PasoTemario } from '@/components/temario/paso-temario'
import { PasoComoDas } from '@/components/temario/paso-como-das'
import { PanelTemario } from '@/components/temario/panel-temario'
import { SeccionPlanOficial } from '@/components/temario/seccion-plan-oficial'
import { SeccionTemasPropios } from '@/components/temario/seccion-temas-propios'
import { Boton } from '@/components/sistema/boton'
import { esMateriaPendiente, METODOLOGIA_PENDIENTE } from '@/lib/materia-pendiente'
import { ProgramFileImport, type AreaSugerida, type ProgramSourceMeta } from '@/components/program-file-import'
import { AreaDeLaMateria } from '@/components/docente/area-de-la-materia'
import { CambiarDeCamino, EnfocarAlMontar, PlanConCambio, PreguntaArchivo } from '@/components/temario/pregunta-archivo'
import {
  PASO,
  gradoAPrecargar,
  ordenDePasos,
  pasoVecino,
  pendienteDeAjustes,
  puedeLlegarA,
  vistaDelTemario,
  bloqueoParaLaVista,
  type NivelSugerido,
  type PasoId,
  type RespuestaArchivo,
} from '@/lib/wizard-temario'
import { SUBIR_PROGRAMA, WIZARD_TEMARIO, contar, ERRORES } from '@/lib/textos'
import { textoDelError } from '@/lib/mensaje-de-error'
import type {
  Nivel,
  PedagogyProfile,
  ProgramCreatedFrom,
  ProgramUnit,
  SubjectColorName,
  SubjectIconName,
  TeacherProgram,
} from '@/lib/types'

interface TeacherSubjectWizardProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onProgramCreated: (program: TeacherProgram) => void
  onProgramUpdated?: (program: TeacherProgram) => void
  programToEdit?: TeacherProgram | null
  initialPath?: 'import' | 'curriculum' | 'manual' | null
  /** Al cerrarse, quien lo abrió puede decidir adónde va el foco (por ejemplo, de vuelta al botón que lo abrió). */
  onCloseAutoFocus?: (event: Event) => void
}

interface CurriculumAxis {
  eje: string
  temas: string[]
}

// Los pasos se identifican por su contenido (1 = nivel y año, 2 = materia,
// 3 = temario, 4 = cómo das la materia), no por su posición: el ORDEN en que
// aparecen depende de cómo se arma el temario. Ver lib/wizard-temario.ts.
type StepId = PasoId

const STEP_LABEL: Record<StepId, string> = WIZARD_TEMARIO.pasos
const A = WIZARD_TEMARIO.avisos
const B = WIZARD_TEMARIO.bloqueos
const P = WIZARD_TEMARIO.pregunta
const BLOQUEO_DE_AJUSTES = { carrera: B.carrera, complejidad: B.complejidad, ninguno: null } as const

/**
 * The methodology used to ship prefilled with a generic sentence, so every
 * materia ended up telling the AI the same thing and no teacher ever noticed
 * the field. It is now asked for explicitly — see LEGACY_DEFAULT_METHODOLOGY.
 */
const DEFAULT_PEDAGOGY: PedagogyProfile = {
  level: '',
  degree: '',
  academicYear: '',
  complexity: 'Intermedia',
  assessmentStyle: 'mixto',
  methodology: '',
}

/**
 * Sentences that landed in `methodology` because something filled the field in,
 * not because a teacher wrote them: the old wizard default, and the stub the
 * quiz flow writes when it auto-creates a materia. Opening such a materia for
 * editing blanks the field so the teacher gets asked, instead of silently
 * confirming — and feeding the AI — a text they never chose.
 */
const AUTOFILLED_METHODOLOGIES = new Set([
  'práctica guiada con ejercicios resueltos paso a paso y consignas de dificultad creciente.',
  'generado desde currícula oficial',
  'generado desde curricula oficial',
  // AE3: la que deja «Otra materia» hasta que el docente sube el programa.
  normalizeTopicKey(METODOLOGIA_PENDIENTE),
])

/**
 * Qué le prometimos al docente en el tour de bienvenida, para repetírselo
 * mientras completa los pasos previos. El texto está en futuro a propósito:
 * describe lo que va a pasar en el paso 3, no lo que está pasando ahora.
 */

/**
 * Una lista que se pide al servidor y que depende de lo que el docente eligió
 * antes: los años dependen del nivel, las materias del nivel y el año, los ejes
 * de la materia. `url` en `null` significa "todavía no hay con qué pedirla".
 *
 * La respuesta se guarda JUNTO con la URL que la produjo, y sólo se expone si
 * esa URL sigue siendo la vigente. Eso resuelve dos cosas a la vez:
 *
 *  - Vaciar la lista deja de ser una escritura de estado. Antes cada uno de
 *    estos efectos empezaba con un `setGrades([])` sincrónico en la rama de
 *    guarda, que es exactamente lo que marca `react-hooks/set-state-in-effect`;
 *    ahora la lista vacía es una consecuencia de que la clave cambió.
 *  - Arregla un parpadeo real: al cambiar de nivel, los años del nivel anterior
 *    seguían en pantalla hasta que llegaba el fetch nuevo. Durante esos cientos
 *    de milisegundos el docente podía elegir un año que no existe para el nivel
 *    que acababa de elegir.
 */
function useCurriculumLookup<T>(url: string | null, field: string): { data: T[]; isLoading: boolean } {
  const [cache, setCache] = useState<{ url: string | null; data: T[] }>({ url: null, data: [] })

  useEffect(() => {
    if (!url) return

    let isMounted = true

    // AQ5: `pedirJson` mira `res.ok`: un 500 no es lo mismo que «no hay nada», aunque la lista se muestre vacía
    // (si no se cacheara, el paso quedaría «cargando» para siempre y no se podría completar).
    pedirJson<Record<string, unknown>>(url).then((r) => {
      if (!isMounted) return
      const value = 'data' in r ? r.data?.[field] : undefined
      setCache({ url, data: Array.isArray(value) ? (value as T[]) : [] })
    })

    return () => {
      isMounted = false
    }
  }, [url, field])

  return {
    data: cache.url === url ? cache.data : [],
    isLoading: url !== null && cache.url !== url,
  }
}

export function TeacherSubjectWizard({
  open,
  onOpenChange,
  onProgramCreated,
  onProgramUpdated,
  programToEdit = null,
  initialPath = null,
  onCloseAutoFocus,
}: TeacherSubjectWizardProps) {
  const { toast } = useToast()
  const isEditing = Boolean(programToEdit)

  // Generated ids must be unique against the ids the loaded materia ALREADY
  // carries. The counter used to restart at 0 on every open, so editing a
  // materia whose topics were saved as t-1, t-2… and then adding a topic
  // minted t-1 again: React reported "two children with the same key" and,
  // worse, could reconcile the wrong topic. Keeping the set of ids in play and
  // skipping over any collision makes that impossible by construction.
  const idCounter = useRef(0)
  const usedIds = useRef<Set<string>>(new Set())
  const nextId = useCallback((prefix: string) => {
    let candidate: string
    do {
      idCounter.current += 1
      candidate = `${prefix}-${idCounter.current}`
    } while (usedIds.current.has(candidate))
    usedIds.current.add(candidate)
    return candidate
  }, [])

  /**
   * Takes the units of a materia being edited and hands back the same units
   * with guaranteed-unique ids, re-minting only the ones that are missing or
   * already taken. This also repairs materias that were saved back when the
   * counter collided, so an existing duplicate does not survive the round trip.
   */
  const adoptUnits = useCallback((loaded: ProgramUnit[]): ProgramUnit[] => {
    const seen = new Set<string>()
    const claim = (id: string | undefined) => {
      if (!id || seen.has(id)) return false
      seen.add(id)
      return true
    }

    // First pass claims every id that is free, so the second pass cannot mint
    // an id that a later unit or topic legitimately owns.
    const decided = loaded.map((unit) => ({
      unit,
      keepUnitId: claim(unit.id),
      keepTopicIds: (unit.topics ?? []).map((topic) => claim(topic.id)),
    }))

    usedIds.current = seen
    idCounter.current = 0

    return decided.map(({ unit, keepUnitId, keepTopicIds }) => ({
      ...unit,
      id: keepUnitId ? unit.id : nextId('u'),
      topics: (unit.topics ?? []).map((topic, index) => ({
        ...topic,
        id: keepTopicIds[index] ? topic.id : nextId('t'),
      })),
    }))
  }, [nextId])

  // AE3: subir el programa de una materia que se cargó sin temario. El archivo va primero
  // y no se ofrecen el plan oficial ni el aviso de «0 unidades».
  const modoSubirPrograma = initialPath === 'import' && programToEdit != null && esMateriaPendiente(programToEdit.units)

  const [step, setStep] = useState<StepId>(1)
  // AU6c · Al avanzar, el título del asistente no queda cortado arriba: se vuelve a él (al instante con movimiento reducido).
  const reducirMovimiento = useReducedMotion()
  const tituloRef = useRef<HTMLHeadingElement | null>(null)
  const pasoAnterior = useRef(step)
  useEffect(() => {
    if (pasoAnterior.current === step) return
    pasoAnterior.current = step
    tituloRef.current?.scrollIntoView?.({ behavior: reducirMovimiento ? 'auto' : 'smooth', block: 'start' })
  }, [step, reducirMovimiento])
  /**
   * El camino elegido al abrir. Puede cambiar adentro del wizard: si el
   * archivo no se pudo leer, el docente pasa al plan oficial desde ahí (I4).
   */
  const [camino, setCamino] = useState(initialPath)
  const orden = useMemo(() => ordenDePasos(camino, isEditing), [camino, isEditing])
  /** Nivel y año que MaestrIA leyó del archivo. El docente lo confirma o lo cambia. */
  const [sugerido, setSugerido] = useState<NivelSugerido | null>(null)

  const [nivel, setNivel] = useState<Nivel | null>(null)
  const [grado, setGrado] = useState('')
  const [subjectName, setSubjectName] = useState('')
  const [iconName, setIconName] = useState<SubjectIconName>('book-open')
  const [colorName, setColorName] = useState<SubjectColorName>('teal')
  const [units, setUnits] = useState<ProgramUnit[]>([])
  const [pedagogy, setPedagogy] = useState<PedagogyProfile>(DEFAULT_PEDAGOGY)
  const [sourceMeta, setSourceMeta] = useState<ProgramSourceMeta | null>(null)

  /**
   * Qué materia del diseño curricular se está mirando en el paso 3.
   *
   * `null` no es lo mismo que `''`: `null` significa "el docente todavía no
   * eligió, usá la coincidencia automática", y `''` significa "eligió no mirar
   * ninguna". Antes esa diferencia no existía y la cubría un efecto que hacía
   * `setBrowseMateria(match)` — un `setState` sincrónico dentro de un efecto,
   * que es estado derivado escrito a mano. Ahora la coincidencia se calcula
   * (ver `browseMateria` más abajo) y el estado guarda sólo la decisión humana.
   */
  const [browseMateriaChoice, setBrowseMateriaChoice] = useState<string | null>(null)
  const [openAxes, setOpenAxes] = useState<string[]>([])
  const [topicSearch, setTopicSearch] = useState('')

  const [activeUnitId, setActiveUnitId] = useState<string | null>(null)
  const [customTopicDraft, setCustomTopicDraft] = useState<Record<string, string>>({})
  const [showFileImport, setShowFileImport] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  // Lo que falta se dice en tono neutro hasta que la persona intenta pasar de paso sin completarlo.
  const [intentoFallido, setIntentoFallido] = useState(false)
  // Two collapsible ways to grow "Tu temario": start open on curriculum since
  // most teachers begin from the official design, closed on custom since it's
  // only needed once they diverge from it.
  const [showCurriculumSection, setShowCurriculumSection] = useState(true)
  const [showCustomSection, setShowCustomSection] = useState(false)
  // AS4: qué contestó el docente a «¿Tenés tu programa en un archivo?».
  const [respuestaArchivo, setRespuestaArchivo] = useState<RespuestaArchivo>(null)
  // LS8: ticket del selector de archivos. Sube sólo en «Sí, subirlo»; el lector avisa cuál atendió.
  const [selectorPedido, setSelectorPedido] = useState(0)
  const [selectorAtendido, setSelectorAtendido] = useState(0)
  // Si el docente tocó una materia en el plan oficial de este paso (la lista queda a la vista para cambiarla).
  const [eligioMateriaEnPlan, setEligioMateriaEnPlan] = useState(false)

  // ─── Load / reset when the dialog opens ────────────────────────────────────
  useEffect(() => {
    if (!open) return

    if (programToEdit) {
      setNivel(programToEdit.nivel ?? null)
      setGrado(programToEdit.grado ?? '')
      setSubjectName(programToEdit.subjectName)
      setIconName(programToEdit.iconName)
      setColorName(programToEdit.colorName)
      setUnits(adoptUnits(Array.isArray(programToEdit.units) ? programToEdit.units : []))
      const loadedPedagogy = { ...DEFAULT_PEDAGOGY, ...programToEdit.pedagogyProfile }
      if (AUTOFILLED_METHODOLOGIES.has(normalizeTopicKey(loadedPedagogy.methodology ?? ''))) {
        loadedPedagogy.methodology = ''
      }
      setPedagogy(loadedPedagogy)
      // Programs from before migration 014 have no nivel/grado: start on step 1
      // so the teacher fills the gap, otherwise jump straight to the topics.
      setStep(programToEdit.nivel && programToEdit.grado ? 3 : 1)
      // Editando: la materia guardada es una elección explícita, no una
      // coincidencia a adivinar.
      setBrowseMateriaChoice(programToEdit.subjectName)
    } else {
      setNivel(null)
      setGrado('')
      setSubjectName('')
      setIconName('book-open')
      setColorName('teal')
      usedIds.current = new Set()
      idCounter.current = 0
      setUnits([])
      setPedagogy(DEFAULT_PEDAGOGY)
      setStep(ordenDePasos(initialPath, false)[0])
      setCamino(initialPath)
      // `null`, no `''`: materia nueva, que la coincidencia automática vuelva a
      // correr en cuanto el docente escriba el nombre.
      setBrowseMateriaChoice(null)
    }

    setIntentoFallido(false)
    setRespuestaArchivo(null)
    setEligioMateriaEnPlan(false)
    setSourceMeta(null)
    setSugerido(null)
    setActiveUnitId(null)
    setCustomTopicDraft({})
    setTopicSearch('')
    setOpenAxes([])

    // AE3: subir el programa de una materia que se cargó sin temario abre ya en «importar».
    if (initialPath === 'import' && (!programToEdit || esMateriaPendiente(programToEdit.units))) {
      setShowCurriculumSection(false)
      setShowCustomSection(true)
      setShowFileImport(true)
    } else if (!programToEdit && initialPath === 'manual') {
      // Con el temario vacío, el plan oficial arranca abierto: es la ayuda más corta para empezar.
      setShowCurriculumSection(true)
      setShowCustomSection(true)
      setShowFileImport(false)
    } else {
      setShowCurriculumSection(true)
      setShowCustomSection(false)
      setShowFileImport(false)
    }
  }, [open, programToEdit, adoptUnits, initialPath])

  // ─── Curriculum lookups ────────────────────────────────────────────────────
  // Las tres son la misma forma: una URL que existe sólo cuando están todos sus
  // insumos, y una lista que se vacía sola cuando dejan de estar. Ver
  // `useCurriculumLookup`.
  const { data: grades, isLoading: isLoadingGrades } = useCurriculumLookup<string>(
    open && nivel ? `/api/curriculum/grades?nivel=${encodeURIComponent(nivel)}` : null,
    'grades'
  )

  const { data: curriculumSubjects, isLoading: isLoadingSubjects } = useCurriculumLookup<string>(
    open && nivel && grado
      ? `/api/curriculum/subjects?nivel=${encodeURIComponent(nivel)}&grado=${encodeURIComponent(grado)}`
      : null,
    'subjects'
  )

  // Lo que se leyó del archivo se propone, nunca se impone: sólo llena lo que
  // el docente todavía no eligió.
  const recibirSugerencia = useCallback(
    (sugerencia: NivelSugerido | null) => {
      if (!sugerencia || isEditing) return
      setSugerido(sugerencia)
      setNivel((actual) => actual ?? sugerencia.nivel)
    },
    [isEditing],
  )

  // Ronda T · A2: el área que se detectó al leer el programa. Lo que el
  // docente eligió a mano no se pisa.
  const recibirArea = useCallback((sugerida: AreaSugerida) => {
    setPedagogy((prev) => (prev.areaOrigen === 'manual' ? prev : { ...prev, ...sugerida }))
  }, [])

  // `grado` se lee por ref y no es dependencia a propósito: si el docente lo borra, no se lo volvemos a poner.
  const gradoRef = useUltimo(grado)
  useEffect(() => {
    if (!sugerido || gradoRef.current || nivel !== sugerido.nivel || isLoadingGrades) return
    const elegido = gradoAPrecargar(sugerido.grado, grades)
    if (elegido) setGrado(elegido)
  }, [sugerido, nivel, grades, isLoadingGrades, gradoRef])

  // When the curriculum offers exactly the subject the teacher named, browse it
  // by default so step 3 opens with topics already on screen. Es un cálculo, no
  // un estado: depende sólo de la lista que volvió del servidor y del nombre que
  // escribió el docente.
  const browseMateria = useMemo(() => {
    if (browseMateriaChoice !== null) return browseMateriaChoice

    return (
      curriculumSubjects.find(
        (materia) => normalizeTopicKey(materia) === normalizeTopicKey(subjectName)
      ) ?? ''
    )
  }, [browseMateriaChoice, curriculumSubjects, subjectName])

  const { data: axes, isLoading: isLoadingAxes } = useCurriculumLookup<CurriculumAxis>(
    open && nivel && grado && browseMateria
      ? `/api/curriculum/topics?${new URLSearchParams({ nivel, grado, materia: browseMateria }).toString()}`
      : null,
    'axes'
  )

  // ─── Unit / topic editing ──────────────────────────────────────────────────
  const addedTopicKeys = useMemo(() => {
    const keys = new Set<string>()
    units.forEach((unit) => unit.topics.forEach((topic) => keys.add(normalizeTopicKey(topic.name))))
    return keys
  }, [units])

  const addCurriculumTopic = (temaName: string, eje: string) => {
    if (addedTopicKeys.has(normalizeTopicKey(temaName))) return

    const topic = { id: nextId('t'), name: temaName, origin: 'curriculum' as const, sourceEje: eje }

    // No units yet: the first pick creates the unit it lands in.
    if (units.length === 0) {
      const created: ProgramUnit = { id: nextId('u'), name: 'Unidad 1', topics: [topic] }
      setUnits([created])
      setActiveUnitId(created.id)
      return
    }

    const targetId = units.some((unit) => unit.id === activeUnitId) ? activeUnitId : units[0].id
    setUnits((prev) =>
      prev.map((unit) => (unit.id === targetId ? { ...unit, topics: [...unit.topics, topic] } : unit))
    )
  }

  const addAxisAsUnit = (axis: CurriculumAxis) => {
    const pending = axis.temas.filter((tema) => !addedTopicKeys.has(normalizeTopicKey(tema)))

    if (pending.length === 0) {
      toast({ title: A.sinTemasNuevosTitulo, description: A.sinTemasNuevos(axis.eje) })
      return
    }

    const created: ProgramUnit = {
      id: nextId('u'),
      name: axis.eje,
      topics: pending.map((tema) => ({
        id: nextId('t'),
        name: tema,
        origin: 'curriculum' as const,
        sourceEje: axis.eje,
      })),
    }

    setUnits((prev) => [...prev, created])
    setActiveUnitId(created.id)
  }

  const addEmptyUnit = () => {
    const created: ProgramUnit = { id: nextId('u'), name: '', topics: [] }
    setUnits((prev) => [...prev, created])
    setActiveUnitId(created.id)
  }

  // ─── I4: los otros caminos, cuando el archivo no se pudo leer ──────────────

  /** "Escribirlo yo": deja el archivo y abre una unidad en blanco. */
  const escribirloYo = () => {
    setShowFileImport(false)
    setShowCustomSection(true)
    addEmptyUnit()
  }

  /**
   * "Usar el plan oficial": se filtra por nivel y año. Si ya están, se abre
   * ahí mismo; si no (subiendo un archivo van después), el wizard pasa al
   * orden del plan oficial y empieza por elegirlos.
   */
  const irAlPlanOficial = () => {
    setShowFileImport(false)
    setRespuestaArchivo('plan')
    setShowCurriculumSection(true)
    if (!(nivel && grado)) {
      setCamino('curriculum')
      setStep(PASO.nivel)
    }
  }

  const renameUnit = (unitId: string, name: string) => {
    setUnits((prev) => prev.map((unit) => (unit.id === unitId ? { ...unit, name } : unit)))
  }

  const removeUnit = (unitId: string) => {
    setUnits((prev) => prev.filter((unit) => unit.id !== unitId))
    setActiveUnitId((prev) => (prev === unitId ? null : prev))
  }

  const moveUnit = (unitId: string, direction: -1 | 1) => {
    setUnits((prev) => {
      const index = prev.findIndex((unit) => unit.id === unitId)
      const target = index + direction
      if (index < 0 || target < 0 || target >= prev.length) return prev

      const next = [...prev]
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
  }

  const removeTopic = (unitId: string, topicId: string) => {
    setUnits((prev) =>
      prev.map((unit) =>
        unit.id === unitId ? { ...unit, topics: unit.topics.filter((topic) => topic.id !== topicId) } : unit
      )
    )
  }

  const addCustomTopic = (unitId: string) => {
    const name = (customTopicDraft[unitId] ?? '').trim()
    if (!name) return

    if (addedTopicKeys.has(normalizeTopicKey(name))) {
      toast({ title: A.temaRepetidoTitulo, description: A.temaRepetido(name) })
      return
    }

    setUnits((prev) =>
      prev.map((unit) =>
        unit.id === unitId
          ? { ...unit, topics: [...unit.topics, { id: nextId('t'), name, origin: 'custom' as const }] }
          : unit
      )
    )
    setCustomTopicDraft((prev) => ({ ...prev, [unitId]: '' }))
  }

  /**
   * Units coming from a document are merged, never substituted: by the time a
   * teacher imports a file they may already have curated topics by hand.
   */
  const mergeSuggestedUnits = (suggested: ProgramUnit[], anchorUnitName?: string) => {
    const rekeyed = suggested.map((unit) => ({
      id: nextId('u'),
      name: unit.name,
      ...(unit.caracter ? { caracter: unit.caracter } : {}),
      topics: unit.topics
        .filter((topic) => !addedTopicKeys.has(normalizeTopicKey(topic.name)))
        .map((topic) => ({ id: nextId('t'), name: topic.name, origin: 'custom' as const })),
    }))

    setUnits((prev) => {
      if (!anchorUnitName) return [...prev, ...rekeyed]

      const anchorIndex = prev.findIndex(
        (unit) => normalizeTopicKey(unit.name) === normalizeTopicKey(anchorUnitName)
      )
      if (anchorIndex < 0) return [...prev, ...rekeyed]

      return [...prev.slice(0, anchorIndex + 1), ...rekeyed, ...prev.slice(anchorIndex + 1)]
    })
  }

  // ─── Step validation ───────────────────────────────────────────────────────
  const stepBlockers: Record<StepId, string | null> = useMemo(() => {
    const cleanUnits = units.filter((unit) => unit.name.trim() && unit.topics.length > 0)

    return {
      1: !nivel ? B.nivel : !grado.trim() ? B.grado : null,
      2: !subjectName.trim() ? B.materia : null,
      3:
        cleanUnits.length === 0
          ? B.sinUnidades
          : units.some((unit) => !unit.name.trim())
            ? B.unidadSinNombre
            : units.some((unit) => unit.topics.length === 0)
              ? B.unidadSinTemas
              : null,
      // AS4: la metodología es opcional, no figura entre lo que frena.
      4: BLOQUEO_DE_AJUSTES[pendienteDeAjustes({ nivel, carrera: pedagogy.degree, complejidad: pedagogy.complexity }) ?? 'ninguno'],
    }
  }, [nivel, grado, subjectName, units, pedagogy])

  const canReachStep = (target: StepId): boolean => puedeLlegarA(orden, stepBlockers, target)
  const anterior = pasoVecino(orden, step, -1)
  const siguiente = pasoVecino(orden, step, 1)

  const goToStep = (target: StepId) => {
    if (!canReachStep(target)) {
      toast({ title: A.faltaPasoTitulo, description: currentBlocker ?? A.faltaPaso })
      setIntentoFallido(true)
      return
    }
    setIntentoFallido(false)
    setStep(target)
  }

  // ─── Save ──────────────────────────────────────────────────────────────────
  const handleSave = async () => {
    const blocker = ([1, 2, 3, 4] as StepId[]).map((id) => stepBlockers[id]).find(Boolean)
    if (blocker) {
      toast({ title: A.noSeGuardaTitulo, description: blocker })
      return
    }

    setIsSaving(true)

    const cleanUnits: ProgramUnit[] = units
      .map((unit) => ({
        id: unit.id,
        name: unit.name.trim(),
        // Ronda T: el carácter de la unidad (detectado o elegido a mano).
        ...(unit.caracter ? { caracter: unit.caracter } : {}),
        ...(unit.caracterManual ? { caracterManual: unit.caracterManual } : {}),
        topics: unit.topics
          .map((topic) => ({ ...topic, name: topic.name.trim() }))
          .filter((topic) => topic.name.length > 0),
      }))
      .filter((unit) => unit.name.length > 0 && unit.topics.length > 0)

    const usesCurriculum = cleanUnits.some((unit) => unit.topics.some((topic) => topic.origin === 'curriculum'))
    const createdFrom: ProgramCreatedFrom = usesCurriculum ? 'curriculum' : sourceMeta ? 'upload' : 'manual'

    try {
      const response = await fetch(
        isEditing ? `/api/teacher/programs/${programToEdit?.id}` : '/api/teacher/programs',
        {
          method: isEditing ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subjectName: subjectName.trim(),
            iconName,
            colorName,
            nivel,
            grado: grado.trim(),
            jurisdiccion: DEFAULT_JURISDICTION,
            createdFrom,
            pedagogyProfile: {
              ...pedagogy,
              level: nivel ?? pedagogy.level,
              academicYear: grado.trim() || pedagogy.academicYear,
            },
            units: cleanUnits,
            sourceFileName: sourceMeta?.sourceFileName ?? null,
            sourceMimeType: sourceMeta?.sourceMimeType ?? null,
            sourceFileSizeBytes: sourceMeta?.sourceFileSizeBytes ?? null,
          }),
        }
      )

      const data = await response.json()
      if (!response.ok) {
        const detailMessage = data?.details ? ` (${data.details})` : ''
        throw new Error(`${data.error || A.errorGenerico}${detailMessage}`)
      }

      const saved = data.program
      const normalizedProgram: TeacherProgram = {
        id: Number(saved.id),
        userId: saved.user_id,
        subjectName: saved.subject_name,
        iconName: saved.icon_name || iconName,
        colorName: saved.color_name || colorName,
        pedagogyProfile: saved.pedagogy_profile,
        units: saved.units,
        sourceFileName: saved.source_file_name ?? null,
        createdAt: saved.created_at,
        nivel: (saved.nivel ?? nivel) as Nivel | null,
        grado: saved.grado ?? grado.trim(),
        jurisdiccion: saved.jurisdiccion ?? DEFAULT_JURISDICTION,
        createdFrom: (saved.created_from ?? createdFrom) as ProgramCreatedFrom,
      }

      if (isEditing && onProgramUpdated) {
        onProgramUpdated(normalizedProgram)
      } else {
        onProgramCreated(normalizedProgram)
      }

      toast({
        title: isEditing ? A.actualizada : A.creada,
        description: isEditing
          ? `${normalizedProgram.subjectName} · ${contar(cleanUnits.length, 'unidad', 'unidades')}.`
          : A.creadaDetalle(normalizedProgram.subjectName, contar(cleanUnits.length, 'unidad', 'unidades')),
      })
      onOpenChange(false)
    } catch (error) {
      toast({ title: ERRORES.guardarMateria.titulo, description: textoDelError(error, ERRORES.guardarMateria.detalle) })
    } finally {
      setIsSaving(false)
    }
  }

  // ─── Render helpers ────────────────────────────────────────────────────────
  const topicCount = units.reduce((total, unit) => total + unit.topics.length, 0)

  const filteredAxes = useMemo(() => {
    const query = normalizeTopicKey(topicSearch)
    if (!query) return axes

    return axes
      .map((axis) => ({ ...axis, temas: axis.temas.filter((tema) => normalizeTopicKey(tema).includes(query)) }))
      .filter((axis) => axis.temas.length > 0 || normalizeTopicKey(axis.eje).includes(query))
  }, [axes, topicSearch])

  // AS4: la pregunta del archivo y los dos caminos que salen de ella.
  const vistaTemario = vistaDelTemario({
    camino,
    editando: isEditing,
    // `=== true`: pasar el valor tal cual hace que el React Compiler descarte las memoizaciones de más arriba.
    modoSubirPrograma: modoSubirPrograma === true,
    respuesta: respuestaArchivo,
    hayUnidades: units.length > 0,
  })
  // AS8b: con la pregunta del archivo a la vista, el pie dice «Elegí una opción», no «Armá al menos una unidad».
  const currentBlocker = bloqueoParaLaVista(vistaTemario, stepBlockers[step], B.sinUnidades, B.elegiUnaOpcion)
  const hayPlanOficial = isLoadingSubjects || curriculumSubjects.length > 0
  const responderSi = () => {
    setSelectorPedido((n) => n + 1)
    setShowFileImport(false)
    setRespuestaArchivo('archivo')
  }
  const responderNo = () => {
    setShowCurriculumSection(true)
    setRespuestaArchivo('plan')
  }
  // AS8b: «O escribir los temas a mano» (o «No, escribir…» sin plan oficial): el armado con una unidad en blanco.
  const escribirAMano = () => {
    setShowFileImport(false)
    setShowCurriculumSection(false)
    setShowCustomSection(true)
    setRespuestaArchivo('manual')
    if (units.length === 0) addEmptyUnit()
  }
  const volverALaPregunta = () => {
    // Desde «escribir a mano»: la unidad en blanco que se abrió no se queda sola.
    setUnits((prev) => (prev.every((u) => !u.name.trim() && u.topics.length === 0) ? [] : prev))
    setRespuestaArchivo('pregunta')
  }

  // El mismo lector de archivos sirve en el modo «subir el programa» y en «temas personalizados».
  const importadorCon = (ticket: number) => (
    <ProgramFileImport
      onUnitsSuggested={mergeSuggestedUnits}
      onSourceMetaChange={setSourceMeta}
      onNivelSugerido={recibirSugerencia}
      onAreaSugerida={recibirArea}
      alternativas={{ escribirlo: escribirloYo, planOficial: irAlPlanOficial }}
      abrirSelector={ticket}
      alAbrirSelector={setSelectorAtendido}
    />
  )
  const importador = importadorCon(0)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-[calc(100%-2rem)] sm:max-w-5xl max-h-[92vh] overflow-y-auto [&>*]:min-w-0"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader className="text-left">
          <DialogTitle ref={tituloRef} className="titulo-m text-texto">
            {isEditing ? WIZARD_TEMARIO.tituloEditar : WIZARD_TEMARIO.tituloCrear}
          </DialogTitle>
          <DialogDescription className="cuerpo-s text-texto-suave">{modoSubirPrograma ? SUBIR_PROGRAMA.detalleDelArmado : WIZARD_TEMARIO.detalle}</DialogDescription>
        </DialogHeader>

        {/* BM2f: en el celular, una línea («Paso 3 de 4 · Temario») en vez de la barra de pasos en dos filas. */}
        <p aria-live="polite" className="cuerpo-s font-semibold text-texto sm:hidden" data-paso-corto>
          {WIZARD_TEMARIO.pasoDe(Math.max(orden.indexOf(step), 0) + 1, orden.length, STEP_LABEL[step])}
        </p>
        <ol className="hidden flex-wrap items-center gap-2 pb-1 sm:flex">
          {orden.map((id, index) => {
            const isCurrent = step === id
            const isDone = orden.indexOf(step) > index && !stepBlockers[id]

            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => goToStep(id)}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`nota flex min-h-11 items-center gap-2 rounded-md border px-3 font-semibold transition-colors ${
                    isCurrent
                      ? 'border-texto bg-superficie-tarjeta text-texto'
                      : isDone
                        ? 'border-logrado-fondo bg-logrado-fondo text-logrado'
                        : 'border-borde text-texto-suave hover:border-borde-fuerte'
                  }`}
                >
                  <span aria-hidden="true">{isDone ? <Check className="w-3.5 h-3.5" /> : index + 1}</span>
                  {STEP_LABEL[id]}
                  {isDone && <span className="sr-only">: {WIZARD_TEMARIO.pasoListo}</span>}
                </button>
              </li>
            )
          })}
        </ol>

        <div className="py-1">
          {step === 1 && (
            <PasoNivel
              nivel={nivel}
              grado={grado}
              grades={grades}
              isLoadingGrades={isLoadingGrades}
              leidoDelArchivo={Boolean(sugerido && nivel === sugerido.nivel)}
              onElegirNivel={(valor) => {
                setNivel(valor)
                setGrado('')
                setBrowseMateriaChoice(null)
              }}
              onElegirGrado={(valor) => {
                setGrado(valor)
                setBrowseMateriaChoice(null)
              }}
              onEscribirGrado={setGrado}
            />
          )}
          {step === 2 && (
            <PasoMateria
              subjectName={subjectName}
              nivel={nivel}
              grado={grado}
              curriculumSubjects={curriculumSubjects}
              iconName={iconName}
              onNombre={setSubjectName}
              onElegirMateria={(materia) => {
                setSubjectName(materia)
                setBrowseMateriaChoice(materia)
              }}
              onIcono={setIconName}
            />
          )}
          {step === 3 && (
            <PasoTemario
              vista={vistaTemario}
              hayUnidades={units.length > 0}
              salida={
                respuestaArchivo === 'manual' && !isEditing && !modoSubirPrograma ? (
                  <div>
                    <CambiarDeCamino texto={P.volver} onClick={volverALaPregunta} />
                  </div>
                ) : null
              }
              modoSubirPrograma={modoSubirPrograma}
              pregunta={<PreguntaArchivo hayPlanOficial={hayPlanOficial} onSi={responderSi} onNo={responderNo} onEscribir={escribirAMano} />}
              archivo={
                <EnfocarAlMontar key="archivo">
                  <div className="flex flex-col gap-1">
                    {hayPlanOficial ? (
                      <CambiarDeCamino texto={P.cambiarAPlan} onClick={responderNo} />
                    ) : (
                      <CambiarDeCamino texto={P.volver} onClick={volverALaPregunta} />
                    )}
                    <div className="flex flex-col gap-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
                      <p className="cuerpo-s text-texto-suave">{SUBIR_PROGRAMA.explicacion}</p>
                      {/* LS8: «Sí, subirlo» ya dijo que sube un archivo: el selector se abre solo, una vez por pedido. */}
                      {importadorCon(selectorPedido > selectorAtendido ? selectorPedido : 0)}
                    </div>
                  </div>
                </EnfocarAlMontar>
              }
              area={
                pedagogy.area ? (
                  <AreaDeLaMateria
                    area={pedagogy.area}
                    confianza={pedagogy.areaConfianza}
                    origen={pedagogy.areaOrigen}
                    onCambiar={(area) => setPedagogy((prev) => ({ ...prev, area, areaConfianza: 1, areaOrigen: 'manual' }))}
                  />
                ) : null
              }
              // El plan oficial se filtra por nivel y año. Si todavía no se eligieron
              // (subiendo un archivo van después), no se ofrece. Con el programa por subir,
              // sólo aparece después de «Usar el plan oficial» (si el archivo no se pudo leer).
              planOficial={
                nivel && grado && (!modoSubirPrograma || showCurriculumSection) ? (
                  <PlanConCambio visible={vistaTemario === 'plan'} texto={P.cambiarAArchivo} onCambiar={responderSi}>
                    <SeccionPlanOficial
                      nivel={nivel}
                      grado={grado}
                      abierta={showCurriculumSection}
                      onAlternar={() => setShowCurriculumSection((prev) => !prev)}
                      curriculumSubjects={curriculumSubjects}
                      browseMateria={browseMateria}
                      onElegirMateria={setBrowseMateriaChoice}
                      topicSearch={topicSearch}
                      onBuscar={setTopicSearch}
                      isLoadingAxes={isLoadingAxes}
                      filteredAxes={filteredAxes}
                      openAxes={openAxes}
                      onAlternarEje={(eje) =>
                        setOpenAxes((prev) =>
                          prev.includes(eje) ? prev.filter((item) => item !== eje) : [...prev, eje]
                        )
                      }
                      addedTopicKeys={addedTopicKeys}
                      onAgregarEje={addAxisAsUnit}
                      onAgregarTema={addCurriculumTopic}
                      elegiste={units.length === 0 && browseMateria && axes.length > 0 ? browseMateria : null}
                      ocultarMateriaElegida={!isEditing && !modoSubirPrograma}
                      eligioAca={eligioMateriaEnPlan}
                      onEligioAca={() => setEligioMateriaEnPlan(true)}
                    />
                  </PlanConCambio>
                ) : null
              }
              propios={
                <SeccionTemasPropios
                  modoSubirPrograma={modoSubirPrograma}
                  abierta={showCustomSection}
                  onAlternar={() => setShowCustomSection((prev) => !prev)}
                  onUnidadNueva={addEmptyUnit}
                  mostrandoImportador={showFileImport}
                  onAlternarImportador={() => setShowFileImport((prev) => !prev)}
                  importador={importador}
                  sinArchivo={vistaTemario === 'archivo'}
                />
              }
              panel={
                <PanelTemario
                  planOficialAbierto={Boolean(nivel && grado && showCurriculumSection)}
                  units={units}
                  topicCount={topicCount}
                  modoSubirPrograma={modoSubirPrograma}
                  activeUnitId={activeUnitId}
                  customTopicDraft={customTopicDraft}
                  onActivar={setActiveUnitId}
                  onRenombrar={renameUnit}
                  onMover={moveUnit}
                  onEliminar={removeUnit}
                  onQuitarTema={removeTopic}
                  onBorrador={(unitId, texto) => setCustomTopicDraft((prev) => ({ ...prev, [unitId]: texto }))}
                  onAgregarTemaPropio={addCustomTopic}
                />
              }
            />
          )}
          {step === 4 && (
            <PasoComoDas
              nivel={nivel}
              grado={grado}
              subjectName={subjectName}
              pedagogy={pedagogy}
              unitCount={units.length}
              topicCount={topicCount}
              onPedagogy={(cambio) => setPedagogy((prev) => ({ ...prev, ...cambio }))}
            />
          )}
        </div>

        {/* Pie fijo: «Atrás» y «Continuar» se ven sin bajar, también en el celular. AQ4: el sistema no usa sombras; la línea superior (borde fuerte) es lo que separa el pie del contenido que pasa por debajo. */}
        <div className="sticky -bottom-6 -mx-6 -mb-6 flex flex-col gap-2 border-t border-borde-fuerte bg-background px-6 pb-6 pt-3">
          {/* BM2f: en el paso del temario, cuánto lleva sumado: se ve que cada clic hizo algo. */}
          {step === PASO.temario && (
            <p aria-live="polite" className="cuerpo-s font-semibold text-texto" data-tu-temario>
              {WIZARD_TEMARIO.tuTemario(units.length, topicCount)}
            </p>
          )}
          {/* Lo que falta va en el pie, pegado a los botones: así se lee aunque el paso sea largo. */}
          <p
            aria-live="polite"
            className={`cuerpo-s ${
              !currentBlocker
                ? 'sr-only'
                : intentoFallido || currentBlocker === B.unidadSinNombre || currentBlocker === B.unidadSinTemas
                ? 'text-flojo'
                : 'text-texto-suave'
            }`}
          >
            {currentBlocker}
          </p>
          <div className="flex items-center justify-between gap-2">
            <Boton
              variante="secundario"
              onClick={() => {
                setIntentoFallido(false)
                if (anterior === null) onOpenChange(false)
                else setStep(anterior)
              }}
            >
              {anterior === null ? WIZARD_TEMARIO.cancelar : WIZARD_TEMARIO.atras}
            </Boton>

            {siguiente !== null ? (
              <Boton onClick={() => goToStep(siguiente)} disabled={Boolean(currentBlocker)}>
                {WIZARD_TEMARIO.continuar}
              </Boton>
            ) : (
              <Boton onClick={handleSave} disabled={isSaving || Boolean(currentBlocker)}>
                {isSaving ? <Cargando /> : null}
                {isEditing ? WIZARD_TEMARIO.guardar : WIZARD_TEMARIO.crear}
              </Boton>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
