'use client'

import { Cargando } from '@/components/sistema/cargando'


import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { useEntrarConGoogle } from '@/hooks/use-entrar-con-google'
import { LegalNotice } from '@/components/legal-notice'
import {
  BajadaEntrada,
  CLASE_ENLACE_ENTRADA,
  Separador,
  TarjetaEntrada,
  TituloEntrada,
} from '@/components/entrada/tarjeta-entrada'
import { Boton } from '@/components/sistema/boton'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { colaDeGuardadoPara } from '@/hooks/use-pendientes-de-guardado'
import { olvidarRechazo } from '@/lib/entregas-rechazadas'
import { listarPendientes, type ColaDeGuardado } from '@/lib/guardado-pendiente'
import { CampoCodigo } from '@/components/entrada/campo-codigo'
import { isValidJoinCode, normalizeJoinCode } from '@/lib/classrooms'
import { almacenLocal, olvidarVieneDePreparar } from '@/lib/codigo-del-link'
import { useAppStore } from '@/lib/store'
import { guardarRolElegido, leerRolElegido, olvidarRolElegido } from '@/lib/rol-elegido'
import { useRefrescarSesion } from '@/hooks/use-refrescar-sesion'
import { textoDelError } from '@/lib/mensaje-de-error'
import { ENTRADA, GRUPO, INGRESO, GRUPO_DE_CURSO, GRUPO_PARTICULAR, NOMBRE_REPETIDO, OTRA_PERSONA, vocabularioDe } from '@/lib/textos'
import type { ResultadoVistaDelGrupo, VistaDelGrupo } from '@/lib/vista-del-grupo-server'

interface ClassroomPreview {
  id: number
  name: string
  subject_name: string
  nivel: string | null
  grado: string | null
  teacher_name: string
  modalidad?: string | null
}

/** EQC1.7 · El primitivo no parte el texto: un nombre largo se cortaba de los dos lados a 390 px. */
const PARTE_EN_RENGLONES = 'whitespace-normal [overflow-wrap:anywhere]'

type QuienEntra = NonNullable<VistaDelGrupo['viewer']>

/** Lo que se espera a que salga lo pendiente antes de decir que no se pudo. */
const ESPERA_DEL_ENVIO_MS = 10_000
/** EQC7.3 · Se cambió de persona: tras recargar, el foco va al nombre. */
const ENFOCAR_EL_NOMBRE = 'maestria:enfocar-nombre'

type Envio = 'listo' | 'sin-enviar' | 'de-otra-cuenta'

/** EQC6.1 · Manda ya lo que quedó sin enviar de esta persona y dice cómo terminó. */
function enviarLoPendiente(cola: ColaDeGuardado, viewerId: string): Promise<Envio> {
  const quedan = () => listarPendientes(window.localStorage, viewerId)
  const ids = quedan().map((p) => p.clientAttemptId)
  if (ids.length === 0) return Promise.resolve('listo')
  return new Promise((resolve) => {
    const terminar = () => {
      clearTimeout(tope)
      desuscribir()
      // El servidor dice que ahora está otra persona: la pantalla es vieja.
      if (ids.some((id) => cola.estado(id)?.tipo === 'de-otra-cuenta')) return resolve('de-otra-cuenta')
      resolve(quedan().length > 0 ? 'sin-enviar' : 'listo')
    }
    const desuscribir = cola.suscribir(() => {
      // Terminó la vuelta: no queda ninguno, o ninguno de los que quedan sigue en camino.
      if (quedan().every((p) => (cola.estado(p.clientAttemptId)?.tipo ?? 'guardando') !== 'guardando')) terminar()
    })
    const tope = setTimeout(terminar, ESPERA_DEL_ENVIO_MS)
    cola.reintentarTodos()
  })
}

/** EQF7 · El mensaje para pedirle el link personal a su profe, listo para pegar. */
function CopiarElPedido({ mensaje }: { mensaje: string }) {
  const [estado, setEstado] = useState<'nada' | 'copiado' | 'fallo'>('nada')
  const T = NOMBRE_REPETIDO.alumno
  return (
    <>
      <Boton
        ancho
        variante="secundario"
        className="mt-3"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(mensaje)
            setEstado('copiado')
          } catch {
            setEstado('fallo')
          }
        }}
      >
        {T.copiarPedido}
      </Boton>
      <p role="status" className="nota mt-2 text-texto-suave empty:sr-only">
        {estado === 'copiado' ? T.copiado : estado === 'fallo' ? T.noSeCopio : ''}
      </p>
    </>
  )
}

/**
 * EQC6.1 · Un celular, dos alumnos: «¿No sos Ana? Entrar con otro nombre». Primero sale lo que Ana no llegó a enviar;
 * después se borra su cookie (no sus datos) y lo que el aparato recuerda sin decir de quién es, y la página se carga de cero.
 */
function EntrarConOtroNombre({ quien, codigo, v }: { quien: QuienEntra; codigo: string; v: (texto: string) => string }) {
  const { id, displayName: nombre, sinGrupo } = quien
  const [abierto, setAbierto] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const enCurso = useRef(false)
  /** Los rechazos que ya se le dijeron. */
  const avisados = useRef(new Set<string>())
  /** EQC11.1 · Los que el diálogo nombró (de varios, uno por vez). */
  const mostrados = useRef(new Set<string>())

  // Carga completa: nada de la persona anterior queda en memoria.
  const recargar = () => window.location.replace(`/aula/${codigo}`)

  async function cambiar() {
    if (enCurso.current) return
    enCurso.current = true
    setOcupado(true)
    setError(null)
    // Si sale bien no se llama: queda ocupado hasta que la página se recarga.
    const quedarse = (motivo: string) => {
      enCurso.current = false
      setOcupado(false)
      setError(motivo)
    }
    try {
      const cola = colaDeGuardadoPara(id)
      const envio = await enviarLoPendiente(cola, id)
      if (envio === 'de-otra-cuenta') return recargar()
      // Un rechazo definitivo (403) sale de la cola sin guardarse, ahora o en un reintento de fondo: se dice antes que nada.
      const nuevos = cola.rechazados().filter((r) => !avisados.current.has(r.id))
      if (nuevos.length > 0) {
        for (const r of nuevos) avisados.current.add(r.id)
        mostrados.current.add(nuevos[0].id)
        return quedarse(OTRA_PERSONA.rechazado(nombre, nuevos[0].mensaje))
      }
      if (envio === 'sin-enviar') return quedarse(OTRA_PERSONA.sinEnviar(nombre))
      // El id que muestra esta pantalla: si ahora está otra persona, el servidor no le cierra la sesión.
      const respuesta = await fetch('/api/student/guest/salir', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) })
      if (respuesta.status === 409) return recargar()
      if (!respuesta.ok) return quedarse(OTRA_PERSONA.noSePudo)
      olvidarRolElegido()
      // EQC6.6: se relee antes (otra pestaña pudo sumar temas) y quedan los que tienen dueño: la persona anterior los sube cuando vuelva.
      try {
        void useAppStore.persist.rehydrate()
        useAppStore.getState().olvidarAQuienEstaba()
      } catch {
        // Sin almacén no hay nada que limpiar.
      }
      // Quién mira, avisos, recorrido: todo lo de esta pestaña era de la persona anterior.
      window.sessionStorage.clear()
      window.sessionStorage.setItem(ENFOCAR_EL_NOMBRE, '1')
      recargar()
    } catch {
      quedarse(OTRA_PERSONA.noSePudo)
    }
  }

  return (
    <>
      <button
        type="button"
        className={`${CLASE_ENLACE_ENTRADA} mt-3 text-left [overflow-wrap:anywhere]`}
        onClick={() => {
          setError(null)
          setAbierto(true)
        }}
      >
        {OTRA_PERSONA.enlace(nombre)}
      </button>
      <ConfirmarAccion
        abierto={abierto}
        titulo={OTRA_PERSONA.titulo(nombre)}
        detalle={v(sinGrupo ? OTRA_PERSONA.detalleSinGrupo(nombre) : OTRA_PERSONA.detalle(nombre))}
        textoConfirmar={OTRA_PERSONA.seguir}
        textoCancelar={OTRA_PERSONA.volver(nombre)}
        textoOcupado={OTRA_PERSONA.cambiando}
        ocupado={ocupado}
        error={error}
        confirmarComo="principal"
        alConfirmar={() => void cambiar()}
        alCancelar={() => {
          // EQC11.1: «Volver, soy {nombre}» después de leer el rechazo: ya lo sabe, Mis tareas no lo repite.
          // Si en cambio entra con otro nombre, queda para cuando vuelva.
          try {
            for (const rechazado of mostrados.current) olvidarRechazo(window.localStorage, id, rechazado)
          } catch {
            // Sin almacén no hay aviso que olvidar: el diálogo se cierra igual.
          }
          setAbierto(false)
        }}
      />
    </>
  )
}

/**
 * La pantalla de quien llegó por un link de grupo o escribió un código.
 *
 * Acá NO se pregunta el rol: quien llega por una invitación es alumno, y
 * preguntárselo sería hacerle una pregunta cuya respuesta ya tenemos. Arriba va
 * quién lo invitó, y abajo un solo camino recomendado: entrar con el nombre,
 * sin cuenta. Google queda como salida secundaria para quien ya tiene cuenta.
 *
 * Vive fuera del caparazón de la app a propósito: un alumno que llega desde un
 * link pegado en un grupo de WhatsApp tiene que caer en una pantalla enfocada.
 */
export function LinkDeGrupo({ codigo, inicial }: { codigo: string; inicial?: ResultadoVistaDelGrupo }) {
  const router = useRouter()
  const { data: session, status } = useSession()
  const refrescarSesion = useRefrescarSesion()
  const idNombre = useId()

  const code = normalizeJoinCode(codigo)
  const codigoValido = isValidJoinCode(code)

  // AM8: con la vista que leyó el servidor, la pantalla llega dibujada: no hay «Buscando el grupo…».
  const vistaDelServidor = inicial?.ok ? inicial.vista : null
  const [preview, setPreview] = useState<ClassroomPreview | null>(vistaDelServidor?.classroom ?? null)
  const [quienEntra, setQuienEntra] = useState<QuienEntra | null>(vistaDelServidor?.viewer ?? null)
  const [yaEsta, setYaEsta] = useState(vistaDelServidor?.yaEsta ?? false)
  const [esSuyo, setEsSuyo] = useState(vistaDelServidor?.esSuyo ?? false)
  const [error, setError] = useState<string | null>(
    !codigoValido ? GRUPO.codigoInvalido : inicial && !inicial.ok ? inicial.error : null,
  )
  // LS35b · La pista «revisá el código» se decide por la causa, no por el texto del error: un código de largo incorrecto
  // o un 404 del servidor. Un grupo cerrado (403) o una falla (500) no son «mal escrito».
  const [revisarCodigo, setRevisarCodigo] = useState(!codigoValido || (inicial !== undefined && !inicial.ok && inicial.status === 404))
  const [isLoading, setIsLoading] = useState(codigoValido && !inicial)
  // EQD8.1: lo dice el servidor, solo de quien está mirando.
  const [eraParte, setEraParte] = useState(Boolean(inicial && !inicial.ok && inicial.eraParte))
  const [cerrado, setCerrado] = useState(Boolean(inicial && !inicial.ok && inicial.status === 403))
  const [guestName, setGuestName] = useState('')
  const [errorNombre, setErrorNombre] = useState(false)
  // El botón va apagado en el HTML del servidor y se habilita al hidratar: un toque antes de eso sería un submit
  // nativo (recarga la página con el nombre en la URL). Después se habilita siempre.
  const [listo, setListo] = useState(false)
  const campoNombre = useRef<HTMLInputElement>(null)
  const enviando = useRef(false)
  // eslint-disable-next-line react-hooks/set-state-in-effect -- el botón se habilita recién al hidratar, a propósito
  useEffect(() => setListo(true), [])
  // EQC7.3 · Sin la marca no se mueve el foco: a esta pantalla se llega navegando. El campo puede tardar en aparecer.
  useEffect(() => {
    if (!campoNombre.current) return
    try {
      if (!window.sessionStorage.getItem(ENFOCAR_EL_NOMBRE)) return
      window.sessionStorage.removeItem(ENFOCAR_EL_NOMBRE)
    } catch {
      return
    }
    campoNombre.current.focus()
  })
  const [isJoining, setIsJoining] = useState(false)
  const google = useEntrarConGoogle(`/aula/${code}`, () => {
    // Llegó por una invitación: es alumno, y la bienvenida no se lo pregunta.
    guardarRolElegido('alumno')
    olvidarVieneDePreparar(almacenLocal())
  })
  // K5: los que el docente sumó por nombre y no entraron todavía.
  const [pendientes, setPendientes] = useState<{ id: number; nombre: string }[]>(vistaDelServidor?.pendientes ?? [])
  const [esOtraPersona, setEsOtraPersona] = useState(false)
  // BS0b2: el nombre que ya está en el grupo (null: no hay nada que preguntar) y si el alumno dijo «Soy yo».
  const [nombreRepetido, setNombreRepetido] = useState<string | null>(null)
  const [pideElLink, setPideElLink] = useState(false)

  // `inicial` no cambia en la vida del componente: la página lo lee una vez en el servidor.
  const llegoDelServidor = Boolean(inicial)
  useEffect(() => {
    if (!codigoValido || llegoDelServidor) return

    let isMounted = true

    fetch(`/api/classrooms/join?code=${encodeURIComponent(code)}`)
      .then(async (res) => ({ ok: res.ok, status: res.status, data: await res.json() }))
      .then(({ ok, status, data }) => {
        if (!isMounted) return
        if (!ok) {
          setRevisarCodigo(status === 404)
          setCerrado(status === 403)
          setEraParte(data?.eraParte === true)
          setError(data?.error || GRUPO.noEncontrado)
          return
        }
        setPreview(data.classroom)
        setQuienEntra(data.viewer ?? null)
        setYaEsta(data.yaEsta === true)
        setEsSuyo(data.esSuyo === true)
        setPendientes(Array.isArray(data.pendientes) ? data.pendientes : [])
      })
      .catch(() => {
        if (isMounted) setError(GRUPO.sinConexion)
      })
      .finally(() => {
        if (isMounted) setIsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [code, codigoValido, llegoDelServidor])

  const sinRol = status === 'authenticated' && !session?.user?.isOnboarded

  const join = async (displayName?: string, invitacionId?: number, otraPersona?: boolean) => {
    setIsJoining(true)
    setError(null)

    try {
      const response = await fetch('/api/classrooms/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // EQC1.7 · Quien ya eligió «Soy docente» y no terminó la bienvenida no queda como alumno por probar un link.
        body: JSON.stringify({ code, displayName, invitacionId, otraPersona, eligioDocente: leerRolElegido() === 'docente' || undefined }),
      })
      const data = await response.json()

      if (!response.ok) {
        // BS0b2: ya hay alguien con ese nombre: se pregunta «¿Ya entraste antes a este grupo?» en vez de crear a otro.
        if (data?.nombreRepetido && displayName) {
          setNombreRepetido(displayName)
          setPideElLink(false)
          return
        }
        setError(data?.error || GRUPO.noPudimosSumarte)
        // Alguien ya entró con ese nombre: se saca de la lista y sigue el camino de siempre.
        if (data?.invitacionUsada) {
          setPendientes((actuales) => actuales.filter((p) => p.id !== invitacionId))
          setEsOtraPersona(true)
        }
        return
      }

      // EQC1.7 · El servidor recién guardó que es alumno; sin refrescar, la sesión diría «sin rol» y se le volvería a preguntar.
      // Si no se puede (o tarda), entra igual.
      const refrescada =
        !sinRol ||
        (await Promise.race([
          refrescarSesion().then(() => true, () => false),
          new Promise<boolean>((ok) => setTimeout(() => ok(false), 3000)),
        ]))

      // El rol que dejó «Ya tengo cuenta» ya cumplió: si queda, la próxima cuenta nueva de este aparato entra como alumna sin elegir.
      // Con la sesión todavía vieja se deja: la bienvenida lo lee y no vuelve a preguntar.
      if (refrescada && leerRolElegido() === 'alumno') olvidarRolElegido()

      // LS377 · `replace`: con «atrás» no se vuelve al botón de entrar de un grupo al que ya entró.
      router.replace('/aulas')
    } catch (error) {
      // LS483: sin red (o un pedido que se cortó por tiempo) lo dice; una respuesta ilegible sigue siendo «No pudimos sumarte».
      setError(textoDelError(error, GRUPO.noPudimosSumarte))
    } finally {
      setIsJoining(false)
    }
  }

  function entrarComoInvitado(evento: FormEvent) {
    evento.preventDefault()
    if (enviando.current) return
    // Se lee del formulario, no del estado: quien escribe antes de que la página hidrate tiene el nombre en el
    // campo pero no en el estado, y el botón no puede quedar apagado por eso.
    const dato = new FormData(evento.currentTarget as HTMLFormElement).get('nombre')
    const nombre = (typeof dato === 'string' ? dato : guestName).trim()
    if (!nombre) {
      // Un solo aviso a la vez: si venía un error de un intento anterior, el del nombre lo reemplaza (dos `alert` juntos se leen encimados).
      setError(null)
      setErrorNombre(true)
      campoNombre.current?.focus()
      return
    }
    setErrorNombre(false)
    enviando.current = true
    void join(nombre).finally(() => {
      enviando.current = false
    })
  }

  // Quien ya tiene identidad (cuenta, o invitado que vuelve con su cookie) no
  // escribe nada: confirma y entra.
  const nombreConocido =
    status === 'authenticated' ? (session?.user?.name?.split(' ')[0] ?? null) : (quienEntra?.displayName ?? null)
  const yaTieneIdentidad = status === 'authenticated' || Boolean(quienEntra)
  // EQB28.3 · El botón tiene su texto de curso; la frase legal de abajo no cambia.
  const modalidad = preview?.modalidad === 'curso' ? 'curso' : null
  // EQG7 · A la alumna de una docente particular no se le habla de un grupo.
  const particular = preview?.modalidad === 'particular'
  const boton = modalidad ? GRUPO_DE_CURSO : particular ? GRUPO_PARTICULAR : GRUPO
  // EQB31.1 · El resto de la pantalla (y los rechazos del servidor) pasa por el vocabulario.
  const v = vocabularioDe(modalidad)

  // EQC6.1 · Solo para un invitado reconocido: una cuenta cierra su sesión por el camino de siempre.
  const otraPersona = status === 'unauthenticated' && quienEntra?.isGuest ? <EntrarConOtroNombre quien={quienEntra} codigo={code} v={v} /> : null

  const rechazo = error && (
    <p className="nota my-3 text-flojo" role="alert">
      {particular && error === GRUPO.noPudimosSumarte ? GRUPO_PARTICULAR.noPudimosSumarte : v(error)}
    </p>
  )

  return (
    <TarjetaEntrada className="[overflow-wrap:anywhere]">
      {/* LS90c · La región viva está SIEMPRE montada y vacía mientras se busca el grupo o se muestra la vista previa: el h1 de «grupo no encontrado»
          entra adentro cuando hay error. Una región que nace ya con el texto no se anuncia (los lectores de pantalla avisan lo que CAMBIA en una región
          que ya existía); por eso no se monta junto con el mensaje, que es justo lo que pasa cuando el error llega de un pedido del navegador.
          El rol va en este contenedor y no en el h1 (con `role` el h1 dejaría de ser un encabezado), y es `status` (cortés) y no `alert`: con `alert`
          interrumpiría para repetir lo que el h1 ya dice. Vacío no ocupa lugar: no cambia cómo se ve. */}
      <div role="status" data-aviso-del-grupo>
        {!isLoading && !preview && (
          /* `cuerpo-s` en un h1 es a propósito: la tarjeta de entrada lo muestra como un párrafo (es un aviso, no un título de página). No se cambia la clase: cambiaría cómo se ve. */
          <h1 className="cuerpo-s mb-4 text-texto">{error || GRUPO.noEncontrado}</h1>
        )}
      </div>

      {isLoading && (
        <p className="cuerpo-s flex items-center gap-2 text-texto-suave" role="status">
          <Cargando />
          {GRUPO.buscando}
        </p>
      )}

      {!isLoading && !preview && (
        <>
          {/* LS35: un código mal escrito no es un callejón: se dice qué revisar y se puede escribir otro acá mismo. */}
          {eraParte && (
            <div className="mb-4 flex flex-col gap-3">
              <p className="cuerpo-s text-texto">{GRUPO.cerradoEraParte}</p>
              <Boton ancho asChild>
                <Link href="/aulas">{GRUPO.yaEstas.boton}</Link>
              </Boton>
            </div>
          )}
          {cerrado && !eraParte && <p className="nota mb-4 text-texto-suave">{GRUPO.cerradoQueHacer}</p>}
          {revisarCodigo && (
            <p className="nota mb-4 text-texto-suave">{GRUPO.queRevisar}</p>
          )}
          <div className="mb-4">
            <CampoCodigo />
          </div>
          <Boton variante="secundario" asChild>
            <Link href="/">{GRUPO.volverAlInicio}</Link>
          </Boton>
        </>
      )}

      {preview && (
        <>
          {!yaEsta && !esSuyo && <p className="nota text-texto-suave">{GRUPO.teInvito(preview.teacher_name)}</p>}
          <TituloEntrada className="mt-1">{preview.subject_name}</TituloEntrada>
          <BajadaEntrada>
            {[preview.name, preview.nivel, preview.grado].filter(Boolean).join(' · ')}
          </BajadaEntrada>

          {esSuyo ? (
            <>
              <p className="cuerpo-s mb-3 text-texto">{v(GRUPO.esTuyo.aviso)}</p>
              <Boton ancho asChild>
                <Link href={`/teacher/grupos/${preview.id}`}>{v(GRUPO.esTuyo.boton)}</Link>
              </Boton>
            </>
          ) : yaEsta ? (
            <>
              <p className="cuerpo-s mb-3 text-texto [overflow-wrap:anywhere]">{particular ? GRUPO_PARTICULAR.yaEstas(nombreConocido) : v(GRUPO.yaEstas.aviso(nombreConocido))}</p>
              {/* Quien entró antes de EQC1.7 y sigue sin rol pasa por el servidor, que se lo guarda: si no, la bienvenida se lo pregunta. */}
              {sinRol ? (
                <Boton ancho disabled={isJoining} onClick={() => join()}>
                  {isJoining && <Cargando />}
                  <span>{isJoining ? GRUPO.entrando : GRUPO.yaEstas.boton}</span>
                </Boton>
              ) : (
                <Boton ancho asChild>
                  <Link href="/aulas">{GRUPO.yaEstas.boton}</Link>
                </Boton>
              )}
              {rechazo}
              {otraPersona}
            </>
          ) : pendientes.length > 0 && !esOtraPersona ? (
            <><section aria-labelledby={`${idNombre}-sos`}>
              <h2 id={`${idNombre}-sos`} className="titulo-m text-texto">
                {pendientes.length === 1 ? GRUPO.sosVos : GRUPO.sosAlguno}
              </h2>
              <p className="nota mb-3 mt-1 text-texto-suave">{v(pendientes.length === 1 ? GRUPO.sosVosDetalle : GRUPO.sosAlgunoDetalle)}</p>
              <ul role="list" className="flex flex-col gap-2">
                {pendientes.map((p) => (
                  <li key={p.id}>
                    <Boton ancho variante="secundario" className={PARTE_EN_RENGLONES} disabled={isJoining} onClick={() => join(undefined, p.id)}>
                      {GRUPO.soyYo(p.nombre)}
                    </Boton>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className={`${CLASE_ENLACE_ENTRADA} mt-3`}
                disabled={isJoining}
                onClick={() => setEsOtraPersona(true)}
              >
                {GRUPO.soyOtraPersona}
              </button>
            </section>{rechazo}</>
          ) : nombreRepetido && !yaTieneIdentidad ? (
            <><section aria-labelledby={`${idNombre}-repetido`} data-nombre-repetido="">
              <h2 id={`${idNombre}-repetido`} className="titulo-m text-texto">
                {particular ? GRUPO_PARTICULAR.repetido : v(NOMBRE_REPETIDO.alumno.titulo)}
              </h2>
              <p className="nota mb-3 mt-1 text-texto-suave">{particular ? GRUPO_PARTICULAR.repetidoDetalle(nombreRepetido) : NOMBRE_REPETIDO.alumno.detalle(nombreRepetido, v)}</p>
              {pideElLink ? (
                <>
                  <p className="cuerpo-s text-texto" role="status">
                    {NOMBRE_REPETIDO.alumno.pediElLink}
                  </p>
                  <CopiarElPedido mensaje={NOMBRE_REPETIDO.alumno.pedido(nombreRepetido, `${preview.subject_name} (${preview.name})`)} />
                  <button type="button" className={`${CLASE_ENLACE_ENTRADA} mt-3`} onClick={() => setNombreRepetido(null)}>
                    {NOMBRE_REPETIDO.alumno.volver}
                  </button>
                </>
              ) : (
                <div className="flex flex-col gap-2">
                  <Boton ancho variante="secundario" disabled={isJoining} onClick={() => setPideElLink(true)}>
                    {NOMBRE_REPETIDO.alumno.soyYo}
                  </Boton>
                  <Boton ancho variante="secundario" disabled={isJoining} onClick={() => void join(nombreRepetido, undefined, true)}>
                    {NOMBRE_REPETIDO.alumno.soyOtra}
                  </Boton>
                </div>
              )}
            </section>{rechazo}</>
          ) : yaTieneIdentidad ? (
            <>
              <Boton ancho className={PARTE_EN_RENGLONES} disabled={isJoining} onClick={() => join()}>
                {isJoining && <Cargando />}
                {isJoining ? GRUPO.entrando : nombreConocido ? boton.entrarComo(nombreConocido) : boton.entrar}
              </Boton>
              {rechazo}
              {otraPersona}
            </>
          ) : (
            <>
              <form method="post" onSubmit={entrarComoInvitado} noValidate>
                <label htmlFor={idNombre} className="nota mb-2 block font-semibold text-texto-suave">
                  {GRUPO.nombre.etiqueta}
                </label>
                <input
                  id={idNombre}
                  type="text"
                  ref={campoNombre}
                  name="nombre"
                  value={guestName}
                  onChange={(evento) => {
                    setGuestName(evento.target.value)
                    setErrorNombre(false)
                  }}
                  aria-required="true"
                  aria-invalid={errorNombre || undefined}
                  aria-describedby={errorNombre ? `${idNombre}-error` : undefined}
                  placeholder={GRUPO.nombre.ejemplo}
                  autoComplete="name"
                  autoCapitalize="words"
                  enterKeyHint="go"
                  maxLength={80}
                  className="mb-3 h-12 w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 text-[0.9375rem] text-texto placeholder:text-texto-suave"
                />
                {errorNombre && (
                  <p id={`${idNombre}-error`} className="nota -mt-1 mb-3 text-flojo" role="alert">
                    {GRUPO.nombre.vacio}
                  </p>
                )}
                {/* EQB29.1 · El rechazo del servidor, al lado del botón que se tocó. */}
                {rechazo}
                {/* Antes de hidratar va apagado (por dentro), pero se dibuja igual que habilitado: el apagado del primitivo (opacity-50) bajaba el contraste del texto de AA. */}
                <Boton type="submit" ancho disabled={isJoining || !listo} pareceHabilitado={!listo && !isJoining}>
                  {isJoining && <Cargando />}
                  {isJoining ? GRUPO.entrando : boton.entrar}
                </Boton>
                <p className="nota mt-2 text-texto-suave">{GRUPO.bajadaInvitado}</p>
              </form>

              <Separador>{ENTRADA.separador}</Separador>

              <button type="button" className={CLASE_ENLACE_ENTRADA} onClick={google.entrar} disabled={google.abriendo}>
                {google.abriendo && <Cargando />}
                <span aria-live="polite">{google.abriendo ? INGRESO.abriendoGoogle : GRUPO.yaTengoCuenta}</span>
              </button>
              {google.sinRed && (
                <p className="nota mt-2 text-flojo" role="alert">
                  {GRUPO.sinConexion}
                </p>
              )}
            </>
          )}

          {!esSuyo && <LegalNotice action="entrar al grupo" className="mt-4" />}
        </>
      )}
    </TarjetaEntrada>
  )
}
