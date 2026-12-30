'use client'
import { useGenerarEnVivo } from '@/hooks/use-generar-en-vivo'
import dynamic from 'next/dynamic'
import { cuerpoDeGeneracion } from '@/lib/revision-en-vivo'
import { AVISOS_DE_EXITO, contar, ARMAR_TAREA, TIPOS_PEDIDOS, ERRORES, REVISAR_CUESTIONARIO, BANCO as BANCO_T, ELEGIR_TEMAS_DE_LA_MATERIA as ETM, TEXTOS_SUELTOS, PAGINA_DEL_GRUPO, BANCO_EN_ARMAR, vocabularioDe, type Dificultad } from '@/lib/textos'
import { usePlanDocente } from '@/components/docente/use-plan-docente'
import { listaEnFrase } from '@/lib/elegir-alumnos'
import { temaCorto } from '@/lib/alumnos-docente'
import { useSearchParams } from 'next/navigation'
import { idPositivoDeConsulta } from '@/lib/id-valido'
import { temaCortoParaAlumno } from '@/lib/tema-corto'
import { inferirArea } from '@/lib/inferir-area'
import { tituloDeUnidad } from '@/lib/nombre-de-unidad'
import { useEffect, useRef, useState } from 'react'
import { useBarraDeAccion } from '@/hooks/use-barra-de-accion'
import { parametrosDeLaPractica } from '@/lib/practica-del-grupo'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Check, ChevronDown, ChevronUp, Play } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Subject, Topic } from '@/lib/types'
import { useAppStore } from '@/lib/store'
import { empezarAEsperar } from '@/lib/espera-del-cuestionario'
import { QuizModeDialog } from './quiz-mode-dialog-perezoso'
import { pedagogyProfileToContext } from '@/lib/teacher-programs'
import type { FormatoMoodle } from '@/lib/moodle-xml'
import { exportarParaMoodleAlPedirlo } from '@/lib/exportar-moodle-perezoso'
import { avisoSinMoodle } from '@/lib/puede-exportar'
import type { ProgramUnit, Question, QuestionType, SubjectColorName, SubjectIconName, TeacherQuiz } from '@/lib/types'
import { DEFAULT_QUESTION_TYPES } from '@/lib/question-types'
import { almacenDeLaPestana, borrarArmados, guardarArmado, hayArmado, leerArmado } from '@/lib/armado-recordado'
import { obtenerViewerId, viewerIdConocido } from '@/lib/viewer-cliente'
import { useToast } from '@/hooks/use-toast'
import { pedirJson } from '@/lib/pedir-json'
import { avisosVigentes, frasesDeAvisos, leerAvisos, repartirEntreMitades, type AvisoDeTipo } from '@/lib/tipos-garantizados'
import { ETIQUETA_DE_TIPO } from '@/lib/tipos-moodle'
import { ElegirDelBanco } from '@/components/docente/banco-de-preguntas'
import { copiaParaTarea } from '@/lib/banco-copia'
import { cuantasGenerar, type PreguntaDelBanco } from '@/lib/banco'
import { clavesValidas, origenDeArmar } from '@/lib/banco-a-tarea'
import { contenidoParaComparar } from '@/lib/question-dedup'
import { FuenteDeLasPreguntas } from '@/components/docente/fuente-de-las-preguntas'
import { useBancoDelPrograma } from '@/components/docente/use-banco-del-programa'
import { FUENTE_POR_DEFECTO, MAXIMO_DE_PREVIAS_DEL_PEDIDO, cuantasNombraElBoton, repartoDeArmar, type FuenteDeArmar } from '@/lib/programas-compartidos-banco-armar'
import type { GeneratedQuestion } from '@/lib/quiz-generation'
import { MAX_PREGUNTAS_POR_TAREA, MIN_PREGUNTAS_POR_TAREA } from '@/lib/modo-y-cantidad'
import { minimoDeArmar } from '@/lib/minimo-del-repaso'
import { leerBloqueo, type CuerpoDeBloqueo } from '@/lib/planes'
import { DialogoDeLimite } from '@/components/docente/pantalla-de-limite'
import { usePlanVencido } from '@/components/docente/use-plan-vencido'
import { textoDelError } from '@/lib/mensaje-de-error'
import { RevisionEnVivo } from '@/components/docente/revision-perezosa'

// LS87: el diálogo de mandar sólo lo usa el docente, al apretar un botón (la revisión en vivo, con el mismo estado de carga, viene de revision-perezosa).
const ShareQuizDialog = dynamic(() => import('./share-quiz-dialog').then((m) => m.ShareQuizDialog), { ssr: false })

/**
 * EQB19.1b · El aviso del repaso («…que más erró el grupo») según la modalidad. Vive aparte para leer el plan solo en el
 * repaso de la docente (el alumno no lo pide); hasta leerlo la región queda vacía y el texto entra una sola vez.
 */
function TextoDelRepaso({ texto, particular }: { texto: string; particular: string }) {
  const { datos, cargado } = usePlanDocente()
  if (!cargado) return null
  const modalidad = datos?.plan?.modalidad
  return <>{modalidad === 'particular' ? particular : vocabularioDe(modalidad)(texto)}</>
}

interface SubjectContentProps {
  subject: Subject
  /**
   * Set when the subject is being practised from inside an aula, so the
   * resulting attempt is attributed to it and shows up on the teacher's
   * roster. Free practice outside an aula leaves it undefined.
   */
  classroomId?: number
  /** BD15 · Cómo se nombra la materia en el encabezado (con nivel y año si el nombre se repite). Sin él, el nombre. */
  etiqueta?: string
  /** EQB6.3b · El nivel del título de la materia: `2` bajo el `h1` de Armar; `4` en Mis grupos, donde va bajo un `h3`. */
  nivelDelTitulo?: 2 | 3 | 4
  /** EQB15.2 · Avisa cuando la revisión ocupa la pantalla (true) y cuando la deja (false). Tiene que ser estable. */
  alRevisar?: (abierta: boolean) => void
  /** ux73 · Las preguntas del repaso o del Banco ya están cargadas (cambia la bajada de Armar). */
  alCargarPreguntas?: (cargadas: boolean) => void
}

const MIN_QUESTION_COUNT = MIN_PREGUNTAS_POR_TAREA
const MAX_QUESTION_COUNT = MAX_PREGUNTAS_POR_TAREA
const DEFAULT_QUESTION_COUNT = 10

function normalizeQuestionFingerprint(text: string): string {
  return text
    .toLowerCase()
    .replace(/\$+/g, '')
    .replace(/\\[a-zA-Z]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const colorConfig = {
  algebra: {
    bg: 'bg-[var(--algebra)]',
    bgLight: 'bg-[var(--algebra-light)]',
    text: 'text-[var(--algebra)]',
    border: 'border-[var(--algebra)]',
    borderLight: 'border-[var(--algebra)]/30',
    gradient: 'bg-[var(--algebra)]',
  },
  analisis: {
    bg: 'bg-[var(--analysis)]',
    bgLight: 'bg-[var(--analysis-light)]',
    text: 'text-[var(--analysis)]',
    border: 'border-[var(--analysis)]',
    borderLight: 'border-[var(--analysis)]/30',
    gradient: 'bg-[var(--analysis)]',
  },
  probabilidad: {
    bg: 'bg-[var(--probability)]',
    bgLight: 'bg-[var(--probability-light)]',
    text: 'text-[var(--probability)]',
    border: 'border-[var(--probability)]',
    borderLight: 'border-[var(--probability)]/30',
    gradient: 'bg-[var(--probability)]',
  }
}

export function SubjectContent({ subject, classroomId, etiqueta, nivelDelTitulo = 2, alRevisar, alCargarPreguntas }: SubjectContentProps) {
  const { selectedTopics, toggleTopic, setActiveView, startQuiz, getUsedQuestionIds, addTeacherQuiz, updateTeacherQuiz, userProfile, currentQuiz, tareaParaAlumno } = useAppStore()
  const [isLoading, setIsLoading] = useState(false)
  const [showModeDialog, setShowModeDialog] = useState(false)
  const [showShareDialog, setShowShareDialog] = useState(false)
  // L47 (C592): el enfoque que eligió la docente se conserva al volver (después de un error, por ejemplo); el diálogo se monta de cero.
  const [enfoqueElegido, setEnfoqueElegido] = useState<'teorico' | 'practico' | 'mixto' | null>(null)
  /** AM5: la pantalla de revisión del docente (generar y revisar, antes de guardar). */
  const [revision, setRevision] = useState<{ cuerpo: Record<string, unknown> | null; base: Record<string, unknown> | null; delBanco: Question[]; mode: 'teorico' | 'practico' | 'mixto'; topics: { id: string; name: string }[] } | null>(null)
  // EQB15.2 · Quien envuelve este armado saca su encabezado mientras la revisión ocupa la pantalla.
  const revisando = revision !== null
  useEffect(() => {
    if (!revisando) return
    alRevisar?.(true)
    return () => alRevisar?.(false)
  }, [revisando, alRevisar])
  const [questionCountValue, setQuestionCountValue] = useState<string>(String(DEFAULT_QUESTION_COUNT))
  const [selectedQuestionTypes, setSelectedQuestionTypes] = useState<QuestionType[]>(DEFAULT_QUESTION_TYPES)
  // O3: en un grupo, los tipos se mandan sólo si el alumno tocó el selector.
  const [tocoLosTipos, setTocoLosTipos] = useState(false)
  const [pendingSharedQuiz, setPendingSharedQuiz] = useState<TeacherQuiz | null>(null)
  const [isExportingMoodle, setIsExportingMoodle] = useState(false)
  // L59 (K17): la dificultad que elige la docente; dura mientras la pantalla esté abierta.
  const [dificultad, setDificultad] = useState<Dificultad>('intermedio')
  const [expandedUnits, setExpandedUnits] = useState<Record<string, boolean>>({})
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({})
  const { toast } = useToast()
  // AM5: la generación en vivo del docente. Se pide en la acción del usuario (empezarRevision), no en un efecto.
  const vivo = useGenerarEnVivo()
  // Un 402 del plan (vencido o tope del gratis) abre la pantalla de límite en
  // vez del aviso genérico de "no se pudo generar". El ref es para saberlo en
  // el mismo turno, sin esperar el render.
  const [bloqueoPlan, setBloqueoPlan] = useState<CuerpoDeBloqueo | null>(null)
  // AM7c: la barra fija de «Generar» publica su alto para que el círculo de «Algo no anduvo» suba y no la tape.
  const refDeLaBarra = useBarraDeAccion()
  const arrancando = useRef(false)
  const turnoDeArranque = useRef(0)
  const bloqueoRef = useRef<CuerpoDeBloqueo | null>(null)
  const avisosDeTiposRef = useRef<AvisoDeTipo[]>([])
  // W1: las preguntas elegidas del banco para la tarea que se está armando.
  const [bancoElegidas, setBancoElegidas] = useState<Map<string, PreguntaDelBanco>>(new Map())
  const delBancoRef = useRef<Record<string, unknown>[]>([])
  
  const colors = colorConfig[subject.id as keyof typeof colorConfig] || colorConfig.algebra
  // Ronda T · A4: el área de la materia (la guardada; si no hay, inferida del nombre).
  const areaDeLaMateria = subject.pedagogyProfile?.area ?? inferirArea(subject.name).area
  const pedagogyContext = subject.pedagogyProfile
    ? pedagogyProfileToContext(subject.pedagogyProfile)
    : undefined
  const totalTopics = subject.units.reduce((acc, unit) => acc + unit.topics.length, 0)
  const completedTopics = subject.units.reduce(
    (acc, unit) => acc + unit.topics.filter(t => t.completed).length, 
    0
  )
  const esDocente = userProfile?.role === 'DOCENTE'
  // L52 (C624): vencida, «Generar» no pide cantidad ni enfoque. La materia y el grupo de un curso del instituto no cuentan.
  // L66: también el tope de tareas; ése además se muestra al entrar, antes de elegir nada (una vez: el banco sigue a mano).
  const vencido = usePlanVencido(esDocente, { paraArmar: true })
  const [vioElTope, setVioElTope] = useState(false)
  const frenoPorVencido =
    vencido && !vencido.sinPlan.materias.includes(Number(subject.programId)) && !vencido.sinPlan.grupos.includes(Number(classroomId)) ? vencido.bloqueo : null
  // L66 · El muro del tope ofrece el banco solo si la materia tiene de dónde armar; si el conteo falla, no se promete.
  const [enSuBanco, setEnSuBanco] = useState(0)
  const hayTope = frenoPorVencido?.plan.motivo === 'tope_cuestionarios'
  const materiaDelBanco = subject.source === 'teacher' ? Number(subject.programId) || 0 : 0
  useEffect(() => {
    if (!hayTope || !materiaDelBanco) return
    let vigente = true
    void pedirJson<{ total?: unknown }>(`/api/teacher/banco?materia=${materiaDelBanco}&solo=conteo`).then((res) => {
      if (vigente) setEnSuBanco('error' in res ? 0 : Number(res.data?.total) || 0)
    })
    return () => {
      vigente = false
    }
  }, [hayTope, materiaDelBanco])
  // BM2k: `?banco=1` (del enlace del banco) muestra «Sumar del banco» arriba, sin pedir un tema antes.
  const parametrosDeLaUrl = useSearchParams()
  const sumarDesdeElBanco = parametrosDeLaUrl?.get('banco') === '1' && esDocente && subject.source === 'teacher' && Boolean(subject.programId)
  // BO5: `&preguntas=` (una por parámetro) llega del Banco: se vuelven a pedir al servidor (sólo devuelve las del banco de la docente) y quedan elegidas.
  const clavesPedidas = clavesValidas(parametrosDeLaUrl?.getAll('preguntas') ?? [])
  const vieneDelRepaso = origenDeArmar(parametrosDeLaUrl?.get('origen')) === 'repaso'
  const clavesDelBanco = clavesPedidas.slice(0, MAX_PREGUNTAS_POR_TAREA).join(',')
  const sobranDelBanco = clavesPedidas.length > MAX_PREGUNTAS_POR_TAREA
  // CQ6 · (D8) El repaso de las erradas que llegó entero se manda desde 1 pregunta; el resto de las tareas, desde 5.
  // Lo que llegó vale solo para las claves con que se pidió: si la URL cambia, vuelve a 0 hasta que responda la nueva.
  const [llegadasDe, setLlegadasDe] = useState<{ claves: string; n: number }>({ claves: '', n: 0 })
  const llegadasDelRepaso = llegadasDe.claves === clavesDelBanco ? llegadasDe.n : 0
  const pedidasDelRepaso = clavesDelBanco ? clavesDelBanco.split(',').length : 0
  // CQ7b · «Solo lo cargado» se mide contra lo que de verdad va a la revisión (lo tildado), no contra lo que trajo la API.
  // EQB3.4 · «Armar tarea con estas» del Banco cuenta igual que el repaso: si llegaron todas las pedidas, la tarea se arma con ellas.
  const vieneDelBanco = sumarDesdeElBanco && !vieneDelRepaso && pedidasDelRepaso > 0
  const repasoLlegaron = esDocente && (vieneDelRepaso || vieneDelBanco) && llegadasDelRepaso > 0 && llegadasDelRepaso === pedidasDelRepaso && bancoElegidas.size > 0 ? bancoElegidas.size : undefined
  /** Del Banco, entero: el botón de abajo arma la tarea y abre Revisá y aprobá sin pasar por el diálogo ni llamar a la IA. */
  const bancoEnteroSinIA = vieneDelBanco && repasoLlegaron !== undefined
  const yaCargadas = repasoLlegaron !== undefined
  useEffect(() => {
    alCargarPreguntas?.(yaCargadas)
    return () => alCargarPreguntas?.(false)
  }, [yaCargadas, alCargarPreguntas])
  const minQuestionCount = minimoDeArmar({ vieneDelRepaso, vieneDelBanco, llegaron: llegadasDelRepaso, pedidas: pedidasDelRepaso })
  const parsedQuestionCount = Number(questionCountValue)
  const isQuestionCountValid = Number.isInteger(parsedQuestionCount)
    && parsedQuestionCount >= minQuestionCount
    && parsedQuestionCount <= MAX_QUESTION_COUNT
  const adjustQuestionCount = (delta: number) => {
    const base = isQuestionCountValid ? parsedQuestionCount : DEFAULT_QUESTION_COUNT
    const next = Math.min(MAX_QUESTION_COUNT, Math.max(minQuestionCount, base + delta))
    setQuestionCountValue(String(next))
  }

  // L63 · Recargar a mitad de la generación: lo elegido al apretar «Generar» vuelve. Se lee una vez por materia.
  const materiaRecordada = esDocente && subject.programId ? String(subject.programId) : null
  const yaRecordada = useRef<string | null>(null)
  useEffect(() => {
    const almacen = almacenDeLaPestana()
    if (!materiaRecordada || yaRecordada.current === materiaRecordada) return
    // Sin nada guardado no se pregunta quién mira, y lo que se escriba después no se vuelve a leer en esta pantalla.
    if (!hayArmado(almacen, materiaRecordada)) {
      yaRecordada.current = materiaRecordada
      return
    }
    let vigente = true
    void obtenerViewerId().then((id) => {
      if (!vigente || !id) return
      yaRecordada.current = materiaRecordada
      const armado = leerArmado(almacen, id, materiaRecordada)
      if (!armado) return
      setQuestionCountValue(String(armado.cantidad))
      setSelectedQuestionTypes(armado.tipos)
      setTocoLosTipos(armado.tipos.join() !== DEFAULT_QUESTION_TYPES.join())
      setEnfoqueElegido(armado.modo)
      if (useAppStore.getState().selectedTopics.length > 0) return
      for (const tema of subject.units.flatMap((u) => u.topics)) {
        if (armado.temas.includes(tema.id)) toggleTopic(tema.id, tema.name)
      }
    })
    return () => {
      vigente = false
    }
  }, [materiaRecordada, subject.units, toggleTopic])
  // Con la primera pregunta de la IA ya hay borrador: lo guardado en la pestaña sobra.
  const llegoLaPrimera = revision !== null && revision.cuerpo !== null && (vivo.preguntas?.length ?? 0) > revision.delBanco.length
  useEffect(() => {
    if (llegoLaPrimera && materiaRecordada) borrarArmados(almacenDeLaPestana(), materiaRecordada)
  }, [llegoLaPrimera, materiaRecordada])

  // L11-2 · El banco del programa como fuente (C327): solo la docente, en una materia suya. Lo demás lo decide la ruta.
  const [fuenteElegida, setFuenteElegida] = useState<FuenteDeArmar>(FUENTE_POR_DEFECTO)
  const usaElBanco = esDocente && subject.source === 'teacher' && Boolean(subject.programId) && selectedTopics.length > 0
  const manuales = bancoElegidas.size
  const cubiertoAMano = isQuestionCountValid && parsedQuestionCount <= manuales
  const banco = useBancoDelPrograma(
    usaElBanco && isQuestionCountValid && !cubiertoAMano
      ? {
          materiaId: Number(subject.programId),
          temas: selectedTopics.map((t) => ({ id: t.id, name: t.name })),
          tipos: selectedQuestionTypes,
          cantidad: parsedQuestionCount,
          // Con todo su contenido (en los tipos de Moodle la consigna es genérica) y sin pasarse de lo que acepta la ruta.
          previas: [...bancoElegidas.values()].slice(0, MAXIMO_DE_PREVIAS_DEL_PEDIDO).map((p) => ({ question: contenidoParaComparar(p.pregunta).slice(0, 5000) })),
        }
      : null,
    showModeDialog,
  )
  const hayBanco = usaElBanco && !cubiertoAMano && banco.estado !== 'nada'
  const fuente: FuenteDeArmar = banco.estado === 'falla' && fuenteElegida === 'solo' ? 'mezcla' : fuenteElegida
  const delBancoDelPrograma = banco.estado === 'listo' || banco.estado === 'cargando' ? banco.preguntas : []
  const reparto = repartoDeArmar({
    fuente,
    cantidad: isQuestionCountValid ? parsedQuestionCount : 0,
    manuales,
    disponibles: delBancoDelPrograma.length,
    minimo: minQuestionCount,
  })
  const sinEnfoque = fuente === 'solo' || (fuente === 'mezcla' && isQuestionCountValid && reparto.sinIA)
  // L27 (C446): si el banco ya respondió y no llega, el botón (apagado) dice las que va a haber, no las pedidas.
  const cuantasVaAHaber = banco.estado === 'listo' && !reparto.alcanza ? manuales + reparto.delPrograma : parsedQuestionCount
  const fuenteDelDialogo = hayBanco
    ? {
        bloque: (
          <FuenteDeLasPreguntas
            fuente={fuente}
            onFuente={setFuenteElegida}
            estado={banco.estado}
            cuantas={delBancoDelPrograma.length}
            usadas={(banco.estado === 'listo' || banco.estado === 'cargando') && banco.usadas}
            cantidad={isQuestionCountValid ? parsedQuestionCount : null}
            manuales={manuales}
            reparto={reparto}
            minimo={minQuestionCount}
            onBajar={(n) => setQuestionCountValue(String(n))}
            onReintentar={banco.estado === 'falla' ? banco.reintentar : undefined}
            disabled={isLoading}
          />
        ),
        sinEnfoque,
        textoDelBoton: sinEnfoque && isQuestionCountValid ? BANCO_EN_ARMAR.revisar(cuantasNombraElBoton(reparto, cuantasVaAHaber)) : undefined,
        motivo:
          fuente === 'ia'
            ? undefined
            : banco.estado === 'cargando'
              ? BANCO_EN_ARMAR.buscando
              : fuente === 'solo' && !reparto.alcanza
                ? reparto.llegaAlMinimo
                  ? BANCO_EN_ARMAR.motivoNoAlcanza
                  : BANCO_EN_ARMAR.motivoSoloPasarAMezcla
                : undefined,
        motivoYaAnunciado: fuente !== 'ia' && banco.estado === 'cargando',
        tituloDelEnfoque: fuente === 'mezcla' && banco.estado !== 'falla' && isQuestionCountValid && reparto.ia > 0 ? BANCO_EN_ARMAR.enfoqueDeLaIA : undefined,
      }
    : undefined

  // L14-a: el repaso guarda además cuántas llegaron y la segunda línea: el nombre del alumno puede validarse DESPUÉS de que llegan las preguntas.
  const [avisoDelBanco, setAvisoDelBanco] = useState<{ texto: string; textoParticular?: string; falla: boolean; faltan?: boolean; enDosLineas?: boolean; repaso?: { n: number; segundaLinea: string } } | null>(null)
  const [reintentoDelBanco, setReintentoDelBanco] = useState(0)
  const clavesYaCargadas = useRef('')
  useEffect(() => {
    if (!sumarDesdeElBanco || !clavesDelBanco) return
    const huella = `${subject.programId}|${clavesDelBanco}|${reintentoDelBanco}`
    if (clavesYaCargadas.current === huella) return
    clavesYaCargadas.current = huella
    const pedidas = clavesDelBanco.split(',').length
    void pedirJson<{ preguntas?: PreguntaDelBanco[] }>(`/api/teacher/banco?materia=${encodeURIComponent(String(subject.programId))}&claves=${encodeURIComponent(clavesDelBanco)}`).then((res) => {
      // LS395: si mientras tanto se pidieron otras preguntas (o se reintentó), esta respuesta ya es vieja: no se suma ni cambia el aviso.
      if (clavesYaCargadas.current !== huella) return
      const llegaron = 'error' in res ? [] : (res.data.preguntas ?? [])
      if (llegaron.length === 0) {
        setAvisoDelBanco({ texto: BANCO_T.noLlegaron, falla: true })
        return
      }
      // Lo que la docente tildó a mano mientras llegaba la respuesta no se pisa: se suma a lo que ya había.
      setBancoElegidas((antes) => new Map([...llegaron.map((p): [string, PreguntaDelBanco] => [p.clave, p]), ...antes]))
      // La cantidad de la tarea alcanza al menos para las elegidas (y no baja si ya la cambió).
      // CQ6 · (D8) Con el repaso entero (1 o más) alcanza con lo que llegó: la IA no completa nada.
      const minimo = minimoDeArmar({ vieneDelRepaso, vieneDelBanco, llegaron: llegaron.length, pedidas })
      const delBancoEntero = vieneDelBanco && llegaron.length === pedidas
      setLlegadasDe({ claves: clavesDelBanco, n: llegaron.length })
      const alcanza = Math.min(MAX_QUESTION_COUNT, Math.max(minimo, llegaron.length))
      setQuestionCountValue((actual) => (actual === String(DEFAULT_QUESTION_COUNT) ? String(alcanza) : String(Math.max(Number(actual) || 0, alcanza))))
      // Qué llegó (y si faltó alguna), y con menos del mínimo de una tarea, que la IA arma el resto: nunca «mandarlas así».
      const delRepaso = vieneDelRepaso && llegaron.length === pedidas
      const masErradas = PAGINA_DEL_GRUPO.tareas.masErradas
      // CQ6 · Con 1 a 4 el repaso se manda así (y se puede sumar o subir la cantidad); con 5 o más, el aviso de siempre.
      const pocas = llegaron.length < MIN_QUESTION_COUNT
      const primeraLinea = pocas ? masErradas.cargadasPocas(llegaron.length) : masErradas.cargadas(llegaron.length)
      // CQ7b · (P3-4) El aviso del repaso va en dos líneas (lo cargado / lo que se puede hacer), con `whitespace-pre-line`.
      const segundaLinea = [pocas ? masErradas.puedenSumarMasPocas : masErradas.puedenSumarMas, ...(sobranDelBanco ? [BANCO_T.llegaronDeMas(MAX_PREGUNTAS_POR_TAREA, clavesPedidas.length)] : [])].join(' ')
      const partes = delRepaso ? [`${primeraLinea}\n${segundaLinea}`] : [
        llegaron.length < pedidas ? BANCO_T.llegaronMenos(llegaron.length, pedidas) : BANCO_T.cargamosEnteras(llegaron.length),
        ...(sobranDelBanco ? [BANCO_T.llegaronDeMas(MAX_PREGUNTAS_POR_TAREA, clavesPedidas.length)] : []),
      ]
      // EQB19.1b · El repaso del grupo lleva además la versión de la particular.
      const textoParticular = delRepaso ? `${pocas ? masErradas.cargadasPocasParticular(llegaron.length) : masErradas.cargadasParticular(llegaron.length)}\n${segundaLinea}` : undefined
      // Qué pasa con las que faltan se dice al dibujar: con el tope no las arma la IA.
      const faltan = !delRepaso && llegaron.length < MIN_QUESTION_COUNT && !delBancoEntero
      setAvisoDelBanco({ texto: partes.join(' '), textoParticular, faltan, falla: false, enDosLineas: delRepaso, ...(delRepaso ? { repaso: { n: llegaron.length, segundaLinea } } : {}) })
    })
  }, [sumarDesdeElBanco, clavesDelBanco, subject.programId, reintentoDelBanco, sobranDelBanco, clavesPedidas.length, vieneDelRepaso, vieneDelBanco])
  // L66 · La misma señal que usa el diálogo: solo con preguntas leídas. Sin saberlo, no se promete el banco del programa.
  const conBancoDelPrograma = (banco.estado === 'listo' || banco.estado === 'cargando') && banco.cuantas > 0 && bancoElegidas.size + banco.cuantas >= MIN_QUESTION_COUNT
  // CO6b / L14-a · Con un alumno elegido (CE2), el aviso del repaso nombra a ese alumno y no al grupo. Mientras el `alumno=` de la URL
  // no esté validado, una frase que no nombra a nadie.
  const alumnoDelRepaso = tareaParaAlumno && Number(subject.programId) === tareaParaAlumno.materiaId ? tareaParaAlumno.nombre.trim() : ''
  const avisoSinTope = (() => {
    const repaso = avisoDelBanco?.repaso
    if (avisoDelBanco?.faltan) {
      const queFalta = !hayTope ? BANCO_T.faltanIA(MIN_QUESTION_COUNT) : conBancoDelPrograma ? BANCO_T.elegirDetalleConTopeYBancoDelPrograma : BANCO_T.elegirDetalleConTope(MIN_QUESTION_COUNT)
      return { ...avisoDelBanco, texto: `${avisoDelBanco.texto} ${queFalta}` }
    }
    if (!avisoDelBanco || !repaso) return avisoDelBanco
    const masErradas = PAGINA_DEL_GRUPO.tareas.masErradas
    if (alumnoDelRepaso) {
      const primera = repaso.n < MIN_QUESTION_COUNT ? masErradas.cargadasPocasDelAlumno(repaso.n, alumnoDelRepaso) : masErradas.cargadasDelAlumno(repaso.n, alumnoDelRepaso)
      return { ...avisoDelBanco, texto: `${primera}\n${repaso.segundaLinea}`, textoParticular: undefined }
    }
    if (parametrosDeLaUrl?.get('alumno')) return { ...avisoDelBanco, texto: `${BANCO_T.cargamosEnteras(repaso.n)}\n${repaso.segundaLinea}`, textoParticular: undefined }
    return avisoDelBanco
  })()
  // L66 · En el repaso corto la segunda línea promete la IA: con el tope se cambia al dibujar.
  const conLaSegundaLineaDelTope = (texto: string) => texto.replace(PAGINA_DEL_GRUPO.tareas.masErradas.puedenSumarMasPocas, PAGINA_DEL_GRUPO.tareas.masErradas.puedenSumarMasPocasConTope)
  const avisoALaVista =
    !hayTope || !avisoSinTope?.repaso
      ? avisoSinTope
      : { ...avisoSinTope, texto: conLaSegundaLineaDelTope(avisoSinTope.texto), textoParticular: avisoSinTope.textoParticular && conLaSegundaLineaDelTope(avisoSinTope.textoParticular) }
  // L14-a · Lo que llegó del Banco ya cubre la cantidad pedida: se puede mandar sin elegir tema.
  const temasDelBanco = (cantidad: number) => [...new Set([...bancoElegidas.values()].slice(0, cantidad).map((p) => p.tema).filter((t) => t?.trim()))]
  // La tarea necesita al menos un tema: si las cargadas no traen ninguno, se sigue pidiendo.
  const cubreElBanco = (cantidad: number) => esDocente && sumarDesdeElBanco && bancoElegidas.size >= cantidad && temasDelBanco(cantidad).length > 0
  const sePuedeSinTema = isQuestionCountValid && cubreElBanco(parsedQuestionCount)
  const listaParaGenerar = selectedTopics.length > 0 || sePuedeSinTema
  // L17-d · Sin tema y con lo cargado alcanzando, la tarjeta no puede seguir pidiendo uno.
  const sinTemaYAlcanza = sePuedeSinTema && selectedTopics.length === 0
  // L27 (C443): con lo que llegó cargado no hace falta IA («armar»); si la cantidad lo pasa, sí («generar»).
  const armaConLoCargado = bancoEnteroSinIA || (repasoLlegaron !== undefined && isQuestionCountValid && parsedQuestionCount <= repasoLlegaron)
  const tituloDeArmar = armaConLoCargado ? BANCO_T.armarLaTarea : esDocente ? TEXTOS_SUELTOS.generarLaTarea : TEXTOS_SUELTOS.generarCuestionario
  /** Los temas de la tarea: los elegidos; sin ninguno, los propios de las preguntas cargadas, tal como están en el Banco (C380). */
  const temasDeLaTarea = (cantidad: number) => {
    if (selectedTopics.length > 0) return selectedTopics
    const delTemario = subject.units.flatMap((u) => u.topics)
    return temasDelBanco(cantidad).map((name) => ({ id: delTemario.find((t) => t.name === name)?.id ?? name, name, delBancoSinElegir: true as const }))
  }
  // Hasta que el perfil carga no se sabe el rol: el encabezado no muestra ni el avance del alumno ni el resumen del docente (se reserva el alto).
  const rolConocido = Boolean(userProfile?.role)
  const progressPercentage = totalTopics > 0 ? (completedTopics / totalTopics) * 100 : 0

  const exampleAppearanceMap: Record<string, { iconName: SubjectIconName; colorName: SubjectColorName }> = {
    algebra: { iconName: 'sigma', colorName: 'blue' },
    analisis: { iconName: 'chart-line', colorName: 'green' },
    probabilidad: { iconName: 'pie-chart', colorName: 'amber' },
  }

  const toProgramUnits = (): ProgramUnit[] => {
    return subject.units.map((unit, unitIndex) => ({
      id: unit.id || `u-${unitIndex + 1}`,
      name: unit.name,
      topics: unit.topics.map((topic, topicIndex) => ({
        id: topic.id || `${unit.id || `u-${unitIndex + 1}`}-t-${topicIndex + 1}`,
        name: topic.name,
      })),
    }))
  }

  const resolveTeacherProgramId = async (): Promise<number> => {
    if (subject.source === 'teacher' && subject.programId) {
      return subject.programId
    }

    // LS76: si la búsqueda falla NO se crea una materia nueva a ciegas (un 500 se leía como «no existe» y duplicaba la materia).
    const busqueda = await pedirJson<{ programs?: { subject_name?: string; subjectName?: string; id: number }[] }>(`/api/teacher/programs?name=${encodeURIComponent(subject.name)}`)
    if ('error' in busqueda) throw new Error(busqueda.error)

    if (Array.isArray(busqueda.data.programs)) {
      const exactProgram = busqueda.data.programs.find((program) => {
        const currentName = String(program.subjectName || program.subject_name || '').trim().toLowerCase()
        return currentName === subject.name.trim().toLowerCase()
      })

      if (exactProgram?.id) {
        return Number(exactProgram.id)
      }
    }

    const appearance = exampleAppearanceMap[subject.id] || { iconName: 'book-open' as SubjectIconName, colorName: 'teal' as SubjectColorName }
    const createResponse = await fetch('/api/teacher/programs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subjectName: subject.name,
        iconName: appearance.iconName,
        colorName: appearance.colorName,
        units: toProgramUnits(),
        pedagogyProfile: {
          level: 'Universitario',
          degree: 'General',
          academicYear: 'No especificado',
          complexity: 'Intermedio',
          assessmentStyle: 'mixto',
          methodology: 'Generado desde materia ejemplo',
        },
      }),
    })

    const createData = await createResponse.json()
    if (!createResponse.ok || !createData?.program?.id) {
      throw new Error(createData?.error || 'No se pudo preparar la materia para guardar cuestionarios')
    }

    return Number(createData.program.id)
  }

  const generateQuestionsByMode = async (
    mode: 'teorico' | 'practico' | 'mixto',
    questionCount: number,
    tiposAGarantizar?: QuestionType[],
  ): Promise<Question[] | null> => {
    if (selectedTopics.length === 0) return null
    // W1: si el banco ya llena esta parte, no se le pide nada a la IA.
    if (questionCount <= 0) return []

    // O3: en un grupo, nivel, año y carrera salen del programa del grupo.
    const practica = parametrosDeLaPractica({
      classroomId,
      programa: { nivel: subject.nivel, grado: subject.grado, carrera: subject.pedagogyProfile?.degree },
      config: currentQuiz?.config,
      perfil: userProfile,
      tipos: selectedQuestionTypes,
      tocoLosTipos,
    })
    const targetDifficulty = currentQuiz?.config?.difficulty || 'intermedio'

    try {
      const response = await fetch('/api/generate-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: subject.name,
          subjectSource: subject.source || 'core',
          subjectUnits: subject.units || [],
          nivel: practica.nivel,
          grado: practica.grado,
          ...(practica.carrera ? { carrera: practica.carrera } : {}),
          difficulty: targetDifficulty,
          topics: selectedTopics,
          mode,
          questionCount,
          ...(practica.questionTypes ? { questionTypes: practica.questionTypes } : {}),
          // W1: las del banco van en la tarea; la IA no las repite.
          ...(delBancoRef.current.length > 0
            ? { previousQuestions: delBancoRef.current.map((q) => ({ question: String(q.question ?? '') })) }
            : {}),
          // U1: en el mixto, cada mitad garantiza su parte de los tipos pedidos.
          ...(practica.questionTypes && tiposAGarantizar ? { tiposAGarantizar } : {}),
          pedagogyContext,
          previousQuestionIds: getUsedQuestionIds(),
          // J3: para que el servidor sume lo pedagógico de las fichas del grupo.
          ...(subject.source === 'teacher' && subject.programId ? { teacherProgramId: subject.programId } : {}),
          // AK1: sólo la práctica del temario dentro de un grupo se limita a los temas que el docente abrió.
          ...(classroomId ? { origen: 'practica-grupo' } : {}),
        })
      })
      
      const data = await response.json()

      const frenado = response.status === 402 ? leerBloqueo(data) : null
      if (frenado) {
        bloqueoRef.current = frenado
        setBloqueoPlan(frenado)
        return null
      }

      if (Array.isArray(data.questions) && data.questions.length === questionCount) {
        avisosDeTiposRef.current.push(...leerAvisos(data))
        return data.questions as Question[]
      }

      console.error('No questions received:', data.error)
      return null
    } catch (error) {
      console.error('Quiz generation error:', error)
      return null
    }
  }

  const generateMixedQuestions = async (questionCount: number): Promise<Question[] | null> => {
    const teoricoCount = Math.ceil(questionCount / 2)
    const practicoCount = Math.floor(questionCount / 2)

    // U1: los tipos tildados se reparten entre las dos mitades (los de cálculo, a la práctica).
    const reparto = repartirEntreMitades(selectedQuestionTypes, teoricoCount, practicoCount)
    const [teoricoQuestions, practicoQuestions] = await Promise.all([
      generateQuestionsByMode('teorico', teoricoCount, reparto.teorico),
      generateQuestionsByMode('practico', practicoCount, reparto.practico),
    ])

    if (!teoricoQuestions || !practicoQuestions) {
      return null
    }

    const merged: Question[] = []
    const seen = new Set<string>()
    const maxLength = Math.max(teoricoQuestions.length, practicoQuestions.length)

    for (let index = 0; index < maxLength; index++) {
      const teorico = teoricoQuestions[index]
      if (teorico) {
        const fingerprint = normalizeQuestionFingerprint(teorico.question)
        if (fingerprint.length > 0 && !seen.has(fingerprint)) {
          seen.add(fingerprint)
          merged.push(teorico)
        }
      }

      const practico = practicoQuestions[index]
      if (practico && merged.length < questionCount) {
        const fingerprint = normalizeQuestionFingerprint(practico.question)
        if (fingerprint.length > 0 && !seen.has(fingerprint)) {
          seen.add(fingerprint)
          merged.push(practico)
        }
      }

      if (merged.length === questionCount) {
        break
      }
    }

    return merged.length === questionCount ? merged : null
  }

  const handleStartQuiz = async (mode: 'teorico' | 'practico' | 'mixto') => {
    if (!isQuestionCountValid) {
      toast({
        title: 'Cantidad inválida',
        description: `Ingresá un número entero entre ${minQuestionCount} y ${MAX_QUESTION_COUNT}.`,
      })
      return
    }

    // LS454: un solo arranque por vez, aunque el segundo clic llegue antes de que el diálogo se cierre.
    if (arrancando.current) return
    arrancando.current = true
    const turno = ++turnoDeArranque.current
    try {
      setShowModeDialog(false)

      if (esDocente) {
        const soloLoCargado = repasoLlegaron !== undefined && parsedQuestionCount <= repasoLlegaron
        // Sin IA el diálogo no pide enfoque y manda uno cualquiera: ese no se recuerda.
        if (!soloLoCargado && !(hayBanco && sinEnfoque)) setEnfoqueElegido(mode)
        // L11-2: «Solo del banco» nunca llama a la IA.
        empezarRevision(mode, parsedQuestionCount, soloLoCargado || (hayBanco && fuente === 'solo'), hayBanco ? delBancoDelPrograma.slice(0, reparto.delPrograma) : [])
        return
      }
      await realizarAhora(mode, parsedQuestionCount)
    } finally {
      // Si se salió y ya arrancó otro, este turno no es quién para soltarlo.
      if (turno === turnoDeArranque.current) arrancando.current = false
    }
  }

  /**
   * EQB3.4 · Con las preguntas del Banco que llegaron enteras, la tarea se arma con ellas: va directo a Revisá y aprobá
   * (`soloLoCargado`: `cuerpo` nulo, nunca se llama a la generación).
   */
  const armarConLoDelBanco = () => {
    if (arrancando.current) return
    arrancando.current = true
    try {
      empezarRevision('mixto', Math.min(MAX_QUESTION_COUNT, bancoElegidas.size), true)
    } finally {
      arrancando.current = false
    }
  }

  /**
   * AM5 · El docente no «realiza» ni «guarda» de entrada: se abre la pantalla de
   * revisión y las preguntas aparecen a medida que llegan (hook de AM1).
   */
  const empezarRevision = (mode: 'teorico' | 'practico' | 'mixto', questionCount: number, soloLoCargado = false, delPrograma: GeneratedQuestion[] = []) => {
    if (selectedTopics.length === 0 && !cubreElBanco(questionCount)) {
      toast({ title: esDocente ? REVISAR_CUESTIONARIO.sinTemasDocente : REVISAR_CUESTIONARIO.sinTemas })
      return
    }
    bloqueoRef.current = null
    // W1: las elegidas del banco van tal cual; la IA completa las que faltan.
    // AP3: cada pregunta se lleva su propia copia: editar la guardada después no cambia esta tarea.
    // L11-2 (C328): las del banco del programa van después y entran a la revisión igual; sin su `q1…qN`, que la revisión numera.
    const delBanco = [
      ...[...bancoElegidas.values()].map((p) => copiaParaTarea(p.pregunta)),
      ...delPrograma.map((p) => copiaParaTarea(p as unknown as Record<string, unknown>)),
    ].slice(0, questionCount) as unknown as Question[]
    delBancoRef.current = delBanco as unknown as Record<string, unknown>[]
    const faltan = cuantasGenerar(questionCount, delBanco.length)
    const topics = temasDeLaTarea(questionCount)
    // L14-a (C380): armada desde el Banco sin tema, no hay base para pedirle otra pregunta a la IA.
    const armadaDelBancoSinTema = selectedTopics.length === 0
    const base = armadaDelBancoSinTema ? null : cuerpoDeGeneracion({ ...datosDelPedido(mode, 1), topics })
    // CQ7b: con «solo lo cargado» nunca se llama a la IA, falten o no. El modo queda como etiqueta neutra del borrador (el diálogo no pidió enfoque).
    const cuerpo = faltan === 0 || soloLoCargado ? null : { ...base, questionCount: faltan }
    // L66 · El tope solo frena lo que va a la IA: «Solo del banco», o una mezcla que el banco cubre entera, no gastan nada.
    if (cuerpo && frenoPorVencido) {
      setBloqueoPlan(frenoPorVencido)
      return
    }
    setRevision({ cuerpo, base, delBanco, mode, topics })
    if (cuerpo) {
      if (materiaRecordada) {
        const armado = { temas: selectedTopics.map((t) => t.id), modo: mode, cantidad: questionCount, tipos: selectedQuestionTypes }
        // Sin esperar: la generación no se demora. Con el id ya conocido se escribe en el acto.
        const escribir = (id: string | null) => {
          if (id) guardarArmado(almacenDeLaPestana(), id, materiaRecordada, armado)
        }
        const conocido = viewerIdConocido()
        if (conocido) escribir(conocido)
        else void obtenerViewerId().then(escribir)
      }
      void vivo.generar(cuerpo)
      // W1: las del banco van tal cual, una sola vez (generar() ya dejó el estado en blanco).
      for (const pregunta of delBanco) vivo.agregar(pregunta)
    }
  }

  const datosDelPedido = (mode: 'teorico' | 'practico' | 'mixto', questionCount: number) => {
    // O3: en un grupo, nivel, año y carrera salen del programa del grupo.
    const practica = parametrosDeLaPractica({
      classroomId,
      programa: { nivel: subject.nivel, grado: subject.grado, carrera: subject.pedagogyProfile?.degree },
      config: currentQuiz?.config,
      perfil: userProfile,
      tipos: selectedQuestionTypes,
      tocoLosTipos,
    })
    return {
      subject: subject.name,
      subjectSource: subject.source || 'core',
      subjectUnits: subject.units || [],
      nivel: practica.nivel,
      grado: practica.grado,
      carrera: practica.carrera,
      difficulty: esDocente ? dificultad : currentQuiz?.config?.difficulty || 'intermedio',
      topics: selectedTopics,
      mode,
      questionCount,
      questionTypes: practica.questionTypes,
      delBanco: delBancoRef.current,
      pedagogyContext,
      previousQuestionIds: getUsedQuestionIds(),
      teacherProgramId: subject.source === 'teacher' && subject.programId ? subject.programId : undefined,
      classroomId,
    }
  }

  /** El alumno (y la práctica del grupo) siguen con el camino de siempre: JSON, una pantalla de carga y a resolver. */
  const realizarAhora = async (mode: 'teorico' | 'practico' | 'mixto', questionCount: number) => {
    setIsLoading(true)
    bloqueoRef.current = null
    avisosDeTiposRef.current = []
    // EQC1.6: al salir no hay que esperar la respuesta para poder pedir otro.
    const sigue = empezarAEsperar(() => {
      arrancando.current = false
      setIsLoading(false)
    })

    try {
      const generatedQuestions = mode === 'mixto' ? await generateMixedQuestions(questionCount) : await generateQuestionsByMode(mode, questionCount)
      if (!sigue()) return
      if (!generatedQuestions || generatedQuestions.length === 0) {
        if (!bloqueoRef.current) {
          toast({ title: 'No se pudo generar el cuestionario', description: 'Intentá de nuevo.' })
        }
        setActiveView('dashboard')
        return
      }

      // U1: los tipos pedidos que no salieron, con el porqué.
      const frases = frasesDeAvisos(avisosVigentes(avisosDeTiposRef.current, generatedQuestions), (t) => ETIQUETA_DE_TIPO[t], TIPOS_PEDIDOS)
      if (frases.length > 0) toast({ title: TIPOS_PEDIDOS.titulo, description: frases.join(' ') })

      startQuiz(
        {
          subject: subject.id,
          subjectName: subject.name,
          topics: selectedTopics,
          mode,
          questionCount: generatedQuestions.length,
          questionTypes: selectedQuestionTypes,
          pedagogyContext,
          classroomId,
        },
        generatedQuestions
      )
    } catch (error) {
      if (!sigue()) return
      toast({
        title: ERRORES.armarCuestionario.titulo,
        description: textoDelError(error, ERRORES.armarCuestionario.detalle),
      })
      setActiveView('dashboard')
    } finally {
      if (sigue()) setIsLoading(false)
    }
  }

  // EQB28.1b · El `&grupo=` de la URL vale para la tarea que se está armando: al dejarla (mandada o no) se saca, así la próxima
  // no sale con ese curso elegido. `replaceState` y no el router: es la misma pantalla y Next actualiza `useSearchParams`.
  const soltarElCurso = () => {
    const url = new URL(window.location.href)
    if (!url.searchParams.has('grupo')) return
    url.searchParams.delete('grupo')
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
  }

  const handleExportPendingShare = async (formato: FormatoMoodle) => {
    if (!pendingSharedQuiz) {
      toast({ title: 'No hay cuestionario para exportar', description: 'Generá o seleccioná un cuestionario primero.' })
      return
    }

    try {
      setIsExportingMoodle(true)
      const sinMoodle = await avisoSinMoodle(pendingSharedQuiz.teacherProgramId)
      if (sinMoodle) return void toast(sinMoodle)
      const fileName = await exportarParaMoodleAlPedirlo(pendingSharedQuiz, formato)
      toast({ title: AVISOS_DE_EXITO.exportacion.titulo, description: AVISOS_DE_EXITO.exportacion.archivo(fileName) })
      setShowShareDialog(false)
      soltarElCurso()
    } catch (error) {
      toast({
        title: ERRORES.exportarMoodle.titulo,
        description: textoDelError(error, ERRORES.exportarMoodle.detalle),
      })
    } finally {
      setIsExportingMoodle(false)
    }
  }

  const selectedIds = new Set(selectedTopics.map(t => t.id))

  const toggleGroup = (topics: Topic[]) => {
    const allSelected = topics.every(t => selectedIds.has(t.id))
    topics.forEach((topic) => {
      const isSelected = selectedIds.has(topic.id)
      if (allSelected && isSelected) toggleTopic(topic.id, topic.name)
      if (!allSelected && !isSelected) toggleTopic(topic.id, topic.name)
    })
  }

  const muro = bloqueoPlan ?? (!vioElTope && !revision && !sumarDesdeElBanco && clavesPedidas.length === 0 && hayTope ? frenoPorVencido : null)
  const cerrarElMuro = () => {
    setBloqueoPlan(null)
    setVioElTope(true)
  }
  // Con la revisión abierta, ni armar de nuevo ni irse al Banco: se perdería.
  const muroDelTope = muro?.plan.motivo === 'tope_cuestionarios' && !revision

  const dialogosDelDocente = esDocente && (
    <>
      <DialogoDeLimite
        bloqueo={muro}
        conBanco={muroDelTope && enSuBanco >= MIN_QUESTION_COUNT}
        armarConElegidas={
          muroDelTope && bancoElegidas.size >= MIN_QUESTION_COUNT && selectedTopics.length > 0
            ? {
                n: Math.min(MAX_QUESTION_COUNT, bancoElegidas.size),
                onArmar: () => {
                  cerrarElMuro()
                  armarConLoDelBanco()
                },
              }
            : undefined
        }
        onCerrar={cerrarElMuro}
      />
      <ShareQuizDialog
        open={showShareDialog}
        onOpenChange={(abierto) => {
          setShowShareDialog(abierto)
          if (!abierto) soltarElCurso()
        }}
        onExportMoodle={handleExportPendingShare}
        isExporting={isExportingMoodle}
        quiz={pendingSharedQuiz}
        // EQB28.1: `&grupo=` llega del curso desde el que se pidió armar; el diálogo ignora el que no sea de la materia o esté cerrado.
        grupoInicial={idPositivoDeConsulta(parametrosDeLaUrl?.get('grupo'))}
        // EQB16.2b: la tarea recién armada no trae «mandadas»; volver a mandarla a ciegas borraría fechas e intentos.
        leerSiYaEsta
      />
    </>
  )

  const mandar = (quiz: TeacherQuiz) => {
    setPendingSharedQuiz(quiz)
    setShowShareDialog(true)
  }

  // AM5: con la revisión abierta, ocupa la pantalla; el cuestionario ya está guardado como borrador.
  if (revision) {
    return (
      <>
        <RevisionEnVivo
          vivo={vivo}
          fuente={{
            tipo: 'generar',
            cuerpo: revision.cuerpo,
            delBanco: revision.delBanco,
            materia: subject.name,
            mode: revision.mode,
            topics: revision.topics,
            pedagogyContext,
            paraAlumno: tareaParaAlumno && Number(subject.programId) === tareaParaAlumno.materiaId ? tareaParaAlumno.nombre : undefined,
          }}
          resolverMateria={resolveTeacherProgramId}
          cuerpoParaAgregar={revision.base}
          alCerrar={() => {
            // L63 · Cancelar a mitad no deja nada para volver; después de una falla o un corte, sí.
            if (vivo.estado === 'generando' && materiaRecordada) borrarArmados(almacenDeLaPestana(), materiaRecordada)
            setRevision(null)
            soltarElCurso()
          }}
          alCrearBorrador={(quiz) => addTeacherQuiz(quiz)}
          alCambiar={(quiz) => updateTeacherQuiz(quiz.id, quiz)}
          alGuardar={(quiz) => updateTeacherQuiz(quiz.id, { ...quiz, borrador: false })}
          alBloquear={(bloqueo) => {
            bloqueoRef.current = bloqueo
            setBloqueoPlan(bloqueo)
          }}
          alMandar={mandar}
          alProbar={(quiz) =>
            startQuiz(
              {
                subject: subject.id,
                subjectName: subject.name,
                topics: quiz.selectedTopics,
                mode: quiz.mode,
                questionCount: quiz.questions.length,
                questionTypes: selectedQuestionTypes,
                pedagogyContext,
                classroomId,
                teacherQuizId: quiz.id,
              },
              quiz.questions,
            )
          }
        />
        {dialogosDelDocente}
      </>
    )
  }

  return (
    <div className="space-y-5 pb-56 md:pb-28">
      {/* Subject Header Card */}
      <Card className={cn('gap-0 overflow-hidden border-2 py-0', colors.borderLight)}>
        <div className={cn('p-4 text-texto-sobre-accion', colors.gradient)}>
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <div className="min-w-0">
              {nivelDelTitulo === 2 ? (
                <h2 className="titulo-m font-bold">{etiqueta ?? subject.name}</h2>
              ) : nivelDelTitulo === 3 ? (
                <h3 className="titulo-m font-bold">{etiqueta ?? subject.name}</h3>
              ) : (
                <h4 className="titulo-m font-bold">{etiqueta ?? subject.name}</h4>
              )}
              <p className="text-texto-sobre-accion cuerpo-s">{contar(subject.units.length, 'unidad', 'unidades')}</p>
            </div>
            {!rolConocido ? (
              <div className="min-h-[3.25rem]" aria-hidden="true" />
            ) : esDocente ? (
              <div className="sm:text-right">
                <div className="cuerpo-l font-bold">{sinTemaYAlcanza ? ARMAR_TAREA.conLasDelBanco(bancoElegidas.size) : ARMAR_TAREA.temasElegidos(selectedTopics.length)}</div>
              </div>
            ) : (
              <div className="text-right">
                <div className="text-3xl font-black">{Math.round(progressPercentage)}%</div>
                <div className="text-texto-sobre-accion nota">{ETM.completado}</div>
              </div>
            )}
          </div>
          {rolConocido && !esDocente && (
            <Progress
              aria-hidden="true"
              value={progressPercentage}
              className="h-2.5 mt-3 bg-superficie-tarjeta/30 [&>div]:bg-superficie-tarjeta"
            />
          )}
        </div>
      </Card>

      {/* CE2: llegó desde la ficha de un alumno: para quién es y en qué anda flojo. Sin alumno válido de esta materia, no se dibuja. */}
      {/* El contenedor vive siempre (una región viva que nace con su texto no se anuncia); el cartel entra adentro. */}
      {esDocente && (
        <div role="status" className="empty:sr-only">
          {tareaParaAlumno && Number(subject.programId) === tareaParaAlumno.materiaId && (
            <div className="max-w-4xl mx-auto rounded-lg border border-accion-tenue-borde bg-accion-tenue p-3" data-tarea-para-alumno>
              <p className="cuerpo-s font-semibold text-texto">
                {ARMAR_TAREA.paraAlumno(tareaParaAlumno.nombre, listaEnFrase(selectedTopics.map((t) => temaCorto(t.name))))}
              </p>
              <p className="nota mt-1 text-texto-suave">{ARMAR_TAREA.paraAlumnoAyuda}</p>
            </div>
          )}
        </div>
      )}

      {/* BM2k: llegó desde «Armar → Sumar del banco» del banco: la acción está acá arriba, sin elegir un tema antes. */}
      {sumarDesdeElBanco && (
        <div className="max-w-4xl mx-auto flex flex-wrap items-center gap-3" data-armar-con-banco>
          {!yaCargadas && <p className="cuerpo-s text-texto">{BANCO_T.armarConBanco}</p>}
          <ElegirDelBanco conTope={hayTope} conBancoDelPrograma={conBancoDelPrograma} materiaId={Number(subject.programId)} temas={selectedTopics.map((t) => t.name)} elegidas={bancoElegidas} onCambiar={setBancoElegidas} />
          {avisoALaVista && (
            <p className={cn('cuerpo-s basis-full', avisoALaVista.enDosLineas && 'whitespace-pre-line', avisoALaVista.falla ? 'text-flojo' : 'text-texto-suave')} role={avisoALaVista.falla ? 'alert' : 'status'} data-aviso-del-banco>
              {avisoALaVista.textoParticular ? <TextoDelRepaso texto={avisoALaVista.texto} particular={avisoALaVista.textoParticular} /> : avisoALaVista.texto}
            </p>
          )}
          {avisoDelBanco?.falla && (
            <Button type="button" variant="outline" className="min-h-11" onClick={() => setReintentoDelBanco((n) => n + 1)} data-reintentar-banco>
              {BANCO_T.reintentarCarga}
            </Button>
          )}
        </div>
      )}

      {/* Selected count */}
      {rolConocido && !esDocente && selectedTopics.length > 0 && (
        <div className="text-center">
          <span className="inline-flex items-center gap-2 px-4 py-2 bg-logrado-fondo text-logrado rounded-full cuerpo-s font-semibold border-2 border-logrado">
            <Check className="w-4 h-4" />
            {ETM.temasSeleccionados(selectedTopics.length)}
          </span>
        </div>
      )}

      {/* Units List */}
      <div className="space-y-1">
        <h3 className="cuerpo-s font-bold uppercase tracking-wider text-texto-suave">{esDocente ? ETM.tituloDocente : ETM.titulo}</h3>
        <p className="cuerpo-s text-texto-suave">{sinTemaYAlcanza ? ETM.detalleOpcional : ETM.detalle}</p>
      </div>

      <div className="space-y-6">
        {subject.units.map((unit, unitIndex) => {
          const groupedTopics = unit.topics.reduce<{ group: string; topics: Topic[] }[]>((acc, topic) => {
            const groupName = topic.group ?? ''
            const lastGroup = acc[acc.length - 1]

            if (!lastGroup || lastGroup.group !== groupName) {
              acc.push({ group: groupName, topics: [topic] })
            } else {
              lastGroup.topics.push(topic)
            }

            return acc
          }, [])

          const isExpanded = expandedUnits[unit.id] ?? false

          const toggleUnitExpanded = () => {
            setExpandedUnits(prev => ({
              ...prev,
              [unit.id]: !isExpanded
            }))
          }

          return (
            <div key={unit.id} className="space-y-3">
              {/* Unit Header */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => toggleGroup(unit.topics)}
                  className={cn(
                    'flex-1 flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-colors',
                    colors.bgLight,
                    'border-2',
                    colors.borderLight
                  )}
                >
                  <div className={cn(
                    'w-10 h-10 rounded-full flex items-center justify-center font-bold text-texto-sobre-accion cuerpo-l',
                    colors.bg
                  )}>
                    {unitIndex + 1}
                  </div>
                  <h3 className="font-bold text-texto cuerpo">
                    {tituloDeUnidad(unitIndex + 1, unit.name)}
                  </h3>
                </button>
                <button
                  type="button"
                  onClick={toggleUnitExpanded}
                  className={cn(
                    'h-12 w-12 rounded-lg border-2 flex items-center justify-center transition-colors',
                    colors.bgLight,
                    colors.borderLight,
                    'hover:border-borde-fuerte'
                  )}
                  aria-label={isExpanded ? 'Ocultar temas' : 'Mostrar temas'}
                >
                  {isExpanded ? (
                    <ChevronUp className="w-5 h-5" />
                  ) : (
                    <ChevronDown className="w-5 h-5" />
                  )}
                </button>
              </div>

              {isExpanded && (
                <div className="space-y-3">
                  {groupedTopics.map((group) => {
                  const selectedCount = group.topics.filter(topic => selectedIds.has(topic.id)).length
                  const allSelected = selectedCount === group.topics.length
                  const someSelected = selectedCount > 0 && !allSelected
                    const groupKey = `${unit.id}:${group.group || group.topics[0].id}`
                    const isGroupExpanded = expandedGroups[groupKey] ?? true

                    const toggleGroupExpanded = () => {
                      setExpandedGroups(prev => ({
                        ...prev,
                        [groupKey]: !isGroupExpanded
                      }))
                    }

                  return (
                    <div key={group.group || group.topics[0].id} className="space-y-2">
                        {group.group && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => toggleGroup(group.topics)}
                              className={cn(
                                'flex-1 flex items-center justify-between gap-2 px-3 py-2 min-h-11 rounded-lg border-2 nota font-bold',
                                allSelected && 'bg-logrado border-texto text-texto',
                                someSelected && !allSelected && 'bg-logrado-fondo border-logrado text-texto',
                                !selectedCount && 'bg-superficie-tarjeta border-borde text-texto-suave'
                              )}
                            >
                              <span>{group.group}</span>
                              <span>{selectedCount}/{group.topics.length}</span>
                            </button>
                            <button
                              type="button"
                              onClick={toggleGroupExpanded}
                              className={cn(
                                'size-11 rounded-lg border-2 flex items-center justify-center transition-colors',
                                colors.bgLight,
                                colors.borderLight,
                                'hover:border-borde-fuerte'
                              )}
                              aria-label={isGroupExpanded ? 'Ocultar temas' : 'Mostrar temas'}
                            >
                              {isGroupExpanded ? (
                                <ChevronUp className="w-4 h-4" />
                              ) : (
                                <ChevronDown className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        )}

                        {isGroupExpanded && (
                          <div className="grid gap-2 pl-2">
                            {group.topics.map((topic) => {
                              const isSelected = selectedIds.has(topic.id)

                              return (
                                <button
                                  key={topic.id}
                                  onClick={() => toggleTopic(topic.id, topic.name)}
                                  className={cn(
                                    'w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-all text-left',
                                    'border-2',
                                    isSelected
                                      ? 'bg-logrado-fondo border-logrado '
                                      : 'bg-superficie-tarjeta border-borde hover:border-borde-fuerte hover:bg-superficie-base/30'
                                  )}
                                >
                                  <div className={cn(
                                    'w-6 h-6 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-all',
                                    isSelected
                                      ? 'bg-texto border-texto'
                                      : 'border-borde-control bg-superficie-tarjeta'
                                  )}>
                                    {isSelected && <Check className="w-4 h-4 text-texto-sobre-accion" strokeWidth={3} />}
                                  </div>
                                  <span className={cn(
                                    'flex-1 font-medium cuerpo-s',
                                    isSelected ? 'text-texto font-semibold' : 'text-texto-suave'
                                  )}>
                                    <span title={topic.name}>{temaCortoParaAlumno(topic.name)}</span>
                                  </span>
                                </button>
                              )
                            })}
                          </div>
                        )}
                    </div>
                  )
                })}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* W1 · BD8: sumar preguntas del banco (sólo el docente, con su materia), en el flujo de la página y no flotando sobre la lista. */}
      {esDocente && subject.source === 'teacher' && subject.programId && selectedTopics.length > 0 && !sumarDesdeElBanco && (
        <div className="max-w-4xl mx-auto">
          <ElegirDelBanco conTope={hayTope} conBancoDelPrograma={conBancoDelPrograma}
            materiaId={Number(subject.programId)}
            temas={selectedTopics.map((t) => t.name)}
            elegidas={bancoElegidas}
            onCambiar={setBancoElegidas}
          />
        </div>
      )}

      {/* Floating Sticky Generar Cuestionario Bar. O13: en el celular va ENCIMA
          de la barra inferior de navegación (que lo tapaba entero): se corre lo
          que mide esa barra, la misma variable que usa el botón de reportar. */}
      <div ref={refDeLaBarra} className="fixed bottom-[calc(var(--alto-barra-inferior,0px)+env(safe-area-inset-bottom))] left-0 right-0 p-4 bg-superficie-base border-t-2 border-borde z-30 transition-all md:bottom-0">
        <div className="max-w-4xl mx-auto space-y-2">
          <Button
            onClick={bancoEnteroSinIA ? armarConLoDelBanco : () => (frenoPorVencido && frenoPorVencido.plan.motivo !== 'tope_cuestionarios' ? setBloqueoPlan(frenoPorVencido) : setShowModeDialog(true))}
            data-recorrido="cuestionario"
            data-foco-de-limite="generar"
            disabled={isLoading || !listaParaGenerar}
            className={cn(
              'w-full min-h-16 h-auto whitespace-normal text-lg font-bold gap-3 rounded-lg transition-all duration-300',
              listaParaGenerar
                ?' bg-[var(--algebra)] text-texto-sobre-accion hover:scale-[1.01] active:scale-[0.99] border-0'
                : 'opacity-45 pointer-events-none bg-superficie-base text-texto-suave border-2 border-borde'
            )}
            size="lg"
          >
            <Play className="w-5 h-5 fill-current" />
            <span className="flex flex-col items-start leading-tight">
              <span>{tituloDeArmar}</span>
              <span className="nota font-medium opacity-90">
                {sinTemaYAlcanza
                  ? BANCO_T.listasSinTema(bancoElegidas.size)
                  : selectedTopics.length === 0
                  ? 'Elegí al menos 1 tema arriba para seguir'
                  : `${selectedTopics.length} tema${selectedTopics.length > 1 ? 's' : ''} seleccionado${selectedTopics.length > 1 ? 's' : ''}`}
              </span>
            </span>
          </Button>
        </div>
      </div>

      <QuizModeDialog
        open={showModeDialog}
        onOpenChange={(abierto) => {
          setShowModeDialog(abierto)
          // L14-a: cerrar sin elegir, habiendo subido la cantidad sin tema, vuelve a lo cargado (si no, el botón quedaría apagado y sin cómo bajarla).
          if (!abierto && selectedTopics.length === 0 && repasoLlegaron !== undefined && parsedQuestionCount > repasoLlegaron) setQuestionCountValue(String(repasoLlegaron))
        }}
        onSelectMode={handleStartQuiz}
        rol={esDocente ? 'docente' : 'alumno'}
        enfoqueDeLaMateria={esDocente ? (enfoqueElegido ?? subject.pedagogyProfile?.assessmentStyle) : null}
        area={areaDeLaMateria}
        isLoading={isLoading}
        title={tituloDeArmar}
        description="Elegí cuántas preguntas querés y sobre qué."
        questionCountValue={questionCountValue}
        onQuestionCountValueChange={setQuestionCountValue}
        onDecreaseQuestionCount={() => adjustQuestionCount(-1)}
        onIncreaseQuestionCount={() => adjustQuestionCount(1)}
        isQuestionCountValid={isQuestionCountValid}
        minQuestionCount={minQuestionCount}
        maxQuestionCount={MAX_QUESTION_COUNT}
        repasoLlegaron={repasoLlegaron}
        sinIA={hayTope}
        fuente={fuenteDelDialogo}
        showQuestionTypeSelector
        dificultad={dificultad}
        onDificultadChange={esDocente ? setDificultad : undefined}
        conMasTipos={esDocente}
        tiposTocados={tocoLosTipos}
        questionTypes={selectedQuestionTypes}
        onQuestionTypesChange={(tipos) => {
          setTocoLosTipos(true)
          setSelectedQuestionTypes(tipos)
        }}
      />

      {dialogosDelDocente}
    </div>
  )
}
