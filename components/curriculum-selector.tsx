'use client'

import { Cargando, CargandoConNombre } from '@/components/sistema/cargando'


import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useCargaInicial } from '@/lib/use-carga-inicial'
import { tiposSugeridosDelArea } from '@/lib/areas'
import { inferirArea } from '@/lib/inferir-area'
import { useSession } from 'next-auth/react'
import {
  Check,
  ChevronRight,
  CheckSquare,
  Square,
  Minus,
  ArrowLeft,
  Settings2,
  Upload,
  FileText,
  GraduationCap,
} from 'lucide-react'
import { CargaFallida } from '@/components/carga-fallida'
import { pedirJson } from '@/lib/pedir-json'
import { NIVEL_OPTIONS, type Nivel } from '@/lib/nivel-options'
import { QuestionTypeSelector } from '@/components/question-type-selector'
import { DEFAULT_QUESTION_TYPES } from '@/lib/question-types'
import {
  mergeQuestionTypeMixes,
  questionTypesFromMix,
  type QuestionTypeMix,
} from '@/lib/question-mix'
import { cn } from '@/lib/utils'
import type { QuestionType } from '@/lib/types'
import { textoDelError } from '@/lib/mensaje-de-error'
import { CARGANDO, contar, ERRORES, LECTURA_DE_PROGRAMA, PRACTICAR_DOCENTE, ESPERANDO } from '@/lib/textos'
import { ACEPTA_PROGRAMA, avisoDePesoDelPrograma } from '@/lib/lectura-programa'

// ─── Types ────────────────────────────────────────────────────────────────────

type QuizMode = 'teorico' | 'practico' | 'mixto'

const ETIQUETA_MODO: Record<QuizMode, string> = { teorico: 'Teoría', practico: 'Ejercicios', mixto: 'Teoría y ejercicios' }
const ETIQUETA_DIFICULTAD = { basico: 'Básico', intermedio: 'Intermedio', avanzado: 'Avanzado' } as const

interface Eje {
  eje: string
  temas: string[]
  /**
   * Mezcla de tipos de pregunta que sugiere el programa de cátedra para esta
   * unidad (migración 023). `null` en todo K-12 y en cualquier programa que no
   * la declare. Ver lib/question-mix.ts.
   */
  tiposPregunta?: QuestionTypeMix | null
}

interface SelectedTopicMap {
  // key: `${eje}||${tema}` → true
  [key: string]: boolean
}

export interface CurriculumSelection {
  nivel: Nivel
  grado: string
  materia: string
  /**
   * Carrera terciaria. Vacío en Primario y Secundario, que se organizan por
   * grado. En Superior distingue el programa de una carrera del de otra: sin
   * esto, "Matemática" de la tecnicatura en sistemas y "Matemática" de un
   * profesorado serían la misma materia para el selector.
   */
  carrera: string
  selectedTopics: { id: string; name: string; eje: string }[]
  mode: QuizMode
  questionCount: number
  difficulty: 'basico' | 'intermedio' | 'avanzado'
  questionTypes: QuestionType[]
}

interface CurriculumSelectorProps {
  onStartQuiz: (selection: CurriculumSelection) => void
  onCancel?: () => void
  /** BK7: el texto del «Volver» de arriba, si no es el de siempre («Volver a Mis tareas»). */
  volverTexto?: string
  /** Pre-seeds nivel/grado from the student's saved profile so returning
   *  students skip straight to the materia step instead of re-selecting
   *  nivel/grado every session. Omit (or pass null) to start at 'nivel' as before. */
  initialNivel?: Nivel | null
  initialGrado?: string | null
}

// ─── Main component ───────────────────────────────────────────────────────────

/**
 * `carrera` viaja como query param sólo cuando tiene valor. Ausente, la API
 * filtra por `carrera IS NULL`, que es lo correcto para Primario y Secundario
 * y lo que evita que una materia de una tecnicatura aparezca en 4to año.
 */
const carreraParam = (c: string) => (c ? `&carrera=${encodeURIComponent(c)}` : '')

export function CurriculumSelector({ onStartQuiz, onCancel, volverTexto, initialNivel, initialGrado }: CurriculumSelectorProps) {
  const { data: session } = useSession()
  const isDocente = session?.user?.role === 'DOCENTE'
  /**
   * El atajo de "volver directo a materia" vale para K-12, donde (nivel, grado)
   * identifican por completo el lugar del alumno en el currículum.
   *
   * En Superior NO alcanzan: falta la carrera, y saltear a 'materia' sin ella
   * consulta la API con `carrera IS NULL`, que en Superior no matchea ninguna
   * fila. El alumno cuyo perfil ya dice Superior/1er Año veía "No hay materias
   * cargadas para este nivel todavía" — justo el caso de los 31 alumnos que
   * motivaron esto. Por eso Superior arranca en su propio paso de carrera.
   */
  const isSuperiorPreseed = initialNivel === 'Superior'
  const hasPreseed = Boolean(initialNivel && initialGrado) && !isSuperiorPreseed

  // Step machine: nivel → grado → materia → topics → params
  //
  // Superior tiene dos caminos y se bifurca en 'superior-carrera':
  //   precargado: nivel → superior-carrera → grado → materia → topics → params
  //   propio    : nivel → superior-carrera → superior-form → topics → params
  // El segundo es el que existía antes de que hubiera currículos Superior
  // cargados, y se conserva para quien no tiene su carrera en la lista.
  //
  // When both initialNivel/initialGrado are provided, we start straight at 'materia'.
  type Step = 'nivel' | 'grado' | 'materia' | 'topics' | 'params' | 'superior-form' | 'superior-carrera'
  const idCarrera = useId()
  const idAnio = useId()
  const idPrograma = useId()
  const [step, setStep] = useState<Step>(
    hasPreseed ? 'materia' : isSuperiorPreseed ? 'superior-carrera' : 'nivel'
  )

  const [nivel, setNivel] = useState<Nivel | null>(
    hasPreseed || isSuperiorPreseed ? initialNivel! : null
  )
  const [grades, setGrades] = useState<string[]>([])
  const [grado, setGrado] = useState<string>(hasPreseed ? initialGrado! : '')
  const [subjects, setSubjects] = useState<string[]>([])
  const [materia, setMateria] = useState<string>('')
  const [axes, setAxes] = useState<Eje[]>([])
  /**
   * Mensaje de la última falla de la API del currículum, o null. Lo comparten
   * los cuatro pasos de la cascada porque sólo uno corre a la vez.
   *
   * Separado de las listas a propósito: "no hay temas" y "no pude traer los
   * temas" son estados distintos y tienen que verse distintos. Ver `pedirJson`.
   */
  const [loadError, setLoadError] = useState<string | null>(null)
  const [selected, setSelected] = useState<SelectedTopicMap>({})
  const [loadingData, setLoadingData] = useState(false)

  // Superior flow state. `carrera` la comparten los dos caminos: en el
  // precargado sale de la lista, en el propio la escribe el alumno.
  const [careers, setCareers] = useState<string[]>([])
  const [carrera, setCarrera] = useState('')
  // W5: el ensayo va primero en "Más tipos" si la materia es de un área conceptual.
  const tiposSugeridos = useMemo(() => (materia ? tiposSugeridosDelArea(inferirArea(materia, carrera).area) : []), [materia, carrera])
  /**
   * Cuál de los dos caminos de Superior se tomó. No se deduce de otro estado a
   * propósito: `materia` y `carrera` terminan con valor en ambos, así que
   * inferirlo daría una navegación hacia atrás que a veces acierta.
   */
  const [superiorPath, setSuperiorPath] = useState<'precargado' | 'propio' | null>(null)
  const [anioCarrera, setAnioCarrera] = useState('')
  const [uploadedFile, setUploadedFile] = useState<File | null>(null)
  const [parsedUnits, setParsedUnits] = useState<{ id: string; name: string; topics: { id: string; name: string }[] }[]>([])
  const [uploadLoading, setUploadLoading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Quiz params
  const [mode, setMode] = useState<QuizMode>('mixto')
  const [questionCount, setQuestionCount] = useState(20)
  const [difficulty, setDifficulty] = useState<'basico' | 'intermedio' | 'avanzado'>('intermedio')
  const [questionTypes, setQuestionTypes] = useState<QuestionType[]>(DEFAULT_QUESTION_TYPES)
  /**
   * Se enciende apenas el usuario toca los chips. A partir de ahí la sugerencia
   * del currículum no vuelve a pisar la selección: volver atrás a cambiar un
   * tema no puede deshacer lo que la persona eligió a mano.
   */
  const [questionTypesTouched, setQuestionTypesTouched] = useState(false)

  // ─── Data fetching ──────────────────────────────────────────────────────────

  // LS131b · La lectura más nueva manda (mismo patrón que `mis-aulas`: un número por lectura y un `montado`).
  // Una respuesta vieja del mismo tipo (carreras, años, materias o temas) no pisa su lista; y la carga y el error,
  // que comparten los cuatro pasos, sólo los toca la última lectura que salió, sea del tipo que sea.
  const ultimaLectura = useRef(0)
  const ultimaPorTipo = useRef({ carreras: 0, anios: 0, materias: 0, temas: 0 })
  const montado = useRef(true)
  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  /**
   * LS131 · El ciclo que comparten las cuatro lecturas de la cascada (carreras, años, materias y temas):
   * se prende la carga, se limpia el error, se lee con `pedirJson` (que ya resuelve la sesión vencida) y se
   * apaga la carga pase lo que pase. Qué hacer con los datos, o con el fallo, lo decide cada paso.
   * Devuelve `false` si la respuesta ya no vale (hay una lectura más nueva del mismo tipo, o el selector se desmontó).
   */
  const leer = useCallback(
    async <T,>(tipo: keyof typeof ultimaPorTipo.current, ruta: string, alTraer: (datos: T) => void, alFallar: () => void = () => {}) => {
      const lectura = ++ultimaLectura.current
      const delTipo = ++ultimaPorTipo.current[tipo]
      const sigueVigente = () => montado.current && delTipo === ultimaPorTipo.current[tipo]
      setLoadingData(true)
      setLoadError(null)
      try {
        const res = await pedirJson<T>(ruta)
        if (!montado.current) return false
        if ('error' in res) {
          if (sigueVigente()) alFallar()
          if (lectura === ultimaLectura.current) setLoadError(res.error)
          return sigueVigente()
        }
        if (!sigueVigente()) return false
        alTraer(res.data)
        return true
      } finally {
        if (montado.current && lectura === ultimaLectura.current) setLoadingData(false)
      }
    },
    [],
  )

  const fetchCareers = useCallback(async (n: Nivel) => {
    // Es el único de los cuatro que degrada en vez de cortar: sin lista de carreras el alumno todavía puede
    // subir su programa propio, y dejarlo sin ese camino sería peor que el error. Pero el error queda registrado
    // (`loadError`), así que la pantalla puede decirlo en vez de fingir que no hay ninguna.
    // `null` = esta lectura ya no vale (hay una más nueva o el selector se desmontó): quien la pidió no sigue.
    let lista: string[] = []
    const vale = await leer<{ careers?: string[] }>('carreras', `/api/curriculum/careers?nivel=${encodeURIComponent(n)}`, (d) => {
      lista = d.careers ?? []
    })
    return vale ? lista : null
  }, [leer])

  const fetchGrades = useCallback(
    (n: Nivel, c = '') =>
      leer<{ grades?: string[] }>('anios', `/api/curriculum/grades?nivel=${encodeURIComponent(n)}${carreraParam(c)}`, (d) => setGrades(d.grades ?? []), () => setGrades([])),
    [leer],
  )

  const fetchSubjects = useCallback(
    (n: Nivel, g: string, c = '') =>
      leer<{ subjects?: string[] }>(
        'materias',
        `/api/curriculum/subjects?nivel=${encodeURIComponent(n)}&grado=${encodeURIComponent(g)}${carreraParam(c)}`,
        (d) => setSubjects(d.subjects ?? []),
        () => setSubjects([]),
      ),
    [leer],
  )

  /**
   * Distingue "la materia no tiene temas cargados" de "la consulta falló".
   *
   * Antes las dos daban lo mismo: `setAxes(data.axes ?? [])` sin mirar
   * `res.ok`, y la pantalla mostraba el estado vacío. Con eso, `/practicar`
   * estuvo nueve días caído en producción para TODOS los niveles —la ruta
   * devolvía 500 porque faltaba la migración 023— y se leía como "todavía no
   * cargamos el temario". Un fallo disfrazado de dato ausente no se reporta
   * solo: hay que ir a buscarlo, y nadie va a buscar lo que parece normal.
   */
  const fetchTopics = useCallback(
    (n: Nivel, g: string, m: string, c = '') =>
      leer<{ axes?: Eje[] }>(
        'temas',
        `/api/curriculum/topics?nivel=${encodeURIComponent(n)}&grado=${encodeURIComponent(g)}&materia=${encodeURIComponent(m)}${carreraParam(c)}`,
        (d) => {
          setSelected({})
          setAxes(d.axes ?? [])
        },
        () => {
          setSelected({})
          setAxes([])
        },
      ),
    [leer],
  )

  // Pre-seeded return visit: skip straight to materia, fetching subjects
  // for the saved nivel/grado immediately instead of waiting for a click.
  // El alumno de Superior arranca en la carrera (ver `isSuperiorPreseed`), así
  // que lo que se precarga ahí es la lista de carreras, no la de materias.
  const precargado = useRef(false)
  // LS8: la carga que trae la visita (nivel y grado ya elegidos) sale de `useCargaInicial`; el candado la deja en una sola vez.
  const cargarPrecargado = useCallback(() => {
    // Una sola vez por montaje: es la visita que ya trae nivel/grado, no un efecto que siga a las props.
    if (precargado.current) return
    precargado.current = true
    if (hasPreseed) {
      fetchSubjects(initialNivel!, initialGrado!)
      return
    }
    if (isSuperiorPreseed) {
      fetchCareers('Superior').then((list) => {
        if (!list) return
        setCareers(list)
        setSuperiorPath(list.length > 0 ? null : 'propio')
        if (list.length === 0) setStep('superior-form')
      })
    }
  }, [hasPreseed, isSuperiorPreseed, initialNivel, initialGrado, fetchSubjects, fetchCareers])
  useCargaInicial(cargarPrecargado)

  // ─── Step handlers ──────────────────────────────────────────────────────────

  // LS131b · `handleNivel` espera la lista de carreras antes de cambiar de paso: si en el medio se eligió otro nivel,
  // la respuesta tardía de Superior no puede llevar a la persona a un paso que ya dejó.
  const ultimoNivelElegido = useRef(0)
  const handleNivel = async (n: Nivel) => {
    const turno = ++ultimoNivelElegido.current
    setNivel(n)
    setGrado('')
    setMateria('')
    setCarrera('')
    setAxes([])
    setSelected({})
    setLoadError(null)
    if (n === 'Superior') {
      const list = await fetchCareers(n)
      if (!list || turno !== ultimoNivelElegido.current) return
      setCareers(list)
      setSuperiorPath(list.length > 0 ? null : 'propio')
      // Sin ninguna carrera cargada, el paso intermedio no ofrecería más que un
      // único botón: se saltea directo al flujo de subir el programa, que es
      // exactamente el comportamiento anterior a la migración 022.
      setStep(list.length > 0 ? 'superior-carrera' : 'superior-form')
    } else {
      fetchGrades(n)
      setStep('grado')
    }
  }

  /** Camino precargado: la carrera sale de `curriculum`, no la escribe el alumno. */
  const handleCarrera = (c: string) => {
    setSuperiorPath('precargado')
    setCarrera(c)
    setGrado('')
    setMateria('')
    setAxes([])
    setSelected({})
    fetchGrades('Superior', c)
    setStep('grado')
  }

  const handleGrado = (g: string) => {
    setGrado(g)
    setMateria('')
    setAxes([])
    setSelected({})
    fetchSubjects(nivel!, g, carrera)
    setStep('materia')
  }

  const handleMateria = (m: string) => {
    setMateria(m)
    setAxes([])
    setSelected({})
    fetchTopics(nivel!, grado, m, carrera)
    setStep('topics')
  }

  // ─── Superior custom flow ────────────────────────────────────────────────────

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    // BK1: el tope de 5 MB se avisa antes de subir, con el peso de verdad.
    const pesado = avisoDePesoDelPrograma(file.size)
    if (pesado) {
      setUploadedFile(null)
      setParsedUnits([])
      setUploadError(pesado)
      return
    }
    setUploadedFile(file)
    setUploadError(null)
    setParsedUnits([])
    // El camino de programa propio llena `axes` sin pasar por fetchTopics, así
    // que un error viejo de la ruta no debe sobrevivirle.
    setLoadError(null)
    setUploadLoading(true)

    try {
      const form = new FormData()
      form.append('file', file)
      const res = await fetch('/api/curriculum/parse-program', { method: 'POST', body: form })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Error al procesar el archivo')
      const units = data.units ?? []
      setParsedUnits(units)
      // Seed axes from parsed units so the topics step can show them
      setAxes(units.map((u: { name: string; topics: { name: string }[] }) => ({
        eje: u.name,
        temas: u.topics.map((t: { name: string }) => t.name),
      })))
      setSelected({})
    } catch (err) {
      setUploadError(textoDelError(err, ERRORES.subirArchivo))
    } finally {
      setUploadLoading(false)
    }
  }

  const handleSuperiorContinue = () => {
    if (!carrera.trim()) return
    setSuperiorPath('propio')
    setMateria(carrera)
    setGrado(anioCarrera || 'No especificado')
    setStep('topics')
  }

  // ─── Checkbox logic ─────────────────────────────────────────────────────────

  const topicKey = (eje: string, tema: string) => `${eje}||${tema}`

  const toggleTema = (eje: string, tema: string) => {
    const k = topicKey(eje, tema)
    setSelected((prev) => ({ ...prev, [k]: !prev[k] }))
  }

  const ejeState = (eje: Eje): 'all' | 'some' | 'none' => {
    const checked = eje.temas.filter((t) => selected[topicKey(eje.eje, t)])
    if (checked.length === 0) return 'none'
    if (checked.length === eje.temas.length) return 'all'
    return 'some'
  }

  const toggleEje = (eje: Eje) => {
    const state = ejeState(eje)
    const next = state === 'all' ? false : true
    setSelected((prev) => {
      const updated = { ...prev }
      for (const t of eje.temas) {
        updated[topicKey(eje.eje, t)] = next
      }
      return updated
    })
  }

  const selectedCount = Object.values(selected).filter(Boolean).length

  const buildTopicList = () => {
    const list: CurriculumSelection['selectedTopics'] = []
    for (const ax of axes) {
      for (const t of ax.temas) {
        if (selected[topicKey(ax.eje, t)]) {
          list.push({ id: `${ax.eje}-${t}`.toLowerCase().replace(/\s+/g, '-'), name: t, eje: ax.eje })
        }
      }
    }
    return list
  }

  /**
   * Pre-tilda los tipos de pregunta que sugiere el programa para las unidades
   * elegidas — un default, no un candado: los chips siguen siendo editables y
   * cualquier cambio manual apaga esto para siempre vía `questionTypesTouched`.
   *
   * Se calcula sobre los ejes SELECCIONADOS y no sobre todos los de la materia:
   * un cuestionario de sólo Lógica no debería salir mayoritariamente numérico
   * porque la unidad de Derivadas exista en el mismo programa.
   */
  const handleConfirmTopics = () => {
    if (selectedCount === 0) return

    if (!questionTypesTouched) {
      const selectedEjes = new Set(buildTopicList().map((t) => t.eje))
      const mixes = axes
        .filter((ax) => selectedEjes.has(ax.eje))
        .map((ax) => ax.tiposPregunta)
        .filter((mix): mix is QuestionTypeMix => Boolean(mix))

      const suggested = questionTypesFromMix(mergeQuestionTypeMixes(mixes))
      if (suggested.length > 0) setQuestionTypes(suggested)
    }

    setStep('params')
  }

  const handleStart = () => {
    onStartQuiz({
      nivel: nivel!,
      grado,
      materia,
      carrera,
      selectedTopics: buildTopicList(),
      mode,
      questionCount,
      difficulty,
      questionTypes,
    })
  }

  /**
   * Migas de los pasos finales. La carrera va acá y no en el nombre de la
   * materia: es lo que le confirma al alumno que "Matemática" es la de SU
   * carrera y no una materia suelta de nivel Superior.
   */
  const breadcrumb = [
    nivel,
    carrera || null,
    nivel === 'Primario' ? grado.replace(/Año/gi, 'Grado') : grado,
  ]
    .filter(Boolean)
    .join(' · ')

  // ─── Back navigation ─────────────────────────────────────────────────────────

  const goBack = () => {
    if (step === 'grado') {
      // En Superior el paso anterior a 'grado' es la carrera, no el nivel.
      setStep(nivel === 'Superior' ? 'superior-carrera' : 'nivel')
      setGrades([])
    }
    else if (step === 'materia') {
      setStep('grado')
      setSubjects([])
      // If we skipped straight to 'materia' via a pre-seeded nivel/grado, the
      // 'grado' step never fetched its list — fetch it now so going back works.
      if (grades.length === 0 && nivel) fetchGrades(nivel, carrera)
    }
    else if (step === 'superior-carrera') { setStep('nivel'); setCareers([]) }
    // Con carreras cargadas el paso anterior es la bifurcación; sin ellas se
    // llegó salteándola, así que volver tiene que llevar al nivel.
    else if (step === 'superior-form') { setStep(careers.length > 0 ? 'superior-carrera' : 'nivel') }
    // 'topics' vuelve a donde se eligieron los temas, que difiere según el
    // camino: la materia en el precargado, el formulario en el propio.
    else if (step === 'topics') {
      setStep(superiorPath === 'propio' ? 'superior-form' : 'materia')
      setAxes([])
      setSelected({})
    }
    else if (step === 'params') { setStep('topics') }
  }

  // ─── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="relative min-h-screen bg-superficie-base overflow-hidden">

      <div className="relative z-10 max-w-2xl mx-auto px-4 py-8">

        {/* Back button */}
        {step !== 'nivel' ? (
          <button
            type="button"
            onClick={goBack}
            className="flex min-h-11 items-center gap-2 cuerpo-s text-texto-suave hover:text-texto mb-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Volver
          </button>
        ) : (
          onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="flex min-h-11 items-center gap-2 cuerpo-s text-texto-suave hover:text-texto mb-2 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              {volverTexto ?? PRACTICAR_DOCENTE.volverAlumno}
            </button>
          )
        )}

        {/* ── STEP: Nivel ─────────────────────────────────────────────────── */}
        {step === 'nivel' && (
          <div>
            <h1 className="titulo-l text-texto mb-1">¿Qué nivel querés trabajar?</h1>
            <p className="text-texto-suave cuerpo-s mb-8">Seleccioná el nivel educativo para comenzar.</p>

            <div className="grid gap-4">
              {NIVEL_OPTIONS.map(({ value, label, sub, Icon, color }) => (
                <button
                  type="button"
                  key={value}
                  onClick={() => handleNivel(value)}
                  className="flex items-center gap-5 p-5 rounded-lg border border-borde bg-superficie-tarjeta hover:border-accion transition-colors text-left"
                >
                  <div className={`w-12 h-12 rounded-lg ${color} flex items-center justify-center flex-shrink-0`}>
                    <Icon className="w-6 h-6 text-texto-sobre-accion" />
                  </div>
                  <div className="flex-1">
                    <p className="font-semibold text-texto">{label}</p>
                    <p className="nota text-texto-suave">{sub}</p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-texto-suave" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ── STEP: Carrera (Superior) ────────────────────────────────────── */}
        {step === 'superior-carrera' && (
          <div>
            <p className="etiqueta uppercase text-accion mb-1">Nivel Superior</p>
            <h1 className="titulo-l text-texto mb-1">¿Qué carrera cursás?</h1>
            <p className="text-texto-suave cuerpo-s mb-8">
              Elegí tu carrera para ver las materias de su plan de estudios.
            </p>

            {loadingData ? (
              <CargandoConNombre etiqueta={CARGANDO.carrerasYMaterias} className="py-12" />
            ) : loadError ? (
              /* Acá el error NO deja al alumno sin salida: abajo sigue el botón
                 de subir el programa propio, que es el camino que existía antes
                 de que hubiera carreras precargadas. Lo que cambia es que la
                 lista vacía deja de mentir. */
              <CargaFallida
                que="las carreras"
                detalle={loadError}
                onReintentar={() => {
                  fetchCareers('Superior').then((list) => list && setCareers(list))
                }}
              />
            ) : (
              <div className="grid gap-3">
                {careers.map((c) => (
                  <button
                    type="button"
                    key={c}
                    onClick={() => handleCarrera(c)}
                    className="flex items-center gap-4 p-4 rounded-lg border border-borde bg-superficie-tarjeta hover:border-accion hover:bg-accion-tenue transition-colors text-left"
                  >
                    <div className="w-10 h-10 rounded-lg bg-logrado flex items-center justify-center flex-shrink-0">
                      <GraduationCap className="w-5 h-5 text-texto-sobre-accion" />
                    </div>
                    <span className="flex-1 font-semibold cuerpo-s text-texto">{c}</span>
                    <ChevronRight className="w-5 h-5 text-texto-suave" />
                  </button>
                ))}
              </div>
            )}

            {/* Escape hatch: el flujo que existía antes de que hubiera carreras
                precargadas sigue disponible para quien no está en la lista. */}
            <button
              type="button"
              onClick={() => {
                setSuperiorPath('propio')
                setCarrera('')
                setStep('superior-form')
              }}
              className="mt-6 w-full flex min-h-11 items-center justify-center gap-2 p-4 rounded-lg border border-dashed border-borde cuerpo-s text-texto-suave hover:text-texto hover:border-accion transition-colors"
            >
              <Upload className="w-4 h-4" />
              Mi carrera no está en la lista — subir mi programa
            </button>
          </div>
        )}

        {/* ── STEP: Grado ─────────────────────────────────────────────────── */}
        {step === 'grado' && (
          <div>
            <p className="etiqueta uppercase text-accion mb-1">
              {nivel === 'Superior' && carrera ? `${nivel} · ${carrera}` : nivel}
            </p>
            <h1 className="titulo-l text-texto mb-1">
              {nivel === 'Primario' ? '¿Qué grado?' : '¿Qué año?'}
            </h1>
            <p className="text-texto-suave cuerpo-s mb-8">
              {nivel === 'Primario' ? 'Elegí el grado para ver las materias disponibles.' : 'Elegí el año para ver las materias disponibles.'}
            </p>

            {loadingData ? (
              <CargandoConNombre etiqueta={CARGANDO.carrerasYMaterias} className="py-12" />
            ) : loadError ? (
              <CargaFallida
                que="los años"
                detalle={loadError}
                onReintentar={() => fetchGrades(nivel!, carrera)}
              />
            ) : grades.length === 0 ? (
              <p className="text-texto-suave cuerpo-s text-center py-12">No hay contenidos cargados para este nivel todavía.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {grades.map((g) => (
                  <button
                    type="button"
                    key={g}
                    onClick={() => handleGrado(g)}
                    className="p-4 text-left rounded-lg border border-borde bg-superficie-tarjeta hover:border-accion hover:bg-accion-tenue font-semibold cuerpo-s text-texto transition-colors"
                  >
                    {nivel === 'Primario' ? g.replace(/Año/gi, 'Grado') : g}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── STEP: Materia ────────────────────────────────────────────────── */}
        {step === 'materia' && (
          <div>
            <p className="etiqueta uppercase text-accion mb-1">
              {breadcrumb}
            </p>
            <h1 className="titulo-l text-texto mb-1">¿Qué materia?</h1>
            <p className="text-texto-suave cuerpo-s mb-8">Seleccioná la materia para ver los ejes y temas.</p>

            {loadingData ? (
              <CargandoConNombre etiqueta={CARGANDO.carrerasYMaterias} className="py-12" />
            ) : loadError ? (
              <CargaFallida
                que="las materias"
                detalle={loadError}
                onReintentar={() => fetchSubjects(nivel!, grado, carrera)}
              />
            ) : subjects.length === 0 ? (
              <p className="text-texto-suave cuerpo-s text-center py-12">No hay materias cargadas para este nivel todavía.</p>
            ) : (
              <div className="grid gap-3">
                {subjects.map((s) => (
                  <button
                    type="button"
                    key={s}
                    onClick={() => handleMateria(s)}
                    className="flex items-center justify-between gap-3 p-4 text-left rounded-lg border border-borde bg-superficie-tarjeta hover:border-accion hover:bg-accion-tenue font-semibold cuerpo-s text-texto transition-colors"
                  >
                    {s}
                    <ChevronRight className="w-4 h-4 text-texto-suave" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── STEP: Topics (Ejes + Temas checkboxes) ───────────────────────── */}
        {step === 'topics' && (
          <div>
            <p className="etiqueta uppercase text-accion mb-1">
              {breadcrumb} · {materia}
            </p>
            <h1 className="titulo-l text-texto mb-1">Seleccioná los temas</h1>
            <p className="text-texto-suave cuerpo-s mb-6">Elegí uno o más temas. Podés seleccionar ejes completos.</p>

            {loadingData ? (
              <CargandoConNombre etiqueta={CARGANDO.carrerasYMaterias} className="py-12" />
            ) : loadError ? (
              <CargaFallida
                que="los temas"
                detalle={loadError}
                onReintentar={() => fetchTopics(nivel!, grado, materia, carrera)}
              />
            ) : axes.length === 0 ? (
              <p className="text-texto-suave cuerpo-s text-center py-12">No hay temas cargados para esta materia todavía.</p>
            ) : (
              <>
                <div className="space-y-4 mb-6">
                  {axes.map((ax) => {
                    const state = ejeState(ax)
                    return (
                      <div key={ax.eje} className="border border-borde rounded-lg overflow-hidden">
                        {/* Eje header */}
                        <button
                          type="button"
                          aria-pressed={state === 'all' ? true : state === 'some' ? 'mixed' : false}
                          onClick={() => toggleEje(ax)}
                          className="flex min-h-11 items-center gap-3 w-full px-4 py-3 bg-superficie-suave hover:bg-accion-tenue transition-colors text-left"
                        >
                          <span className="flex-shrink-0 text-accion">
                            {state === 'all' ? (
                              <CheckSquare className="w-5 h-5" />
                            ) : state === 'some' ? (
                              <Minus className="w-5 h-5" />
                            ) : (
                              <Square className="w-5 h-5 text-texto" />
                            )}
                          </span>
                          <span className="font-semibold cuerpo-s text-texto flex-1">{ax.eje}</span>
                          <span className="nota text-texto">
                            {ax.temas.filter((t) => selected[topicKey(ax.eje, t)]).length}/{ax.temas.length}
                          </span>
                        </button>

                        {/* Temas */}
                        <div className="divide-y divide-borde">
                          {ax.temas.map((tema) => {
                            const k = topicKey(ax.eje, tema)
                            const checked = !!selected[k]
                            return (
                              <button
                                type="button"
                                key={k}
                                aria-pressed={checked}
                                onClick={() => toggleTema(ax.eje, tema)}
                                className={cn(
                                  'flex min-h-11 items-center gap-3 w-full px-4 py-2.5 text-left transition-colors',
                                  checked ? 'bg-accion-tenue hover:bg-superficie-suave' : 'hover:bg-accion-tenue'
                                )}
                              >
                                <span className="flex-shrink-0">
                                  {checked ? (
                                    <CheckSquare className="w-4 h-4 text-accion" />
                                  ) : (
                                    <Square className="w-4 h-4 text-texto-suave" />
                                  )}
                                </span>
                                <span className={cn('cuerpo-s', checked ? 'text-texto font-medium' : 'text-texto-suave')}>
                                  {tema}
                                </span>
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* Sticky confirm bar */}
                <div className="sticky bottom-4 flex items-center justify-between gap-4 p-4 bg-superficie-tarjeta border border-borde rounded-lg">
                  <span className="cuerpo-s text-texto-suave">
                    {selectedCount === 0 ? 'Ningún tema seleccionado' : `${selectedCount} tema${selectedCount > 1 ? 's' : ''} seleccionado${selectedCount > 1 ? 's' : ''}`}
                  </span>
                  <button
                    type="button"
                    onClick={handleConfirmTopics}
                    disabled={selectedCount === 0}
                    className="flex min-h-11 items-center gap-2 px-5 py-2.5 rounded-lg bg-accion text-texto-sobre-accion font-bold cuerpo-s hover:bg-accion-hover transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Configurar cuestionario
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* ── STEP: Superior custom form ────────────────────────────── */}
        {step === 'superior-form' && (
          <div>
            <p className="etiqueta uppercase text-accion mb-1">Nivel Superior / Terciario</p>
            <h1 className="titulo-l text-texto mb-1">Datos de la carrera</h1>
            <p className="text-texto-suave cuerpo-s mb-8">
              {LECTURA_DE_PROGRAMA.indicacionSuperior}
            </p>

            <div className="space-y-5 mb-6">
              {/* Carrera */}
              <div>
                <label htmlFor={idCarrera} className="block cuerpo-s font-semibold text-texto mb-1.5">
                  Nombre de la carrera <span className="text-flojo" aria-hidden="true">*</span>
                </label>
                <input autoComplete="off"
                  id={idCarrera}
                  autoCapitalize="words"
                  type="text"
                  value={carrera}
                  aria-required="true"
                  onChange={(e) => setCarrera(e.target.value)}
                  placeholder="Ej: Ingeniería en Sistemas, Licenciatura en Enfermería…"
                  className="w-full min-h-11 px-4 py-2.5 rounded-lg border border-borde bg-superficie-tarjeta text-texto placeholder:text-texto-suave cuerpo-s focus:border-accion"
                />
              </div>

              {/* Año */}
              <div>
                <label htmlFor={idAnio} className="block cuerpo-s font-semibold text-texto mb-1.5">
                  Año de la carrera
                </label>
                <input autoComplete="off"
                  id={idAnio}
                  type="text"
                  value={anioCarrera}
                  onChange={(e) => setAnioCarrera(e.target.value)}
                  placeholder="Ej: 1er año, 3er año…"
                  className="w-full min-h-11 px-4 py-2.5 rounded-lg border border-borde bg-superficie-tarjeta text-texto placeholder:text-texto-suave cuerpo-s focus:border-accion"
                />
              </div>

              {/* Programa (PDF/DOCX) */}
              <div>
                {/* LS185: el input de archivo está oculto y lo abre el botón, así que no hay control al que atar un <label>: es un texto que el botón referencia. */}
                <p id={idPrograma} className="block cuerpo-s font-semibold text-texto mb-1.5">
                  {LECTURA_DE_PROGRAMA.etiquetaSuperior}
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ACEPTA_PROGRAMA}
                  className="hidden"
                  onChange={handleFileChange}
                />
                <button
                  type="button"
                  aria-pressed={Boolean(uploadedFile && !uploadError)}
                  aria-describedby={idPrograma}
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadLoading}
                  className={cn(
                    'w-full flex min-h-11 items-center justify-center gap-3 px-4 py-3 rounded-lg border-2 border-dashed transition-colors',
                    uploadedFile && !uploadError
                      ? 'border-accion bg-accion-tenue text-texto'
                      : 'border-borde hover:border-borde-fuerte text-texto-suave hover:text-texto'
                  )}
                >
                  {uploadLoading ? (
                    <><Cargando className="w-4 h-4" /><span className="cuerpo-s">{ESPERANDO.leyendoArchivo}</span></>
                  ) : uploadedFile && !uploadError ? (
                    <><Check className="w-4 h-4 shrink-0" aria-hidden="true" /><FileText className="w-4 h-4" /><span className="cuerpo-s font-medium">{uploadedFile.name}</span></>
                  ) : (
                    <><Upload className="w-4 h-4" /><span className="cuerpo-s">{LECTURA_DE_PROGRAMA.botonSuperior}</span></>
                  )}
                </button>

                {uploadError && (
                  <p className="mt-2 nota text-flojo">{uploadError}</p>
                )}
                {parsedUnits.length > 0 && (
                  <p className="mt-2 nota text-logrado">
                    ✓ {contar(parsedUnits.length, 'unidad', 'unidades')} · {contar(parsedUnits.reduce((s, u) => s + u.topics.length, 0), 'tema detectado', 'temas detectados')}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={handleSuperiorContinue}
              disabled={!carrera.trim() || (!!uploadedFile && uploadLoading)}
              className="w-full flex min-h-11 items-center justify-center gap-2 py-3 rounded-lg bg-accion text-texto-sobre-accion font-bold cuerpo-s hover:bg-accion-hover transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {parsedUnits.length > 0 ? 'Seleccionar temas' : 'Continuar sin programa'}
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ── STEP: Params ─────────────────────────────────────────────────── */}
        {step === 'params' && (
          <div>
            <div className="flex items-center gap-3 mb-1">
              <Settings2 className="w-5 h-5 text-accion" />
              <p className="etiqueta uppercase text-accion">Configuración</p>
            </div>
            <h1 className="titulo-l text-texto mb-1">Parámetros del cuestionario</h1>
            {nivel !== 'Superior' && (
              <p className="text-texto-suave cuerpo-s mb-8">
                {selectedCount} tema{selectedCount !== 1 ? 's' : ''} de <strong>{materia}</strong> · {nivel === 'Primario' ? grado.replace(/Año/gi, 'Grado') : grado} · {nivel}
              </p>
            )}

            <div className="space-y-6 mb-8">
              {/* Tipo */}
              <fieldset className="min-w-0">
                <legend className="block cuerpo-s font-semibold text-texto mb-3">Tipo de cuestionario</legend>
                <div className="grid grid-cols-3 gap-2">
                  {(['teorico', 'practico', 'mixto'] as QuizMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={mode === m}
                      onClick={() => setMode(m)}
                      className={cn(
                        'inline-flex min-h-11 items-center justify-center gap-1.5 p-3 rounded-lg border cuerpo-s font-semibold transition-colors',
                        mode === m
                          ? 'border-accion bg-superficie-suave text-texto'
                          : 'border-borde bg-superficie-tarjeta text-texto-suave hover:border-borde-fuerte'
                      )}
                    >
                      {mode === m && <Check className="size-4 shrink-0" aria-hidden="true" />}
                      {ETIQUETA_MODO[m]}
                    </button>
                  ))}
                </div>
              </fieldset>

              {/* Cantidad */}
              <fieldset className="min-w-0">
                <legend className="block cuerpo-s font-semibold text-texto mb-3">
                  Cantidad de preguntas: <span className="text-accion">{questionCount}</span>
                </legend>
                <div className="flex gap-2 flex-wrap">
                  {[5, 10, 15, 20, 30, 40].map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={questionCount === n}
                      onClick={() => setQuestionCount(n)}
                      className={cn(
                        'min-w-12 min-h-11 px-2 inline-flex items-center justify-center gap-1 rounded-lg border cuerpo-s font-bold transition-colors',
                        questionCount === n
                          ? 'border-accion bg-superficie-suave text-texto'
                          : 'border-borde bg-superficie-tarjeta text-texto-suave hover:border-borde-fuerte'
                      )}
                    >
                      {questionCount === n && <Check className="size-4 shrink-0" aria-hidden="true" />}
                      {n}
                    </button>
                  ))}
                </div>
              </fieldset>

              {/* Dificultad */}
              <fieldset className="min-w-0">
                <legend className="block cuerpo-s font-semibold text-texto mb-3">Dificultad</legend>
                <div className="grid grid-cols-3 gap-2">
                  {(['basico', 'intermedio', 'avanzado'] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={difficulty === d}
                      onClick={() => setDifficulty(d)}
                      className={cn(
                        'inline-flex min-h-11 items-center justify-center gap-1.5 p-3 rounded-lg border cuerpo-s font-semibold transition-colors',
                        difficulty === d
                          ? 'border-accion bg-superficie-suave text-texto'
                          : 'border-borde bg-superficie-tarjeta text-texto-suave hover:border-borde-fuerte'
                      )}
                    >
                      {difficulty === d && <Check className="size-4 shrink-0" aria-hidden="true" />}
                      {ETIQUETA_DIFICULTAD[d]}
                    </button>
                  ))}
                </div>
              </fieldset>

              {/* Tipos de pregunta */}
              <fieldset className="min-w-0">
                <legend className="block cuerpo-s font-semibold text-texto mb-3">Tipos de pregunta</legend>
                <QuestionTypeSelector
                  conMasTipos={isDocente}
                  primerToqueReemplaza={isDocente}
                  esDocente={isDocente}
                  tocado={questionTypesTouched}
                  onTocar={() => setQuestionTypesTouched(true)}
                  variante={isDocente ? 'docente' : 'alumno'}
                  sugeridos={tiposSugeridos}
                  value={questionTypes}
                  onChange={(next) => {
                    setQuestionTypesTouched(true)
                    setQuestionTypes(next)
                  }}
                />
              </fieldset>
            </div>

            {/* CTA diferenciado por rol */}
            <div className="space-y-3">
              {isDocente ? (
                <button
                  type="button"
                  onClick={handleStart}
                  className="w-full min-h-11 py-3.5 rounded-lg bg-accion text-texto-sobre-accion cuerpo hover:bg-accion-hover transition-colors"
                >
                  Generar el cuestionario
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStart}
                  className="w-full min-h-11 py-3.5 rounded-lg bg-accion text-texto-sobre-accion cuerpo hover:bg-accion-hover transition-colors"
                >
                  Empezar la práctica
                </button>
              )}
            </div>
          </div>
        )}

      </div>
    </div>
  )
}
