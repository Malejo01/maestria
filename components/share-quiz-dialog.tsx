'use client'

import { intentosDelFormulario } from '@/lib/intentos-de-tarea'
import { idDelError, propsDeError } from '@/lib/campo-con-error'
import { ExportarMoodle } from '@/components/docente/exportar-moodle'
import { cortasQueCorrigeLaIa } from '@/lib/cortas-en-moodle'
import type { FormatoMoodle } from '@/lib/moodle-xml'
import { EVENTO_TAREA_MANDADA } from '@/lib/eventos'
import { Cargando } from '@/components/sistema/cargando'


import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useCargaInicial, type Vigencia } from '@/lib/use-carga-inicial'
import { cursoQueRecibe } from '@/lib/recibe-por-link'
import { AvisoSinLink } from '@/components/docente/aviso-sin-link'
import { useAperturas } from '@/lib/use-aperturas'
import { Check, Copy, MessageCircle, Printer, TriangleAlert, X } from 'lucide-react'
import { Anuncio } from '@/components/sistema/anuncio'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { CODIGO_SIN_APROBAR, necesitaRevision } from '@/lib/revisa-y-aproba'
import { FaltaAprobar } from '@/components/docente/falta-aprobar'
import { TAREA_IMPRESA, COMPARTIR_TAREA as T, CURSO_POR_LINK, FECHA_DE_LA_TAREA, MANDAR_A_ALUMNOS as MA, detalleSinAlumnosAlMandar, vocabularioDe, FUERA_DEL_CUPO, TAREA_PARA_VARIOS, CURSO_DEL_INSTITUTO, MIS_TAREAS } from '@/lib/textos'
import { esTemaDeRelleno } from '@/lib/importar-moodle-constantes'
import { ElegirAlumnos, type QuienRecibe } from '@/components/docente/elegir-alumnos'
import { Aparecer } from '@/components/sistema/aparecer'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { aQuienLlego } from '@/lib/elegir-alumnos'
import type { MisAlumnos } from '@/lib/alumnos-docente-server'
import { aQuienSaludar, armarMensaje, linkDeLaTarea, linkDeWhatsApp } from '@/lib/compartir-tarea'
import { MandarElLinkDelCurso } from '@/components/docente/grupo-del-curso'
import type { TeacherQuiz } from '@/lib/types'
import { tamanoDeTarea } from '@/lib/diagnostico'
import { textoDelError } from '@/lib/mensaje-de-error'
import { errorParaLaParticular } from '@/lib/destinatarios-pedido'
import { pedirJson } from '@/lib/pedir-json'
import { leerBloqueo, type CuerpoDeBloqueo } from '@/lib/planes'
import { CODIGO_CIERRE_ANTES_DE_APERTURA } from '@/lib/classrooms'
import { PantallaDeLimite } from '@/components/docente/pantalla-de-limite'
import { usePlanDocente } from '@/components/docente/use-plan-docente'
import { moodleConPlanPago as avisaPlanPago } from '@/lib/puede-exportar'
import { EnlaceExterno } from '@/components/sistema/enlace-externo'
import { useAppStore } from '@/lib/store'
import { yaMandadaAlGrupo, type MandadaA } from '@/lib/tarea-docente'
import { fechaCortaAR, fechaYHoraNumAR, horaAR } from '@/lib/fecha-ar'
import { aFecha, aValorLocal, type ClaveDeAtajo } from '@/lib/fechas-de-tarea'
import { cierreYaPasado } from '@/lib/fecha-de-cierre'
import { CAMPO, CampoDeCierre, ETIQUETA } from '@/components/docente/campo-de-cierre'
import { gruposConMiembros, soloImprimirOExportar } from '@/lib/solo-imprimir'

interface Grupo {
  id: number
  name: string
  join_code: string
  status: 'open' | 'closed'
  teacher_program_id: number
  member_count: number
  /** Miembros más invitados que todavía no entraron: el mismo número que «Alumnos (n)» en la página del curso. */
  student_count?: number
  /** L66: no se pudo leer a los invitados: `student_count` son solo los que entraron. */
  sinContarInvitados?: boolean
  /** EQB28.2 · false: el plan gratis no deja entrar alumnos nuevos por este link. */
  recibePorLink?: boolean
}

interface ShareQuizDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onExportMoodle: (formato: FormatoMoodle) => void
  /** L43 · C560: quien exporta desde acá no lo tiene en su plan. */
  moodleConPlanPago?: boolean
  isExporting?: boolean
  /** La tarea que se manda. */
  quiz?: TeacherQuiz | null
  /** M3: desde la página de un grupo, ése es el grupo elegido (si es de la materia). */
  grupoInicial?: number | null
  /** EQB16.2: `quiz` puede no traer `mandadas` aunque ya esté en el grupo: se averigua leyendo las tareas del grupo elegido. */
  leerSiYaEsta?: boolean
}

/** C597 · Un 402 con su cuerpo: el diálogo muestra la pantalla de límite en vez de un texto. */
class Frenado extends Error {
  constructor(readonly bloqueo: CuerpoDeBloqueo) {
    super(bloqueo.error)
  }
}

/**
 * Mandar una tarea y compartirla. Dos pasos en el mismo diálogo:
 *
 *  1. Mandar. Una sola decisión: el botón. El grupo de la materia aparece solo
 *     (si todavía no existe se crea al confirmar, nunca al abrir: el docente no
 *     pasa por "crear aula"), y las fechas y el límite de intentos están plegados porque casi nunca
 *     hacen falta.
 *  2. Compartir. La pantalla que más rinde por línea escrita: el link del
 *     grupo, grande, con su botón de copiar; un mensaje ya escrito para
 *     WhatsApp; y el recordatorio de que el alumno entra sin cuenta.
 *
 * El mensaje se arma en lib/compartir-tarea.ts, que no inventa nada: no dice
 * para cuándo si no hay fecha, ni nombra a un alumno si la tarea va a varios.
 */
function ShareQuizDialogConEstado({
  open,
  onOpenChange,
  onExportMoodle,
  moodleConPlanPago = false,
  isExporting = false,
  quiz = null,
  grupoInicial = null,
  leerSiYaEsta = false,
}: ShareQuizDialogProps) {
  const id = useId()
  // AS8: en la modalidad particular se habla de «tu materia», no de «tu grupo».
  const { datos: planDelDocente, cargado: planCargado } = usePlanDocente()
  const modalidadDelDialogo = planCargado ? (planDelDocente?.plan?.modalidad === 'particular' ? 'particular' : 'curso') : null
  const [grupos, setGrupos] = useState<Grupo[] | null>(null)
  const [grupoId, setGrupoId] = useState<number | null>(null)
  // C447 · La materia todavía no tiene grupo abierto: se crea recién al confirmar.
  const [porCrear, setPorCrear] = useState(false)
  // C447 · La materia es de un curso del instituto: lo que se manda desde acá no llega a ese curso.
  const [cursoDelInstituto, setCursoDelInstituto] = useState(false)
  // EQB28.2b · false: el grupo que se crearía no recibiría alumnos por link (plan gratis).
  const [nuevoRecibe, setNuevoRecibe] = useState(true)
  // EQB28.2b · El curso que sí recibe puede ser de otra materia: se lee de la lista entera.
  const [queRecibe, setQueRecibe] = useState('')
  // EQB28.1 · El curso desde el que se abrió, fijo por apertura: que la URL cambie con el diálogo abierto no borra lo elegido.
  const [grupoDeLaApertura] = useState(grupoInicial)
  // EQB23.2 · null: todavía no se sabe (o no se pudo leer); [] es «no hay ningún alumno ni invitación en la materia».
  const [alumnos, setAlumnos] = useState<{ nombre: string }[] | null>(null)
  // CG7c · null: no tocó el desplegable (se abre solo si hay aviso de «Ya está en…»); true/false: lo que eligió.
  const [eleccionDeOpciones, setConOpciones] = useState<boolean | null>(null)
  // EQB15.2 · null: no tocó el campo (vale lo vigente si la tarea ya está en el grupo, o vacío).
  const [desdeElegido, setDesde] = useState<string | null>(null)
  const [hastaElegido, setHasta] = useState<string | null>(null)
  // EQB15.2 · null: no tocó el campo. `vigentes`: lo leído de las tareas del grupo (sin `datos` = falló).
  const [intentosElegidos, setIntentos] = useState<string | null>(null)
  const [vigentes, setVigentes] = useState<{ grupoId: number; datos?: { esta: boolean; individual: boolean; maximo: number | null; desde: string | null; hasta: string | null } } | null>(null)
  const [relectura, setRelectura] = useState(0)
  // CE4 · «Hoy», «En 3 días»…: se calculan al hacer clic (sobre el día argentino de ese momento), no al abrir el diálogo.
  const [atajoElegido, setAtajoElegido] = useState<ClaveDeAtajo | null>(null)
  // CE4 · Al desplegar las fechas, `Hasta` queda a la vista (el pie fijo no lo tapa).
  // CE7b · Cada atajo dice su fecha (calculada al abrir el diálogo, la misma que se pone al hacer clic).
  const [ahoraDelDialogo] = useState(() => new Date())
  const bloqueDeFechas = useRef<HTMLDivElement>(null)
  // CE2 · Se está armando la tarea para un alumno (llegó desde su ficha): «Elegir alumnos» abre con él marcado.
  const tareaParaAlumno = useAppStore((estado) => estado.tareaParaAlumno)
  // LS412 · El error de «intentos» es del campo: se dice junto a él, y el foco va a él (abriendo las opciones si estaban cerradas).
  const [errorDeIntentos, setErrorDeIntentos] = useState<string | null>(null)
  const [enfocarIntentos, setEnfocarIntentos] = useState(0)
  const campoDeIntentos = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (enfocarIntentos > 0) campoDeIntentos.current?.focus()
  }, [enfocarIntentos])
  // C595 · «Desde» después de «Hasta»: se dice en el campo y el foco va a él.
  const [errorDeDesde, setErrorDeDesde] = useState(false)
  const [enfocarDesde, setEnfocarDesde] = useState(0)
  const campoDeDesde = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (enfocarDesde > 0) campoDeDesde.current?.focus()
  }, [enfocarDesde])
  // C597 · El plan frena: la pantalla de límite en este mismo diálogo. `alAbrir`: no hay formulario al que volver.
  const [limite, setLimite] = useState<{ bloqueo: CuerpoDeBloqueo; alAbrir: boolean } | null>(null)
  const [verLimite, setVerLimite] = useState(false)
  const pantallaDelLimite = useRef<HTMLDivElement>(null)
  const errorDelPie = useRef<HTMLParagraphElement>(null)
  const vioElLimite = useRef(false)
  useEffect(() => {
    if (verLimite) {
      vioElLimite.current = true
      pantallaDelLimite.current?.focus()
    } else if (vioElLimite.current) errorDelPie.current?.focus()
  }, [verLimite])
  const [mandando, setMandando] = useState(false)
  // EQB18.1: con el `codigo` del servidor, para decirlo en las palabras de la particular.
  const [error, setError] = useState<{ texto: string; codigo?: string | null } | null>(null)
  // LS229c: el servidor dijo que la tarea sigue sin aprobar (el diálogo se abrió con datos viejos): se ofrece «Revisá y aprobá».
  const [sinAprobarEnElServidor, setSinAprobarEnElServidor] = useState(false)
  // Al cerrarse, el aviso se olvida (ajustar estado cuando cambia una prop, sin efecto): el diálogo reabierto parte sin él.
  const [openAnterior, setOpenAnterior] = useState(open)
  if (open !== openAnterior) {
    setOpenAnterior(open)
    if (!open) setSinAprobarEnElServidor(false)
  }
  const [mandada, setMandada] = useState(false)
  // AS2: a quién va. Por defecto, todo el grupo.
  const [quien, setQuien] = useState<QuienRecibe>({ todoElGrupo: true, destinatarios: [], elegidos: 0 })
  // LS22 · Sin alumnos (o con uno solo) no hay radios a los que llevar el foco: va a la acción principal.
  const botonMandar = useRef<HTMLButtonElement>(null)
  const [mandadaA, setMandadaA] = useState<string[] | null>(null)
  // L66 · A cuántos se mandó cuando TODOS ya habían entrado; 0: hay alguien por entrar, o nadie.
  const [yaAdentro, setYaAdentro] = useState(0)
  // L59 (O3): cuántos quedaron fuera del cupo y no la reciben.
  const [fueraDelCupo, setFueraDelCupo] = useState(0)
  // EQB20.2 · La apertura con la que se mandó, sólo si todavía no llegó.
  const [abreDespues, setAbreDespues] = useState<string | null>(null)
  const [mensaje, setMensaje] = useState('')
  // L59 (K9): mandada a un grupo de un curso del instituto: el link de la tarea ('' si no lo hay). null: grupo común.
  const [linkDelCurso, setLinkDelCurso] = useState<string | null>(null)
  // ux79 · En la materia del instituto sin a quién mandarle, el título dice lo que se puede hacer.
  const [soloImprimir, setSoloImprimir] = useState(false)
  const [copiado, setCopiado] = useState<'nada' | 'link' | 'mensaje' | 'fallo'>('nada')

  const materiaId = quiz?.teacherProgramId ?? null
  const temasDeLaTarea = useMemo(
    () => (quiz?.selectedTopics ?? []).filter((tema) => !esTemaDeRelleno(tema)).map((tema) => tema?.name).filter((nombre): nombre is string => typeof nombre === 'string' && nombre.trim() !== ''),
    [quiz],
  )
  // AU6c · Profe particular con un solo alumno en la materia: «La tarea ya está para Sofía», no «en el grupo».
  // BM2j: en curso se dice «curso», no «grupo», en todo el diálogo.
  const v = vocabularioDe(modalidadDelDialogo)
  const soloAlumno = modalidadDelDialogo === 'particular' && alumnos?.length === 1 ? alumnos[0].nombre.trim().split(/\s+/)[0] || null : null

  // LS9: el estado arranca limpio en cada apertura (ver `ShareQuizDialog`); acá sólo se prepara el grupo, UNA vez por apertura.
  const preparar = useCallback(
    async ({ vigente }: Required<Vigencia>) => {
      try {
        // Abrir solo lee. Si no se sabe qué diría el POST, el diálogo queda como siempre y se entera al confirmar.
        const [resGrupos, resAlumnos, delPost, delInstituto] = await Promise.all([
          fetch('/api/teacher/classrooms'),
          fetch('/api/teacher/alumnos'),
          pedirJson<{ cursoDelInstituto?: boolean; bloqueo?: string; limite?: unknown; recibePorLink?: boolean }>(`/api/teacher/onboarding/grupo?teacherProgramId=${materiaId}`),
          // ux79 · La misma fuente que el rótulo del botón que abrió esto: si una de las dos lecturas falla, vale la otra.
          pedirJson<{ materias?: number[] }>('/api/teacher/grupos-del-curso'),
        ])
        const antes = 'data' in delPost ? delPost.data : {}
        const esDelInstituto = antes.cursoDelInstituto === true || Boolean('data' in delInstituto && delInstituto.data.materias?.includes(Number(materiaId)))
        if (!resGrupos.ok) {
          if (!esDelInstituto) throw new Error(`HTTP ${resGrupos.status}`)
          // Sin saber qué grupos hay no se ofrece mandar: quedan imprimir y exportar.
          if (!vigente()) return
          setCursoDelInstituto(true)
          setSoloImprimir(true)
          setGrupos([])
          return
        }
        const todos = ((await resGrupos.json()).classrooms ?? []) as Grupo[]
        let deLaMateria = todos.filter((grupo) => Number(grupo.teacher_program_id) === Number(materiaId) && grupo.status === 'open')

        // A quién saludar en el mensaje. Si falla, el mensaje sale sin nombre.
        const listado = resAlumnos.ok ? ((await resAlumnos.json()) as MisAlumnos) : null
        const deEstaMateria = (listado?.alumnos ?? []).filter((alumno) => alumno.materias.some((materia) => materia.id === Number(materiaId)))

        if (!vigente()) return
        setCursoDelInstituto(esDelInstituto)
        // ux74 · La tarea no llega al curso y un grupo aparte frena a quien no vino por su link (K9): no se crea grupo. Solo se
        // ofrece mandar a uno que ya tenga alumnos.
        const nadaQueMandar = soloImprimirOExportar(esDelInstituto, deLaMateria, Number(materiaId))
        setSoloImprimir(nadaQueMandar)
        if (esDelInstituto) {
          deLaMateria = gruposConMiembros(deLaMateria, Number(materiaId))
          if (nadaQueMandar) {
            setGrupos([])
            return
          }
        }
        // El plan vencido o el cupo lleno se dicen al abrir, sin ofrecer mandar.
        if (antes.bloqueo) {
          setGrupos([])
          const frenado = leerBloqueo(antes.limite)
          if (frenado) {
            setLimite({ bloqueo: frenado, alAbrir: true })
            setVerLimite(true)
            return
          }
          setError({ texto: textoDelError(new Error(antes.bloqueo), T.mandar.fallo) })
          return
        }
        setGrupos(deLaMateria)
        setPorCrear(deLaMateria.length === 0)
        setNuevoRecibe(antes.recibePorLink !== false)
        setQueRecibe(cursoQueRecibe(todos))
        // EQB28.1 · Con dos o más abiertos y sin venir de uno, no se elige por la docente.
        const elegido = deLaMateria.find((g) => g.id === grupoDeLaApertura) ?? (deLaMateria.length === 1 ? deLaMateria[0] : null)
        setGrupoId(elegido?.id ?? null)
        setAlumnos(listado ? deEstaMateria.map((alumno) => ({ nombre: alumno.nombre })) : null)
      } catch {
        if (vigente()) {
          setGrupos([])
          setError({ texto: T.mandar.fallo })
        }
      }
    },
    [materiaId, grupoDeLaApertura],
  )
  useCargaInicial(preparar, { activo: open && Boolean(materiaId) })

  const grupo = useMemo(() => grupos?.find((g) => g.id === grupoId) ?? null, [grupos, grupoId])
  // EQB28.1 · Hay varios cursos abiertos y todavía no eligió ninguno.
  const faltaElegirGrupo = grupos !== null && grupos.length > 1 && !grupo
  // EQB28.2b · Vacío y sin recibir: no se promete ni se muestra un link que rechaza. Con cargados por nombre, a ellos sí los deja entrar.
  const sinLink = grupo ? noRecibe(grupo) : porCrear && !nuevoRecibe
  const link = grupo && !sinLink ? linkDe(grupo) : ''
  const avisoSinLink = sinLink && <AvisoSinLink cursoQueRecibe={queRecibe} vocabulario={v} alIr={() => onOpenChange(false)} />
  // CG6 · El grupo elegido ya tiene esta tarea: se avisa antes de mandarla de nuevo (el servidor no cambia: pisa fechas e intentos).
  const enLaLista = yaMandadaAlGrupo(quiz?.mandadas, grupo?.id ?? null)
  // EQB16.2 · Sin el dato en la lista, se averigua en el grupo elegido.
  const hayQueAveriguar = leerSiYaEsta && !quiz?.mandadas

  // EQB15.2 · Volver a mandar pisa fechas y límite de intentos (la ruta toma «sin el campo» igual que null): se leen los vigentes.
  const grupoALeer = open ? ((hayQueAveriguar ? grupo?.id : enLaLista?.classroomId) ?? null) : null
  const tareaId = quiz?.id ?? null
  useEffect(() => {
    if (grupoALeer === null) return
    let vigente = true
    type Asignacion = { teacher_quiz_id: number; max_attempts: number | null; opens_at: string | null; due_at: string | null; solo_user_id?: string | null; solo_invitacion_id?: string | null }
    void pedirJson<{ assignments?: Asignacion[] }>(`/api/teacher/classrooms/${grupoALeer}/assignments`).then((res) => {
      if (!vigente) return
      const lista = 'data' in res ? res.data.assignments : undefined
      const suya = lista?.find((a) => Number(a.teacher_quiz_id) === tareaId)
      setVigentes({
        grupoId: grupoALeer,
        datos: lista ? { esta: suya !== undefined, individual: Boolean(suya?.solo_user_id || suya?.solo_invitacion_id), maximo: suya?.max_attempts ?? null, desde: suya?.opens_at ?? null, hasta: suya?.due_at ?? null } : undefined,
      })
    })
    return () => {
      vigente = false
    }
  }, [grupoALeer, tareaId, relectura])
  const leido = vigentes && vigentes.grupoId === grupoALeer ? vigentes : null
  const yaEnElGrupo =
    enLaLista ??
    (hayQueAveriguar && grupo && leido?.datos?.esta
      ? { classroomId: grupo.id, grupo: grupo.name, desde: leido.datos.desde, hasta: leido.datos.hasta, alumnos: null }
      : null)
  // CG7c · Con aviso, las fechas y los intentos se ven abiertos: es justo lo que cambia al volver a mandarla.
  const conOpciones = eleccionDeOpciones ?? yaEnElGrupo !== null
  useEffect(() => {
    if (conOpciones) bloqueDeFechas.current?.scrollIntoView?.({ block: 'nearest' })
  }, [conOpciones])
  // Las fechas de la lista pueden estar viejas: valen sólo hasta que llega la lectura, o si falla.
  const vigenteDesde = (leido?.datos ? leido.datos.desde : yaEnElGrupo?.desde) ?? null
  const vigenteHasta = (leido?.datos ? leido.datos.hasta : yaEnElGrupo?.hasta) ?? null
  const desde = desdeElegido ?? aValorLocal(vigenteDesde)
  const hasta = hastaElegido ?? aValorLocal(vigenteHasta)
  // Lo no tocado viaja tal como estaba (el campo no muestra los segundos).
  const abreEl = desdeElegido === null ? vigenteDesde : (aFecha(desdeElegido)?.toISOString() ?? null)
  const cierraEl = hastaElegido === null ? vigenteHasta : (aFecha(hastaElegido)?.toISOString() ?? null)
  // Con el cierre ya pasado y sin tocar, mandarla no la reabre (y el mensaje daría un plazo vencido).
  const yaCerro = hastaElegido === null && vigenteHasta !== null && new Date(vigenteHasta) <= ahoraDelDialogo
  // EQC12.1 · Uno elegido que ya pasó cerraría la tarea para todos.
  const yaPaso = hastaElegido !== null && cierreYaPasado(cierraEl, null, ahoraDelDialogo, 0)
  // EQC12.4 · Con el año a medio escribir (0002, 0020…) el botón se apaga, pero todavía no se avisa.
  const avisoDeFecha = yaPaso && !hasta.startsWith('0')
  const intentos = intentosElegidos ?? String(leido?.datos?.maximo ?? '')
  // Sin saber el vigente y sin que la docente haya escrito uno, mandar borraría el límite.
  // EQB16.2 · Si ni se sabe si está, escribir el número no alcanza: las fechas se borrarían igual.
  const faltaElLimite = grupoALeer !== null && (hayQueAveriguar || intentosElegidos === null) && !leido?.datos
  const leyendoElLimite = faltaElLimite && !leido
  const botonDeOpciones = useRef<HTMLButtonElement>(null)
  // EQB18.2b · Hoy la tiene un solo alumno y va «a todos»: se avisa. Un diagnóstico no se abre (lo frena la ruta).
  const seAbreATodos = Boolean(leido?.datos?.individual) && quien.todoElGrupo && quiz?.tipo !== 'diagnostico'

  useEffect(() => {
    if ((!porCrear && quien.cargando !== false) || leyendoElLimite || yaCerro) return
    const activo = document.activeElement
    // Mismo criterio que el de los radios (ElegirAlumnos): sólo si el foco no está en un lugar que la persona eligió.
    const sinDestino = !activo || activo === document.body || activo.getAttribute('role') === 'dialog' || activo.getAttribute('aria-haspopup') === 'menu'
    if (sinDestino) botonMandar.current?.focus()
  }, [porCrear, quien.cargando, leyendoElLimite, yaCerro])

  /** C447 · El grupo se crea al confirmar. Después se relee la lista: dice si ese link recibe (plan gratis). */
  async function crearElGrupo(): Promise<Grupo> {
    const res = await fetch('/api/teacher/onboarding/grupo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ teacherProgramId: materiaId }),
    })
    const cuerpo = (await res.json().catch(() => null)) as { error?: unknown; grupo?: { id: number; nombre: string; codigo: string } } | null
    if (!res.ok || !cuerpo?.grupo) {
      const frenado = res.status === 402 ? leerBloqueo(cuerpo) : null
      if (frenado) throw new Frenado(frenado)
      // El 402 del cupo trae su propio texto: se muestra ése. El resto, el genérico.
      throw new Error(typeof cuerpo?.error === 'string' && cuerpo.error.trim() ? cuerpo.error : T.mandar.fallo)
    }
    const { id: nuevoId, nombre, codigo } = cuerpo.grupo
    const lista = await pedirJson<{ classrooms?: Grupo[] }>('/api/teacher/classrooms')
    const todos = 'data' in lista ? (lista.data.classrooms ?? []) : []
    if (todos.length > 0) setQueRecibe(cursoQueRecibe(todos))
    return (
      todos.find((g) => g.id === nuevoId) ??
      { id: nuevoId, name: nombre, join_code: codigo, status: 'open', teacher_program_id: Number(materiaId), member_count: 0, recibePorLink: nuevoRecibe }
    )
  }

  function marcarDesde() {
    setError(null)
    setErrorDeDesde(true)
    setConOpciones(true)
    setEnfocarDesde((n) => n + 1)
  }

  /** L62-3 · `aLosQueFaltan`: la tarea ya está mandada a algunos; se suman los demás, sin tocar fechas ni intentos. */
  async function mandar(aLosQueFaltan = false) {
    if (!quiz || (!grupo && !porCrear)) return
    if (quien.cargando || faltaElLimite || yaCerro) return
    if (hastaElegido !== null && cierreYaPasado(cierraEl, null, new Date(), 0)) return setError({ texto: FECHA_DE_LA_TAREA.yaPaso })
    if (!quien.todoElGrupo && quien.elegidos === 0) return

    if (abreEl && cierraEl && new Date(abreEl) >= new Date(cierraEl)) return marcarDesde()

    const validados = intentosDelFormulario(intentos)
    if (!validados.ok) {
      setError(null)
      setErrorDeIntentos(T.mandar.intentosInvalidos)
      setConOpciones(true)
      setEnfocarIntentos((n) => n + 1)
      return
    }
    setErrorDeIntentos(null)
    const maximo = validados.maximo

    setMandando(true)
    setError(null)
    let codigo: string | null = null
    let destino = grupo
    try {
      destino ??= await crearElGrupo()
      // L59 (K9): se pregunta junto con el envío; si falla, el grupo se trata como común.
      const losDelCurso = pedirJson<{ codigos?: string[] }>('/api/teacher/grupos-del-curso')
      const res = await fetch(`/api/teacher/classrooms/${destino.id}/assignments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teacherQuizId: quiz.id,
          opensAt: abreEl,
          dueAt: cierraEl,
          maxAttempts: maximo,
          ...(quien.todoElGrupo ? {} : { destinatarios: quien.destinatarios }),
          ...(aLosQueFaltan ? { sumarALosQueFaltan: true } : {}),
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        if (res.status === 409 && data?.codigo === CODIGO_SIN_APROBAR) {
          setSinAprobarEnElServidor(true)
          return
        }
        const frenado = res.status === 402 ? leerBloqueo(data) : null
        if (frenado) throw new Frenado(frenado)
        if (data?.codigo === CODIGO_CIERRE_ANTES_DE_APERTURA) return marcarDesde()
        codigo = data?.codigo ?? null
        throw new Error(data?.error || T.mandar.fallo)
      }

      // L62-3: al sumar a los que faltan, el servidor no toca las fechas: valen las que la tarea ya tiene.
      const abre = aLosQueFaltan ? vigenteDesde : abreEl
      const cierra = aLosQueFaltan ? vigenteHasta : cierraEl
      // A una sola persona elegida se la saluda por su nombre de pila, igual que a un grupo de uno.
      const unica = !quien.todoElGrupo && quien.nombres?.length === 1 ? quien.nombres[0] : null
      const cursos = await losDelCurso
      const esDelCurso = 'data' in cursos && Boolean(cursos.data?.codigos?.includes(destino.join_code))
      const idDeLaTarea: unknown = data?.assignment?.id
      const delCurso = !esDelCurso ? null : idDeLaTarea ? linkDeLaTarea(window.location.origin, Number(idDeLaTarea)) : ''
      setLinkDelCurso(delCurso)
      const texto = armarMensaje({
        nombre: quien.todoElGrupo ? aQuienSaludar(alumnos ?? []) : unica,
        temas: temasDeLaTarea,
        materia: quiz.subjectName,
        link: delCurso ?? linkDe(destino),
        ...(delCurso === null ? {} : { pie: cursoDelInstituto ? CURSO_DEL_INSTITUTO.aUnGrupo.pie : CURSO_DEL_INSTITUTO.porLaTarea.pie }),
        hasta: aLosQueFaltan ? (cierra ? new Date(cierra) : null) : aFecha(hasta),
        desde: abre ? new Date(abre) : null,
      })
      setAbreDespues(abre && new Date(abre) > new Date() ? abre : null)
      setMensaje(noRecibe(destino) ? '' : texto)
      setMandadaA(quien.todoElGrupo ? null : (quien.nombres ?? []))
      // Ni con alguno fuera del cupo ni sin haber podido contar a los invitados se afirma que entraron todos.
      const todosEntraron = quien.todoElGrupo
        ? !destino.sinContarInvitados && (destino.student_count ?? destino.member_count) === destino.member_count
        : quien.destinatarios.every((d) => 'userId' in d)
      setYaAdentro(!todosEntraron || data?.fueraDelCupo ? 0 : quien.todoElGrupo ? destino.member_count : quien.destinatarios.length)
      setFueraDelCupo(data?.fueraDelCupo ?? 0)
      setMandada(true)
      // CG6 · «Mandada a…» de Guardadas al día sin releer. EQB16.2b: vale lo que tenga la lista, aunque `quiz` haya llegado sin el dato
      // (un `mandadas: []` viejo haría que el próximo «Mandar» borre las fechas). Sin el dato en la lista, no se inventa.
      const estado = useAppStore.getState()
      if (estado.teacherQuizzes.some((t) => t.id === quiz.id && t.mandadas)) {
        const idDelDestino = destino.id
        const nueva: MandadaA = { classroomId: idDelDestino, grupo: destino.name, hasta: cierra, desde: abre, alumnos: aLosQueFaltan ? (data?.destinatarios ?? null) : quien.todoElGrupo ? null : quien.elegidos }
        estado.setTeacherQuizzes(
          estado.teacherQuizzes.map((t) =>
            t.id === quiz.id && t.mandadas ? { ...t, mandadas: [...t.mandadas.filter((m) => m.classroomId !== idDelDestino), nueva] } : t,
          ),
        )
      }
      // K4: los primeros pasos del panel ("mandá tu primera tarea") se ponen al
      // día aunque el diálogo se haya abierto desde la materia, fuera del panel.
      // CE2: la tarea ya salió: el alumno de la ficha no se arrastra a la próxima que arme la docente (el panel limpia además la URL).
      useAppStore.getState().setTareaParaAlumno(null)
      window.dispatchEvent(new Event(EVENTO_TAREA_MANDADA))
    } catch (causa) {
      if (causa instanceof Frenado) {
        setLimite({ bloqueo: causa.bloqueo, alAbrir: false })
        setVerLimite(true)
      }
      setError({ texto: textoDelError(causa, T.mandar.fallo), codigo })
    } finally {
      // El grupo recién creado queda elegido, haya salido bien o no el envío: el reintento no crea otro.
      if (!grupo && destino) {
        setGrupos([destino])
        setGrupoId(destino.id)
        setPorCrear(false)
      }
      setMandando(false)
    }
  }

  async function copiar(texto: string, que: 'link' | 'mensaje') {
    try {
      await navigator.clipboard.writeText(texto)
      setCopiado(que)
    } catch {
      setCopiado('fallo')
    }
  }

  // EQB20.2 · Programada: ni «ya está» a una persona ni «la ve en Mis tareas»; se dice desde cuándo.
  const paraTodos = mandadaA === null || mandadaA.length === 0
  const unaSola = paraTodos ? soloAlumno : mandadaA.length === 1 ? mandadaA[0] : null
  // EQB23.2 (H2) · La particular sin nadie en la materia (la invitación cuenta: viene en la lista).
  const sinNadie = modalidadDelDialogo === 'particular' && paraTodos && alumnos?.length === 0
  const todaviaNo = abreDespues ? T.lista.programada[unaSola || sinNadie ? 'uno' : 'varios'](fechaCortaAR(abreDespues), horaAR(abreDespues)) : null

  const textoDeError = error && (modalidadDelDialogo === 'particular' ? errorParaLaParticular(error.texto, error.codigo) : error.texto)

  // Un 402 vale para lo que se intentó: con otro grupo u otros destinatarios se vuelve a probar (decide el servidor).
  function levantarElLimite() {
    if (!limite) return
    setLimite(null)
    setError(null)
  }
  function cambiarQuien(nuevo: QuienRecibe) {
    if (nuevo.todoElGrupo !== quien.todoElGrupo || JSON.stringify(nuevo.destinatarios) !== JSON.stringify(quien.destinatarios)) levantarElLimite()
    setQuien(nuevo)
  }

  // C597 · «Solo Particular» deja de frenar si la tarea va a todo el grupo.
  const frenadoPorElPlan = limite !== null && !(limite.bloqueo.plan.motivo === 'solo_particular' && quien.todoElGrupo)

  // AC2: una tarea sin aprobar no se manda desde ningún camino: primero «Revisá y aprobá».
  if (open && (necesitaRevision(quiz) || sinAprobarEnElServidor)) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="rounded-lg border-borde sm:max-w-[480px]" data-falta-aprobar>
          <FaltaAprobar tareaId={quiz!.id} alIr={() => onOpenChange(false)} />
        </DialogContent>
      </Dialog>
    )
  }

  /** Llevarse la tarea sin mandarla. */
  const salidas = (conImprimir: boolean) => (
    <div className="border-t border-borde pt-2">
      {conImprimir && quiz && (
        <Link href={`/teacher/tareas/${quiz.id}/imprimir-una`} className="cuerpo-s flex min-h-11 items-center gap-2 font-semibold text-accion hover:text-accion-hover">
          <Printer aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />
          {TAREA_IMPRESA.abrir}
        </Link>
      )}
      <ExportarMoodle como="enlace" conPlanPago={moodleConPlanPago || (materiaId !== null && avisaPlanPago(planDelDocente, materiaId))} onExportar={onExportMoodle} exportando={isExporting} cortas={cortasQueCorrigeLaIa(quiz)} />
    </div>
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} onOpenAutoFocus={focoAlDialogo} className="flex max-h-[92dvh] scroll-pb-32 scroll-pt-24 flex-col overflow-y-auto rounded-lg border-borde sm:max-w-[520px]">
        {verLimite && limite && (
          <div ref={pantallaDelLimite} tabIndex={-1} className="outline-none">
            <PantallaDeLimite
              bloqueo={limite.bloqueo}
              destino={grupo?.id}
              materiaDelAlta={materiaId ?? undefined}
              alIr={() => onOpenChange(false)}
              onVolver={() => (limite.alAbrir ? onOpenChange(false) : setVerLimite(false))}
            />
            {/* ux79 · El plan frena mandar, no llevarse la tarea: al abrir no hay formulario donde quedaran estas salidas. */}
            {limite.alAbrir && salidas(true)}
          </div>
        )}
        {/* L62 (O3): fuera del cambio de vista, para que el lector de pantalla lo anuncie. */}
        <Anuncio texto={mandada && fueraDelCupo > 0 && FUERA_DEL_CUPO.aviso(fueraDelCupo)} data-fuera-del-cupo="" />
        {/* EQB19.3 · Uno solo para las dos vistas: la X es el mismo botón antes y después de mandar. */}
        {!verLimite && <Encabezado>
          <DialogTitle className="min-w-0 break-words leading-snug text-texto">
            {!mandada
              ? soloImprimir ? MIS_TAREAS.imprimirOExportar : T.mandar.titulo
              : todaviaNo && (unaSola || !paraTodos)
                ? MA.ficha.hechoProgramada(unaSola ?? aQuienLlego(mandadaA ?? []))
                : paraTodos
                ? cursoDelInstituto && grupo
                  ? CURSO_DEL_INSTITUTO.aUnGrupo.titulo(grupo.name)
                  : soloAlumno
                  ? T.lista.paraUno.titulo(soloAlumno)
                  : modalidadDelDialogo === 'particular'
                    ? T.lista.tituloParticular
                    : v(T.lista.titulo)
                : MA.lista_ok.titulo(aQuienLlego(mandadaA))}
          </DialogTitle>
        </Encabezado>}
        {mandada ? (
          <Aparecer key="compartir" className="flex flex-col gap-4">
            <div className="-mt-3">
              <DialogDescription className="text-texto-suave">
                {sinLink
                  ? [CURSO_POR_LINK.sinAlumnosAlMandar(v), todaviaNo].filter(Boolean).join(' ')
                  : todaviaNo
                  ? paraTodos
                    ? `${soloAlumno || sinNadie ? T.lista.programada.pasarElLinkAUno : T.lista.programada.pasarElLink} ${todaviaNo}`
                    : todaviaNo
                  : linkDelCurso !== null
                  ? linkDelCurso && (cursoDelInstituto ? CURSO_DEL_INSTITUTO.aUnGrupo : CURSO_DEL_INSTITUTO.porLaTarea).detalle(mandadaA?.length ?? grupo?.student_count ?? grupo?.member_count ?? 0)
                  : sinNadie ? T.lista.sinAlumnos.detalle : paraTodos ? (soloAlumno ? T.lista.paraUno.detalle : modalidadDelDialogo === 'particular' ? T.lista.detalleParticular : v(T.lista.detalle)) : modalidadDelDialogo === 'particular' ? MA.lista_ok.detalleParticular : v(MA.lista_ok.detalle)}
              </DialogDescription>
            </div>

            {/* Lo anuncia la región de arriba, que ya estaba montada antes de mandar. */}
            {fueraDelCupo > 0 && <p className="nota text-texto" aria-hidden="true">{FUERA_DEL_CUPO.aviso(fueraDelCupo)}</p>}

            {sinLink ? (
              avisoSinLink
            ) : linkDelCurso === '' ? (
              // Sin el id de la tarea no hay link. En la materia del instituto, mandar el del curso contradiría lo dicho antes.
              cursoDelInstituto ? <p className="cuerpo-s text-texto">{T.mandar.cursoDelInstituto}</p> : <MandarElLinkDelCurso />
            ) : (
              <>
              <div>
                <label htmlFor={`${id}-link`} className={ETIQUETA}>
                  {linkDelCurso ? CURSO_DEL_INSTITUTO.porLaTarea.link : soloAlumno ? T.lista.paraUno.link(soloAlumno) : modalidadDelDialogo === 'particular' ? T.lista.linkDeMateria : v(T.lista.link)}
                </label>
                <input
                  id={`${id}-link`}
                  readOnly
                  value={linkDelCurso ?? link}
                  onFocus={(evento) => evento.currentTarget.select()}
                  className={`${CAMPO} h-14 bg-superficie-base text-[1.0625rem] font-semibold`}
                />
                <Boton ancho className="mt-2" onClick={() => copiar(linkDelCurso ?? link, 'link')}>
                  {copiado === 'link' ? (
                    <Check aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                  ) : (
                    <Copy aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                  )}
                  <span aria-live="polite">{copiado === 'link' ? T.lista.linkCopiado : T.lista.copiarLink}</span>
                </Boton>
                {sinNadie && (
                  <Boton variante="secundario" ancho className="mt-2" asChild>
                    {/* El alta de siempre: `agregar=1` abre el diálogo en Mis alumnos. */}
                    <Link href="/teacher?seccion=alumnos&vista=alumnos&agregar=1" onClick={() => onOpenChange(false)}>
                      {T.lista.sinAlumnos.agregar}
                    </Link>
                  </Boton>
                )}
              </div>

              <div>
                <label htmlFor={`${id}-mensaje`} className={ETIQUETA}>
                  {T.lista.mensaje}
                </label>
                <textarea autoComplete="off"
                  id={`${id}-mensaje`}
                  value={mensaje}
                  onChange={(evento) => setMensaje(evento.target.value)}
                  rows={5}
                  aria-describedby={`${id}-mensaje-ayuda`}
                  className="cuerpo-s w-full rounded-md border border-borde-control bg-superficie-tarjeta p-3 text-texto"
                />
                <p id={`${id}-mensaje-ayuda`} className="nota mt-1 text-texto-suave">
                  {T.lista.mensajeAyuda}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Boton variante="secundario" onClick={() => copiar(mensaje, 'mensaje')}>
                    {copiado === 'mensaje' ? (
                      <Check aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                    ) : (
                      <Copy aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                    )}
                    <span aria-live="polite">
                      {copiado === 'mensaje' ? T.lista.mensajeCopiado : T.lista.copiarMensaje}
                    </span>
                  </Boton>
                  <Boton variante="secundario" asChild>
                    <EnlaceExterno href={linkDeWhatsApp(mensaje)} conIcono={false}>
                      <MessageCircle aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                      {T.lista.abrirWhatsApp}
                    </EnlaceExterno>
                  </Boton>
                </div>
              </div>

              {copiado === 'fallo' && (
                <p className="nota text-flojo" role="alert">
                  {T.lista.noSeCopio}
                </p>
              )}

              {/* L66: con la tarea programada todavía no le aparece a nadie: a quien ya está adentro no se le dice nada. */}
              {linkDelCurso === null && !(yaAdentro > 0 && abreDespues) && (
                <p className="cuerpo-s rounded-lg border border-accion-tenue-borde bg-accion-tenue p-3 text-texto">
                  {yaAdentro > 0 ? T.lista.yaAdentro(yaAdentro) : modalidadDelDialogo === 'curso' ? T.lista.recordatorioEnCurso : T.lista.recordatorio}
                </p>
              )}
              </>
            )}

            <Boton variante="secundario" onClick={() => onOpenChange(false)}>
              {T.lista.cerrar}
            </Boton>
          </Aparecer>
        ) : (
          <div className="flex flex-col gap-4" hidden={verLimite}>
            <div className="-mt-3">
              {!verLimite && <DialogDescription className="text-texto-suave">
                {/* Mientras lee no se promete adónde va: puede ser de un curso del instituto. */}
                {grupos === null || frenadoPorElPlan
                  ? null
                  : cursoDelInstituto
                    ? grupo
                      ? T.mandar.cursoDelInstitutoAUnGrupo(grupo.name, grupo.student_count ?? grupo.member_count)
                      : grupos.length > 0
                        ? T.mandar.cursoDelInstitutoElegir
                        : T.mandar.cursoDelInstituto
                    : sinLink
                      ? CURSO_POR_LINK.sinAlumnosAlMandar(v)
                      : porCrear || quien.vacio
                        ? detalleSinAlumnosAlMandar(modalidadDelDialogo)
                        : v(T.mandar.detalle(quiz?.subjectName ?? '', modalidadDelDialogo, soloAlumno, (alumnos?.length ?? 0) > 1))}
              </DialogDescription>}
              {/* L5: qué se manda y cuánto lleva, antes de mandarlo. */}
              {quiz && quiz.questionCount > 0 && (
                <p className="nota mt-2 text-texto-suave">
                  <span className="font-semibold text-texto">{quiz.title}</span> · {tamanoDeTarea(quiz.questionCount)}
                </p>
              )}
            </div>

            {grupos === null && (
              <p className="cuerpo-s flex items-center gap-2 text-texto-suave" role="status">
                <Cargando />
                {modalidadDelDialogo === null ? T.mandar.preparandoSinModalidad : modalidadDelDialogo === 'particular' ? T.mandar.preparandoParticular : v(T.mandar.preparando)}
              </p>
            )}

            {/* Con un solo grupo no hay nada que elegir: no se pregunta. */}
            {grupos && grupos.length > 1 && (
              <fieldset aria-describedby={faltaElegirGrupo ? `${id}-sin-grupo` : undefined}>
                <legend className={ETIQUETA}>{v(T.mandar.grupo)}</legend>
                <div className="flex flex-wrap gap-2">
                  {grupos.map((opcion) => (
                    <Boton
                      key={opcion.id}
                      variante="secundario"
                      aria-pressed={grupoId === opcion.id}
                      className="aria-pressed:border-texto"
                      onClick={() => {
                        if (opcion.id !== grupoId) {
                          levantarElLimite()
                          // L62-3: «Mandala a los que faltan» es del grupo que la rechazó.
                          if (error?.codigo === 'yaMandada') setError(null)
                        }
                        setGrupoId(opcion.id)
                      }}
                    >
                      {opcion.name}
                      <span className="nota font-normal text-texto-suave">{T.mandar.alumnos(opcion.student_count ?? opcion.member_count)}</span>
                    </Boton>
                  ))}
                </div>
              </fieldset>
            )}

            {/* EQB28.2c · Después del selector y en una región ya montada: al elegir un curso que no recibe, se anuncia. */}
            <div role="status" className="empty:sr-only" data-aviso-del-link>
              {avisoSinLink}
            </div>

            {/* EQB28.1b · La región viva queda montada desde que carga y recibe el texto después: así se anuncia. */}
            {!grupo && (
              <div
                className={faltaElegirGrupo ? 'sticky -bottom-6 -mx-6 flex flex-col gap-2 border-t border-borde bg-background px-6 pb-3 pt-3' : 'sr-only'}
                data-pie-de-mandar={faltaElegirGrupo ? '' : undefined}
              >
                {faltaElegirGrupo && (
                  <Boton ancho disabled aria-describedby={`${id}-sin-grupo`}>
                    {T.mandar.boton}
                  </Boton>
                )}
                <p id={`${id}-sin-grupo`} role="status" className="nota text-texto-suave">
                  {faltaElegirGrupo ? v(T.mandar.elegirGrupo) : null}
                </p>
              </div>
            )}

            {(grupo || porCrear) && (
              <>
                {/* AS2: a todo el grupo (por defecto) o sólo a algunos alumnos. Un grupo por crear no tiene a quién elegir. */}
                {grupo && <ElegirAlumnos
                  key={grupo.id}
                  grupoId={grupo.id}
                  onCambio={cambiarQuien}
                  modalidad={modalidadDelDialogo}
                  preElegido={tareaParaAlumno && Number(tareaParaAlumno.materiaId) === Number(materiaId) ? tareaParaAlumno.userId : null}
                  temasDeLaTarea={temasDeLaTarea}
                  tareaId={quiz?.id ?? null}
                />}

                {grupo && yaEnElGrupo && (
                  <p data-ya-esta-en-el-grupo className="cuerpo-s flex items-start gap-2 rounded-md border border-flojo bg-flojo-fondo px-3 py-2 text-texto">
                    <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-flojo" strokeWidth={TRAZO_ICONO} />
                    <span>{T.mandar.yaEsta(yaEnElGrupo.grupo || grupo.name, vigenteHasta ? fechaYHoraNumAR(vigenteHasta) : null)}</span>
                  </p>
                )}

                <div>
                  <button
                    ref={botonDeOpciones}
                    type="button"
                    aria-expanded={conOpciones}
                    onClick={() => setConOpciones(!conOpciones)}
                    className="cuerpo-s inline-flex min-h-11 items-center rounded-sm font-semibold text-accion hover:text-accion-hover"
                  >
                    {conOpciones ? T.mandar.opciones.ocultar : T.mandar.opciones.mostrar}
                  </button>

                  {conOpciones && (
                    <Aparecer className="mt-2 grid gap-3 sm:grid-cols-2">
                      <div ref={bloqueDeFechas} className="scroll-mb-32 sm:col-span-2">
                        {/* CE4 · «Hasta» antes que «Desde»: es el que casi siempre se pone. */}
                        <CampoDeCierre
                          id={`${id}-hasta`}
                          valor={hasta}
                          desde={desde}
                          ahora={ahoraDelDialogo}
                          atajo={atajoElegido}
                          error={avisoDeFecha ? FECHA_DE_LA_TAREA.yaPaso : null}
                          onCambiar={(valor, atajo) => {
                            setErrorDeDesde(false)
                            setHasta(valor)
                            setAtajoElegido(atajo)
                          }}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor={`${id}-desde`} className={ETIQUETA}>
                          {T.mandar.desde}
                        </label>
                        <input
                          id={`${id}-desde`}
                          type="datetime-local"
                          ref={campoDeDesde}
                          value={desde}
                          onChange={(evento) => {
                            setDesde(evento.target.value)
                            setErrorDeDesde(false)
                          }}
                          {...propsDeError(`${id}-desde`, errorDeDesde ? T.mandar.desdeAntesDeHasta : null)}
                          className={CAMPO}
                        />
                        {errorDeDesde && (
                          <p id={idDelError(`${id}-desde`)} className="nota mt-1 text-flojo" role="alert">
                            {T.mandar.desdeAntesDeHasta}
                          </p>
                        )}
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor={`${id}-intentos`} className={ETIQUETA}>
                          {T.mandar.intentos}
                        </label>
                        <input
                          id={`${id}-intentos`}
                          type="number"
                          min={1}
                          inputMode="numeric"
                          ref={campoDeIntentos}
                          value={intentos}
                          onChange={(evento) => {
                            setIntentos(evento.target.value)
                            setErrorDeIntentos(null)
                          }}
                          {...propsDeError(`${id}-intentos`, errorDeIntentos, `${id}-intentos-ayuda`)}
                          className={`${CAMPO} max-w-[10rem]`}
                        />
                        <p id={`${id}-intentos-ayuda`} className="nota mt-1 text-texto-suave">
                          {T.mandar.intentosAyuda}
                        </p>
                        {errorDeIntentos && (
                          <p id={idDelError(`${id}-intentos`)} className="nota mt-1 text-flojo" role="alert">
                            {errorDeIntentos}
                          </p>
                        )}
                      </div>
                    </Aparecer>
                  )}
                </div>

                {(() => {
                  const sinElegir = !quien.todoElGrupo && quien.elegidos === 0
                  const cargandoDestinatarios = Boolean(quien.cargando)
                  const ayuda = cargandoDestinatarios
                    ? modalidadDelDialogo === 'particular'
                      ? MA.lista.cargandoAlumnos
                      : v(MA.lista.cargandoGrupo)
                    : sinElegir
                      ? v(MA.boton.elegirPrimero)
                      : faltaElLimite
                        ? leyendoElLimite
                          ? hayQueAveriguar
                            ? T.mandar.leyendoSiYaEsta
                            : T.mandar.leyendoIntentos
                          : hayQueAveriguar
                            ? T.mandar.noSeLeyoSiYaEsta
                            : T.mandar.noSeLeyeronIntentos
                        : yaCerro
                          ? T.mandar.yaCerro
                          : avisoDeFecha && !conOpciones
                            ? FECHA_DE_LA_TAREA.yaPaso
                            : null
                  return (
                    // AS7b: el pie queda a la vista aunque la lista de alumnos sea larga.
                    // EQB17.4 · `-bottom-6`: al ras del borde (un sticky respeta el padding del diálogo y por esa franja asomaba «Exportar a Moodle» cortado).
                    <div className="sticky -bottom-6 -mx-6 flex flex-col gap-2 border-t border-borde bg-background px-6 pb-3 pt-3" data-pie-de-mandar>
                      {seAbreATodos && (
                        <p id={`${id}-era-individual`} className="nota text-texto">
                          {modalidadDelDialogo === 'particular' ? T.mandar.eraIndividualParticular : v(T.mandar.eraIndividual)}
                        </p>
                      )}
                      <Boton
                        ref={botonMandar}
                        ancho
                        onClick={() => void mandar()}
                        disabled={mandando || sinElegir || cargandoDestinatarios || faltaElLimite || yaCerro || yaPaso || frenadoPorElPlan}
                        aria-describedby={[seAbreATodos && `${id}-era-individual`, ayuda && `${id}-sin-elegir`, avisoDeFecha && conOpciones && idDelError(`${id}-hasta`)].filter(Boolean).join(' ') || undefined}
                      >
                        {mandando && <Cargando />}
                        {mandando
                          ? T.mandar.mandando
                          : quien.todoElGrupo
                            ? yaEnElGrupo
                              ? T.mandar.volverAMandar
                              : T.mandar.boton
                            : MA.boton.mandarA(quien.elegidos)}
                      </Boton>
                      {/* Siempre montado: una región viva que aparece con el texto puesto no siempre se anuncia. */}
                      <p id={`${id}-sin-elegir`} role="status" className={ayuda ? 'nota text-texto-suave' : 'sr-only'}>
                        {ayuda}
                      </p>
                      {faltaElLimite && !leyendoElLimite && (
                        <Boton
                          variante="secundario"
                          onClick={() => {
                            // El botón se va mientras lee: el foco pasa antes a uno que se queda, junto a lo que se está leyendo.
                            botonDeOpciones.current?.focus()
                            setVigentes(null)
                            setRelectura((n) => n + 1)
                          }}
                        >
                          {T.mandar.reintentarIntentos}
                        </Boton>
                      )}
                      {error && (
                        <p ref={errorDelPie} tabIndex={-1} className="cuerpo-s text-flojo" role="alert">
                          {textoDeError}
                        </p>
                      )}
                      {error?.codigo === 'yaMandada' && quien.todoElGrupo && (
                        <>
                          <Boton variante="secundario" disabled={mandando} onClick={() => void mandar(true)}>
                            {TAREA_PARA_VARIOS.mandarALosQueFaltan}
                          </Boton>
                          {(desdeElegido !== null || hastaElegido !== null) && <p className="nota text-texto-suave">{TAREA_PARA_VARIOS.conLasFechasQueTenia}</p>}
                        </>
                      )}
                    </div>
                  )
                })()}
              </>
            )}

            {error && !grupo && !porCrear && (
              <p className="cuerpo-s text-flojo" role="alert">
                {textoDeError}
              </p>
            )}

            {!(verLimite && limite?.alAbrir) && salidas(cursoDelInstituto)}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** EQB28.2b · Vacío y sin recibir por link (plan gratis). */
function noRecibe(grupo: Grupo): boolean {
  return grupo.recibePorLink === false && (grupo.student_count ?? grupo.member_count) === 0
}

function linkDe(grupo: Grupo): string {
  return `${window.location.origin}/aula/${grupo.join_code}`
}

/**
 * EQB19.3 · La X está arriba, así que Radix le daría el foco inicial y los efectos que lo llevan a los radios o a «Mandar» (LS17,
 * LS22) la tomarían por un lugar elegido. El foco empieza en el diálogo.
 */
function focoAlDialogo(evento: Event) {
  evento.preventDefault()
  ;(evento.target as HTMLElement).focus()
}

/**
 * EQB19.3 · El título y la X quedan fijos mientras el cuerpo se desplaza. `-top-6` y `-mt-6` dependen del `p-6` de DialogContent,
 * como el `-bottom-6` del pie. Tiene que ser hijo directo de DialogContent (en columna flex: en grilla el sticky no sale de su fila).
 */
function Encabezado({ children }: { children: React.ReactNode }) {
  return (
    <div data-encabezado-de-mandar className="sticky -top-6 z-10 -mx-6 -mt-6 flex items-center justify-between gap-3 bg-background px-6 pb-2 pt-4">
      {children}
      <DialogClose className="-mr-3 inline-flex size-11 shrink-0 items-center justify-center rounded-sm text-texto-suave hover:text-texto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco">
        <X aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />
        <span className="sr-only">{T.cerrarDialogo}</span>
      </DialogClose>
    </div>
  )
}

/**
 * ux82 · Un aviso encima (p. ej. «Exportación lista») es para Radix la capa de más arriba: se queda con el Esc y el diálogo pedía
 * dos. Si nadie lo frenó (`defaultPrevented`: el diálogo, un menú o un diálogo de encima sí lo hacen), se cierra con ése. Con el
 * foco dentro del aviso, el Esc es del aviso.
 */
function useEscConAvisoEncima(abierto: boolean, onOpenChange: (open: boolean) => void) {
  useEffect(() => {
    if (!abierto) return
    const alApretar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (e.target instanceof Element && e.target.closest('li[data-swipe-direction]')) return
      onOpenChange(false)
    }
    document.addEventListener('keydown', alApretar)
    return () => document.removeEventListener('keydown', alApretar)
  }, [abierto, onOpenChange])
}

/**
 * LS9 · Cada apertura monta el diálogo con su estado de cero (fechas, a quién va, mensaje, copiado…), sin un efecto que
 * lo reinicie a mano. La `key` es SOLO la apertura: los padres ponen `quiz` en null en el mismo render en que `open`
 * pasa a falso, y si eso cambiara la `key` el diálogo se remontaría cerrado (sin animación de salida ni foco de vuelta).
 * Por eso, mientras está cerrado, se le sigue pasando la última tarea y el último grupo de partida.
 */
export function ShareQuizDialog(props: ShareQuizDialogProps) {
  useEscConAvisoEncima(props.open, props.onOpenChange)
  const aperturas = useAperturas(props.open)
  const [vigente, setVigente] = useState({ quiz: props.quiz ?? null, grupoInicial: props.grupoInicial ?? null })
  const actual = { quiz: props.quiz ?? null, grupoInicial: props.grupoInicial ?? null }
  if (props.open && (actual.quiz !== vigente.quiz || actual.grupoInicial !== vigente.grupoInicial)) setVigente(actual)
  const datos = props.open ? actual : vigente
  return <ShareQuizDialogConEstado key={aperturas} {...props} quiz={datos.quiz} grupoInicial={datos.grupoInicial} />
}
