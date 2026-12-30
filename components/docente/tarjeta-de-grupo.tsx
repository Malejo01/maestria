'use client'

import { MandarElLinkDelCurso, useEsGrupoDelCurso } from '@/components/docente/grupo-del-curso'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, ChevronRight, Copy } from 'lucide-react'
import { BOTONES_QUE_PARTEN, Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { useOrigen } from '@/hooks/use-origen'
import { AvisoSinLink } from '@/components/docente/aviso-sin-link'
import { MIS_GRUPOS as T, type Vocabulario } from '@/lib/textos'
import { pedirJson } from '@/lib/pedir-json'
import { primerNombreDe } from '@/lib/nombres-cortos'
import { cn } from '@/lib/utils'

export const rutaDelGrupo = (id: number) => `/teacher/grupos/${id}`

export interface DatosDeLaTarjeta {
  id: number
  name: string
  join_code: string
  member_count: number
  /** AT3 · Los invitados que todavía no entraron y el total (entraron + invitados), como los cuenta el cupo. Ausentes: un servidor viejo. */
  invited_count?: number
  student_count?: number
  assignment_count: number
  /** EQB28.2 · false: el plan gratis no deja entrar alumnos nuevos por este link. */
  recibePorLink?: boolean
}

/**
 * M3: en *Mis grupos*, la tarjeta entera abre la página del grupo.
 *
 * Con UN clic, no doble: en la web el doble clic no se descubre, en el celular
 * no existe y rompe la navegación con teclado. El nombre es un link de verdad
 * (Tab llega, Enter abre, se puede abrir en otra pestaña) y su área se extiende a la
 * tarjeta entera (LS447: `after:absolute after:inset-0`, sin `onClick` en el contenedor). Copiar link y Cerrar grupo quedan por encima del área extendida (`z-10`) y hacen lo suyo sin
 * abrir la página. El foco visible se dibuja sobre
 * la tarjeta entera, no sólo sobre el nombre.
 */
export function TarjetaDeGrupo({
  grupo,
  materia,
  ocupado,
  alCerrar,
  particular = false,
  vocabulario = (texto) => texto,
  cursoQueRecibe = '',
  mostrarNombre = false,
}: {
  grupo: DatosDeLaTarjeta
  materia: string
  ocupado: boolean
  alCerrar: () => void
  /** AF1 (AC1): el docente particular ve el grupo como «tu link para alumnos». */
  particular?: boolean
  /** LS5 · «curso» en lugar de «grupo» para quien tiene modalidad curso. */
  vocabulario?: Vocabulario
  /** EQB28.2 · El nombre del curso que sí recibe, para decirlo cuando éste no. */
  cursoQueRecibe?: string
  /** C556 · La materia tiene otro grupo: la tarjeta del link dice cuál es éste. */
  mostrarNombre?: boolean
}) {
  // EQB33.3 · Los nombres accesibles dicen «curso» a quien da un curso, sin tocar el nombre que puso.
  const esCurso = vocabulario('grupo') === 'curso'
  const sinLink = !particular && grupo.recibePorLink === false
  // EQB28.2 · Sin nadie y sin recibir, ni el link ni el código sirven para entrar: no se ofrecen.
  const ofrecerElLink = !(sinLink && (grupo.student_count ?? grupo.member_count) === 0)
  const router = useRouter()
  const [copiado, setCopiado] = useState(false)
  const ruta = rutaDelGrupo(grupo.id)
  const origen = useOrigen()
  const link = `${origen}/aula/${grupo.join_code}`
  const delCurso = useEsGrupoDelCurso(grupo.join_code)
  // EQB23.1 · Con un solo invitado sin entrar, se dice quién es. El nombre no viene con el grupo: sale del listado.
  // EQB36.2 · `undefined`: todavía se busca el nombre; `null`: no se pudo saber.
  const [invitado, setInvitado] = useState<string | null | undefined>(undefined)
  const unSoloInvitado = particular && grupo.invited_count === 1
  const buscandoElNombre = unSoloInvitado && invitado === undefined
  useEffect(() => {
    if (!unSoloInvitado) return
    let vigente = true
    void pedirJson<{ alumnos?: { nombre: string; pendiente?: { codigo: string } | null }[] }>('/api/teacher/alumnos').then((res) => {
      if (!vigente) return
      // Sin el listado queda la frase con la cantidad.
      if ('error' in res) return setInvitado(null)
      const quien = res.data.alumnos?.find((a) => a.pendiente?.codigo === grupo.join_code)
      setInvitado(quien ? primerNombreDe(quien.nombre).trim() || null : null)
    })
    return () => {
      vigente = false
    }
  }, [unSoloInvitado, grupo.join_code])

  const filaDelLink = delCurso ? (
    <MandarElLinkDelCurso />
  ) : (
    // EQB22.2 · Sin el dominio todavía, la fila ocupa su lugar pero no se ve ni se toca.
    <div className={cn('relative z-10 flex flex-wrap items-center gap-2', BOTONES_QUE_PARTEN, (!origen || delCurso === undefined) && 'invisible')}>
      <code className="nota min-w-0 break-all rounded-sm bg-superficie-base px-2 py-1 text-texto">{link}</code>
      <Boton
        variante="secundario"
        aria-label={copiado ? undefined : particular ? T.particular.copiarLink(mostrarNombre ? `${materia} · ${grupo.name}` : materia) : esCurso ? T.copiarLinkCurso(grupo.name) : T.copiarLink(grupo.name)}
        onClick={async (evento) => {
          evento.stopPropagation()
          try {
            await navigator.clipboard.writeText(link)
            setCopiado(true)
          } catch {
            setCopiado(false)
          }
        }}
      >
        {copiado ? <Check aria-hidden="true" strokeWidth={TRAZO_ICONO} /> : <Copy aria-hidden="true" strokeWidth={TRAZO_ICONO} />}
        <span aria-live="polite">{copiado ? T.copiado : T.copiar}</span>
      </Boton>
    </div>
  )

  return (
    <li
      data-testid={`tarjeta-grupo-${grupo.id}`}
      className="relative min-w-0 cursor-pointer [overflow-wrap:anywhere] rounded-lg border border-borde bg-superficie-tarjeta p-4 transition-colors hover:border-borde-fuerte has-[.enlace-del-grupo:focus-visible]:outline has-[.enlace-del-grupo:focus-visible]:outline-2 has-[.enlace-del-grupo:focus-visible]:outline-offset-2 has-[.enlace-del-grupo:focus-visible]:outline-accion sm:p-6"
    >
      {particular ? (
        // El particular no «tiene un grupo»: tiene un link por materia. Sin nombre de grupo repetido
        // ni «Cerrar grupo» (eso se hace desde la página del grupo).
        <div className="flex flex-col gap-2">
          <p className="nota text-texto-suave">{T.particular.rotuloTarjeta}</p>
          <h2 className="titulo-m min-w-0 text-texto [overflow-wrap:anywhere]">
            <a
              href={ruta}
              className="enlace-del-grupo inline-flex min-h-11 items-center gap-1 outline-none after:absolute after:inset-0 after:rounded-lg after:content-[''] hover:underline"
              onClick={(evento) => {
                if (evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.button !== 0) return
                evento.preventDefault()
                evento.stopPropagation()
                router.push(ruta)
              }}
            >
              <span className="min-w-0">
                {materia}
                {mostrarNombre && <span className="cuerpo-s block text-texto-suave">{grupo.name}</span>}
              </span>
              <ChevronRight aria-hidden="true" className="size-5 text-texto-suave" strokeWidth={TRAZO_ICONO} />
            </a>
          </h2>
          {filaDelLink}
          <p className="nota max-w-prose text-texto-suave">{T.particular.explicacion(grupo.join_code)}</p>
          <p className="nota font-semibold text-texto">{T.particular.entraron(grupo.member_count, buscandoElNombre ? 0 : (grupo.invited_count ?? 0), invitado)}</p>
        </div>
      ) : (
      <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="nota text-texto-suave">{materia}</p>
          <h2 className="titulo-m min-w-0 text-texto [overflow-wrap:anywhere]">
            <a
              href={ruta}
              aria-label={esCurso ? T.abrirCurso(grupo.name) : T.abrir(grupo.name)}
              className="enlace-del-grupo inline-flex items-center gap-1 outline-none after:absolute after:inset-0 after:rounded-lg after:content-[''] hover:underline"
              onClick={(evento) => {
                // Un clic común navega por el router (sin recargar); con Ctrl,
                // Cmd o el botón del medio, el navegador abre otra pestaña.
                if (evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.button !== 0) return
                evento.preventDefault()
                evento.stopPropagation()
                router.push(ruta)
              }}
            >
              {grupo.name}
              <ChevronRight aria-hidden="true" className="size-5 text-texto-suave" strokeWidth={TRAZO_ICONO} />
            </a>
          </h2>
          <p className="nota mt-1 text-texto-suave">{T.resumen(ofrecerElLink ? grupo.join_code : null, grupo.student_count ?? grupo.member_count, grupo.assignment_count, grupo.invited_count ?? 0)}</p>
        </div>
        <div className={cn('relative z-10 flex max-w-full shrink-0 flex-wrap gap-2', BOTONES_QUE_PARTEN)}>
          <Boton
            variante="secundario"
            disabled={ocupado}
            onClick={(evento) => {
              evento.stopPropagation()
              alCerrar()
            }}
          >
            {vocabulario(T.cerrar)}
          </Boton>
        </div>
      </div>

      {/* Con invitados por nombre el link queda: a ellos sí los deja entrar. */}
      {ofrecerElLink && <div className="mt-3">{filaDelLink}</div>}
      {sinLink && <AvisoSinLink cursoQueRecibe={cursoQueRecibe} vocabulario={vocabulario} conInvitados={(grupo.student_count ?? grupo.member_count) > 0} className="relative z-10 mt-3" />}
      </>
      )}
    </li>
  )
}
