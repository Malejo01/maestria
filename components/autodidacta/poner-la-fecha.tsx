'use client'

import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { AgendarExamen } from '@/components/autodidacta/agendar-examen'
import { Boton } from '@/components/sistema/boton'
import { Campo } from '@/components/sistema/campo'
import { limitesDeLaFechaDeExamen, diaArgentino } from '@/lib/autodidacta'
import { mostrarPonerLaFecha, pistaDeLaMesa } from '@/lib/autodidacta-sin-fecha'
import { fechaCompletaDeDiaAR } from '@/lib/fecha-ar'
import type { TurnoDelCalendario } from '@/lib/instituciones-calendario'
import { pedirJson } from '@/lib/pedir-json'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { AUTODIDACTA, AUTODIDACTA_SIN_FECHA as T } from '@/lib/textos'

const ANCLA = 'fecha-del-examen'
const claveDeCerrada = (materiaId: number) => `maestria:sin-fecha:${materiaId}`
const sinSuscripcion = () => () => {}

/** «Todavía no sé» en esta sesión. Si llega por el ancla (desde la lista) la pidió: se muestra igual. */
function cerradaEnLaSesion(materiaId: number): boolean {
  try {
    return window.location.hash !== `#${ANCLA}` && window.sessionStorage.getItem(claveDeCerrada(materiaId)) === '1'
  } catch {
    return false
  }
}

/**
 * L13.1-a (C336) · «¿Cuándo rendís?»: la materia de una alumna con cuenta sin fecha de examen. Escribe con el mismo `PATCH` que
 * «Cambiar la fecha»; la mesa del instituto es solo una pista (no precarga ni limita la fecha).
 */
export function PonerLaFecha({
  materiaId,
  fechaExamen,
  portal,
  vistaPrevia,
  invitado,
  conResultados,
  proximaMesa,
  alGuardar,
  alCambiarVisible,
  sinAgendar = false,
}: {
  materiaId: number
  fechaExamen: string | null
  portal: boolean
  vistaPrevia: boolean
  invitado: boolean
  /** Sin resultados el botón va como secundario: el primario sigue siendo el diagnóstico. */
  conResultados: boolean
  proximaMesa?: TurnoDelCalendario
  /** La pantalla vuelve a leer la materia (el plan y «Para hoy» salen de la fecha). */
  alGuardar?: () => void
  /** L13.4-c: mientras la tarjeta pide la fecha, la pantalla no ofrece además «Cambiar la fecha». */
  alCambiarVisible?: (visible: boolean) => void
  /** L23-b (C428): la pantalla ya ofrece «Agendar» en otro lado (la fecha volvió a cambiar): acá no se repite. */
  sinAgendar?: boolean
}) {
  const router = useRouter()
  const idCampo = useId()
  const idTitulo = useId()
  const idAgendar = useId()
  const lineaDeListo = useRef<HTMLParagraphElement>(null)
  const [fecha, setFecha] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [guardada, setGuardada] = useState<string | null>(null)
  const [cerrada, setCerrada] = useState(false)
  const cerradaAntes = useSyncExternalStore(sinSuscripcion, () => cerradaEnLaSesion(materiaId), () => false)

  const pide = mostrarPonerLaFecha({ portal, fechaExamen, vistaPrevia, invitado }) && !cerrada && !cerradaAntes
  const listo = guardada !== null && (fechaExamen === null || fechaExamen === guardada)
  const visible = listo || (guardada === null && pide)

  // Antes de pintar, así el otro camino no parpadea. Con «Listo: …» ya no pide nada: el link vuelve para corregir el día.
  useLayoutEffect(() => {
    alCambiarVisible?.(visible && !listo)
    return () => alCambiarVisible?.(false)
  }, [visible, listo, alCambiarVisible])

  // Desde la lista llega con el ancla: la tarjeta existe recién cuando cargó la materia, así que se baja y se enfoca acá.
  const yaFue = useRef(false)
  useEffect(() => {
    if (!visible || yaFue.current || window.location.hash !== `#${ANCLA}`) return
    yaFue.current = true
    document.getElementById(ANCLA)?.scrollIntoView?.({ block: 'start' })
    document.getElementById(idCampo)?.focus({ preventScroll: true })
  }, [visible, idCampo])

  // El formulario se va al guardar: el foco pasa a «Listo: …», que así se lee (el título sigue siendo la pregunta).
  useEffect(() => {
    if (guardada) lineaDeListo.current?.focus()
  }, [guardada])

  async function guardar(e: FormEvent) {
    e.preventDefault()
    if (!fecha || guardando) return
    setGuardando(true)
    setError(null)
    const res = await pedirJson<{ fechaExamen: string }>(`/api/autodidacta/${materiaId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fechaExamen: fecha }),
    })
    setGuardando(false)
    if ('error' in res) {
      setError(errorParaMostrar(res))
      document.getElementById(idCampo)?.focus()
      return
    }
    setGuardada(res.data.fechaExamen)
    router.refresh()
    alGuardar?.()
  }

  function todaviaNo() {
    try {
      window.sessionStorage.setItem(claveDeCerrada(materiaId), '1')
    } catch {
      // Sin almacenamiento, se cierra igual en esta vista.
    }
    setCerrada(true)
    // El botón apretado desaparece: el foco va al nombre de la materia.
    const h1 = document.querySelector<HTMLElement>('h1')
    h1?.setAttribute('tabindex', '-1')
    h1?.focus()
  }

  if (!visible) return null

  const pista = pistaDeLaMesa(proximaMesa, diaArgentino(new Date()))
  const textoListo = listo ? T.listo(fechaCompletaDeDiaAR(guardada)) : null

  return (
    <section id={ANCLA} aria-labelledby={idTitulo} className="scroll-mt-24 space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-poner-la-fecha="">
      <h2 id={idTitulo} className="titulo-m text-texto">
        {T.titulo}
      </h2>
      {textoListo ? (
        <>
          <p ref={lineaDeListo} tabIndex={-1} aria-describedby={sinAgendar ? undefined : idAgendar} className="cuerpo-s text-texto">
            {textoListo}
          </p>
          {/* L23-b (C428): lo siguiente al «Listo», en la misma tarjeta, así el Tab lo encuentra. */}
          {!sinAgendar && (
            <>
              <p id={idAgendar} className="cuerpo-s text-texto">{AUTODIDACTA.calendario.agendarPrimera}</p>
              <AgendarExamen materiaId={materiaId} fechaExamen={guardada} />
            </>
          )}
        </>
      ) : (
        <>
          <p className="cuerpo-s text-texto">{T.detalle}</p>
          {pista && <p className="cuerpo-s break-words text-texto-suave" data-pista-de-la-mesa="">{pista}</p>}
          <form onSubmit={guardar} className="space-y-2">
            <Campo
              id={idCampo}
              etiqueta={AUTODIDACTA.fechaExamen}
              type="date"
              {...limitesDeLaFechaDeExamen()}
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              required
              error={error ?? undefined}
            />
            <div className="flex flex-wrap gap-2">
              <Boton type="submit" variante={conResultados ? 'principal' : 'secundario'} disabled={!fecha || guardando}>
                {guardando ? AUTODIDACTA.guardandoFecha : T.boton}
              </Boton>
              <Boton variante="terciario" onClick={todaviaNo}>
                {T.todaviaNo}
              </Boton>
            </div>
          </form>
        </>
      )}
    </section>
  )
}
