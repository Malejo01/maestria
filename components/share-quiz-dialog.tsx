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
import { Check, Copy, MessageCircle, TriangleAlert, X } from 'lucide-react'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { CODIGO_SIN_APROBAR, necesitaRevision } from '@/lib/revisa-y-aproba'
import { FaltaAprobar } from '@/components/docente/falta-aprobar'
import { COMPARTIR_TAREA as T, CURSO_POR_LINK, MANDAR_A_ALUMNOS as MA, detalleSinAlumnosAlMandar, vocabularioDe } from '@/lib/textos'
import { ElegirAlumnos, type QuienRecibe } from '@/components/docente/elegir-alumnos'
import { Aparecer } from '@/components/sistema/aparecer'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { aQuienLlego } from '@/lib/elegir-alumnos'
import type { MisAlumnos } from '@/lib/alumnos-docente-server'
import { aQuienSaludar, armarMensaje, linkDeWhatsApp } from '@/lib/compartir-tarea'
import type { TeacherQuiz } from '@/lib/types'
import { tamanoDeTarea } from '@/lib/diagnostico'
import { textoDelError } from '@/lib/mensaje-de-error'
import { errorParaLaParticular } from '@/lib/destinatarios-pedido'
import { pedirJson } from '@/lib/pedir-json'
import { usePlanDocente } from '@/components/docente/use-plan-docente'
import { EnlaceExterno } from '@/components/sistema/enlace-externo'
import { useAppStore } from '@/lib/store'
import { yaMandadaAlGrupo, type MandadaA } from '@/lib/tarea-docente'
import { fechaCortaAR, fechaYHoraNumAR, horaAR } from '@/lib/fecha-ar'
import { atajosDeFecha, CLAVES_DE_ATAJO, fechaDeAtajo, type ClaveDeAtajo } from '@/lib/fechas-de-tarea'

interface Grupo {
  id: number
  name: string
  join_code: string
  status: 'open' | 'closed'
  teacher_program_id: number
  member_count: number
  /** Miembros más invitados que todavía no entraron: el mismo número que «Alumnos (n)» en la página del curso. */
  student_count?: number
  /** EQB28.2 · false: el plan gratis no deja entrar alumnos nuevos por este link. */
  recibePorLink?: boolean
}

interface ShareQuizDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onExportMoodle: (formato: FormatoMoodle) => void
  isExporting?: boolean
  /** La tarea que se manda. */
  quiz?: TeacherQuiz | null
  /** M3: desde la página de un grupo, ése es el grupo elegido (si es de la materia). */
  grupoInicial?: number | null
  /** EQB16.2: `quiz` puede no traer `mandadas` aunque ya esté en el grupo: se averigua leyendo las tareas del grupo elegido. */
  leerSiYaEsta?: boolean
}

const CAMPO =
  'h-12 w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 text-[0.9375rem] text-texto placeholder:text-texto-suave'
const ETIQUETA = 'nota mb-2 block font-semibold text-texto-suave'

/**
 * Un `datetime-local` no trae zona horaria: el navegador lo lee como hora
 * local, que es lo que quiso decir el docente al escribir "viernes 23:59".
 */
function aFecha(valor: string): Date | null {
  if (!valor) return null
  const fecha = new Date(valor)
  return Number.isNaN(fecha.getTime()) ? null : fecha
}

/** Un instante ISO como valor de un `datetime-local` (hora local, la misma que lee `aFecha`). */
function aValorLocal(iso: string | null): string {
  const fecha = iso ? new Date(iso) : null
  if (!fecha || Number.isNaN(fecha.getTime())) return ''
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}T${dos(fecha.getHours())}:${dos(fecha.getMinutes())}`
}

/**
 * Mandar una tarea y compartirla. Dos pasos en el mismo diálogo:
 *
 *  1. Mandar. Una sola decisión: el botón. El grupo de la materia aparece solo
 *     (se crea si todavía no existe: el docente no pasa por "crear aula"), y
 *     las fechas y el límite de intentos están plegados porque casi nunca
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
  const atajosDelDia = useMemo(() => atajosDeFecha(ahoraDelDialogo), [ahoraDelDialogo])
  const atajoDeClave = (clave: ClaveDeAtajo) => atajosDelDia.find((a) => a.clave === clave)?.valor ?? ''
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
  // EQB20.2 · La apertura con la que se mandó, sólo si todavía no llegó.
  const [abreDespues, setAbreDespues] = useState<string | null>(null)
  const [mensaje, setMensaje] = useState('')
  const [copiado, setCopiado] = useState<'nada' | 'link' | 'mensaje' | 'fallo'>('nada')

  const materiaId = quiz?.teacherProgramId ?? null
  const temasDeLaTarea = useMemo(
    () => (quiz?.selectedTopics ?? []).map((tema) => tema?.name).filter((nombre): nombre is string => typeof nombre === 'string' && nombre.trim() !== ''),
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
        // El grupo automático: si la materia todavía no tiene grupo, se crea acá.
        const asegurado = await fetch('/api/teacher/onboarding/grupo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ teacherProgramId: materiaId }),
        })
        if (!asegurado.ok) {
          // El 402 del cupo trae su propio texto: se muestra ése. El resto, el genérico.
          const cuerpo = (await asegurado.json().catch(() => null)) as { error?: unknown } | null
          const propio = typeof cuerpo?.error === 'string' && cuerpo.error.trim() ? cuerpo.error : null
          if (propio) {
            if (vigente()) {
              setGrupos([])
              setError({ texto: textoDelError(new Error(propio), T.mandar.fallo) })
            }
            return
          }
          throw new Error(`HTTP ${asegurado.status}`)
        }

        const [resGrupos, resAlumnos] = await Promise.all([fetch('/api/teacher/classrooms'), fetch('/api/teacher/alumnos')])
        if (!resGrupos.ok) throw new Error(`HTTP ${resGrupos.status}`)
        const todos = ((await resGrupos.json()).classrooms ?? []) as Grupo[]
        const deLaMateria = todos.filter((grupo) => Number(grupo.teacher_program_id) === Number(materiaId) && grupo.status === 'open')

        // A quién saludar en el mensaje. Si falla, el mensaje sale sin nombre.
        const listado = resAlumnos.ok ? ((await resAlumnos.json()) as MisAlumnos) : null
        const deEstaMateria = (listado?.alumnos ?? []).filter((alumno) => alumno.materias.some((materia) => materia.id === Number(materiaId)))

        if (!vigente()) return
        setGrupos(deLaMateria)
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
  const sinLink = grupo?.recibePorLink === false && (grupo.student_count ?? grupo.member_count) === 0
  const link = grupo && !sinLink ? `${window.location.origin}/aula/${grupo.join_code}` : ''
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
  // Un cierre anterior a la apertura no sirve: ese atajo no se ofrece.
  // EQB19.3 · Hay días en que un atajo no está (diría la misma fecha que otro).
  const atajosPosibles = CLAVES_DE_ATAJO.filter((clave) => atajoDeClave(clave) && (!desde || atajoDeClave(clave) > desde))
  const intentos = intentosElegidos ?? String(leido?.datos?.maximo ?? '')
  // Sin saber el vigente y sin que la docente haya escrito uno, mandar borraría el límite.
  // EQB16.2 · Si ni se sabe si está, escribir el número no alcanza: las fechas se borrarían igual.
  const faltaElLimite = grupoALeer !== null && (hayQueAveriguar || intentosElegidos === null) && !leido?.datos
  const leyendoElLimite = faltaElLimite && !leido
  const botonDeOpciones = useRef<HTMLButtonElement>(null)
  // EQB18.2b · Hoy la tiene un solo alumno y va «a todos»: se avisa. Un diagnóstico no se abre (lo frena la ruta).
  const seAbreATodos = Boolean(leido?.datos?.individual) && quien.todoElGrupo && quiz?.tipo !== 'diagnostico'

  useEffect(() => {
    if (quien.cargando !== false || leyendoElLimite || yaCerro) return
    const activo = document.activeElement
    // Mismo criterio que el de los radios (ElegirAlumnos): sólo si el foco no está en un lugar que la persona eligió.
    const sinDestino = !activo || activo === document.body || activo.getAttribute('role') === 'dialog' || activo.getAttribute('aria-haspopup') === 'menu'
    if (sinDestino) botonMandar.current?.focus()
  }, [quien.cargando, leyendoElLimite, yaCerro])

  async function mandar() {
    if (!quiz || !grupo) return
    if (quien.cargando || faltaElLimite || yaCerro) return
    if (!quien.todoElGrupo && quien.elegidos === 0) return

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
    try {
      const res = await fetch(`/api/teacher/classrooms/${grupo.id}/assignments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teacherQuizId: quiz.id,
          opensAt: abreEl,
          dueAt: cierraEl,
          maxAttempts: maximo,
          ...(quien.todoElGrupo ? {} : { destinatarios: quien.destinatarios }),
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        if (res.status === 409 && data?.codigo === CODIGO_SIN_APROBAR) {
          setSinAprobarEnElServidor(true)
          return
        }
        codigo = data?.codigo ?? null
        throw new Error(data?.error || T.mandar.fallo)
      }

      // A una sola persona elegida se la saluda por su nombre de pila, igual que a un grupo de uno.
      const unica = !quien.todoElGrupo && quien.nombres?.length === 1 ? quien.nombres[0] : null
      const texto = armarMensaje({
        nombre: quien.todoElGrupo ? aQuienSaludar(alumnos ?? []) : unica,
        temas: quiz.selectedTopics.filter((tema) => typeof tema?.name === 'string' && tema.name.trim() !== '').map((tema) => tema.name),
        materia: quiz.subjectName,
        link,
        hasta: aFecha(hasta),
        desde: abreEl ? new Date(abreEl) : null,
      })
      setAbreDespues(abreEl && new Date(abreEl) > new Date() ? abreEl : null)
      setMensaje(sinLink ? '' : texto)
      setMandadaA(quien.todoElGrupo ? null : (quien.nombres ?? []))
      setMandada(true)
      // CG6 · «Mandada a…» de Guardadas al día sin releer. EQB16.2b: vale lo que tenga la lista, aunque `quiz` haya llegado sin el dato
      // (un `mandadas: []` viejo haría que el próximo «Mandar» borre las fechas). Sin el dato en la lista, no se inventa.
      const estado = useAppStore.getState()
      if (estado.teacherQuizzes.some((t) => t.id === quiz.id && t.mandadas)) {
        const nueva: MandadaA = { classroomId: grupo.id, grupo: grupo.name, hasta: cierraEl, desde: abreEl, alumnos: quien.todoElGrupo ? null : quien.elegidos }
        estado.setTeacherQuizzes(
          estado.teacherQuizzes.map((t) =>
            t.id === quiz.id && t.mandadas ? { ...t, mandadas: [...t.mandadas.filter((m) => m.classroomId !== grupo.id), nueva] } : t,
          ),
        )
      }
      // K4: los primeros pasos del panel ("mandá tu primera tarea") se ponen al
      // día aunque el diálogo se haya abierto desde la materia, fuera del panel.
      // CE2: la tarea ya salió: el alumno de la ficha no se arrastra a la próxima que arme la docente (el panel limpia además la URL).
      useAppStore.getState().setTareaParaAlumno(null)
      window.dispatchEvent(new Event(EVENTO_TAREA_MANDADA))
    } catch (causa) {
      setError({ texto: textoDelError(causa, T.mandar.fallo), codigo })
    } finally {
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} onOpenAutoFocus={focoAlDialogo} className="flex max-h-[92dvh] scroll-pb-32 scroll-pt-24 flex-col overflow-y-auto rounded-lg border-borde sm:max-w-[520px]">
        {/* EQB19.3 · Uno solo para las dos vistas: la X es el mismo botón antes y después de mandar. */}
        <Encabezado>
          <DialogTitle className="min-w-0 break-words leading-snug text-texto">
            {!mandada
              ? T.mandar.titulo
              : todaviaNo && (unaSola || !paraTodos)
                ? MA.ficha.hechoProgramada(unaSola ?? aQuienLlego(mandadaA ?? []))
                : paraTodos
                ? soloAlumno
                  ? T.lista.paraUno.titulo(soloAlumno)
                  : modalidadDelDialogo === 'particular'
                    ? T.lista.tituloParticular
                    : v(T.lista.titulo)
                : MA.lista_ok.titulo(aQuienLlego(mandadaA))}
          </DialogTitle>
        </Encabezado>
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
                  : sinNadie ? T.lista.sinAlumnos.detalle : paraTodos ? (soloAlumno ? T.lista.paraUno.detalle : modalidadDelDialogo === 'particular' ? T.lista.detalleParticular : v(T.lista.detalle)) : modalidadDelDialogo === 'particular' ? MA.lista_ok.detalleParticular : v(MA.lista_ok.detalle)}
              </DialogDescription>
            </div>

            {sinLink ? (
              avisoSinLink
            ) : (
              <>
              <div>
                <label htmlFor={`${id}-link`} className={ETIQUETA}>
                  {soloAlumno ? T.lista.paraUno.link(soloAlumno) : modalidadDelDialogo === 'particular' ? T.lista.linkDeMateria : v(T.lista.link)}
                </label>
                <input
                  id={`${id}-link`}
                  readOnly
                  value={link}
                  onFocus={(evento) => evento.currentTarget.select()}
                  className={`${CAMPO} h-14 bg-superficie-base text-[1.0625rem] font-semibold`}
                />
                <Boton ancho className="mt-2" onClick={() => copiar(link, 'link')}>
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

              <p className="cuerpo-s rounded-lg border border-accion-tenue-borde bg-accion-tenue p-3 text-texto">
                {modalidadDelDialogo === 'curso' ? T.lista.recordatorioEnCurso : T.lista.recordatorio}
              </p>
              </>
            )}

            <Boton variante="secundario" onClick={() => onOpenChange(false)}>
              {T.lista.cerrar}
            </Boton>
          </Aparecer>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="-mt-3">
              <DialogDescription className="text-texto-suave">
                {sinLink ? CURSO_POR_LINK.sinAlumnosAlMandar(v) : quien.vacio ? detalleSinAlumnosAlMandar(modalidadDelDialogo) : v(T.mandar.detalle(quiz?.subjectName ?? '', modalidadDelDialogo, soloAlumno, (alumnos?.length ?? 0) > 1))}
              </DialogDescription>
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
                      onClick={() => setGrupoId(opcion.id)}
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

            {grupo && (
              <>
                {/* AS2: a todo el grupo (por defecto) o sólo a algunos alumnos. */}

                <ElegirAlumnos
                  key={grupo.id}
                  grupoId={grupo.id}
                  onCambio={setQuien}
                  modalidad={modalidadDelDialogo}
                  preElegido={tareaParaAlumno && Number(tareaParaAlumno.materiaId) === Number(materiaId) ? tareaParaAlumno.userId : null}
                  temasDeLaTarea={temasDeLaTarea}
                  tareaId={quiz?.id ?? null}
                />

                {yaEnElGrupo && (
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
                        <label htmlFor={`${id}-hasta`} className={ETIQUETA}>
                          {T.mandar.hasta}
                        </label>
                        <div role="group" aria-label={T.mandar.atajos.grupo} className="mb-2 flex flex-wrap gap-2" data-atajos-de-fecha>
                          {atajosPosibles.map((clave) => (
                            <Boton
                              key={clave}
                              variante="secundario"
                              aria-pressed={atajoElegido === clave}
                              className="aria-pressed:border-texto"
                              onClick={() => {
                                const valor = atajoDeClave(clave)
                                if (!valor) return
                                setHasta(valor)
                                setAtajoElegido(clave)
                              }}
                            >
                              {T.mandar.atajos.conFecha(T.mandar.atajos[clave], fechaDeAtajo(atajoDeClave(clave)))}
                            </Boton>
                          ))}
                        </div>
                        <input
                          id={`${id}-hasta`}
                          type="datetime-local"
                          value={hasta}
                          onChange={(evento) => {
                            setHasta(evento.target.value)
                            setAtajoElegido(null)
                          }}
                          className={CAMPO}
                        />
                        {/* EQB17.4 · Con otra hora, la ayuda mentiría: la hora ya se lee en el campo. */}
                        {hasta.endsWith('T23:59') && <p className="nota mt-1 text-texto-suave">{T.mandar.atajos.ayuda}</p>}
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor={`${id}-desde`} className={ETIQUETA}>
                          {T.mandar.desde}
                        </label>
                        <input
                          id={`${id}-desde`}
                          type="datetime-local"
                          value={desde}
                          onChange={(evento) => setDesde(evento.target.value)}
                          className={CAMPO}
                        />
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
                        onClick={mandar}
                        disabled={mandando || sinElegir || cargandoDestinatarios || faltaElLimite || yaCerro}
                        aria-describedby={[seAbreATodos && `${id}-era-individual`, ayuda && `${id}-sin-elegir`].filter(Boolean).join(' ') || undefined}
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
                        <p className="cuerpo-s text-flojo" role="alert">
                          {textoDeError}
                        </p>
                      )}
                    </div>
                  )
                })()}
              </>
            )}

            {error && !grupo && (
              <p className="cuerpo-s text-flojo" role="alert">
                {textoDeError}
              </p>
            )}

            <div className="border-t border-borde pt-2">
              <ExportarMoodle como="enlace" onExportar={onExportMoodle} exportando={isExporting} cortas={cortasQueCorrigeLaIa(quiz)} />
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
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
 * LS9 · Cada apertura monta el diálogo con su estado de cero (fechas, a quién va, mensaje, copiado…), sin un efecto que
 * lo reinicie a mano. La `key` es SOLO la apertura: los padres ponen `quiz` en null en el mismo render en que `open`
 * pasa a falso, y si eso cambiara la `key` el diálogo se remontaría cerrado (sin animación de salida ni foco de vuelta).
 * Por eso, mientras está cerrado, se le sigue pasando la última tarea y el último grupo de partida.
 */
export function ShareQuizDialog(props: ShareQuizDialogProps) {
  const aperturas = useAperturas(props.open)
  const [vigente, setVigente] = useState({ quiz: props.quiz ?? null, grupoInicial: props.grupoInicial ?? null })
  const actual = { quiz: props.quiz ?? null, grupoInicial: props.grupoInicial ?? null }
  if (props.open && (actual.quiz !== vigente.quiz || actual.grupoInicial !== vigente.grupoInicial)) setVigente(actual)
  const datos = props.open ? actual : vigente
  return <ShareQuizDialogConEstado key={aperturas} {...props} quiz={datos.quiz} grupoInicial={datos.grupoInicial} />
}
