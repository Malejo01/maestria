'use client'

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { getSession } from 'next-auth/react'
import { useRefrescarSesion } from '@/hooks/use-refrescar-sesion'
import { ElegirRol } from '@/components/entrada/elegir-rol'
import {
  BajadaEntrada,
  CLASE_ENLACE_SUAVE,
  TarjetaEntrada,
  TituloEntrada,
} from '@/components/entrada/tarjeta-entrada'
import { Anuncio } from '@/components/sistema/anuncio'
import { Aparecer } from '@/components/sistema/aparecer'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { JOIN_CODE_LENGTH, isValidJoinCode, normalizeJoinCode } from '@/lib/classrooms'
import {
  almacenLocal,
  almacenSesion,
  bienvenidaDelAlumno,
  leerCodigo,
  destinoDelPrograma,
  olvidarVieneDePreparar,
  recordarVieneDePreparar,
  vieneDePreparar,
  esVueltaDePreparar,
  codigoDelLink,
} from '@/lib/codigo-del-link'
import { destinoDeLaBienvenida, olvidarPrograma, programaRecordado, recordarProgramaDeLaUrl } from '@/lib/preparar-programa'
import { almacenDelNavegador } from '@/lib/almacen-local'
import { avisarTraspasoHecho } from '@/lib/aviso-de-traspaso'
import { huboTraspasoReal, moverBorradoresDelInvitado } from '@/lib/traspaso-invitado'
import { inicioDe } from '@/lib/navegacion'
import { marcarPrimeraVezVista } from '@/lib/primera-vez'
import { recuperarRol } from '@/lib/recuperar-rol'
import type { RolGuardado } from '@/lib/session-profile-sync'
import { aUserRole, leerRolElegido, olvidarRolElegido, type RolElegido } from '@/lib/rol-elegido'
import { BIENVENIDA, ENTRADA, MODALIDAD, ONBOARDING_ALUMNO as A, PREPARAR } from '@/lib/textos'
import { leerModalidadElegida, olvidarModalidadElegida, type Modalidad } from '@/lib/modalidad'
import { guardarPerfil } from '@/lib/perfil-de-inicio'
import { TarjetasDeModalidad } from '@/components/docente/como-das-clases'

/** `rol`: falta elegirlo. `modalidad`: el docente elige cómo da clases (AC1). `alumno-N`: las tres pantallas del alumno. */
type Paso = 'leyendo' | 'rol' | 'modalidad' | 'alumno-1' | 'alumno-2' | 'alumno-3' | 'alumno-preparar' | 'guardando'

const PASOS_ALUMNO = 3

/**
 * EQB30.1 (H14) · «¿Cómo das clases?» queda en la URL (`?paso=modalidad`): el rol todavía no está guardado en el servidor y al
 * recargar se volvía a «¿Cómo entrás?». Usa el historial del navegador, sin navegar.
 * EQC1.1: lo mismo con las tres pantallas del alumno (`?paso=alumno-N`). El código no va a la URL.
 */
const PASOS_DEL_ALUMNO_EN_LA_URL = ['alumno-1', 'alumno-2', 'alumno-3'] as const

function pasoDelAlumno(paso: string | null) {
  return PASOS_DEL_ALUMNO_EN_LA_URL.find((p) => p === paso)
}

/** EQC1.1 · Lo que dice el servidor de un código que no sirve; con cualquier otra respuesta se sigue y avisa la pantalla del grupo. */
const CODIGO_RECHAZADO = [400, 403, 404]

/** EQC1.1 · El motivo por el que el código no sirve, o null para seguir. Solo lee. Se corta con `salida` o a los 8 s. */
async function motivoDeRechazo(codigo: string, salida: AbortSignal): Promise<string | null> {
  // A mano y no con AbortSignal.any: en los navegadores que no la tienen, la consulta se salteaba entera.
  const corte = new AbortController()
  const cortar = () => corte.abort()
  salida.addEventListener('abort', cortar)
  const reloj = setTimeout(cortar, 8000)
  try {
    const res = await fetch(`/api/classrooms/join?code=${codigo}`, { signal: corte.signal })
    if (!CODIGO_RECHAZADO.includes(res.status)) return null
    const cuerpo = (await res.json().catch(() => null)) as { error?: string } | null
    return cuerpo?.error ?? A.grupo.noSirve
  } catch {
    return null
  } finally {
    clearTimeout(reloj)
    salida.removeEventListener('abort', cortar)
  }
}

/** EQD8.1 · true solo si el servidor confirmó que movió algo del invitado. Con tope: la bienvenida no espera de más. */
function traspasarLoDeInvitado(): Promise<boolean> {
  return fetch('/api/student/guest/claim', { method: 'POST', signal: AbortSignal.timeout(8000) })
    .then(async (res) => {
      if (!res.ok) return false
      const data = await res.json()
      moverBorradoresDelInvitado(data)
      return huboTraspasoReal(data)
    })
    .catch(() => false)
}

/** EQC1.1 · Cuánto se espera la sesión antes de mostrar la bienvenida igual. */
const TOPE_DE_SESION_MS = 3000

function pasoDeLaUrl(): string | null {
  return new URLSearchParams(window.location.search).get('paso')
}

function anotarPasoEnLaUrl(paso: string | null): void {
  const url = new URL(window.location.href)
  if (url.searchParams.get('paso') === paso) return
  if (paso) url.searchParams.set('paso', paso)
  else url.searchParams.delete('paso')
  window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
}

/** CD1 · Marca la «primera vez» del alumno como vista (lo único que hace falta es su id; sin él, no pasa nada). */
async function marcarPrimerosPasosVistos(): Promise<void> {
  try {
    // Con tope: si la lectura se cuelga, el guardado no espera de más.
    const res = await fetch('/api/student/viewer', { signal: AbortSignal.timeout(3000) })
    const viewer = res.ok ? ((await res.json()) as { id?: string }) : null
    if (viewer?.id) marcarPrimeraVezVista(almacenDelNavegador(), viewer.id)
  } catch {
    // Sin saber quién es, el diálogo aparece como siempre: mejor repetir la guía que fallar al guardar.
    console.warn('[bienvenida] No se pudo marcar «Primeros pasos» como visto.')
  }
}

/** EQE1.1 · El rol que tiene la base. Si no se puede leer, la bienvenida sigue como siempre. */
async function perfilGuardado(): Promise<RolGuardado | null> {
  try {
    const res = await fetch('/api/user/profile', { signal: AbortSignal.timeout(3000) })
    return res.ok ? (((await res.json()) as { profile?: RolGuardado }).profile ?? null) : null
  } catch {
    return null
  }
}

/** LS168 · «Viene de /preparar»: la marca del navegador, o (sin ella) estar en la URL de vuelta de /preparar. */
function vieneDePrepararAhora(): boolean {
  return vieneDePreparar(almacenLocal()) || (typeof window !== 'undefined' && esVueltaDePreparar(window.location.pathname))
}

/**
 * Lo que falta antes de dejar entrar a una cuenta recién creada.
 *
 * Si la persona ya eligió su rol en la entrada (lib/rol-elegido.ts), acá NO se
 * le vuelve a preguntar. El docente pasa de largo: su onboarding son los
 * cuatro hitos del panel. El alumno ve tres pantallas y nada más:
 *
 *   1. qué es esto,
 *   2. cómo se entra a un grupo (y puede entrar ahí mismo),
 *   3. dónde ve lo que le mandaron.
 *
 * Antes este lugar le preguntaba al alumno el nivel y el año. Salieron: eran
 * dos pantallas de formulario antes de ver nada, tenían un "saltar por ahora",
 * y Practicar ya los pregunta cuando hacen falta.
 *
 * El rol se guarda recién al terminar la tercera pantalla. Quien cierra a
 * mitad de camino las vuelve a ver la próxima vez: no hay un "ya lo vio" que
 * pueda quedar marcado sin que lo haya visto.
 */
export function Bienvenida({ onComplete }: { onComplete?: () => void }) {
  const actualizarSesion = useRefrescarSesion()
  const router = useRouter()
  const idCodigo = useId()
  const [paso, setPaso] = useState<Paso>('leyendo')
  const [error, setError] = useState<string | null>(null)
  const [codigo, setCodigo] = useState('')
  const [codigoIncompleto, setCodigoIncompleto] = useState(false)
  const [codigoRechazado, setCodigoRechazado] = useState<string | null>(null)
  const [buscando, setBuscando] = useState(false)
  /** La consulta del código en curso: frena el doble toque y se cancela al salir de la pantalla. */
  const busqueda = useRef<AbortController | null>(null)
  const campo = useRef<HTMLInputElement>(null)
  /** EQC1.1: con un guardado en curso o hecho, la respuesta tardía de la sesión ya no interrumpe. */
  const guardoAca = useRef(false)
  const montada = useRef(false)
  /** null: todavía no se sabe. Se pregunta desde la primera pantalla (C692). */
  const [yaEstaEnUnGrupo, setYaEstaEnUnGrupo] = useState<boolean | null>(null)
  /** EQD8.1 · El servidor confirmó que lo que hizo como invitado pasó a su cuenta. */
  const [traspasado, setTraspasado] = useState(false)
  const traspaso = useRef<Promise<void> | null>(null)
  const arranco = useRef(false)
  /** CD1 · A dónde iba el alumno al fallar el guardado: el reintento de «Ir a mis tareas» no lo pierde. */
  const destinoPendiente = useRef<string | undefined>(undefined)
  const cuerpo = useRef<HTMLDivElement>(null)

  const guardar = useCallback(
    async (rol: RolElegido, despues?: string, modalidad?: Modalidad, alGuardar?: () => void) => {
      guardoAca.current = true
      setPaso('guardando')
      setError(null)
      destinoPendiente.current = despues
      try {
        const res = await fetch('/api/user/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          // AC1: el docente guarda también cómo da clases (sin la 050 se ignora).
          body: JSON.stringify(modalidad ? { role: aUserRole(rol), modalidad } : { role: aUserRole(rol) }),
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        alGuardar?.()
        // CD1: un solo recorrido. Quien pasó por estas pantallas no ve después el diálogo «Primeros pasos» de /aulas.
        // A propósito también para quien entra con código: ya vio la intro de la entrada (decisión del consejo, C28).
        if (rol === 'alumno') await marcarPrimerosPasosVistos()

        olvidarRolElegido()
        olvidarModalidadElegida()
        olvidarVieneDePreparar(almacenLocal())
        olvidarPrograma(almacenLocal())
        anotarPasoEnLaUrl(null)
        // Refresca el JWT: rol e isOnboarded viajan cacheados ahí.
        await actualizarSesion()
        if (despues) {
          // EQC1.1: la bienvenida no queda en el historial: «Atrás» no vuelve a ella.
          router.replace(despues)
          return
        }
        router.refresh()
        onComplete?.()
      } catch {
        guardoAca.current = false
        setError(BIENVENIDA.noSeGuardo)
        setPaso(rol === 'alumno' ? (vieneDePrepararAhora() ? 'alumno-preparar' : 'alumno-3') : 'rol')
      }
    },
    [actualizarSesion, onComplete, router],
  )

  /** BI7c · A dónde va quien viene de /preparar (el programa del link o su formulario), con su código. */
  const entrarAPrepararse = useCallback(() => {
    const codigo = leerCodigo(almacenSesion(), almacenLocal()) ?? codigoDelLink(new URLSearchParams(window.location.search).get('codigo'))
    void guardar('alumno', destinoDeLaBienvenida(programaRecordado(almacenLocal()), codigo, destinoDelPrograma(codigo)))
  }, [guardar])

  const elegirRol = useCallback(
    (rol: RolElegido) => {
      if (rol === 'docente') {
        // AC1: si la modalidad vino del link (portada, /profes) no se pregunta.
        const modalidad = leerModalidadElegida()
        if (modalidad) void guardar(rol, undefined, modalidad)
        else setPaso('modalidad')
      } else {
        // BI7c: quien viene de /preparar no tiene profe ni grupo: una sola pantalla.
        const viene = bienvenidaDelAlumno(vieneDePrepararAhora()) === 'preparar'
        setPaso(viene ? 'alumno-preparar' : 'alumno-1')
      }
    },
    [guardar],
  )

  useEffect(() => {
    montada.current = true
    return () => {
      montada.current = false
    }
  }, [])

  // EQC1.1: antes de mostrar o guardar nada se mira la sesión (solo la lee, no refresca el JWT): una copia vieja de
  // esta pantalla, un `?paso=` o un rol recordado no pueden pisar el rol ya guardado. Recién después, el paso.
  useEffect(() => {
    if (arranco.current) return
    arranco.current = true
    // L58 (C691): el programa del link, antes de que nada cambie la URL.
    if (recordarProgramaDeLaUrl(almacenLocal(), window.location.pathname, window.location.search)) recordarVieneDePreparar(almacenLocal())
    let seguido = false
    const seguir = (sinRespuesta = false) => {
      if (seguido || !montada.current) return
      seguido = true
      // El rol elegido en la entrada vive en localStorage, que el servidor no ve: se lee una vez.
      const elegido = leerRolElegido()
      const enUrl = pasoDeLaUrl()
      const delAlumno = elegido !== 'docente' && !vieneDePrepararAhora() ? pasoDelAlumno(enUrl) : undefined
      if (delAlumno) setPaso(delAlumno)
      // Sin saber si ya tiene rol no se guarda solo: con la modalidad recordada, se pregunta y se espera el toque.
      else if (elegido === 'docente' && sinRespuesta) setPaso('modalidad')
      // ux67: ya eligió «alumno» y viene de /preparar: no hay nada que preguntarle, va directo al formulario.
      else if (elegido === 'alumno' && !sinRespuesta && vieneDePrepararAhora()) entrarAPrepararse()
      else if (elegido) elegirRol(elegido)
      else if (vieneDePrepararAhora()) setPaso('alumno-preparar')
      else if (enUrl === 'modalidad') setPaso('modalidad')
      else setPaso('rol')
    }
    const tope = setTimeout(() => seguir(true), TOPE_DE_SESION_MS)
    void getSession()
      .catch(() => null)
      .then(async (sesion) => {
        const rol = sesion?.user?.isOnboarded ? sesion.user.role : null
        if (!rol) {
          // EQE1.1 · La sesión puede haber quedado vieja con el rol ya guardado en la base: ahí no se pregunta de nuevo.
          const perfil = sesion?.user ? await perfilGuardado() : null
          clearTimeout(tope)
          const refrescar = () => {
            // Si el tope ya mostró la pregunta, se saca antes de que la toquen; si el refresco falla, `seguir` la repone.
            seguido = false
            setPaso('leyendo')
            return actualizarSesion()
          }
          if (montada.current && !guardoAca.current && (await recuperarRol(perfil, sesion?.user, refrescar))) return
          seguir()
          return
        }
        clearTimeout(tope)
        // También si llega después del tope: la pantalla ya a la vista se saca antes de que la toquen.
        if (!montada.current || guardoAca.current) return
        seguido = true
        setPaso('leyendo')
        anotarPasoEnLaUrl(null)
        if (onComplete) onComplete()
        else router.replace(inicioDe({ rol, esInvitado: false }) ?? '/')
      })
  }, [actualizarSesion, elegirRol, entrarAPrepararse, onComplete, router])

  // Los pasos que sobreviven a una recarga quedan en la URL; al salir de ellos se sacan.
  useEffect(() => {
    if (paso === 'leyendo' || paso === 'guardando') return
    anotarPasoEnLaUrl(paso === 'modalidad' ? paso : (pasoDelAlumno(paso) ?? null))
  }, [paso])

  // EQC1.1: al salir de la pantalla del código, la consulta en curso ya no vale.
  useEffect(() => {
    if (paso !== 'alumno-2') return
    return () => {
      busqueda.current?.abort()
      busqueda.current = null
      setBuscando(false)
    }
  }, [paso])

  // Quien llegó por el link de su profe ya está adentro de un grupo: la
  // segunda pantalla no le pide un código que no necesita.
  useEffect(() => {
    if ((paso !== 'alumno-1' && paso !== 'alumno-2') || yaEstaEnUnGrupo !== null) return
    let vigente = true
    // EQD8.1 · Quien fue invitado en este navegador: primero sus cosas pasan a la cuenta, y recién entonces se miran los grupos.
    pasarLoDeInvitado()
      .then(() => fetch('/api/student/classrooms'))
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (vigente) setYaEstaEnUnGrupo(Array.isArray(data?.classrooms) && data.classrooms.length > 0)
      })
      .catch(() => {
        if (vigente) setYaEstaEnUnGrupo(false)
      })
    return () => {
      vigente = false
    }
  }, [paso, yaEstaEnUnGrupo])

  // AQ4: al pasar de una pantalla a otra el botón que se tocó desaparece y el foco se perdía en el body:
  // se lleva al título de la pantalla nueva (también para un lector de pantalla). No en la primera lectura.
  const pasoAnterior = useRef<Paso>('leyendo')
  useEffect(() => {
    const anterior = pasoAnterior.current
    pasoAnterior.current = paso
    if (paso === 'leyendo' || paso === 'guardando' || anterior === 'leyendo') return
    // En el primer paso, saber si ya tiene grupo cambia los botones, no la pantalla.
    if (anterior === paso && paso === 'alumno-1') return
    const titulo = cuerpo.current?.querySelector('h1')
    if (!titulo) return
    titulo.setAttribute('tabindex', '-1')
    titulo.classList.add('outline-none')
    titulo.focus()
  }, [paso, yaEstaEnUnGrupo])

  async function entrarConCodigo(evento: FormEvent) {
    evento.preventDefault()
    if (busqueda.current) return
    if (!isValidJoinCode(codigo)) {
      setCodigoIncompleto(true)
      return
    }
    const limpio = normalizeJoinCode(codigo)
    const control = new AbortController()
    busqueda.current = control
    setBuscando(true)
    setCodigoRechazado(null)
    // EQC1.1: se consulta antes de guardar el rol: un código que no existe no termina la bienvenida.
    const rechazo = await motivoDeRechazo(limpio, control.signal)
    if (control.signal.aborted) return
    busqueda.current = null
    setBuscando(false)
    if (rechazo) {
      setCodigoRechazado(rechazo)
      campo.current?.focus()
      return
    }
    // Guarda el rol y sigue en la pantalla del grupo, que es la que sabe sumarlo.
    void guardar('alumno', `/aula/${limpio}`)
  }

  // L58: lo que hizo como invitado pasa a la cuenta, una sola vez.
  function pasarLoDeInvitado() {
    // EQD8.1 · Nunca con `confirmado`: si el servidor pregunta de quién es (409) o falla, se sigue, y «Mis tareas» lo reintenta.
    traspaso.current ??= traspasarLoDeInvitado().then((paso) => {
      if (!paso) return
      // EQD8.4: «Mis tareas», debajo, tiene la lista de antes.
      avisarTraspasoHecho()
      if (montada.current) setTraspasado(true)
    })
    return traspaso.current
  }

  /** C692 · «Me preparo solo» desde el primer paso: antes de guardar pasa lo del invitado, como en la segunda pantalla. */
  async function prepararmeSolo() {
    guardoAca.current = true
    setPaso('guardando')
    await pasarLoDeInvitado()
    await guardar('alumno', '/autodidacta')
  }

  const errorDelCodigo = codigoIncompleto ? A.grupo.incompleto(JOIN_CODE_LENGTH) : codigoRechazado

  const numero = paso === 'alumno-1' ? 1 : paso === 'alumno-2' ? 2 : 3
  const contador = (
    <p className="etiqueta mb-3 uppercase text-texto-suave" aria-live="polite">
      {A.paso(numero, PASOS_ALUMNO)}
    </p>
  )
  const volver = (a: Paso) => (
    <button type="button" className={CLASE_ENLACE_SUAVE} onClick={() => {
        destinoPendiente.current = undefined
        // EQB30.2b · Volver al selector olvida el rol que venía de la entrada: al recargar no cae donde estaba.
        if (a === 'rol') olvidarRolElegido()
        setPaso(a)
      }}
    >
      {A.volver}
    </button>
  )

  return (
    <TarjetaEntrada>
      <div ref={cuerpo}>
      {(paso === 'leyendo' || paso === 'guardando') && (
        <p className="cuerpo-s flex items-center gap-2 text-texto-suave" role="status">
          <Cargando />
          {BIENVENIDA.guardando}
        </p>
      )}

      {paso === 'rol' && (
        <Aparecer key="rol">
          <TituloEntrada>{ENTRADA.titulo}</TituloEntrada>
          <BajadaEntrada>{ENTRADA.bajada}</BajadaEntrada>
          <ElegirRol onElegir={elegirRol} />
          {error && (
            <p className="nota mt-3 text-flojo" role="alert">
              {error}
            </p>
          )}
        </Aparecer>
      )}

      {paso === 'modalidad' && (
        <Aparecer key="modalidad">
          <TituloEntrada>{MODALIDAD.pregunta}</TituloEntrada>
          <BajadaEntrada className="cuerpo-s">{MODALIDAD.preguntaDetalle}</BajadaEntrada>
          <TarjetasDeModalidad
            elegida={null}
            onElegir={(m, dos) => {
              // BJ1: «Las dos» = modalidad curso + perfil de inicio «ambos» (sólo cambia la vista).
              // Se guarda recién cuando el PATCH salió bien (revisor de BJ1).
              void guardar('docente', undefined, m, dos ? () => guardarPerfil('ambos') : undefined)
            }}
          />
          {error && (
            <p className="nota mt-3 text-flojo" role="alert">
              {error}
            </p>
          )}
          {/* EQB30.1b: la salida de quien tocó «Soy docente» por error (al recargar se queda acá). */}
          <div className="mt-1">{volver('rol')}</div>
        </Aparecer>
      )}

      {paso === 'alumno-preparar' && (
        <Aparecer key="alumno-preparar">
          <TituloEntrada>{PREPARAR.bienvenida.titulo}</TituloEntrada>
          <BajadaEntrada className="cuerpo-s">{programaRecordado(almacenLocal()) ? PREPARAR.bienvenida.detalleConPrograma : PREPARAR.bienvenida.detalle}</BajadaEntrada>
          <Boton ancho onClick={entrarAPrepararse}>
            {PREPARAR.bienvenida.boton}
          </Boton>
          {error && (
            <p className="nota mt-3 text-flojo" role="alert">
              {error}
            </p>
          )}
        </Aparecer>
      )}

      {paso === 'alumno-1' && (
        <Aparecer key="alumno-1">
          {contador}
          <TituloEntrada>{A.queEs.titulo}</TituloEntrada>
          <BajadaEntrada className="cuerpo-s">{A.queEs.detalle}</BajadaEntrada>
          {/* C692: con el link de su profe no se le ofrece prepararse solo. Quien ya está en un grupo sigue, o se prepara solo. */}
          {leerCodigo(almacenSesion(), almacenLocal()) ?? codigoDelLink(new URLSearchParams(window.location.search).get('codigo')) ? (
            <Boton ancho onClick={() => setPaso('alumno-2')}>
              {A.seguir}
            </Boton>
          ) : (
            <>
              <Boton ancho variante={yaEstaEnUnGrupo ? 'principal' : 'secundario'} onClick={() => setPaso('alumno-2')}>
                {yaEstaEnUnGrupo ? A.seguir : A.conCodigo}
              </Boton>
              <Boton ancho variante="secundario" className="mt-2" onClick={() => void prepararmeSolo()}>
                {A.mePreparo}
              </Boton>
              {!yaEstaEnUnGrupo && (
                <button
                  type="button"
                  className={`${CLASE_ENLACE_SUAVE} mt-1`}
                  onClick={() => {
                    destinoPendiente.current = undefined
                    setPaso('alumno-3')
                  }}
                >
                  {A.grupo.codigoDespues}
                </button>
              )}
            </>
          )}
          {/* EQC1.1: la salida de quien tocó «Soy alumno» por error (al recargar se queda en este paso). */}
          <div className="mt-1">{volver('rol')}</div>
        </Aparecer>
      )}

      {paso === 'alumno-2' && (
        <Aparecer key="alumno-2">
          {contador}
          {traspasado && (
            <p aria-hidden="true" className="nota mb-3 rounded-lg border border-borde bg-superficie-suave px-3 py-2 text-texto">
              {A.traspasado}
            </p>
          )}
          {yaEstaEnUnGrupo === null ? (
            <p className="cuerpo-s flex items-center gap-2 text-texto-suave" role="status">
              <Cargando />
              <span className="sr-only">{BIENVENIDA.guardando}</span>
            </p>
          ) : yaEstaEnUnGrupo ? (
            <>
              <TituloEntrada>{A.grupo.yaEstas.titulo}</TituloEntrada>
              <BajadaEntrada className="cuerpo-s">{A.grupo.yaEstas.detalle}</BajadaEntrada>
              <Boton ancho onClick={() => setPaso('alumno-3')}>
                {A.seguir}
              </Boton>
            </>
          ) : (
            <>
              <TituloEntrada>{A.grupo.titulo}</TituloEntrada>
              <BajadaEntrada className="cuerpo-s">{A.grupo.detalle}</BajadaEntrada>
              <form onSubmit={entrarConCodigo} noValidate>
                <label htmlFor={idCodigo} className="nota mb-2 block font-semibold text-texto-suave">
                  {A.grupo.etiqueta}
                </label>
                <input
                  ref={campo}
                  id={idCodigo}
                  readOnly={buscando}
                  type="text"
                  value={codigo}
                  onChange={(evento) => {
                    setCodigo(normalizeJoinCode(evento.target.value).slice(0, JOIN_CODE_LENGTH))
                    setCodigoIncompleto(false)
                    setCodigoRechazado(null)
                  }}
                  placeholder={A.grupo.ejemplo}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  enterKeyHint="go"
                  aria-invalid={Boolean(errorDelCodigo)}
                  aria-describedby={errorDelCodigo ? `${idCodigo}-error` : undefined}
                  className="mb-3 h-12 w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 text-[0.9375rem] uppercase tracking-[0.14em] text-texto placeholder:text-texto-suave"
                />
                {/* La misma región anuncia la búsqueda; a la vista ya la dice el botón. */}
                <p id={`${idCodigo}-error`} role="status" className={`nota -mt-1 mb-3 text-flojo empty:sr-only${buscando ? ' sr-only' : ''}`}>
                  {errorDelCodigo ?? (buscando ? A.grupo.buscando : '')}
                </p>
                {/* Con un código escrito, entrar es lo principal; sin código, seguir. */}
                {/* aria-disabled y no disabled: el botón no pierde el foco mientras busca. */}
                <Boton type="submit" ancho variante={codigo ? 'principal' : 'secundario'} aria-disabled={buscando}>
                  {buscando ? (
                    <>
                      <Cargando />
                      {A.grupo.buscando}
                    </>
                  ) : (
                    A.grupo.entrar
                  )}
                </Boton>
              </form>
              <Boton
                ancho
                className="mt-2"
                variante={codigo ? 'secundario' : 'principal'}
                onClick={() => void guardar('alumno', '/autodidacta')}
              >
                {A.grupo.sinCodigo}
              </Boton>
              <button
                type="button"
                className={`${CLASE_ENLACE_SUAVE} mt-1`}
                onClick={() => {
                  destinoPendiente.current = undefined
                  setPaso('alumno-3')
                }}
              >
                {A.grupo.codigoDespues}
              </button>
            </>
          )}
          <div className="mt-1">{volver('alumno-1')}</div>
        </Aparecer>
      )}

      {paso === 'alumno-3' && (
        <Aparecer key="alumno-3">
          {contador}
          <TituloEntrada>{A.tareas.titulo}</TituloEntrada>
          <BajadaEntrada className="cuerpo-s">{A.tareas.detalle}</BajadaEntrada>
          <Boton ancho onClick={() => guardar('alumno', destinoPendiente.current)}>
            {A.tareas.boton}
          </Boton>
          {error && (
            <p className="nota mt-3 text-flojo" role="alert">
              {error}
            </p>
          )}
          <div className="mt-1">{volver('alumno-2')}</div>
        </Aparecer>
      )}
      </div>
      <Anuncio texto={traspasado && paso === 'alumno-2' && A.traspasado} />
    </TarjetaEntrada>
  )
}
