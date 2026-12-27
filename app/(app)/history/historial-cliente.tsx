'use client'

import { useReducedMotion } from 'framer-motion'
import { Suspense, useEffect, useEffectEvent, useRef, useState, useMemo } from 'react'
import { useSession } from 'next-auth/react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { BookOpen, Zap } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { CargandoConNombre } from '@/components/sistema/cargando'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CargaFallida } from '@/components/carga-fallida'
import { DetalleDelIntento } from '@/components/alumno/progreso/detalle-del-intento'
import { fechaHoraCortaAR } from '@/lib/fecha-ar'
import { DominioPorTema } from '@/components/alumno/progreso/dominio-por-tema'
import { FiltrosDelHistorial, type FiltroDeModo } from '@/components/alumno/progreso/filtros-del-historial'
import { ICONO_DE_MATERIA } from '@/components/alumno/progreso/icono-de-materia'
import { IntentoDelHistorial } from '@/components/alumno/progreso/intento-del-historial'
import { ProgresoPorTema } from '@/components/alumno/progreso/progreso-por-tema'
import { MisMaterias } from '@/components/alumno/progreso/mis-materias'
import { ResumenDelProgreso } from '@/components/alumno/progreso/resumen-del-progreso'
import { formatAttemptAnswerText } from '@/components/alumno/progreso/texto-de-respuesta'
import type { ResumenDeMaterias } from '@/lib/resumen-de-materias-server'
import type { TemaDominado } from '@/lib/a-reforzar'
import { CARGANDO, MI_PROGRESO } from '@/lib/textos'
import { pedirJson } from '@/lib/pedir-json'
import { computeHistoryStats, practicasPersonalesFiltradas } from '@/lib/history-stats'
import { DIAGNOSTIC_DATE } from '@/lib/diagnostic-report'
import { useAppStore } from '@/lib/store'
import { obtenerViewerId } from '@/lib/viewer-cliente'
import { ComoFunciona } from '@/components/sistema/como-funciona'
import type {
  WeakPoint,
  QuizAttempt,
  TopicMastery,
  AttemptAnswer,
  SubjectIconName,
  SubjectModeTotals,
  MejorDeTarea,
  ReinforceTopic,
} from '@/lib/types'

// AL3: lo que vive en pestañas que no están abiertas, o plegado, se baja cuando hace falta.
/** LS33: el base del trigger mide 36 px (min-h-9); acá, al menos 44 px de alto para el dedo. */
const PESTANA_TACTIL = 'min-h-11'

const WeakPointsSection = dynamic(() => import('@/components/weak-points-section').then((m) => m.WeakPointsSection), { ssr: false })
const YaLoDominas = dynamic(() => import('@/components/alumno/ya-lo-dominas').then((m) => m.YaLoDominas), { ssr: false })
const TipsDelAlumno = dynamic(() => import('@/components/alumno/tips-del-alumno').then((m) => m.TipsDelAlumno), { ssr: false })
const DiagnosticReportCard = dynamic(() => import('@/components/diagnostic-report-card').then((m) => m.DiagnosticReportCard), { ssr: false })

type ModeFilter = FiltroDeModo

/** Lo que `/api/subjects/meta` dice de una materia; acá sólo importa su ícono. */
interface SubjectMeta {
  displayName: string
  iconName: SubjectIconName
  nivel: string | null
  source: 'curriculum' | 'teacher'
}

const DEFAULT_SUBJECT_ICON: SubjectIconName = 'book-open'

/** «Mi progreso» de quien tiene cuenta. La página (server) decide antes si es invitado o si falta sesión. */
export default function HistorialCliente({ soloMaterias = false }: { soloMaterias?: boolean } = {}) {
  return (
    <Suspense fallback={<CargandoConNombre etiqueta={CARGANDO.historial} className="py-24" />}>
      <HistoryPageContent soloMaterias={soloMaterias} />
    </Suspense>
  )
}

/** LS31e · `quiz_attempts.id` es SERIAL: llega como número aunque `QuizAttempt.id` diga string. Se lo deja en texto al recibirlo, así
 * todas las comparaciones (fila abierta, detalle, carga) usan el mismo tipo. */
function conIdTexto(intento: QuizAttempt): QuizAttempt {
  return typeof intento.id === 'string' ? intento : { ...intento, id: String(intento.id) }
}

/** LS31d · Suma un intento a la lista en su lugar por fecha (los más nuevos primero); si ya está, la deja igual. */
function conElIntento(lista: QuizAttempt[], intento: QuizAttempt): QuizAttempt[] {
  if (lista.some((a) => String(a.id) === String(intento.id))) return lista
  const cuando = (a: QuizAttempt) => new Date(a.completed_at ?? 0).getTime()
  const lugar = lista.findIndex((a) => cuando(a) < cuando(intento))
  return lugar === -1 ? [...lista, intento] : [...lista.slice(0, lugar), intento, ...lista.slice(lugar)]
}

function HistoryPageContent({ soloMaterias }: { soloMaterias: boolean }) {
  const { status } = useSession()
  const isSignedIn = status === 'authenticated'
  const isLoaded = status !== 'loading'
  const searchParams = useSearchParams()
  const [attempts, setAttempts] = useState<QuizAttempt[]>([])
  // LS31d: el intento pedido por la URL que no venía entre los 20 últimos. Una relectura del historial no lo pierde.
  const intentoTraido = useRef<QuizAttempt | null>(null)
  // LS58: el historial llega de a 20. `cursorAnteriores` es el del último intento de la última página (`null` = no hay más).
  const [cursorAnteriores, setCursorAnteriores] = useState<string | null>(null)
  const [buscandoAnteriores, setBuscandoAnteriores] = useState(false)
  const [fallaAnteriores, setFallaAnteriores] = useState(false)
  // El primer intento recién llegado: cuando se dibuja, recibe el foco (el botón que se apretó desaparece o baja).
  const enfocarIntento = useRef<string | null>(null)
  // Cuenta las veces que el historial se leyó de nuevo y, al desmontar, también: una página de «anteriores» que salió antes
  // y vuelve después de eso ya no vale (ni la lista ni el cursor son los de ahora).
  const generacion = useRef(0)
  useEffect(() => {
    const ref = generacion
    return () => {
      ref.current += 1
    }
  }, [])
  const [mastery, setMastery] = useState<TopicMastery[]>([])
  // Agregados de las tarjetas: vienen del servidor sobre TODOS los intentos,
  // no de `attempts`, que son las 20 más recientes. Ver `SubjectModeTotals`
  // en lib/types.ts.
  const [totals, setTotals] = useState<SubjectModeTotals[]>([])
  // BK7: prácticas de «Me preparo solo» por materia (sin nota: no entran en `totals`).
  const [practicasPersonales, setPracticasPersonales] = useState<{ subject: string; attempts: number }[]>([])
  const [mejoresDeTareas, setMejoresDeTareas] = useState<MejorDeTarea[]>([])
  const [reinforce, setReinforce] = useState<ReinforceTopic[]>([])
  // O2: los temas superados (3 aciertos seguidos, o los marcó el docente).
  const [dominados, setDominados] = useState<TemaDominado[]>([])
  // P7: "A reforzar" de la base, igual que en la ficha del docente.
  const [aReforzar, setAReforzar] = useState<WeakPoint[]>([])
  const [loading, setLoading] = useState(true)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [expandedAttempt, setExpandedAttempt] = useState<string | null>(null)
  const [attemptDetails, setAttemptDetails] = useState<Record<string, AttemptAnswer[]>>({})
  const [loadingDetails, setLoadingDetails] = useState<string | null>(null)
  // LS336b: el intento cuyo detalle no se pudo leer (para el aviso con «Reintentar»).
  const [fallaDelDetalle, setFallaDelDetalle] = useState<string | null>(null)
  const [explanations, setExplanations] = useState<Record<string, string>>({})
  const [loadingExplanation, setLoadingExplanation] = useState<string | null>(null)
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>('all')
  const [modeFilter, setModeFilter] = useState<ModeFilter>('all')
  // Se ven de a 10; «Ver más» suma otros 10. Al cambiar un filtro se vuelve a 10.
  const [cuantosIntentos, setCuantosIntentos] = useState(10)
  const [subjectMeta, setSubjectMeta] = useState<Record<string, SubjectMeta | null>>({})

  const tabPedida = searchParams.get('tab')
  // BX5: «Mis materias» (las de «Me preparo solo») se ve solo con materias; quien solo tiene materias entra por ahí.
  const [materias, setMaterias] = useState<ResumenDeMaterias | null>(null)
  const [falloMaterias, setFalloMaterias] = useState(false)
  const tabInicial = tabPedida === 'reforzar' || tabPedida === 'tips' || tabPedida === 'temas' || tabPedida === 'materias' ? tabPedida : soloMaterias ? 'materias' : 'historial'
  const [pestana, setPestana] = useState<string>(tabInicial)
  const hayMaterias = (materias?.materias.length ?? 0) > 0
  const cargandoMaterias = materias === null && !falloMaterias
  // Sin materias (o si no se pudieron leer) no hay pestaña: se vuelve a «Lo que hice».
  const pestanaVisible = pestana === 'materias' && !hayMaterias && !cargandoMaterias ? 'historial' : pestana
  const mostrarPestanaMaterias = hayMaterias || (cargandoMaterias && pestana === 'materias')
  const triggerMaterias = mostrarPestanaMaterias ? (
    <TabsTrigger value="materias" className={PESTANA_TACTIL}>{MI_PROGRESO.pestanas.materias}</TabsTrigger>
  ) : null

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return
    let vigente = true
    void pedirJson<ResumenDeMaterias>('/api/student/materias-progreso').then((res) => {
      if (!vigente) return
      if ('error' in res || !Array.isArray(res.data?.materias)) setFalloMaterias(true)
      else setMaterias(res.data)
    })
    return () => {
      vigente = false
    }
  }, [isLoaded, isSignedIn])

  const migracionDeDebiles = useRef<Promise<void> | null>(null)

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return

    const fetchHistory = async () => {
      setHistoryError(null)
      // P7: lo que el navegador todavía guardaba de "A reforzar" pasa a la base
      // una vez y se borra de acá; después se lee todo de la base.
      // LS29: StrictMode corre el efecto dos veces; las dos esperan la misma migración (un solo POST).
      // EQC6.5: lo que no tiene dueño no se sube (podría ser de otra persona de este aparato) y, como no va a salir nunca, se borra.
      useAppStore.getState().descartarSinDuenio()
      const conDuenio = useAppStore.getState().userProgress.weakPoints
      if (conDuenio.length > 0) {
        migracionDeDebiles.current ??= (async () => {
          try {
            const viendo = await obtenerViewerId()
            // Lo de quien está va primero: lo ajeno que espera a su dueño no le ocupa el tope de 100. Después, lo más nuevo.
            const delNavegador = [...conDuenio].reverse().sort((a, b) => Number(b.duenio === viendo) - Number(a.duenio === viendo)).slice(0, 100)
            const migrado = await pedirJson<{ migrados: number; aceptados?: string[] }>('/api/student/a-reforzar', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ debiles: delNavegador }),
            })
            if ('error' in migrado) return
            const { aceptados = [] } = migrado.data
            useAppStore.getState().quitarDebiles(delNavegador.filter((w) => aceptados.includes(w.duenio!)))
          } catch {
            // Sin red, el historial se pide igual; la migración se vuelve a intentar.
          } finally {
            // Con error se vuelve a intentar la próxima vez que se abra la pantalla.
            migracionDeDebiles.current = null
          }
        })()
        await migracionDeDebiles.current
      }
      // Un 500 acá se pintaba como historial vacío (§6a de deuda-tecnica.md).
      const res = await pedirJson<{
        attempts?: QuizAttempt[]
        mastery?: TopicMastery[]
        totals?: SubjectModeTotals[]
        practicasPersonales?: { subject: string; attempts: number }[]
        mejoresDeTareas?: MejorDeTarea[]
        reinforce?: ReinforceTopic[]
        dominados?: TemaDominado[]
        aReforzar?: WeakPoint[]
        hayMas?: boolean
        siguiente?: string | null
      }>('/api/quiz/history')
      if ('error' in res) {
        setHistoryError(res.error)
      } else {
        const recibidos = (res.data.attempts || []).map(conIdTexto)
        setAttempts(intentoTraido.current ? conElIntento(recibidos, intentoTraido.current) : recibidos)
        // LS58: el cursor lo arma el servidor (fecha completa); acá sólo se devuelve tal cual.
        setCursorAnteriores(res.data.hayMas ? (res.data.siguiente ?? null) : null)
        // Una relectura invalida la página de «anteriores» que estuviera en vuelo, y libera el botón.
        generacion.current += 1
        setBuscandoAnteriores(false)
        setMastery(res.data.mastery || [])
        setTotals(res.data.totals || [])
        setPracticasPersonales(res.data.practicasPersonales || [])
        setMejoresDeTareas(res.data.mejoresDeTareas || [])
        setReinforce(res.data.reinforce || [])
        setDominados(res.data.dominados || [])
        setAReforzar(res.data.aReforzar || [])
      }
      setLoading(false)
    }

    fetchHistory()
  }, [isLoaded, isSignedIn])

  const uniqueSubjects = useMemo(() => {
    const list = Array.from(new Set(attempts.map((a) => a.subject).filter(Boolean)))
    return ['all', ...list]
  }, [attempts])

  // useEffectEvent: el efecto corre con `attempts` y `mastery`, pero lee el `subjectMeta` vigente sin dispararse por él.
  const pedirMetaDeMaterias = useEffectEvent(() => {
    const allSubjects = Array.from(
      new Set([...attempts.map((a) => a.subject), ...mastery.map((m) => m.subject)].filter(Boolean))
    )
    const pending = allSubjects.filter((s) => !(s in subjectMeta))
    if (pending.length === 0) return

    fetch(`/api/subjects/meta?names=${encodeURIComponent(pending.join(','))}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then((data) => {
        if (data.subjects) {
          setSubjectMeta((prev) => ({ ...prev, ...data.subjects }))
        }
      })
      .catch((error) => console.error('Error fetching subject metadata:', error))
  })
  useEffect(() => {
    pedirMetaDeMaterias()
  }, [attempts, mastery])

  const iconoDeLaMateria = (subject: string) => {
    const meta = subjectMeta[subject]
    return ICONO_DE_MATERIA[meta?.iconName ?? DEFAULT_SUBJECT_ICON] ?? BookOpen
  }

  const filteredAttempts = useMemo(() => {
    return attempts.filter((a) => {
      const subjectMatch =
        selectedSubjectFilter === 'all' || a.subject === selectedSubjectFilter
      const modeMatch = modeFilter === 'all' || a.mode === modeFilter
      return subjectMatch && modeMatch
    })
  }, [attempts, selectedSubjectFilter, modeFilter])

  // Stats derived from ALL attempts (no filters)
  /**
   * ¿El alumno rindió algo después del diagnóstico? Decide si el bloque del
   * diagnóstico arranca abierto o colapsado. Se compara sobre `completed_at`
   * recortado a fecha para no depender de la zona horaria del navegador: lo que
   * importa es "otro día", no "otro instante".
   */
  const hasAttemptsAfterDiagnostic = useMemo(
    () =>
      attempts.some(
        (attempt) =>
          typeof attempt.completed_at === 'string' &&
          attempt.completed_at.slice(0, 10) > DIAGNOSTIC_DATE,
      ),
    [attempts]
  )

  /**
   * Los números de las tarjetas de resumen.
   *
   * Tres cosas que antes no hacía y que eran, cada una, una forma de mentir:
   *
   *  1. **Sigue los filtros.** Se calculaba sobre `attempts` mientras la lista
   *     usaba `filteredAttempts`: filtrabas por Álgebra y el promedio seguía
   *     mostrando el de todas las materias.
   *  2. **Cubre todo el historial**, no las últimas 20. `totals` viene agregado
   *     del servidor sin `LIMIT`; `attempts` son sólo las 20 más recientes.
   *  3. **(L6) La nota es solo de tareas**: antes el promedio era `SUM(correctas)/SUM(calificadas)` y no el promedio de
   *     los promedios de cada intento. Desde la migración 021 cada intento se
   *     puntúa sobre las respuestas que se pudieron corregir, así que promediar
   *     notas es promediar fracciones de denominador distinto. `×10` lo deja en
   *     la misma escala que `scoreOutOfTen`, que es la nota que el alumno ya vio
   *     al terminar cada cuestionario.
   */
  const stats = useMemo(
    () => computeHistoryStats(totals, reinforce, selectedSubjectFilter, modeFilter, mejoresDeTareas),
    [totals, reinforce, selectedSubjectFilter, modeFilter, mejoresDeTareas]
  )

  // P7: "A reforzar" sale de la base (lo superado ya no está: va en "Ya lo dominás").
  const debilesPendientes = aReforzar

  /**
   * El promedio sólo se muestra con una materia elegida.
   *
   * Un "6.7" que promedia Ciencias Sociales con Álgebra y con dos Matemáticas
   * distintas no describe ninguna materia: el alumno lo lee como su nota y no
   * lo es. Con el filtro en "todas" la tarjeta directamente no existe y la fila
   * queda en dos columnas.
   */
  // L6 (C18): la nota es solo de las tareas; las prácticas (libres y de «Me preparo solo») se cuentan aparte, sin nota.
  const mostrarPromedio = selectedSubjectFilter !== 'all'

  // AU6c · `?intento=<id>` (el link «Ver cómo me fue» de la tarea) abre ese intento. Sólo si está entre los del
  // propio alumno: `attempts` sale de su historial y el detalle lo vuelve a filtrar por usuario en el servidor.
  const intentoPedido = searchParams.get('intento')
  // Se guarda el id ya abierto (no un booleano): otro `?intento=` vuelve a abrir.
  const intentoAbierto = useRef<string | null>(null)
  const [paraDesplazar, setParaDesplazar] = useState<string | null>(null)
  const reducirMovimiento = useReducedMotion()
  // El nodo puede no estar todavía (la lista crece en el mismo render): se reintenta en los cuadros siguientes y,
  // si no aparece, no se pierde en silencio: el efecto vuelve a correr con cada cambio de la lista.
  useEffect(() => {
    if (!paraDesplazar) return
    let cuadro = 0
    let intentos = 0
    const buscar = () => {
      const nodo = Array.from(document.querySelectorAll<HTMLElement>('[data-intento]')).find((el) => el.dataset.intento === paraDesplazar)
      if (nodo) {
        nodo.scrollIntoView?.({ behavior: reducirMovimiento ? 'auto' : 'smooth', block: 'start' })
        setParaDesplazar(null)
        return
      }
      if (++intentos < 20) cuadro = requestAnimationFrame(buscar)
    }
    buscar()
    return () => cancelAnimationFrame(cuadro)
  }, [paraDesplazar, reducirMovimiento, cuantosIntentos, attempts])

  const handleExpandAttempt = async (attemptId: string) => {
    if (expandedAttempt === attemptId) {
      setExpandedAttempt(null)
      return
    }

    setExpandedAttempt(attemptId)

    if (attemptDetails[attemptId]) return

    await cargarDetalle(attemptId)
  }

  const cargarDetalle = async (attemptId: string) => {
    setLoadingDetails(attemptId)
    setFallaDelDetalle(null)
    try {
      const response = await fetch(`/api/quiz/attempt/${attemptId}`)
      // Sin esto un 500 guardaba `[]` y el bloque quedaba mudo; con el throw se
      // cae al mensaje honesto de "No se pudieron cargar los detalles".
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const data = await response.json()
      setAttemptDetails(prev => ({ ...prev, [attemptId]: data.answers || [] }))
    } catch (error) {
      console.error('Error fetching attempt details:', error)
      setFallaDelDetalle(attemptId)
    } finally {
      setLoadingDetails(null)
    }
  }

  // Va después de `handleExpandAttempt`: el efecto la llama y no puede nombrarla antes de declararla.
  // useEffectEvent: el efecto lee la versión vigente de `handleExpandAttempt` sin volver a correr cuando ella cambia.
  const abrirIntentoPedido = useEffectEvent((id: string) => handleExpandAttempt(id))
  useEffect(() => {
    if (!intentoPedido || intentoAbierto.current === intentoPedido || loading) return
    const lugar = attempts.findIndex((a) => String(a.id) === intentoPedido)
    if (lugar === -1) return
    intentoAbierto.current = intentoPedido
    // eslint-disable-next-line react-hooks/set-state-in-effect -- abre el intento que pide la URL recién cuando los datos llegan (efecto de sincronización con datos que se cargan async); no hay evento del usuario al que atarlo
    setCuantosIntentos((n) => Math.max(n, lugar + 1))
    void abrirIntentoPedido(String(attempts[lugar].id))
    setParaDesplazar(String(attempts[lugar].id))
  }, [intentoPedido, attempts, loading])

  // LS31 · El historial trae sólo los 20 intentos más recientes: si el pedido es más viejo, no está en `attempts` y el
  // efecto de arriba no tenía a quién abrir. Se pide aparte (el servidor lo filtra por usuario: uno ajeno es 404),
  // se lo suma a la lista en su lugar por fecha y se guarda su detalle, así el efecto de arriba lo abre y lo
  // muestra sin otra vuelta. Una vez por id.
  // Dos cosas separadas: «ya pedí este id» (no se reinicia mientras el id sea el mismo: un 404 o un fallo no se
  // reintenta porque cambie `attempts`) y «la respuesta sigue vigente» (se apaga al limpiar el efecto y se vuelve a
  // encender si el efecto corre de nuevo con el mismo id, como en el doble efecto de StrictMode: un solo pedido).
  const pedidoAparte = useRef<{ id: string; vigente: boolean } | null>(null)
  // Pide (una vez por id). Sin cleanup: que `loading`, `historyError` o `attempts` cambien con el pedido en vuelo no lo
  // invalida (LS31c); sólo lo hace el efecto de abajo.
  useEffect(() => {
    if (!intentoPedido || loading || historyError) return
    if (attempts.some((a) => String(a.id) === intentoPedido)) return
    if (pedidoAparte.current?.id === intentoPedido) return
    const pedido = { id: intentoPedido, vigente: true }
    pedidoAparte.current = pedido
    void (async () => {
      const res = await pedirJson<{ attempt?: QuizAttempt; answers?: AttemptAnswer[] }>(`/api/quiz/attempt/${encodeURIComponent(intentoPedido)}`)
      if (!pedido.vigente || 'error' in res || !res.data.attempt) return
      const traido = conIdTexto(res.data.attempt)
      setAttemptDetails((prev) => ({ ...prev, [String(traido.id)]: res.data.answers ?? [] }))
      intentoTraido.current = traido
      setAttempts((prev) => conElIntento(prev, traido))
    })()
  }, [intentoPedido, attempts, loading, historyError])
  // La respuesta deja de valer sólo al cambiar el id pedido o al desmontar. Si el efecto corre de nuevo con el mismo id
  // (el doble efecto de StrictMode) se vuelve a encender: un solo pedido y la respuesta no se pierde.
  useEffect(() => {
    // LS31e: al cambiar (o sacar) el id pedido, lo de otro id se suelta: el intento traído deja de entrar en las relecturas y,
    // si se vuelve a ese id, se vuelve a pedir (con el mismo id, el doble efecto de StrictMode no entra acá).
    if (intentoTraido.current && String(intentoTraido.current.id) !== intentoPedido) intentoTraido.current = null
    if (pedidoAparte.current && pedidoAparte.current.id !== intentoPedido) pedidoAparte.current = null
    if (pedidoAparte.current?.id === intentoPedido) pedidoAparte.current.vigente = true
    return () => {
      if (pedidoAparte.current) pedidoAparte.current.vigente = false
    }
  }, [intentoPedido])

  // LS58 · «Ver intentos anteriores»: trae la página siguiente y la suma sin duplicar (ni lo traído aparte, ni nada ya visto).
  const verAnteriores = async () => {
    if (!cursorAnteriores || buscandoAnteriores) return
    setBuscandoAnteriores(true)
    setFallaAnteriores(false)
    const mia = generacion.current
    const res = await pedirJson<{ attempts?: QuizAttempt[]; hayMas?: boolean; siguiente?: string | null }>(`/api/quiz/history?antesDe=${encodeURIComponent(cursorAnteriores)}`)
    // Se relevó el historial (o se salió de la pantalla) mientras tanto: esta página es de antes, no se toca nada.
    if (mia !== generacion.current) return
    setBuscandoAnteriores(false)
    if ('error' in res) {
      setFallaAnteriores(true)
      return
    }
    const nuevos = (res.data.attempts || []).map(conIdTexto)
    setAttempts((prev) => {
      // Lo que ya estaba (la página anterior repetida, lo traído aparte) no cuenta como nuevo ni se duplica.
      const yaEstaban = new Set(prev.map((a) => String(a.id)))
      enfocarIntento.current = nuevos.find((a) => !yaEstaban.has(String(a.id)))?.id ?? null
      return nuevos.reduce(conElIntento, prev)
    })
    // Todo lo cargado queda a la vista (el botón sólo se ofrece cuando ya se veía todo lo anterior): sin cuenta que pueda
    // descuadrarse por los repetidos. Al cambiar un filtro vuelve a 10, como siempre.
    setCuantosIntentos(Number.POSITIVE_INFINITY)
    setCursorAnteriores(res.data.hayMas ? (res.data.siguiente ?? null) : null)
  }
  useEffect(() => {
    const id = enfocarIntento.current
    if (!id) return
    const nodo = Array.from(document.querySelectorAll<HTMLElement>('[data-intento]')).find((el) => el.dataset.intento === String(id))
    if (!nodo) return
    enfocarIntento.current = null
    nodo.focus()
  }, [attempts, cuantosIntentos])

  const handleExplainError = async (answer: AttemptAnswer) => {
    if (answer.question_type === 'short_answer') return
    const key = `${answer.id}`
    if (explanations[key]) return

    setLoadingExplanation(key)
    try {
      const response = await fetch('/api/explain-error', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: answer.question_text,
          questionType: answer.question_type,
          selectedText: formatAttemptAnswerText(answer, 'selected'),
          correctText: formatAttemptAnswerText(answer, 'correct'),
          topic: answer.topic_name
        })
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const data = await response.json()
      setExplanations(prev => ({ ...prev, [key]: data.explanation }))
    } catch {
      setExplanations(prev => ({ ...prev, [key]: MI_PROGRESO.noSePudoExplicar }))
    } finally {
      setLoadingExplanation(null)
    }
  }

  const formatDate = fechaHoraCortaAR

  if (!isLoaded) {
    return (
      <CargandoConNombre etiqueta={CARGANDO.historial} className="py-24" />
    )
  }

  if (!isSignedIn) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <div className="flex max-w-md flex-col items-center gap-4 rounded-lg border border-borde bg-superficie-tarjeta p-8 text-center">
          <h1 className="titulo-l text-texto">{MI_PROGRESO.sinSesion.titulo}</h1>
          <p className="cuerpo-s text-texto-suave">{MI_PROGRESO.sinSesion.detalle}</p>
          <Boton asChild ancho>
            <Link href="/sign-in">{MI_PROGRESO.sinSesion.boton}</Link>
          </Boton>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <div className="flex items-center gap-1">
          <h1 className="titulo-l text-texto">{MI_PROGRESO.titulo}</h1>
          <ComoFunciona guia="practicar-y-mi-progreso" soloIcono />
        </div>
        <p className="cuerpo-s mt-1 text-texto-suave">{MI_PROGRESO.detalle}</p>
      </div>

      <Tabs value={pestanaVisible} onValueChange={setPestana}>
        <TabsList>
          {soloMaterias && triggerMaterias}
          <TabsTrigger value="historial" className={PESTANA_TACTIL}>{MI_PROGRESO.pestanas.historial}</TabsTrigger>
          {!soloMaterias && triggerMaterias}
          <TabsTrigger value="temas" className={PESTANA_TACTIL}>{MI_PROGRESO.pestanas.temas}</TabsTrigger>
          <TabsTrigger value="reforzar" className={PESTANA_TACTIL}>{MI_PROGRESO.pestanas.reforzar(debilesPendientes.length)}</TabsTrigger>
          <TabsTrigger value="tips" className={PESTANA_TACTIL}>{MI_PROGRESO.pestanas.tips}</TabsTrigger>
        </TabsList>

        <TabsContent value="materias" className="pt-4">
          {materias ? <MisMaterias datos={materias} /> : <CargandoConNombre etiqueta={MI_PROGRESO.materias.cargando} className="py-24" />}
        </TabsContent>

        <TabsContent value="temas" className="pt-4">
          <ProgresoPorTema />
          {/* BE6: «Dominio por tema» vive sólo en esta pestaña; en «Lo que hice» repetía lo mismo. */}
          {!loading && !historyError && selectedSubjectFilter !== 'all' && (
            <p className="cuerpo-s flex flex-wrap items-center gap-2 text-texto" data-filtro-activo="">
              <span className="rounded-sm border border-borde bg-superficie-tarjeta px-2 py-1 font-semibold">{MI_PROGRESO.filtroActivo(selectedSubjectFilter)}</span>
              <Boton variante="secundario" onClick={() => setSelectedSubjectFilter('all')}>
                {MI_PROGRESO.quitarFiltro}
              </Boton>
            </p>
          )}
          {!loading && !historyError && <DominioPorTema temas={mastery} iconoDe={iconoDeLaMateria} materia={selectedSubjectFilter} />}
        </TabsContent>

        <TabsContent value="tips" className="pt-4">
          <TipsDelAlumno />
        </TabsContent>

        <TabsContent value="reforzar" className="flex flex-col gap-4 pt-4">
          {debilesPendientes.length > 0 ? (
            <WeakPointsSection weakPoints={debilesPendientes} variant="full" />
          ) : (
            <div className="rounded-lg border border-dashed border-borde-fuerte bg-superficie-tarjeta p-8 text-center">
              <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-md bg-flojo-fondo text-flojo">
                <Zap aria-hidden="true" className="size-6" strokeWidth={TRAZO_ICONO} />
              </span>
              <h2 className="titulo-m text-texto">{MI_PROGRESO.sinPendientes.titulo}</h2>
              <p className="cuerpo-s mx-auto mt-1 max-w-sm text-texto-suave">{MI_PROGRESO.sinPendientes.detalle}</p>
              {/* LS425 · Un vacío ofrece el primer paso a un toque. */}
              <Boton asChild className="mt-4">
                <Link href="/">{MI_PROGRESO.empezar}</Link>
              </Boton>
            </div>
          )}
          <YaLoDominas dominados={dominados} />
        </TabsContent>

        <TabsContent value="historial" className="flex flex-col gap-5 pt-4">
          {loading ? (
            <CargandoConNombre etiqueta={CARGANDO.intentos} className="py-24" />
          ) : historyError ? (
            <CargaFallida que={MI_PROGRESO.queCargamos} detalle={historyError} onReintentar={() => window.location.reload()} />
          ) : (
            <>
              {/* Arranca abierto sólo mientras el diagnóstico sea lo último que
                  rindió. En cuanto hay algo más nuevo pasa a colapsado: importa
                  esta semana, no en noviembre. */}
              <DiagnosticReportCard defaultOpen={!hasAttemptsAfterDiagnostic} />

              <ResumenDelProgreso
                total={stats.total}
                practicasHechas={stats.practicas + practicasPersonalesFiltradas(practicasPersonales, selectedSubjectFilter, modeFilter)}
                notaDeTareas={mostrarPromedio ? stats.notaDeTareas : null}
                porCorregir={stats.porCorregir}
                materia={selectedSubjectFilter}
                aReforzar={stats.temasAReforzar}
              />

              <FiltrosDelHistorial
                materias={uniqueSubjects}
                materia={selectedSubjectFilter}
                alElegirMateria={(m) => {
                  setSelectedSubjectFilter(m)
                  setCuantosIntentos(10)
                }}
                modo={modeFilter}
                alElegirModo={(m) => {
                  setModeFilter(m)
                  setCuantosIntentos(10)
                }}
              />

              <section aria-labelledby="lo-ultimo" className="flex flex-col gap-3">
                <h2 id="lo-ultimo" className="cuerpo flex items-center gap-2 font-bold text-texto">
                  <BookOpen aria-hidden="true" className="size-4 text-texto-suave" strokeWidth={TRAZO_ICONO} />
                  {MI_PROGRESO.ultimos}
                  {filteredAttempts.length !== attempts.length && (
                    <span className="text-accion">({filteredAttempts.length})</span>
                  )}
                </h2>

                {filteredAttempts.length === 0 ? (
                  attempts.length === 0 ? (
                    <EstadoVacio
                      nivel="h3"
                      titulo={MI_PROGRESO.sinIntentos}
                      detalle={soloMaterias ? MI_PROGRESO.vacio.detalleSoloMaterias : MI_PROGRESO.vacio.detalle}
                      accion={
                        <Boton asChild>
                          <Link href="/">{MI_PROGRESO.empezar}</Link>
                        </Boton>
                      }
                    />
                  ) : (
                    <p className="cuerpo-s rounded-lg border border-borde bg-superficie-tarjeta p-8 text-center text-texto-suave">{MI_PROGRESO.sinCoincidencias}</p>
                  )
                ) : (
                  <ul role="list" className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr))]">
                    {filteredAttempts.slice(0, cuantosIntentos).map((attempt) => (
                      <IntentoDelHistorial
                        key={attempt.id}
                        intento={attempt}
                        Icono={iconoDeLaMateria(attempt.subject)}
                        fecha={formatDate(attempt.completed_at)}
                        abierto={expandedAttempt === attempt.id}
                        alAlternar={() => handleExpandAttempt(attempt.id)}
                      >
                        <DetalleDelIntento
                          esPractica={attempt.assignment_id === null}
                          respuestas={attemptDetails[attempt.id]}
                          cargando={loadingDetails === attempt.id}
                          fallo={fallaDelDetalle === attempt.id}
                          alReintentar={() => void cargarDetalle(attempt.id)}
                          explicaciones={explanations}
                          explicando={loadingExplanation}
                          alExplicar={handleExplainError}
                        />
                      </IntentoDelHistorial>
                    ))}
                  </ul>
                )}
                {/* BX5: con grupo y sin materias no hay pestaña; una línea al pie ofrece armar una. */}
                {!soloMaterias && materias && !hayMaterias && (
                  <p className="cuerpo-s text-texto-suave" data-ofrece-materia="">
                    {MI_PROGRESO.materias.vacio.detalle}{' '}
                    <Link href="/autodidacta" className="inline-flex min-h-11 items-center font-semibold text-accion underline underline-offset-2 hover:text-accion-hover">
                      {MI_PROGRESO.materias.vacio.boton}
                    </Link>
                  </p>
                )}
                {cursorAnteriores && filteredAttempts.length <= cuantosIntentos && (
                  <div className="flex flex-col items-center gap-2">
                    <Boton variante="secundario" disabled={buscandoAnteriores} onClick={() => void verAnteriores()}>
                      {buscandoAnteriores ? MI_PROGRESO.buscandoAnteriores : MI_PROGRESO.verAnteriores}
                    </Boton>
                    {fallaAnteriores && (
                      <p role="alert" className="nota text-texto-suave">
                        {MI_PROGRESO.noSePudieronTraer}
                      </p>
                    )}
                  </div>
                )}
                {filteredAttempts.length > cuantosIntentos && (
                  <div className="flex flex-col items-center gap-2">
                    <p className="nota text-texto-suave">{MI_PROGRESO.mostrando(cuantosIntentos, filteredAttempts.length)}</p>
                    <Boton variante="secundario" onClick={() => setCuantosIntentos((n) => n + 10)}>
                      {MI_PROGRESO.verMas}
                    </Boton>
                  </div>
                )}
              </section>
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
