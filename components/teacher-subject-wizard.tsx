'use client'

import { DialogoDeLimite } from '@/components/docente/pantalla-de-limite'
import { usePlanParaCrear } from '@/components/docente/use-plan-vencido'
import { Anuncio } from '@/components/sistema/anuncio'
import { Cargando } from '@/components/sistema/cargando'
import { pedirJson } from '@/lib/pedir-json'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useCambiosSinGuardar } from '@/hooks/use-cambios-sin-guardar'
import { useBorradorLocal } from '@/hooks/use-borrador-local'
import { fechaHoraCortaAR } from '@/lib/fecha-ar'
import { useAperturas } from '@/lib/use-aperturas'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { AlertCircle, Check, X } from 'lucide-react'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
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
  pasoARecuperar,
  pendienteDeAjustes,
  puedeLlegarA,
  vistaDelTemario,
  bloqueoParaLaVista,
  type NivelSugerido,
  type PasoId,
  type RespuestaArchivo,
} from '@/lib/wizard-temario'
import { CARGANDO, BORRADOR_AL_ABRIR, BORRADOR_LOCAL, CABECERA_DE_CREAR_MATERIA, SUBIR_PROGRAMA, WIZARD_TEMARIO, contar, ERRORES } from '@/lib/textos'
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
  /** EQB26.2 · Quien lo abrió ya avisa por su cuenta que la materia se creó: no se dispara el aviso flotante. */
  sinAvisoAlCrear?: boolean
}

/** L17-b · Sin tildes ni mayúsculas: para saber si el nombre de una materia está entre las del plan. */
const claveDeMateria = (nombre: string) => normalizeTopicKey(nombre).normalize('NFD').replace(/\p{M}/gu, '')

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

/**
 * Toma las unidades de una materia que se edita y devuelve las mismas con ids únicos garantizados: sólo re-acuña los
 * que faltan o están repetidos. También repara materias guardadas cuando el contador chocaba, así un duplicado
 * existente no sobrevive al ida y vuelta. Devuelve además los ids en juego y el contador, para que los ids nuevos
 * (`nextId`) sigan desde ahí sin chocar.
 */
function adoptarUnidades(cargadas: ProgramUnit[]): { units: ProgramUnit[]; usados: Set<string>; contador: number } {
  const usados = new Set<string>()
  let contador = 0
  const reclamar = (id: string | undefined) => {
    if (!id || usados.has(id)) return false
    usados.add(id)
    return true
  }
  const acuniar = (prefijo: string) => {
    let candidato: string
    do {
      contador += 1
      candidato = `${prefijo}-${contador}`
    } while (usados.has(candidato))
    usados.add(candidato)
    return candidato
  }

  // La primera pasada reclama todos los ids libres, así la segunda no acuña uno que una unidad o tema posterior ya tiene.
  const decididas = cargadas.map((unit) => ({
    unit,
    conservaId: reclamar(unit.id),
    conservaTemas: (unit.topics ?? []).map((topic) => reclamar(topic.id)),
  }))
  contador = 0

  const units = decididas.map(({ unit, conservaId, conservaTemas }) => ({
    ...unit,
    id: conservaId ? unit.id : acuniar('u'),
    topics: (unit.topics ?? []).map((topic, index) => ({
      ...topic,
      id: conservaTemas[index] ? topic.id : acuniar('t'),
    })),
  }))
  return { units, usados, contador }
}

/**
 * LS21 · Con qué arranca el asistente en cada apertura. Antes lo escribía un efecto que corría al abrirse (y se
 * reescribía solo si cambiaba la materia); ahora cada apertura monta el contenido de cero (ver `TeacherSubjectWizard`)
 * y el estado nace de acá, sin efecto.
 */
function armarArranque(programToEdit: TeacherProgram | null, initialPath: Exclude<TeacherSubjectWizardProps['initialPath'], undefined>) {
  const adoptadas = adoptarUnidades(programToEdit && Array.isArray(programToEdit.units) ? programToEdit.units : [])

  let pedagogy: PedagogyProfile = DEFAULT_PEDAGOGY
  if (programToEdit) {
    pedagogy = { ...DEFAULT_PEDAGOGY, ...programToEdit.pedagogyProfile }
    if (AUTOFILLED_METHODOLOGIES.has(normalizeTopicKey(pedagogy.methodology ?? ''))) {
      pedagogy.methodology = ''
    }
  }

  // AE3: subir el programa de una materia que se cargó sin temario abre ya en «importar».
  let secciones = { curriculum: true, custom: false, importar: false }
  if (initialPath === 'import' && (!programToEdit || esMateriaPendiente(programToEdit.units))) {
    secciones = { curriculum: false, custom: true, importar: true }
  } else if (!programToEdit && initialPath === 'manual') {
    // Con el temario vacío, el plan oficial arranca abierto: es la ayuda más corta para empezar.
    secciones = { curriculum: true, custom: true, importar: false }
  }

  return {
    adoptadas,
    nivel: programToEdit?.nivel ?? null,
    // Sin año guardado (materias de antes de la 014) queda en null, para que el año leído del archivo se pueda precargar.
    grado: programToEdit?.grado || null,
    subjectName: programToEdit?.subjectName ?? '',
    iconName: programToEdit?.iconName ?? ('book-open' as SubjectIconName),
    colorName: programToEdit?.colorName ?? ('teal' as SubjectColorName),
    pedagogy,
    // Programs from before migration 014 have no nivel/grado: start on step 1 so the teacher fills the gap,
    // otherwise jump straight to the topics.
    step: programToEdit ? (programToEdit.nivel && programToEdit.grado ? 3 : 1) : ordenDePasos(initialPath, false)[0],
    camino: initialPath,
    secciones,
  }
}

/** EQB7.5: lo que se guarda en el dispositivo: solo lo que la docente escribió o eligió. */
interface BorradorDelAsistente {
  subjectName: string
  units: ProgramUnit[]
  pedagogy: PedagogyProfile
  nivel: Nivel | null
  grado: string | null
  /** EQB9.8 · El paso donde había quedado. Un borrador anterior no lo trae: abre en el 1. */
  paso?: number
}

/** Lo que le falta a cada paso (nada = completo). Puro: lo usa la validación del asistente y también el paso a recuperar (EQB9.8). */
function bloqueosDelAsistente(nivel: Nivel | null, grado: string, subjectName: string, units: ProgramUnit[], pedagogy: PedagogyProfile): Record<StepId, string | null> {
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
}

/** EQB7.5: un borrador viejo o roto (otra forma) no se recupera ni rompe el asistente. */
function esBorradorDelAsistente(v: unknown): boolean {
  const b = v as Partial<BorradorDelAsistente> | null
  if (!b || typeof b !== 'object') return false
  if (typeof b.subjectName !== 'string' || !b.pedagogy || typeof b.pedagogy !== 'object') return false
  if (b.nivel !== null && typeof b.nivel !== 'string') return false
  if (b.grado !== null && typeof b.grado !== 'string') return false
  if (!Array.isArray(b.units)) return false
  return b.units.every(
    (u) =>
      !!u &&
      typeof u.id === 'string' &&
      typeof u.name === 'string' &&
      Array.isArray(u.topics) &&
      u.topics.every((t) => !!t && typeof t.id === 'string' && typeof t.name === 'string'),
  )
}

function TeacherSubjectWizardConEstado({
  open,
  onOpenChange,
  onProgramCreated,
  onProgramUpdated,
  programToEdit = null,
  initialPath = null,
  onCloseAutoFocus,
  sinAvisoAlCrear = false,
}: TeacherSubjectWizardProps) {
  const { toast } = useToast()
  const isEditing = Boolean(programToEdit)

  // Generated ids must be unique against the ids the loaded materia ALREADY
  // carries. The counter used to restart at 0 on every open, so editing a
  // materia whose topics were saved as t-1, t-2… and then adding a topic
  // minted t-1 again: React reported "two children with the same key" and,
  // worse, could reconcile the wrong topic. Keeping the set of ids in play and
  // skipping over any collision makes that impossible by construction.
  // LS21: todo lo que el asistente muestra al abrirse sale de acá (un solo cálculo por apertura).
  const [arranque] = useState(() => armarArranque(programToEdit, initialPath))
  const idCounter = useRef(arranque.adoptadas.contador)
  const usedIds = useRef<Set<string>>(arranque.adoptadas.usados)
  const nextId = useCallback((prefix: string) => {
    let candidate: string
    do {
      idCounter.current += 1
      candidate = `${prefix}-${idCounter.current}`
    } while (usedIds.current.has(candidate))
    usedIds.current.add(candidate)
    return candidate
  }, [])

  // AE3: subir el programa de una materia que se cargó sin temario. El archivo va primero
  // y no se ofrecen el plan oficial ni el aviso de «0 unidades».
  const modoSubirPrograma = initialPath === 'import' && programToEdit != null && esMateriaPendiente(programToEdit.units)

  const [step, setStep] = useState<StepId>(arranque.step)
  // AU6c · Al avanzar, el título del asistente no queda cortado arriba: se vuelve a él (al instante con movimiento reducido).
  const reducirMovimiento = useReducedMotion()
  const contenidoRef = useRef<HTMLDivElement | null>(null)
  const pasoCortoRef = useRef<HTMLParagraphElement | null>(null)
  const pasoAnterior = useRef(step)
  useEffect(() => {
    if (pasoAnterior.current === step) return
    pasoAnterior.current = step
    // EQB23.3 · Se desplaza el diálogo (la cabecera es fija: llevarla a la vista no mueve nada) y el foco va a «Paso N de 4»,
    // no queda en «Continuar» deshabilitado.
    contenidoRef.current?.scrollTo?.({ top: 0, behavior: reducirMovimiento ? 'auto' : 'smooth' })
    pasoCortoRef.current?.focus({ preventScroll: true })
  }, [step, reducirMovimiento])
  // EQB23.3 · «Sumar toda la unidad» se deshabilita al tocarlo: el foco pasa a «Tu temario», cuando ya está dibujado.
  const tituloDelTemarioRef = useRef<HTMLHeadingElement | null>(null)
  const [focoAlTemario, setFocoAlTemario] = useState(0)
  useEffect(() => {
    if (focoAlTemario) tituloDelTemarioRef.current?.focus()
  }, [focoAlTemario])
  /**
   * El camino elegido al abrir. Puede cambiar adentro del wizard: si el
   * archivo no se pudo leer, el docente pasa al plan oficial desde ahí (I4).
   */
  const [camino, setCamino] = useState(arranque.camino)
  const orden = useMemo(() => ordenDePasos(camino, isEditing), [camino, isEditing])
  /** Nivel y año que MaestrIA leyó del archivo. El docente lo confirma o lo cambia. */
  const [sugerido, setSugerido] = useState<NivelSugerido | null>(null)

  const [nivel, setNivel] = useState<Nivel | null>(arranque.nivel)
  // LS21 · El año que puso el docente. `null` = todavía no eligió: ahí rige el que se leyó del archivo (ver `grado`).
  const [gradoElegido, setGrado] = useState<string | null>(arranque.grado)
  const [subjectName, setSubjectName] = useState(arranque.subjectName)
  const [iconName, setIconName] = useState<SubjectIconName>(arranque.iconName)
  const [colorName] = useState<SubjectColorName>(arranque.colorName)
  const [units, setUnits] = useState<ProgramUnit[]>(arranque.adoptadas.units)
  const [pedagogy, setPedagogy] = useState<PedagogyProfile>(arranque.pedagogy)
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
  const [showFileImport, setShowFileImport] = useState(arranque.secciones.importar)
  const [isSaving, setIsSaving] = useState(false)
  // LS446 · Con el asistente abierto y algo escrito (nombre, temario o cómo das la materia) distinto de lo que traía al abrirse, cerrar la pestaña o salir avisa.
  const firmaAlAbrir = useMemo(() => JSON.stringify([arranque.subjectName, arranque.adoptadas.units, arranque.pedagogy]), [arranque])
  const firmaDeAhora = useMemo(() => JSON.stringify([subjectName, units, pedagogy]), [subjectName, units, pedagogy])
  // Sucio mientras guarda: si el guardado falla, los cambios siguen sin guardar.
  useCambiosSinGuardar(open && firmaDeAhora !== firmaAlAbrir)
  // EQB7.5 (LS479) · Lo que la docente escribió queda también en el dispositivo (7 días, atado a su cuenta) por si se corta la sesión.
  const borrador = useBorradorLocal<BorradorDelAsistente>(
    `materia-${programToEdit?.id ?? 'nueva'}`,
    { subjectName, units, pedagogy, nivel, grado: gradoElegido, paso: step },
    {
      activo: open,
      sucio: firmaDeAhora !== firmaAlAbrir,
      // Si la materia cambió en el servidor desde que se escribió el borrador, ya no corresponde.
      firma: firmaAlAbrir,
      validar: esBorradorDelAsistente,
      alRecuperar: (b) => {
        // Los ids de lo recuperado quedan en uso: lo que se agregue después no puede repetirlos.
        for (const unit of b.units) {
          usedIds.current.add(unit.id)
          for (const topic of unit.topics) usedIds.current.add(topic.id)
        }
        setSubjectName(b.subjectName)
        setUnits(b.units)
        setPedagogy({ ...DEFAULT_PEDAGOGY, ...b.pedagogy })
        setNivel(b.nivel)
        setGrado(b.grado)
        // EQB9.8 · Vuelve al paso donde había quedado (sin paso guardado, al 1).
        const paso = pasoARecuperar(b.paso, orden, bloqueosDelAsistente(b.nivel, b.grado ?? '', b.subjectName, b.units, { ...DEFAULT_PEDAGOGY, ...b.pedagogy }))
        if (paso !== null) setStep(paso)
      },
    },
  )
  // EQB29.3 (H7) · Mientras hay un borrador por decidir el hook no guarda. No se muestran los pasos hasta decidir: así no se
  // escribe nada que se pierda, ni «seguir» pisa algo recién escrito. Cerrar sin decidir lo conserva. EQB30.1: también al editar,
  // donde «Empezar de nuevo» deja el asistente como se abrió, con lo guardado en la materia.
  const porDecidir = borrador.borradorEncontrado
  const preguntaDelBorrador = isEditing ? BORRADOR_AL_ABRIR.editar : BORRADOR_AL_ABRIR
  const [decisiones, setDecisiones] = useState(0)
  useEffect(() => {
    if (decisiones) pasoCortoRef.current?.focus()
  }, [decisiones])
  // Lo que falta se dice en tono neutro hasta que la persona intenta pasar de paso sin completarlo.
  const [intentoFallido, setIntentoFallido] = useState(false)
  // Two collapsible ways to grow "Tu temario": start open on curriculum since
  // most teachers begin from the official design, closed on custom since it's
  // only needed once they diverge from it.
  const [showCurriculumSection, setShowCurriculumSection] = useState(arranque.secciones.curriculum)
  const [showCustomSection, setShowCustomSection] = useState(arranque.secciones.custom)
  // AS4: qué contestó el docente a «¿Tenés tu programa en un archivo?».
  const [respuestaArchivo, setRespuestaArchivo] = useState<RespuestaArchivo>(null)
  // LS8: ticket del selector de archivos. Sube sólo en «Sí, subirlo»; el lector avisa cuál atendió.
  const [selectorPedido, setSelectorPedido] = useState(0)
  const [selectorAtendido, setSelectorAtendido] = useState(0)
  // Si el docente tocó una materia en el plan oficial de este paso (la lista queda a la vista para cambiarla).
  const [eligioMateriaEnPlan, setEligioMateriaEnPlan] = useState(false)

  // ─── Curriculum lookups ────────────────────────────────────────────────────
  // Las tres son la misma forma: una URL que existe sólo cuando están todos sus
  // insumos, y una lista que se vacía sola cuando dejan de estar. Ver
  // `useCurriculumLookup`.
  const { data: grades, isLoading: isLoadingGrades } = useCurriculumLookup<string>(
    open && nivel ? `/api/curriculum/grades?nivel=${encodeURIComponent(nivel)}` : null,
    'grades'
  )

  // LS21 · El año que se leyó del archivo se propone, nunca se impone: rige mientras el docente no eligió uno
  // (`gradoElegido === null`) y siempre que el nivel siga siendo el que se leyó. Si lo borra a mano, queda vacío.
  const gradoPrecargado = useMemo(() => {
    if (!sugerido || nivel !== sugerido.nivel || isLoadingGrades) return ''
    return gradoAPrecargar(sugerido.grado, grades) ?? ''
  }, [sugerido, nivel, grades, isLoadingGrades])
  const grado = gradoElegido ?? gradoPrecargado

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

  // When the curriculum offers the subject the teacher named (L17-b: ignoring accents
  // and case), browse it by default so step 3 opens with topics already on screen. Es un cálculo, no
  // un estado: depende sólo de la lista que volvió del servidor y del nombre que
  // escribió el docente.
  const browseMateria = useMemo(() => {
    if (browseMateriaChoice !== null) return browseMateriaChoice

    return (
      curriculumSubjects.find(
        (materia) => claveDeMateria(materia) === claveDeMateria(subjectName)
      ) ?? ''
    )
  }, [browseMateriaChoice, curriculumSubjects, subjectName])
  // L17-b: sin coincidencia ni otra elegida, y sin temario armado, se dice que el nombre no está en el plan (con la lista ya cargada).
  const noEstaEnElPlan = units.length === 0 && !browseMateria && curriculumSubjects.length > 0 ? subjectName.trim() || null : null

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
    setFocoAlTemario((n) => n + 1)
  }

  const addEmptyUnit = () => {
    const created: ProgramUnit = { id: nextId('u'), name: '', topics: [] }
    setUnits((prev) => [...prev, created])
    setActiveUnitId(created.id)
    return created.id
  }

  /** L14-b: al pasar al plan oficial, una unidad abierta a mano y sin escribir nada no queda frenando el guardado. */
  const sacarUnidadesVacias = () => {
    const vacias = new Set(units.filter((u) => !u.name.trim() && u.topics.length === 0).map((u) => u.id))
    if (vacias.size === 0) return
    setUnits((prev) => prev.filter((u) => !vacias.has(u.id)))
    setActiveUnitId((prev) => (prev && vacias.has(prev) ? null : prev))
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
    sacarUnidadesVacias()
    setShowFileImport(false)
    setRespuestaArchivo('plan')
    setShowCurriculumSection(true)
    if (!(nivel && grado)) {
      setCamino('curriculum')
      setStep(PASO.nivel)
    }
  }

  // ─── L14-b: las mismas salidas, a la vista, para quien no tiene archivo ─────
  const planOficialRef = useRef<HTMLDivElement | null>(null)
  // Lo que se abre queda más abajo: el foco va ahí cuando ya está dibujado. Un objeto nuevo por toque repite el efecto.
  const [focoSinArchivo, setFocoSinArchivo] = useState<{ unidad: string | null } | null>(null)
  useEffect(() => {
    if (!focoSinArchivo) return
    const destino = focoSinArchivo.unidad
      ? document.getElementById(`wizard-unidad-${focoSinArchivo.unidad}`)
      : planOficialRef.current?.querySelector<HTMLElement>('button')
    destino?.focus()
  }, [focoSinArchivo])
  const usarElPlanSinArchivo = () => {
    irAlPlanOficial()
    setFocoSinArchivo({ unidad: null })
  }
  const escribirSinArchivo = () => {
    // Tocarlo de nuevo vuelve a la unidad en blanco que ya se abrió, no suma otra.
    let unidad = units.find((u) => !u.name.trim() && u.topics.length === 0)?.id
    if (unidad) setActiveUnitId(unidad)
    else unidad = addEmptyUnit()
    setFocoSinArchivo({ unidad })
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
  const stepBlockers: Record<StepId, string | null> = useMemo(
    () => bloqueosDelAsistente(nivel, grado, subjectName, units, pedagogy),
    [nivel, grado, subjectName, units, pedagogy],
  )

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
      setIntentoFallido(true)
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
        throw new Error(data.error || A.errorGenerico)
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

      if (isEditing || !sinAvisoAlCrear) {
        toast({
          title: isEditing ? A.actualizada : A.creada,
          description: isEditing
            ? A.actualizadaDetalle(normalizedProgram.subjectName, contar(cleanUnits.length, 'unidad', 'unidades'))
            : A.creadaDetalle(normalizedProgram.subjectName, contar(cleanUnits.length, 'unidad', 'unidades')),
        })
      }
      borrador.borrar()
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
    sacarUnidadesVacias()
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
      {/* EQB23.3 · En columna y no en grilla: en una celda de grilla el `sticky` de la cabecera no sale de su fila. */}
      <DialogContent
        ref={contenidoRef}
        showCloseButton={false}
        className="flex max-w-[calc(100%-2rem)] sm:max-w-5xl max-h-[92vh] flex-col overflow-y-auto scroll-pt-20 scroll-pb-40 [&>*]:min-w-0 [&>*]:shrink-0"
        // Sin esto el foco inicial caería en la X, que ahora es lo primero del diálogo.
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          contenidoRef.current?.focus()
        }}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        {/* EQB23.3 · El título y la X quedan fijos. `-top-6` y `-mt-6` dependen del `p-6` de DialogContent. */}
        <div data-cabecera-de-materia className="sticky -top-6 z-10 -mx-6 -mt-6 flex items-center justify-between gap-3 bg-background px-6 pb-2 pt-4">
          <DialogTitle className="min-w-0 break-words text-texto">
            {isEditing ? WIZARD_TEMARIO.tituloEditar : WIZARD_TEMARIO.tituloCrear}
          </DialogTitle>
          <DialogClose className="-mr-3 inline-flex size-11 shrink-0 items-center justify-center rounded-sm text-texto-suave hover:text-texto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco">
            <X aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />
            <span className="sr-only">{CABECERA_DE_CREAR_MATERIA.cerrar}</span>
          </DialogClose>
        </div>
        <DialogDescription className="text-texto-suave">
          {!modoSubirPrograma
            ? WIZARD_TEMARIO.detalle
            : step === PASO.nivel && !(arranque.nivel && arranque.grado)
              ? SUBIR_PROGRAMA.primeroNivelYAnio
              : SUBIR_PROGRAMA.detalleDelArmado}
        </DialogDescription>

        {/* La región vive siempre: una que nace con su texto no se anuncia. */}
        <div role="status" aria-label={BORRADOR_LOCAL.etiqueta} className="empty:sr-only">
          {porDecidir && (
            <div data-borrador-al-abrir className="flex flex-col gap-3 rounded-md border border-accion-tenue-borde bg-accion-tenue p-4">
              <div>
                <p className="cuerpo-s m-0 font-semibold text-texto">{preguntaDelBorrador.titulo(fechaHoraCortaAR(porDecidir.guardadoEl))}</p>
                <p className="nota m-0 text-texto-suave">{preguntaDelBorrador.detalle}</p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Boton
                  onClick={() => {
                    borrador.recuperar()
                    setDecisiones((n) => n + 1)
                  }}
                >
                  {BORRADOR_AL_ABRIR.seguir}
                </Boton>
                <Boton
                  variante="secundario"
                  onClick={() => {
                    borrador.descartar()
                    setDecisiones((n) => n + 1)
                  }}
                >
                  {BORRADOR_AL_ABRIR.empezar}
                </Boton>
              </div>
            </div>
          )}
        </div>

        {!porDecidir && (
          <>

        {/* BM2f: en el celular, una línea («Paso 3 de 4 · Temario») en vez de la barra de pasos en dos filas.
            LS127: en pantallas anchas la línea sigue montada pero `sm:sr-only` (no `sm:hidden`: display:none no se anuncia), así el cambio de paso lo lee el lector de pantalla. */}
        <p ref={pasoCortoRef} tabIndex={-1} aria-live="polite" className="cuerpo-s rounded-sm font-semibold text-texto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco sm:sr-only sm:focus-visible:not-sr-only" data-paso-corto>
          {WIZARD_TEMARIO.pasoDe(Math.max(orden.indexOf(step), 0) + 1, orden.length, STEP_LABEL[step])}
        </p>
        <ol role="list" className="hidden flex-wrap items-center gap-2 pb-1 sm:flex">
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
                setGrado(null)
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
              onNombre={(nombre) => {
                // Una materia del plan elegida con su chip se conserva al retocar el nombre («Geografía» → «Geografía 2.º B»): AS4.
                // Sin elegir, la del plan se calcula del nombre (browseMateria).
                setSubjectName(nombre)
              }}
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
                  <div ref={planOficialRef}>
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
                        hayEjes={axes.length > 0}
                        noEstaEnElPlan={noEstaEnElPlan}
                        onEscribir={escribirSinArchivo}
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
                  </div>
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
                  onPlanOficial={hayPlanOficial ? usarElPlanSinArchivo : null}
                  onEscribir={escribirSinArchivo}
                />
              }
              panel={
                <PanelTemario
                  tituloRef={tituloDelTemarioRef}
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
          {/* El contenedor vive siempre (una región viva que nace con su texto no se anuncia); adentro, el aviso gris o, tras un intento, el error con ícono. */}
          <div aria-live="polite" className={currentBlocker ? undefined : 'sr-only'}>
            {intentoFallido && currentBlocker ? (
              <p role="alert" className="cuerpo-s flex items-start gap-1.5 font-semibold text-flojo" data-aviso-de-bloqueo="error">
                <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                <span>{currentBlocker}</span>
              </p>
            ) : (
              <p className="cuerpo-s text-texto-suave" data-aviso-de-bloqueo="pendiente">
                {currentBlocker}
              </p>
            )}
          </div>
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
              <Boton onClick={() => goToStep(siguiente)} aria-disabled={Boolean(currentBlocker) || undefined} className={APAGADO}>
                {WIZARD_TEMARIO.continuar}
              </Boton>
            ) : (
              <Boton onClick={handleSave} disabled={isSaving} aria-disabled={Boolean(currentBlocker) || undefined} className={APAGADO}>
                {isSaving ? <Cargando /> : null}
                {isEditing ? WIZARD_TEMARIO.guardar : WIZARD_TEMARIO.crear}
              </Boton>
            )}
          </div>
        </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

/**
 * LS21 · Cada apertura monta el asistente de cero: `key` = cuántas veces se abrió (y nada más). Así no hace falta un
 * efecto que reinicie ~25 estados al abrirse, y no se remonta al cerrar: el `Dialog` de Radix queda adentro del interno,
 * conserva su contenido mientras se anima la salida y devuelve el foco (LS17, `components/ui/dialog.tsx`).
 *
 * `programToEdit` e `initialPath` los fija quien abre: mientras está cerrado se sigue pasando lo último que había
 * abierto (el padre suele limpiarlos al cerrar y eso no debe vaciar el diálogo que se está yendo), y una vez abierto
 * no se reabsorben: el borrador del docente no se pisa porque cambie la materia por detrás.
 */
/** Un botón con un bloqueo sigue recibiendo el clic (para decir qué falta), pero se ve apagado como el deshabilitado del sistema. */
const APAGADO =
  'aria-disabled:cursor-not-allowed aria-disabled:border aria-disabled:border-borde aria-disabled:bg-superficie-base aria-disabled:text-texto-suave aria-disabled:hover:bg-superficie-base aria-disabled:hover:text-texto-suave'

export function TeacherSubjectWizard(props: TeacherSubjectWizardProps) {
  const aperturas = useAperturas(props.open)
  const [vigente, setVigente] = useState({ programToEdit: props.programToEdit ?? null, initialPath: props.initialPath ?? null })
  const actual = { programToEdit: props.programToEdit ?? null, initialPath: props.initialPath ?? null }
  if (props.open && (actual.programToEdit !== vigente.programToEdit || actual.initialPath !== vigente.initialPath)) {
    setVigente(actual)
  }
  const datos = props.open ? actual : vigente
  // L52 (C624): vencida, «Crear materia» no empieza los 4 pasos (el POST va a dar 402). Editar una que ya tiene, sí.
  const { llegado, vencido } = usePlanParaCrear(props.open && !props.programToEdit)
  // L53: al crear, el asistente no se dibuja hasta saber el plan; mientras, se dice que está abriendo (sin mover el foco).
  const abriendo = props.open && !datos.programToEdit && !llegado
  return (
    <>
      <Anuncio texto={abriendo && CARGANDO.nuevaMateria} />
      {abriendo ? (
        <p aria-hidden="true" data-abriendo-materia className="cuerpo-s fixed inset-x-4 bottom-24 z-50 mx-auto w-fit rounded-lg border border-borde bg-superficie-tarjeta px-4 py-3 text-texto">
          {CARGANDO.nuevaMateria}
        </p>
      ) : vencido && !datos.programToEdit ? (
        <DialogoDeLimite bloqueo={vencido.bloqueo} abierto={props.open} onCerrar={() => props.onOpenChange(false)} onCloseAutoFocus={props.onCloseAutoFocus} />
      ) : (
        <TeacherSubjectWizardConEstado key={aperturas} {...props} programToEdit={datos.programToEdit} initialPath={datos.initialPath} />
      )}
    </>
  )
}
