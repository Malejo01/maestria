'use client'

import { moverBorradoresDelInvitado } from '@/lib/traspaso-invitado'
import { useEffect, useId, useRef, useState, type MouseEvent } from 'react'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { Boton } from '@/components/sistema/boton'
import { EntrarPorEmail, GoogleNoAbre } from '@/components/entrada/ingreso-en-app'
import { linkAlIngreso, type IngresoEnApp } from '@/lib/app-de-meta'
import { PreguntaDelTraspaso, marcaVale } from '@/components/alumno/pregunta-del-traspaso'
import { useEntrarConGoogle } from '@/hooks/use-entrar-con-google'
import { useRefrescarSesion } from '@/hooks/use-refrescar-sesion'
import { pedirJson } from '@/lib/pedir-json'
import { guardarRolElegido, olvidarRolElegido } from '@/lib/rol-elegido'
import { CURSOS_INSTITUTO as T, INGRESO, PORTAL, TRASPASO_DE_INVITADO } from '@/lib/textos'

const CODIGO_PREGUNTAR = 'preguntar_traspaso.'

/**
 * BZ2 · La pantalla del link de un curso. Sin cuenta: entrar con Google (vuelve a este mismo link). Con cuenta: «Sumarte» → POST con el
 * token en el CUERPO → a la materia. Sumarse no comparte nada: la casilla del curso vive en la materia y arranca sin marcar.
 */
export function SumarseAlCurso({
  slug,
  token,
  curso,
  materia,
  docente,
  instituto,
  estado,
  materiaId,
  cursoAnterior,
  conPortal = false,
  conPractica = false,
  ingresoEnApp = null,
}: {
  ingresoEnApp?: IngresoEnApp
  /** L66: el invitado de este navegador ya practicó. */
  conPractica?: boolean
  slug: string
  token: string
  curso: string
  /** La materia del curso (el nombre del programa). */
  materia?: string
  docente: string
  instituto: string
  estado: 'sin_cuenta' | 'con_cuenta' | 'propio' | 'ya_esta'
  /** Con `ya_esta`: su materia en este curso. */
  materiaId?: number | null
  /** Si su materia ya está en OTRO curso, cuál: sumarse la mueve y sale del anterior. */
  cursoAnterior?: string | null
  /** L50 (C608) · El instituto tiene la portada prendida: sin cuenta se pueden ver las materias sin sumarse. */
  conPortal?: boolean
}) {
  const router = useRouter()
  const { data: sesion } = useSession()
  const refrescarSesion = useRefrescarSesion()
  const idTitulo = useId()
  const [sumando, setSumando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [traspaso, setTraspaso] = useState(false)
  // CZ1 (C203): la cookie del navegador es de otra persona; la ruta preguntó (409) y acá se contesta. `respuesta` es lo que se manda después.
  const [pregunta, setPregunta] = useState<{ nombre: string; par: string | null } | null>(null)
  const [respuesta, setRespuesta] = useState<'si' | 'no' | null>(null)
  // L19-b · La sesión puede llegar mientras se comprueba la conexión: lo de antes de ir a Google lee la de ahora.
  const sesionDeAhora = useRef(sesion)
  useEffect(() => {
    sesionDeAhora.current = sesion
  }, [sesion])
  const google = useEntrarConGoogle(`/i/${slug}/c/${token}`, () => {
    // C185: quien se suma a un curso es alumna; la bienvenida no se lo vuelve a preguntar. Si la sesión ya tiene rol, no se
    // guarda nada (y se olvida lo que hubiera): una compu compartida no arrastra el rol a la próxima persona.
    if (sesionDeAhora.current?.user?.role) olvidarRolElegido()
    else guardarRolElegido('alumno')
  })

  // L55 (C668): quien quedó sumado y sin rol. Antes de ir a la materia, el mismo POST lo deja como alumna y se refresca la sesión.
  // Con `traspaso: 'no'`: acá no se reclama lo de ninguna invitada. Si falla, se entra igual.
  const entrando = useRef(false)
  const [abriendo, setAbriendo] = useState(false)
  async function irSinRol(e: MouseEvent) {
    if (sesionDeAhora.current?.user?.isOnboarded || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    if (entrando.current) return
    entrando.current = true
    setAbriendo(true)
    await pedirJson(`/api/i/${encodeURIComponent(slug)}/cursos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, traspaso: 'no' }),
    })
    await refrescarSesion().catch(() => {})
    router.push(`/autodidacta/${materiaId}`)
  }

  async function sumarse(traspasoElegido: 'si' | 'no' | null = respuesta) {
    setSumando(true)
    setError(null)
    const elegido = traspasoElegido
    const res = await pedirJson<{ materiaId: number; traspaso?: boolean; borradores?: unknown }>(`/api/i/${encodeURIComponent(slug)}/cursos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(elegido ? { token, traspaso: elegido } : { token }),
    })
    if ('error' in res) {
      moverBorradoresDelInvitado(res)
      setSumando(false)
      // `pedirJson` solo deja pasar `error` y `codigo`: en este 409 el `error` es el nombre de la invitada y el `codigo`, `preguntar_traspaso.<par>`.
      if (res.codigo?.startsWith(CODIGO_PREGUNTAR)) {
        const par = res.codigo.slice(CODIGO_PREGUNTAR.length) || null
        // «No soy …» ya dicho en esta sesión PARA ESTE PAR (la misma invitada y la misma cuenta): se suma sin reclamar y sin preguntar.
        if (marcaVale(par)) {
          setRespuesta('no')
          return void sumarse('no')
        }
        return setPregunta({ nombre: res.error, par })
      }
      return setError(res.noEncontrado ? T.sumarse.error : res.error)
    }
    // CX1: si lo que practicó como invitada pasó a su cuenta, se lo dice (la ruta lo hizo antes de sumarla).
    moverBorradoresDelInvitado(res.data)
    if (res.data.traspaso === true) setTraspaso(true)
    // L55 (C668): la ruta acaba de dejar como alumna a la cuenta sin rol, pero el rol viaja cacheado en la sesión. Sin refrescarla,
    // la materia abre con «¿Cómo entrás?». Si falla, se entra igual: la app vuelve a mirar el rol guardado.
    if (!sesionDeAhora.current?.user?.isOnboarded) await refrescarSesion().catch(() => {})
    router.push(`/autodidacta/${res.data.materiaId}`)
  }

  return (
    <section aria-labelledby={idTitulo} className="w-full max-w-md space-y-4 rounded-lg border border-borde bg-superficie-tarjeta p-6" data-sumarse-al-curso>
      <p className="nota text-texto-suave">{instituto}</p>
      {estado === 'sin_cuenta' ? (
        <>
          <h1 id={idTitulo} className="titulo-m break-words text-texto">{T.sumarse.invitadoTitulo(curso, materia)}</h1>
          <p className="cuerpo-s text-texto-suave">{T.sumarse.invitadoDetalle}</p>
          {conPractica && <p className="cuerpo-s text-texto">{T.sumarse.practicaDeInvitado}</p>}
          {ingresoEnApp && <GoogleNoAbre conEmail={ingresoEnApp === 'con-email'} />}
          {ingresoEnApp === 'con-email' ? (
            <EntrarPorEmail href={linkAlIngreso(`/i/${slug}/c/${token}`)} />
          ) : (
            <Boton variante="principal" disabled={google.abriendo} onClick={google.entrar}>
              {google.abriendo ? INGRESO.abriendoGoogle : T.sumarse.entrar}
            </Boton>
          )}
          {google.sinRed && <p role="alert" className="cuerpo-s text-flojo">{PORTAL.errores.sinRed}</p>}
          {conPortal && (
            <Link href={`/i/${slug}`} className="flex min-h-11 w-fit items-center rounded-sm cuerpo-s font-semibold text-accion hover:text-accion-hover">
              {PORTAL.portada.verSinSumarte}
            </Link>
          )}
        </>
      ) : estado === 'ya_esta' ? (
        <>
          <h1 id={idTitulo} className="titulo-m text-texto">{curso}</h1>
          <p className="cuerpo-s text-texto">{T.sumarse.yaEstas}</p>
          <Boton variante="principal" asChild>
            <Link href={`/autodidacta/${materiaId}`} aria-busy={abriendo || undefined} onClick={(e) => void irSinRol(e)}>{T.sumarse.irAMiMateria}</Link>
          </Boton>
          <div role="status" className="empty:sr-only">
            {abriendo && <p className="cuerpo-s text-texto-suave">{T.sumarse.abriendoTuMateria}</p>}
          </div>
        </>
      ) : estado === 'propio' ? (
        <>
          <h1 id={idTitulo} className="titulo-m text-texto">{curso}</h1>
          <p className="cuerpo-s text-texto-suave">{T.sumarse.esTuCurso}</p>
          <Boton variante="principal" asChild>
            <Link href="/teacher/institucion/cursos">{T.sumarse.verTusCursos}</Link>
          </Boton>
        </>
      ) : (
        <>
          <h1 id={idTitulo} className="titulo-m text-texto">{T.sumarse.sumarte(curso, docente)}</h1>
          <p className="cuerpo-s text-texto-suave">{T.sumarse.detalle}</p>
          {cursoAnterior && <p className="cuerpo-s text-texto">{T.sumarse.dejarElAnterior(cursoAnterior)}</p>}
          {pregunta && (
            <PreguntaDelTraspaso
              nombre={pregunta.nombre}
              par={pregunta.par}
              ocupado={sumando}
              alConfirmar={() => {
                setRespuesta('si')
                setPregunta(null)
                void sumarse('si')
              }}
              alNegar={() => {
                setRespuesta('no')
                setPregunta(null)
              }}
            />
          )}
          {error && <p role="alert" className="cuerpo-s text-flojo">{error}</p>}
          {/* L70-3: aria-disabled y no disabled, así el foco no se pierde mientras se suma. */}
          <Boton
            variante="principal"
            aria-disabled={sumando || undefined}
            className="aria-disabled:border aria-disabled:border-borde aria-disabled:bg-superficie-base aria-disabled:text-texto-suave aria-disabled:hover:bg-superficie-base"
            onClick={() => !sumando && void sumarse()}
          >
            {sumando ? T.sumarse.sumando : T.sumarse.boton}
          </Boton>
          <div role="status" className="empty:sr-only">
            {traspaso && <p className="cuerpo-s text-texto">{TRASPASO_DE_INVITADO.detalle}</p>}
          </div>
        </>
      )}
    </section>
  )
}
