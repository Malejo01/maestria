'use client'

import { avisarSesionVencida, habiaAlguien, recordarQueHayAlguien } from '@/lib/sesion-vencida'
import { Cargando } from '@/components/sistema/cargando'


import { Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { BOTONES_QUE_PARTEN, Boton } from '@/components/sistema/boton'
import { useEnvioUnico } from '@/hooks/use-envio-unico'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { Anuncio } from '@/components/sistema/anuncio'
import { useAnuncioDeCambio } from '@/hooks/use-anuncio-de-cambio'
import { SESION_VENCIDA, AVISOS_DE_EXITO, ENTRADA, ERRORES, ERRORES_API, ETIQUETAS_ACCESIBLES, GRUPO, TRASPASO_DE_INVITADO as T_TRASPASO, MIS_TAREAS_ALUMNO as T, MIS_TAREAS_SEGUN_DOCENTE as SEGUN, PRACTICA_SIN_CUENTA, PROGRAMA_PENDIENTE, PROGRESO_POR_TEMA, vocabularioDe, VISTA_PREVIA_SIN_TAREAS } from '@/lib/textos'
import { textoDelError } from '@/lib/mensaje-de-error'
import { alHaberTraspaso } from '@/lib/aviso-de-traspaso'
import { huboTraspasoReal } from '@/lib/traspaso-invitado'
import { PRACTICAS_POR_DIA_DEL_INVITADO, textoDeTope } from '@/lib/practica-invitado'
import { mensajeSinTareas, vistaDelAulaParaAlumno } from '@/lib/aula-pendiente'
import { useAdelantarVariosTemas, VariosTemas } from '@/components/alumno/varios-temas-perezoso'
import { useAppStore } from '@/lib/store'
import { useToast } from '@/hooks/use-toast'
import { isValidJoinCode, normalizeJoinCode } from '@/lib/classrooms'
import { propsDeError, idDelError } from '@/lib/campo-con-error'
import { CargaFallida } from '@/components/carga-fallida'
import { PreguntaDelTraspaso, marcaVale } from '@/components/alumno/pregunta-del-traspaso'
import { RepasarHoy } from '@/components/alumno/repasar-hoy'
import { EntregasSinGuardar } from '@/components/alumno/entregas-sin-guardar'
import { EntregaEnElEquipo } from '@/components/alumno/entrega-en-el-equipo'
import { TarjetaDeTarea } from '@/components/alumno/tarjeta-de-tarea'
import { ListaDeTareas } from '@/components/alumno/tareas-cerradas'
import { noLaEntrego, useEntregasEnElEquipo } from '@/components/alumno/sin-entregar'
import { seCerroHacePoco } from '@/lib/tareas-recientes'
import { aulasLlevaAMisMaterias, COOKIE_SALIDA_VISTA } from '@/lib/contexto-alumno'
import { olvidarLectura, pedirJson } from '@/lib/pedir-json'
import { opcionesDeMaterias } from '@/lib/etiqueta-materia'
import { etiquetasDeTareas } from '@/lib/etiqueta-de-tarea'
import { ResultadoDelDiagnostico } from '@/components/alumno/resultado-del-diagnostico'
import { leerRecargaPorOtraPersona, recargarPorOtraPersona } from '@/lib/lista-de-otra-persona'
import { CODIGO_DE_OTRA_CUENTA } from '@/lib/resultado-del-cliente'
import { PracticaExtra } from '@/components/alumno/practica-extra'
import { TemasPorUnidad } from '@/components/alumno/temas-por-unidad'
import type { StudentAssignment, StudentClassroom, Subject } from '@/lib/types'
import { sigueVigente, useCargaInicial, type Vigencia } from '@/lib/use-carga-inicial'

/** The aula's temario as a Subject, so SubjectContent can drive free practice. */
function classroomToSubject(classroom: StudentClassroom): Subject {
  return {
    id: `classroom-${classroom.id}`,
    name: classroom.subjectName,
    icon: classroom.iconName,
    color: classroom.colorName,
    progress: 0,
    source: 'teacher',
    programId: classroom.teacherProgramId,
    pedagogyProfile: classroom.pedagogyProfile,
    // O3: la práctica del grupo genera con el nivel y el año del programa.
    nivel: classroom.nivel,
    grado: classroom.grado,
    units: (classroom.unidadesDePractica ?? classroom.units ?? []).map((unit) => ({
      id: unit.id,
      name: unit.name,
      topics: unit.topics.map((topic) => ({ id: topic.id, name: topic.name, completed: false })),
    })),
  }
}

/** LS110 · Cuánto se espera al traspaso del invitado antes de rendirse y mostrar lo que haya. */
const TOPE_DEL_TRASPASO_MS = 20_000

/** EQD3.3 · Hasta acá las cerradas van en la lista; con más, se pliegan. */
const CERRADAS_A_LA_VISTA = 5

/** EQC6.3 · `id`: de quién es la lista en pantalla; llega con ella. */
type QuienMira = { id?: string; isGuest: boolean; displayName: string }

export interface AulasIniciales {
  classrooms: StudentClassroom[]
  viewer?: QuienMira | null
  /** LS25 · Sin ningún grupo, si tiene materias personales (modo examen). Solo lo lee la página en ese caso. */
  tieneMaterias?: boolean
  /** EQB40.3 · Sin ningún grupo porque su docente la quitó. */
  sacada?: { modalidad: 'curso' | 'particular' | null }
  /** LS69 · Una cuenta real que todavía tiene la cookie de un invitado: el traspaso (`/guest/claim`) sale recién en el navegador, así que la lista del servidor puede no tener aún sus grupos. */
  traspasoPendiente?: boolean
  /** EQC13.2 · Sin ningún grupo, si ya hizo tareas de uno. */
  salio?: boolean
  /** La hora del servidor al armar la lista: con ella se decide qué es reciente. */
  leidoEl?: string
}

export function MisAulas({ inicial, vistaPrevia = false }: { inicial?: AulasIniciales; vistaPrevia?: boolean }) {
  const { status } = useSession()
  const { toast } = useToast()
  const { startQuiz, setActiveView } = useAppStore()

  // AM8: con la lista que leyó el servidor la pantalla llega con las tareas dibujadas.
  const [classrooms, setClassrooms] = useState<StudentClassroom[]>(inicial?.classrooms ?? [])
  const [viewer, setViewer] = useState<QuienMira | null>(inicial?.viewer ?? null)
  const [leidoEl, setLeidoEl] = useState(inicial?.leidoEl)
  const [sacada, setSacada] = useState(inicial?.sacada)
  // EQC13.2: sin grupos, pero con tareas hechas en uno.
  const [salio, setSalio] = useState(Boolean(inicial?.salio))
  // AG8: lo que le queda hoy al invitado y en qué grupos el docente apagó la práctica.
  const [practicaInvitado, setPracticaInvitado] = useState<{ quedan: number; apagados: number[] } | null>(null)
  // AK2: mientras un «Practicar <tema>» arma su cuestionario, los demás esperan (dos clics = dos cuestionarios).
  const [armandoTema, setArmandoTema] = useState(false)
  // LS69: con un traspaso pendiente la lista del servidor puede estar incompleta: se muestra «buscando» (no el cartel de «sin grupo») hasta que responda.
  const esperaTraspaso = Boolean(inicial?.traspasoPendiente)
  const [isLoading, setIsLoading] = useState(!inicial || esperaTraspaso)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [activeId, setActiveId] = useState<number | null>(null)
  useAdelantarVariosTemas(!isLoading && classrooms.length > 0)
  const [joinCode, setJoinCode] = useState('')
  // LS454b: la traba es una ref que se pone en el mismo evento (dos submits en el mismo tick mandan uno solo); `isJoining` es el espejo para dibujar.
  const { enviar, ocupado: isJoining } = useEnvioUnico()
  // LS412 · El «código incompleto» es del campo: se dice junto a él (antes era un aviso que se va solo), con foco en el campo.
  const [errorDelCodigo, setErrorDelCodigo] = useState<string | null>(null)
  const campoDelCodigo = useRef<HTMLInputElement>(null)
  const [startingAssignmentId, setStartingAssignmentId] = useState<number | null>(null)
  // EQC2.2: una sola tarea abriéndose a la vez (dos toques, antes y durante la hidratación, abrían las dos).
  const arrancandoTarea = useRef(false)
  // EQC6.4 · La pantalla se recargó porque la lista era de otra persona: se dice, una vez.
  const [eraDeOtraPersona, setEraDeOtraPersona] = useState(false)
  // EQC11.1 · Destino del foco cuando se cierra el último aviso de entrega sin guardar.
  const titulo = useRef<HTMLHeadingElement>(null)
  const enfocarElTitulo = useCallback(() => titulo.current?.focus(), [])
  useEffect(() => {
    // `sessionStorage` solo existe en el navegador: se lee después de hidratar. En una microtarea, como `useCargaInicial`.
    if (leerRecargaPorOtraPersona()) queueMicrotask(() => setEraDeOtraPersona(true))
  }, [])
  const hasClaimedRef = useRef(false)
  // CZ1 (C203): la cookie es de otra persona (el nombre no coincide con el de la cuenta): se pregunta antes de mover nada.
  const [pregunta, setPregunta] = useState<{ nombre: string | null; par: string | null } | null>(null)
  const [confirmando, setConfirmando] = useState(false)
  // LS110 · El traspaso salió y todavía no volvió: el tope de la espera no lo corta (con el servidor lento se pintaba un cartel de «sin grupo» que dejaba de ser verdad segundos después).
  const claimEnCurso = useRef(false)
  // LS110b · La espera del traspaso ya se resolvió (el claim respondió, con traspaso o sin él, o falló): el tope de 8 s no la
  // vuelve a resolver (ni pinta el cartel a mitad de la relectura de grupos, ni navega dos veces).
  const esperaResuelta = useRef(false)
  // LS61 · La lectura más nueva manda: una que salió antes y vuelve después no pisa a la que ya se aplicó.
  const ultimaLectura = useRef(0)
  const router = useRouter()
  const codigoDeLaUrl = useSearchParams().get('codigo')
  // El componente ya no está en pantalla: lo que vuelva tarde (el traspaso, el tope) no toca estado ni navega.
  const montado = useRef(true)
  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])
  /**
   * LS69 · Termina la espera del traspaso SIN que haya pasado nada (no había qué pasar, falló, o no volvió a tiempo): se
   * muestra lo que había. Y si la cuenta no tiene grupos pero sí materias del modo examen, hace lo que habría hecho el
   * servidor (BK7), que con el traspaso pendiente no pudo: ir a «Mis materias».
   */
  // Lo que cambia de render en render (el router de los tests, la URL) va en un ref: así el callback es estable y el tope de 8 s no se reinicia.
  const alTerminar = useRef({ router, codigo: codigoDeLaUrl, grupos: inicial?.classrooms.length ?? 0, tieneMaterias: Boolean(inicial?.tieneMaterias), salio: Boolean(inicial?.salio || inicial?.sacada), de: inicial?.viewer?.id })
  useEffect(() => {
    alTerminar.current = { router, codigo: codigoDeLaUrl, grupos: inicial?.classrooms.length ?? 0, tieneMaterias: Boolean(inicial?.tieneMaterias), salio: Boolean(inicial?.salio || inicial?.sacada), de: inicial?.viewer?.id }
  })
  const iraMisMateriasSiCorresponde = useCallback(() => {
    const { router: r, codigo, grupos, tieneMaterias, salio, de } = alTerminar.current
    const salidaSinVer = salio && !document.cookie.split('; ').includes(`${COOKIE_SALIDA_VISTA}=${de}`)
    if (aulasLlevaAMisMaterias({ cuenta: true, cantidadDeGrupos: grupos, tieneMaterias, codigo, salidaSinVer })) r.replace('/autodidacta')
  }, [])
  // `navegar: false` (hay una pregunta a la vista): se deja de esperar pero no se va, la persona tiene que poder contestar.
  const terminarLaEsperaSinTraspaso = useCallback(
    (navegar = true) => {
      if (!montado.current || !esperaTraspaso || esperaResuelta.current) return
      esperaResuelta.current = true
      setIsLoading(false)
      if (navegar) iraMisMateriasSiCorresponde()
    },
    [esperaTraspaso, iraMisMateriasSiCorresponde],
  )

  const yaTieneDatos = useRef(Boolean(inicial))
  const [sinSesion, setSinSesion] = useState(false)
  const load = useCallback(async (v?: Vigencia) => {
    const lectura = ++ultimaLectura.current
    const esLaUltima = () => lectura === ultimaLectura.current
    // LS481 · Releer al volver a la pestaña o al salir de un cuestionario no tapa la lista con «Buscando tus tareas…» (ni lo anuncia):
    // el cartel de carga es sólo para la primera lectura. La lista se actualiza en su lugar.
    if (!yaTieneDatos.current) setIsLoading(true)
    setLoadError(null)
    // "Falló la consulta" y "no estás en ninguna aula" tienen que verse
    // distintos: el catch viejo pintaba el 500 como lista vacía (§6a).
    const res = await pedirJson<{
      classrooms?: StudentClassroom[]
      viewer?: QuienMira | null
      sacada?: AulasIniciales['sacada']
      salio?: boolean
      leidoEl?: string
    }>('/api/student/classrooms')
    if (!sigueVigente(v) || !esLaUltima()) return
    // EQD5.3 · La ruta es pública: sin nadie contesta una lista vacía y sin `viewer`. Si acá había alguien, venció la sesión.
    const vencio = !('error' in res) && !res.data.viewer && habiaAlguien()
    // También el docente en vista previa y la cuenta sin rol, que el marco no anota.
    if (!('error' in res) && res.data.viewer) recordarQueHayAlguien()
    if (vencio) avisarSesionVencida()
    setSinSesion(vencio)
    if ('error' in res || vencio) {
      setClassrooms([])
      setLoadError('error' in res ? res.error : SESION_VENCIDA.sinGrupos)
      // LS481b · Con el error a la vista, «Reintentar» vuelve a mostrar el cartel de carga (no el vacío «todavía no estás en ningún grupo»).
      yaTieneDatos.current = false
    } else {
      const list: StudentClassroom[] = Array.isArray(res.data.classrooms) ? res.data.classrooms : []
      setClassrooms(list)
      yaTieneDatos.current = true
      setViewer(res.data.viewer ?? null)
      setLeidoEl(res.data.leidoEl)
      setSacada(res.data.sacada)
      setSalio(Boolean(res.data.salio))
      if (res.data.viewer?.isGuest) {
        // Si esto falla, el invitado ve la práctica sin el contador: el tope lo aplica el servidor igual.
        const practica = await pedirJson<{ invitado?: boolean; quedan?: number; gruposApagados?: number[] }>('/api/student/guest/practica')
        if (!sigueVigente(v) || !esLaUltima()) return
        if (!('error' in practica) && practica.data.invitado && typeof practica.data.quedan === 'number') {
          setPracticaInvitado({ quedan: practica.data.quedan, apagados: practica.data.gruposApagados ?? [] })
        } else {
          setPracticaInvitado(null)
        }
      } else {
        setPracticaInvitado(null)
      }
    }
    setIsLoading(false)
  }, [])

  // EQC15.3 · El aviso de salida queda visto cuando se dibuja junto al enlace a «Mis materias»: la próxima vez, `/aulas`
  // lleva ahí como siempre. Con un grupo de nuevo se olvida, para avisar si vuelve a salir.
  const hayGrupos = classrooms.length > 0
  // Se fue o la sacaron: el aviso se lee una vez antes de ir a «Mis materias», y «Mi progreso» queda a mano.
  const seFue = salio || Boolean(sacada)
  const avisoDeSalidaA = !isLoading && !loadError && seFue && !hayGrupos && inicial?.tieneMaterias && viewer && !viewer.isGuest ? viewer.id : null
  useEffect(() => {
    if (hayGrupos) document.cookie = `${COOKIE_SALIDA_VISTA}=; path=/; max-age=0; samesite=lax`
    else if (avisoDeSalidaA) document.cookie = `${COOKIE_SALIDA_VISTA}=${avisoDeSalidaA}; path=/; max-age=31536000; samesite=lax`
  }, [hayGrupos, avisoDeSalidaA])

  // `inicial` no cambia en la vida del componente (la página lo lee una vez en el servidor): alcanza con una primitiva.
  const conInicialDeCuenta = Boolean(inicial && !inicial.viewer?.isGuest)
  // El invitado necesita además su contador de prácticas: para él se lee todo como siempre.
  useCargaInicial(load, { activo: !conInicialDeCuenta })


  /**
   * K4: la tarea se rinde en el cuestionario que se abre encima de esta
   * pantalla (`startQuiz`), sin navegar: al cerrarlo, esta página sigue
   * montada con lo que leyó antes, y la tarea seguía diciendo "0 de 1 intento"
   * hasta apretar F5. Se vuelve a leer cuando se sale del cuestionario.
   */
  const vista = useAppStore((state) => state.activeView)
  const vistaAnterior = useRef(vista)
  useEffect(() => {
    const antes = vistaAnterior.current
    vistaAnterior.current = vista
    const enCuestionario = (v: typeof vista) => v === 'quiz' || v === 'results' || v === 'loading'
    if (enCuestionario(antes) && !enCuestionario(vista)) void load()
  }, [vista, load])

  // K4: una tarea que el docente manda mientras esta pestaña está abierta
  // aparece al volver a ella, sin recargar (como los hitos del docente).
  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === 'visible' && !['quiz', 'results', 'loading'].includes(useAppStore.getState().activeView)) {
        void load()
      }
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [load])

  // EQD3.1: con la lista caída, cuando vuelve la red se pide sola (una vez por cada vuelta: la dispara el navegador).
  useEffect(() => {
    if (!loadError) return
    const alVolverLaRed = () => void load()
    window.addEventListener('online', alVolverLaRed)
    return () => window.removeEventListener('online', alVolverLaRed)
  }, [loadError, load])
  const releerPorElLink = useCallback(() => {
    olvidarLectura('/api/student/classrooms')
    return load()
  }, [load])
  // Lo que se mandó cambia la lista: la lectura que esté en viaje es de antes.
  const releerTrasMandar = useCallback(() => {
    olvidarLectura('/api/student/classrooms')
    void load()
  }, [load])

  // EQD8.4 · El traspaso lo confirmó la bienvenida: la lista de antes no vale, y mientras se relee no se dice «sin grupo» ni
  // se navega (el pedido de acá ya no encuentra invitado).
  const sinNadaALaVista = useRef(true)
  useEffect(() => {
    sinNadaALaVista.current = classrooms.length === 0
  }, [classrooms.length])
  useEffect(
    () =>
      alHaberTraspaso(() => {
        esperaResuelta.current = true
        if (sinNadaALaVista.current) {
          yaTieneDatos.current = false
          setIsLoading(true)
        }
        olvidarLectura('/api/student/classrooms')
        void load()
      }),
    [load],
  )

  /**
   * A student who practised as a guest and then signed in arrives here with
   * both identities. Claiming once on mount folds the guest's attempts and
   * memberships into the account; it no-ops when there's no guest cookie.
   */
  const reclamar = useCallback(
    (confirmado: boolean) => {
      // Un traspaso colgado no puede dejar «Buscando…» para siempre: a los 20 s se corta y se muestra lo que haya.
      const corte = new AbortController()
      const temporizador = window.setTimeout(() => corte.abort(), TOPE_DEL_TRASPASO_MS)
      claimEnCurso.current = true
      const init: RequestInit = confirmado
        ? { method: 'POST', signal: corte.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmado: true }) }
        : { method: 'POST', signal: corte.signal }
      fetch('/api/student/guest/claim', init)
        .then(async (res) => {
          if (res.status === 409) {
            const cuerpo = (await res.json().catch(() => null)) as { reason?: unknown; nombre?: unknown } | null
            if (cuerpo?.reason === 'preguntar') return cuerpo
          }
          // LS144: un 4xx o 5xx no es un traspaso: cae al mismo camino que un claim que no vuelve (sigue lo que haya).
          if (!res.ok) throw new Error(`claim ${res.status}`)
          return res.json()
        })
        .then((data) => {
          if (!montado.current) return
          if ((data as { reason?: unknown } | null)?.reason === 'preguntar') {
            // No se movió nada: se muestra lo que haya y, salvo que ya haya dicho «No soy …» PARA ESTE PAR en la sesión, la pregunta arriba.
            const { nombre, par } = data as { nombre?: unknown; par?: unknown }
            const parLeido = typeof par === 'string' ? par : null
            if (!marcaVale(parLeido)) {
              setPregunta({ nombre: typeof nombre === 'string' ? nombre : null, par: parLeido })
              // CZ1: con la pregunta a la vista no se navega; BK7 se aplica al contestar «No soy …».
              return terminarLaEsperaSinTraspaso(false)
            }
            return terminarLaEsperaSinTraspaso()
          }
          setPregunta(null)
          // EQD8.1 · «Ya reclamado» (o un traspaso sin nada que mover): otro pedido lo hizo, por ejemplo el de la bienvenida que no
          // llegó a contestar. La lista a la vista puede ser de antes: se lee una vez, sin decir «Progreso recuperado».
          const { claimed, reason } = (data ?? {}) as { claimed?: unknown; reason?: unknown }
          if (!huboTraspasoReal(data) && (claimed === true || reason === 'ya_reclamado')) {
            terminarLaEsperaSinTraspaso()
            olvidarLectura('/api/student/classrooms')
            return void load()
          }
          if (!huboTraspasoReal(data)) return terminarLaEsperaSinTraspaso()
          // Hubo traspaso: de acá en más la pantalla la gobierna `load()`, no el tope de 8 s.
          esperaResuelta.current = true
          toast({ title: T_TRASPASO.titulo, description: T_TRASPASO.detalle })
          // LS61: lo que salió antes del traspaso no tiene los grupos del invitado: se lee de nuevo, no se comparte esa lectura.
          olvidarLectura('/api/student/classrooms')
          load()
        })
        .catch(() => {
          // Nothing to recover is the normal case; never bother the student.
          terminarLaEsperaSinTraspaso()
        })
        .finally(() => {
          window.clearTimeout(temporizador)
          claimEnCurso.current = false
          if (montado.current) setConfirmando(false)
        })
    },
    [toast, load, terminarLaEsperaSinTraspaso],
  )

  useEffect(() => {
    if (status !== 'authenticated' || hasClaimedRef.current) return
    hasClaimedRef.current = true
    reclamar(false)
  }, [status, reclamar, terminarLaEsperaSinTraspaso])

  // LS69: la espera del traspaso no puede colgar la pantalla (sin sesión, o un claim que no vuelve): a los 8 s se muestra lo que haya, salvo que el traspaso esté en vuelo (LS110): ese tiene su propio tope (`TOPE_DEL_TRASPASO_MS`).
  useEffect(() => {
    if (!esperaTraspaso) return
    const id = window.setTimeout(() => {
      if (!claimEnCurso.current) terminarLaEsperaSinTraspaso()
    }, 8000)
    return () => window.clearTimeout(id)
  }, [esperaTraspaso, terminarLaEsperaSinTraspaso])
  useEffect(() => {
    if (!esperaTraspaso || status !== 'unauthenticated') return
    // En una microtarea (como `useCargaInicial`): sin sesión no va a salir ningún claim, se muestra lo que haya.
    let vigente = true
    queueMicrotask(() => {
      if (vigente && montado.current) setIsLoading(false)
    })
    return () => {
      vigente = false
    }
  }, [esperaTraspaso, status])

  const handleJoin = async () => {
    const code = normalizeJoinCode(joinCode)
    if (!isValidJoinCode(code)) {
      setErrorDelCodigo(ENTRADA.codigo.incompleto(6))
      campoDelCodigo.current?.focus()
      return
    }
    setErrorDelCodigo(null)

    return enviar(async () => {
      try {
        const response = await fetch('/api/classrooms/join', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          // EQC6.7: de quién es la lista desde la que se suma.
          body: JSON.stringify({ code, duenio: viewer?.id }),
        })
        const data = await response.json()
        if (response.status === 409 && data?.codigo === CODIGO_DE_OTRA_CUENTA) {
          recargarPorOtraPersona()
          return
        }

        if (!response.ok) {
          // A brand-new guest needs to give a name; that flow lives on the join page.
          if (data?.needsName) {
            // Recarga completa a propósito: la página de unirse arma la sesión de invitado en el servidor.
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- recarga completa a propósito: la página de unirse arma la sesión de invitado en el servidor
            window.location.href = `/aula/${code}`
            return
          }
          throw new Error(data?.error || GRUPO.noPudimosSumarte)
        }

        toast({ title: AVISOS_DE_EXITO.unirseAlGrupo(data.classroomName) })
        setJoinCode('')
        // LS61: unirse es una escritura hecha con `fetch` directo; una lectura anterior todavía en viaje no sabe del grupo nuevo.
        olvidarLectura('/api/student/classrooms')
        await load()
        setActiveId(Number(data.classroomId))
      } catch (error) {
        toast({ title: ERRORES.sumarte, description: textoDelError(error, ERRORES.generico) })
      }
    })
  }

  const handleStartAssignment = async (assignmentId: number, classroom: StudentClassroom) => {
    if (arrancandoTarea.current) return
    arrancandoTarea.current = true
    setStartingAssignmentId(assignmentId)
    let recargando = false

    try {
      const response = await fetch(`/api/student/assignments/${assignmentId}`)
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data?.error || ERRORES_API.noPudimosAbrirLaTareaProba)
      }

      // Se fue de la pantalla mientras cargaba: la respuesta tardía no abre nada.
      if (!montado.current) return

      const assignment = data.assignment
      // EQC6.3 · La lista es de una persona y la sesión ya es de otra (entró en otra pestaña): abrirla guardaría a su nombre
      // lo que responda quien está mirando. Se recarga, y la lista pasa a ser la de la sesión. La traba no se suelta.
      if (viewer?.id && assignment.duenio && assignment.duenio !== viewer.id) {
        recargando = true
        recargarPorOtraPersona()
        return
      }
      startQuiz(
        {
          subject: `classroom-${classroom.id}`,
          subjectName: assignment.subjectName || classroom.subjectName,
          area: classroom.pedagogyProfile?.area,
          // El nivel es el del grupo, no el del perfil del alumno: es lo que
          // decide con qué registro se le explica un error.
          nivel: classroom.nivel ?? undefined,
          grado: classroom.grado ?? undefined,
          topics: assignment.selectedTopics ?? [],
          mode: assignment.mode,
          questionCount: assignment.questions.length,
          pedagogyContext: assignment.pedagogyContext,
          classroomId: classroom.id,
          assignmentId: assignment.id,
          // EQC6.2: lo dice el servidor al abrirla; queda en la configuración y en el borrador.
          duenio: assignment.duenio,
          // AS3: la pista en las tareas (no en un diagnóstico, ni sin la 063).
          tipo: assignment.tipo === 'diagnostico' ? 'diagnostico' : 'tarea',
          pistasEnTareas: assignment.pistasEnTareas === true,
          teacherQuizId: assignment.quizId,
          quizTitle: assignment.title,
          dueAt: assignment.dueAt ?? null,
          // J5: el diagnóstico se rinde de corrido; la devolución, al final.
          devolucion: assignment.tipo === 'diagnostico' ? 'al_final' : 'inmediata',
          // AL0: las preguntas llegan sin la respuesta correcta; las corrige el servidor.
          correccionEnServidor: true,
        },
        assignment.questions
      )
      setActiveView('quiz')
    } catch (error) {
      toast({ title: T.noSeAbrio, description: textoDelError(error, ERRORES.generico) })
      // The state may have changed since the page loaded (deadline passed,
      // attempts spent) — refresh so the badge tells the truth.
      load()
    } finally {
      if (!recargando) {
        arrancandoTarea.current = false
        setStartingAssignmentId(null)
      }
    }
  }

  // Todas las tareas de todos los grupos en una sola lista: lo que hay para
  // hacer primero, y dentro de eso lo que vence antes.
  const ahora = leidoEl ? new Date(leidoEl) : undefined
  const tareas = classrooms
    .flatMap((classroom) => classroom.assignments.map((assignment) => ({ assignment, classroom })))
    .sort((a, b) => {
      const orden = (t: StudentAssignment) => (t.state === 'disponible' ? 0 : t.state === 'programada' ? 1 : seCerroHacePoco(t, ahora) ? 2 : 3)
      return (
        orden(a.assignment) - orden(b.assignment) ||
        String(a.assignment.dueAt ?? '9').localeCompare(String(b.assignment.dueAt ?? '9'))
      )
    })
  // AG7: tres «Diagnóstico integral · Lengua» no se distinguen: cada una suma su fecha y sus preguntas.
  const nombresDeTareas = etiquetasDeTareas(tareas.map(({ assignment }) => ({ titulo: assignment.title, creada: assignment.createdAt, preguntas: assignment.questionCount })), { sinPreguntas: true })
  const primeraDisponible = tareas.find(({ assignment }) => assignment.state === 'disponible')?.assignment.id ?? null
  const esInvitado = Boolean(viewer?.isGuest)
  // EQC1.5 · 'Invitado' es el relleno de lib/auth-session cuando no hay nombre.
  const nombreDelInvitado = viewer?.displayName.trim()
  // BE2: dos grupos con la misma materia se distinguen («Matemática · 3.º Sec.»).
  const nombresDeGrupos = new Map(opcionesDeMaterias(classrooms.map((g) => ({ id: g.id, subjectName: g.subjectName, nivel: g.nivel, grado: g.grado }))).map((o) => [o.id, o.nombre]))
  const nombreDe = (g: StudentClassroom) => nombresDeGrupos.get(Number(g.id)) ?? g.subjectName
  // «Te invitó …» sale una vez por docente (en su primer grupo), no en cada materia.
  const primerGrupoDeCadaDocente = new Set(classrooms.filter((g, i) => classrooms.findIndex((x) => x.teacherName === g.teacherName) === i).map((g) => g.id))
  const tieneCuenta = status === 'authenticated'
  // AL3 (CLS): el repaso de hoy entra tarde entre las tareas y lo de abajo. Se
  // espera a saber si hay (pedido en paralelo) y mientras tanto se reserva el lugar.
  const enElEquipo = useEntregasEnElEquipo(viewer?.id)
  const [repasoListo, setRepasoListo] = useState(false)
  const esperaRepaso = tieneCuenta && !esInvitado && !repasoListo
  const cargando = isLoading || esperaRepaso
  // EQB33.3 · Sumarse no es de un grupo en particular: dice «curso» solo si todo lo suyo son cursos.
  const vSumarme = vocabularioDe(classrooms.length > 0 && classrooms.every((c) => c.modalidadDocente === 'curso') ? 'curso' : null)
  // Si el repaso se cuelga, a los 4 s se sigue sin él.
  useEffect(() => {
    if (!esperaRepaso) return
    const id = window.setTimeout(() => setRepasoListo(true), 4000)
    return () => window.clearTimeout(id)
  }, [esperaRepaso])
  // AG8: el alumno con cuenta siempre puede practicar el temario; el invitado, sólo si el docente no apagó la práctica de invitados.
  const puedePracticar = (classroom: StudentClassroom) =>
    classroom.status !== 'closed' &&
    vistaDelAulaParaAlumno(classroom) === 'material' &&
    (!esInvitado || !practicaInvitado?.apagados.includes(classroom.id))
  // EQB40.3 · «grupo» solo si no todos sus docentes dan de la misma forma.
  const modalidadComun = classrooms.every((c) => c.modalidadDocente === classrooms[0]?.modalidadDocente) ? classrooms[0]?.modalidadDocente : undefined
  const sinTareas = modalidadComun ? { ...T.sinTareas, detalle: SEGUN.practicarElTemario[modalidadComun] } : T.sinTareas
  // AG4: el primer paso del vacío con grupo es practicar el temario, si algún grupo lo permite.
  const grupoParaPracticar = classrooms.find(puedePracticar) ?? null
  // CD1: el plan propio es de quien tiene cuenta; mientras no se sabe quién mira (viewer sin cargar) no se ofrece, para que no parpadee.
  const conPlanPropio = Boolean(viewer) && !esInvitado
  const vacio =
    classrooms.length === 0
      ? sacada
        ? { titulo: SEGUN.sacada[sacada.modalidad ?? 'grupo'], detalle: SEGUN.sacada.detalle }
        : salio
          ? { ...T.sinGrupo, ...T.salio }
          : { ...T.sinGrupo, detalle: conPlanPropio ? T.sinGrupo.detalle : T.sinGrupo.detalleInvitado }
      : {
          esperando: PROGRAMA_PENDIENTE.sinTareas.esperando,
          // AG4: si el invitado puede practicar, el detalle lo dice (el botón está en la tarjeta de su grupo).
          invitado: grupoParaPracticar ? sinTareas : PROGRAMA_PENDIENTE.sinTareas.invitado,
          conPractica: sinTareas,
        }[mensajeSinTareas({ todosPendientes: classrooms.every((c) => c.programaPendiente), esInvitado })]

  // Las que ya no se pueden hacer van al final de la lista; si son muchas, plegadas.
  // EQD4.3: lo recién hecho o vencido queda a la vista (va antes en la lista, ver `tareas`).
  const yaCerradas = tareas.filter(({ assignment }) => assignment.state !== 'disponible' && assignment.state !== 'programada' && !seCerroHacePoco(assignment, ahora))
  const cerradas = yaCerradas.length > CERRADAS_A_LA_VISTA ? yaCerradas : []
  const abiertas = tareas.filter(({ assignment }) => assignment.state === 'disponible' || assignment.state === 'programada').length
  // LS481 · Una tarea que llega mientras la pantalla está abierta se anuncia una vez (polite); releer con lo mismo no dice nada.
  // LS481b · Se cuentan las tareas por id dentro de cada grupo: una que llega a un grupo que ya estaba es nueva; las de un grupo
  // recién sumado (unirse, el traspaso del invitado) no se anuncian como «tareas nuevas», y una que cierra mientras llega otra
  // no esconde la nueva. Con el error a la vista no hay valor (`null`): al volver la lista no se cuentan como nuevas las de antes.
  const tareasPorGrupo = isLoading || loadError ? null : classrooms.map((c) => ({ grupo: c.id, tareas: c.assignments.map((a) => a.id) }))
  const anuncioDeTareaNueva = useAnuncioDeCambio(tareasPorGrupo, {
    igual: (a, b) => JSON.stringify(a) === JSON.stringify(b),
    cambio: (antes, ahora) => {
      const conocidas = new Map(antes.map((g) => [g.grupo, new Set(g.tareas)]))
      const nuevas = ahora.reduce((total, g) => {
        const previas = conocidas.get(g.grupo)
        return previas ? total + g.tareas.filter((id) => !previas.has(id)).length : total
      }, 0)
      return nuevas > 0 ? T.tareasNuevas(nuevas) : null
    },
  })

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 ref={titulo} tabIndex={-1} className="titulo-l text-texto outline-none">{T.titulo}</h1>
        {esInvitado && (
          <p className="nota [overflow-wrap:anywhere] text-texto-suave">{T.invitado(nombreDelInvitado && nombreDelInvitado !== 'Invitado' ? nombreDelInvitado : null)}</p>
        )}
      </div>
      <Anuncio texto={anuncioDeTareaNueva} />
      <Anuncio texto={eraDeOtraPersona ? T.otraPersona : null} />
      {eraDeOtraPersona && (
        <p aria-hidden="true" className="nota rounded-lg border border-borde bg-superficie-suave px-3 py-2 text-texto">
          {T.otraPersona}
        </p>
      )}

      {viewer?.id && <EntregasSinGuardar viewerId={viewer.id} alVaciar={enfocarElTitulo} />}
      {viewer?.id && <EntregaEnElEquipo viewerId={viewer.id} sinLista={!isLoading && Boolean(loadError)} alMandarse={releerTrasMandar} />}

      {pregunta && (
        <PreguntaDelTraspaso
          className="mx-0"
          nombre={pregunta.nombre}
          par={pregunta.par}
          ocupado={confirmando}
          alConfirmar={() => {
            setConfirmando(true)
            reclamar(true)
          }}
          alNegar={() => {
            setPregunta(null)
            if (esperaTraspaso) iraMisMateriasSiCorresponde()
          }}
        />
      )}

      {/* AZ2: el invitado no tiene la barra del alumno; su progreso cuelga de acá. */}
      {!isLoading && !loadError && ((esInvitado && classrooms.length > 0) || (seFue && classrooms.length === 0)) && (
        <div>
          <Boton asChild variante="secundario">
            <Link href="/history">{PROGRESO_POR_TEMA.pantalla.ver}</Link>
          </Boton>
        </div>
      )}

      {isLoading && !loadError && (
        <div className="min-h-[60vh]">
          <p className="cuerpo-s flex items-center gap-2 text-texto-suave" role="status">
            <Cargando /> {T.cargando}
          </p>
        </div>
      )}

      {!isLoading && sinSesion && <p className="cuerpo-s rounded-lg border border-borde bg-superficie-tarjeta p-4 text-texto">{SESION_VENCIDA.sinGrupos}</p>}

      {!isLoading && loadError && !sinSesion && (
        <div className="rounded-lg border border-borde bg-superficie-tarjeta">
          <CargaFallida delAlumno que={T.queCargamos} detalle={loadError} onReintentar={load} />
        </div>
      )}

      {/* AM8: las tareas se dibujan en cuanto están; sólo el repaso y la práctica (que van debajo) esperan al repaso. */}
      {!isLoading && !loadError && (
        <section aria-label={T.titulo} className="flex flex-col gap-3">
          <Suspense fallback={null}>
            <IrALaTarea listo={!cargando} ids={tareas.map((t) => t.assignment.id)} />
            <LaTareaDelLinkNoEsta listo={!cargando} ids={tareas.map((t) => t.assignment.id)} releer={releerPorElLink} />
            <EnfocarElCodigo listo={!cargando} />
          </Suspense>
          <div>
            <h2 className="titulo-m text-texto">{T.secciones.tareas}</h2>
            <p className="cuerpo-s text-texto-suave">{T.secciones.tareasDetalle}</p>
          </div>
          {classrooms.length === 0 && inicial?.tieneMaterias && (
            <div className="flex flex-col gap-2 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-aviso-materias="">
              <p className="cuerpo font-bold text-texto">{T.conMaterias.titulo}</p>
              <p className="cuerpo-s text-texto-suave">{T.conMaterias.detalle}</p>
              <div>
                <Boton asChild variante="secundario">
                  <Link href="/autodidacta">{T.conMaterias.accion}</Link>
                </Boton>
              </div>
            </div>
          )}
          {tareas.length === 0 && vistaPrevia ? (
            // EQD8.2 · En la vista previa, en vez del vacío del alumno: dónde mira la docente una de sus tareas.
            <EstadoVacio
              nivel="h3"
              titulo={VISTA_PREVIA_SIN_TAREAS.titulo}
              detalle={VISTA_PREVIA_SIN_TAREAS.detalle}
              accion={
                <Boton asChild>
                  <Link href="/teacher?seccion=tareas">{VISTA_PREVIA_SIN_TAREAS.accion}</Link>
                </Boton>
              }
            />
          ) : tareas.length === 0 ? (
            <EstadoVacio
              nivel="h3"
              titulo={vacio.titulo}
              detalle={vacio.detalle}
              accion={
                classrooms.length === 0 ? (
                  // CD1: el alumno con cuenta arma su plan (la única acción del vacío); el invitado no tiene plan propio y escribe el código.
                  !viewer ? undefined : esInvitado ? (
                    <Boton onClick={() => document.getElementById('join-code')?.focus()}>{T.sinGrupo.accion}</Boton>
                  ) : (
                    <Boton asChild>
                      <Link href="/autodidacta">{T.sinGrupo.prepararme}</Link>
                    </Boton>
                  )
                ) : (
                  grupoParaPracticar && (
                    <Boton
                      onClick={() => {
                        // Sólo lleva a la sección y al primer «Practicar <tema>»: no abre «Elegir varios temas».
                        document.getElementById('practicar-sin-nota')?.scrollIntoView({ block: 'start' })
                        document.querySelector<HTMLElement>(`[data-practica-grupo="${grupoParaPracticar.id}"] [data-unidad-toggle], [data-practica-grupo="${grupoParaPracticar.id}"] [data-practicar-tema]`)?.focus()
                      }}
                    >
                      {T.sinTareas.accion}
                    </Boton>
                  )
                )
              }
            />
          ) : (
            <ListaDeTareas abiertas={abiertas} cerradas={cerradas.length} intentos={cerradas.map(({ assignment }) => assignment.intentosIds ?? (assignment.ultimoIntentoId ? [assignment.ultimoIntentoId] : [])).filter((ids) => ids.length > 0)}>
              {tareas.map(({ assignment, classroom }, i) => {
                // EQD6.2 · Sin saber qué espera en el equipo, no se le dice que no la entregó.
                const sinEntregar = enElEquipo !== null && !enElEquipo.has(assignment.id) && noLaEntrego(assignment, classroom.joinedAt, ahora ?? new Date())
                return (
                <TarjetaDeTarea
                  key={assignment.id}
                  asignacionId={assignment.id}
                  // EQC6.4: el borrador se busca con el dueño de la lista, no con lo que recuerda la pestaña.
                  duenioDeLaLista={viewer?.id}
                  assignment={{ ...assignment, title: nombresDeTareas[i] }}
                  materia={nombreDe(classroom)}
                  docente={classroom.teacherName}
                  principal={assignment.id === primeraDisponible}
                  abriendo={startingAssignmentId === assignment.id}
                  otraAbriendo={startingAssignmentId !== null}
                  alEmpezar={() => handleStartAssignment(assignment.id, classroom)}
                  ancla={`tarea-${assignment.id}`}
                  sinEntregar={sinEntregar}
                  extra={
                    assignment.tipo === 'diagnostico' ? (
                      // EQC6.4: sin intentos hechos no hay resultado que pedir.
                      assignment.attemptsUsed === 0 || (esInvitado && (practicaInvitado?.quedan === 0 || practicaInvitado?.apagados.includes(classroom.id))) ? undefined : (
                        <ResultadoDelDiagnostico
                          asignacionId={assignment.id}
                          classroom={classroom}
                          alGenerar={() => setPracticaInvitado((p) => (esInvitado && p ? { ...p, quedan: Math.max(0, p.quedan - 1) } : p))}
                        />
                      )
                    ) : (assignment.state === 'sin_intentos' || (sinEntregar && puedePracticar(classroom))) && !(esInvitado && practicaInvitado?.quedan === 0) ? (
                      <PracticaExtra alVerse asignacionId={assignment.id} etiqueta={T.practicarLosMismos} duenioDeLaLista={viewer?.id} />
                    ) : undefined
                  }
                />
                )
              })}
            </ListaDeTareas>
          )}
        </section>
      )}

      {esperaRepaso && !isLoading && !loadError && (
        <div className="min-h-[30vh]">
          <p className="cuerpo-s flex items-center gap-2 text-texto-suave" role="status">
            <Cargando /> {T.cargando}
          </p>
        </div>
      )}

      {/* X2: el repaso espaciado de lo que le costó (sólo con cuenta). */}
      {tieneCuenta && !esInvitado && (
        <div hidden={cargando}>
          <RepasarHoy alResolver={() => setRepasoListo(true)} />
        </div>
      )}

      {classrooms.some((c) => c.status !== 'closed') && !cargando && !loadError && (
        <section aria-labelledby="practicar-sin-nota" className="flex flex-col gap-3" data-seccion="practicar">
          <div>
            <h2 id="practicar-sin-nota" className="titulo-m text-texto">
              {T.secciones.practicar}
            </h2>
            <p className="cuerpo-s text-texto-suave">{T.secciones.practicarDetalle}</p>
            {/* AG8: el tope a la vista, sólo para el invitado. */}
            {/* EQG7 · Recién cuando ya usó alguna: antes de empezar sonaba a límite. */}
            {esInvitado && practicaInvitado && practicaInvitado.quedan < PRACTICAS_POR_DIA_DEL_INVITADO && classrooms.some(puedePracticar) && (
              <p className="cuerpo-s mt-1 font-semibold text-texto" role="status" data-tope-invitado="">
                {textoDeTope(practicaInvitado.quedan)}
              </p>
            )}
          </div>
          <ul role="list" className="flex flex-col gap-3">
            {classrooms.map((classroom) => {
              const abierto = activeId === classroom.id
              const temas = (classroom.unidadesDePractica ?? classroom.units ?? []).flatMap((u) => u.topics)
              const sinCupo = esInvitado && practicaInvitado?.quedan === 0
              return (
                <li key={classroom.id} className="rounded-lg border border-borde bg-superficie-tarjeta p-4" data-practica-grupo={classroom.id}>
                  <h3 className="cuerpo [overflow-wrap:anywhere] text-texto">{nombreDe(classroom)}</h3>
                  {primerGrupoDeCadaDocente.has(classroom.id) && <p className="nota [overflow-wrap:anywhere] text-texto-suave">{T.grupos.teInvito(classroom.teacherName)}</p>}
                  {classroom.status === 'closed' && <p className="nota mt-1 text-texto-suave">{vocabularioDe(classroom.modalidadDocente)(T.grupos.cerrado)}</p>}

                  {vistaDelAulaParaAlumno(classroom) === 'espera' ? (
                    <div className="mt-3 border-t border-borde pt-3" role="status">
                      <p className="cuerpo text-texto">{PROGRAMA_PENDIENTE.alumno.titulo}</p>
                      <p className="nota text-texto-suave">{PROGRAMA_PENDIENTE.alumno.detalle}</p>
                    </div>
                  ) : esInvitado && practicaInvitado?.apagados.includes(classroom.id) ? (
                    <p className="nota mt-3 text-texto-suave">{vocabularioDe(classroom.modalidadDocente)(PRACTICA_SIN_CUENTA.invitado.apagada)}</p>
                  ) : puedePracticar(classroom) ? (
                    temas.length === 0 ? (
                      <div className="mt-3 flex flex-col gap-3 border-t border-borde pt-3">
                        <p className="cuerpo-s text-texto-suave">{T.secciones.sinTemas}</p>
                        {tieneCuenta && !esInvitado && (
                          <div>
                            <Boton asChild variante="secundario">
                              <Link href="/practicar">{T.secciones.porMiCuenta}</Link>
                            </Boton>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="mt-3 flex flex-col gap-3 border-t border-borde pt-3">
                        {!sinCupo && (
                          <TemasPorUnidad classroom={classroom} bloqueado={armandoTema} alCambiar={setArmandoTema} />
                        )}
                        {!sinCupo && (
                          <div className={BOTONES_QUE_PARTEN}>
                            <Boton
                              variante="secundario"
                              aria-expanded={abierto}
                              aria-label={ETIQUETAS_ACCESIBLES.conContexto(abierto ? T.secciones.cerrarVariosTemas : T.secciones.variosTemas, nombreDe(classroom))}
                              onClick={() => setActiveId(abierto ? null : classroom.id)}
                            >
                              {abierto ? T.secciones.cerrarVariosTemas : T.secciones.variosTemas}
                            </Boton>
                          </div>
                        )}
                        {abierto && !sinCupo && (
                          <div className="border-t border-borde pt-4">
                            <p className="cuerpo-s mb-3 text-texto-suave">{T.grupos.practicaDetalle}</p>
                            <VariosTemas subject={classroomToSubject(classroom)} classroomId={classroom.id} nivelDelTitulo={4} />
                          </div>
                        )}
                      </div>
                    )
                  ) : null}

                  {/* El panel del docente es nominal: se dice de frente. */}
                  <p className="nota mt-3 [overflow-wrap:anywhere] text-texto-suave">{vocabularioDe(classroom.modalidadDocente)(T.grupos.queVe('\u0000', classroom.modalidadDocente === 'particular')).replace('\u0000', () => classroom.teacherName)}</p>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {/* LS157 (CLS): va al final y recién cuando terminó de cargar; si estuviera mientras carga, la lista lo empujaría hacia abajo. */}
      {!cargando && !sinSesion && (
      <section className="rounded-lg border border-borde bg-superficie-tarjeta p-4">
        <label htmlFor="join-code" className="nota mb-2 block font-semibold text-texto-suave">
          {vSumarme(classrooms.length === 0 ? SEGUN.sumarmeSinNada.etiqueta : T.sumarme.etiqueta)}
        </label>
        {/* LS452 · Un formulario: Enter en el código se une, igual que el botón (y no durante una composición de teclado). */}
        <form
          className="flex max-w-sm flex-wrap gap-2"
          onSubmit={(evento) => {
            evento.preventDefault()
            void handleJoin()
          }}
        >
          <input
            ref={campoDelCodigo}
            id="join-code"
            placeholder={T.sumarme.ejemplo}
            value={joinCode}
            aria-required="true"
            {...propsDeError('join-code', errorDelCodigo)}
            onChange={(event) => {
              setJoinCode(event.target.value.toUpperCase())
              setErrorDelCodigo(null)
            }}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            enterKeyHint="go"
            maxLength={12}
            className="h-12 min-w-[min(10rem,100%)] flex-1 rounded-md border border-borde-control bg-superficie-tarjeta px-3 text-[0.9375rem] uppercase tracking-[0.14em] text-texto placeholder:text-texto-suave"
          />
          <Boton type="submit" variante="secundario" disabled={isJoining}>
            {isJoining && <Cargando />}
            {vSumarme(classrooms.length === 0 ? SEGUN.sumarmeSinNada.boton : T.sumarme.boton)}
          </Boton>
        </form>
        {/* LS412 · Región viva siempre montada (vacía no ocupa lugar): el error entra adentro y se anuncia. */}
        <div role="status" className="empty:sr-only">
          {errorDelCodigo && (
            <p id={idDelError('join-code')} className="nota mt-2 text-flojo">
              {errorDelCodigo}
            </p>
          )}
        </div>
      </section>
      )}
    </div>
  )
}

/**
 * P3: un aviso de la campanita trae `?tarea=12`. Las tareas llegan después del
 * primer pintado, así que se busca la tarjeta cuando terminan de cargar (y
 * cada vez que cambia el parámetro), se la lleva a la vista y se la destaca.
 */
/**
 * BK7: `?codigo=1` (el enlace «Tengo un código de mi profe» de «Mis materias») lleva al campo del código:
 * cuando la pantalla terminó de cargar, se lo muestra y recibe el foco.
 */
function EnfocarElCodigo({ listo }: { listo: boolean }) {
  const pedido = useSearchParams().get('codigo')
  useEffect(() => {
    if (!listo || !pedido) return
    const campo = document.getElementById('join-code')
    if (!campo) return
    campo.scrollIntoView({ block: 'center' })
    campo.focus()
  }, [listo, pedido])
  return null
}

const escucharLaRed = (avisar: () => void) => {
  window.addEventListener('online', avisar)
  window.addEventListener('offline', avisar)
  return () => {
    window.removeEventListener('online', avisar)
    window.removeEventListener('offline', avisar)
  }
}

/** EQD8.1 · Con la lista bien cargada, releída una vez (puede ser anterior a la tarea) y con señal. */
function LaTareaDelLinkNoEsta({ ids, listo, releer }: { ids: number[]; listo: boolean; releer: () => Promise<void> }) {
  const tarea = useSearchParams().get('tarea')
  const conSenal = useSyncExternalStore(escucharLaRed, () => navigator.onLine, () => true)
  const candidata = Boolean(listo && tarea && conSenal && !ids.some((id) => String(id) === tarea))
  const pedida = useRef<string | null>(null)
  const [releida, setReleida] = useState<string | null>(null)
  useEffect(() => {
    if (!candidata || pedida.current === tarea) return
    pedida.current = tarea
    void releer().then(() => setReleida(tarea))
  }, [candidata, tarea, releer])
  const falta = candidata && releida === tarea
  return (
    <>
      <Anuncio texto={falta && T.laDelLinkNoEsta} />
      {falta && (
        <p aria-hidden="true" className="cuerpo-s rounded-lg border border-borde bg-superficie-suave p-3 text-texto">
          {T.laDelLinkNoEsta}
        </p>
      )}
    </>
  )
}

function IrALaTarea({ listo, ids }: { listo: boolean; ids: number[] }) {
  const tarea = useSearchParams().get('tarea')
  // La tarjeta puede aparecer al releer la lista.
  const esta = ids.some((id) => String(id) === tarea)
  useEffect(() => {
    if (!listo || !tarea) return
    const tarjeta = document.getElementById(`tarea-${tarea}`)
    if (!tarjeta) return
    document.querySelectorAll('[data-destacada]').forEach((el) => el.removeAttribute('data-destacada'))
    tarjeta.setAttribute('data-destacada', '')
    // EQD3.3: si está entre las cerradas, se abre el plegado y el foco va a la tarea.
    const plegado = tarjeta.closest('details')
    if (plegado) {
      plegado.open = true
      tarjeta.tabIndex = -1
      tarjeta.focus({ preventScroll: true })
    }
    tarjeta.scrollIntoView({ block: 'center' })
  }, [listo, tarea, esta])
  return null
}
