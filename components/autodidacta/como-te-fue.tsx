'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Anuncio } from '@/components/sistema/anuncio'
import { Boton } from '@/components/sistema/boton'
import { CambiarFechaDelExamen } from '@/components/alumno/cambiar-fecha-del-examen'
import { pedirJson } from '@/lib/pedir-json'
import { captureClientInvariant } from '@/lib/observability'
import type { ResultadoDeExamen } from '@/lib/resultados-de-examen'
import { AUTODIDACTA } from '@/lib/textos'

const T = AUTODIDACTA.comoTeFue

/**
 * BK3 · «¿Cómo te fue?», desde el día después del examen. «Aprobé» archiva la materia (sale de la lista
 * principal; está en «Archivadas») y vuelve a la lista. «No aprobé» y «Todavía no rendí» piden la fecha
 * nueva (el mismo formulario de siempre, ya abierto) y, al guardarla, `alCambiarLaFecha` relee el plan.
 * Solo en la app: sin mails.
 *
 * COM6a · Antes de hacer lo de siempre, manda la respuesta (`POST /api/autodidacta/[id]/como-te-fue`). Si el guardado falla, sigue igual
 * y lo captura sin datos de la persona: contestar no puede trabar el archivo ni la fecha nueva.
 */
export function ComoTeFue(props: {
  materiaId: number
  fechaExamen?: string | null
  alCambiarLaFecha?: (fechaExamen?: string, pase?: string | null) => void
  /** COM6b · En la materia del portal (el invitado): ver `ComoTeFueDelPortal`. */
  portal?: boolean
}) {
  if (props.portal) return <ComoTeFueDelPortal materiaId={props.materiaId} />
  return <ComoTeFueDeLaCuenta materiaId={props.materiaId} fechaExamen={props.fechaExamen ?? null} alCambiarLaFecha={props.alCambiarLaFecha ?? (() => {})} />
}

/**
 * COM6b · En el portal los tres botones guardan y dan las gracias: «Aprobé» NO archiva (el portal no tiene «Archivadas») y ni «No aprobé»
 * ni «No rendí» piden fecha (el invitado no puede ponerla). Si el guardado falla se dice y se puede probar de nuevo.
 */
function ComoTeFueDelPortal({ materiaId }: { materiaId: number }) {
  const P = T.portal
  const [estado, setEstado] = useState<'preguntando' | 'guardando' | 'listo' | 'cerrada'>('preguntando')
  const [error, setError] = useState(false)
  const seccion = useRef<HTMLElement>(null)
  // Al contestar, los botones desaparecen: el foco pasa a la sección para que no se pierda.
  useEffect(() => {
    if (estado === 'listo') seccion.current?.focus()
  }, [estado])

  async function contestar(resultado: ResultadoDeExamen) {
    setEstado('guardando')
    setError(false)
    const res = await pedirJson<{ ok: boolean; guardada: boolean }>(`/api/autodidacta/${materiaId}/como-te-fue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resultado }),
    })
    if ('error' in res) {
      captureClientInvariant(new Error('como-te-fue: no se guardó la respuesta del portal'), { component: 'ComoTeFue', expected: 'respuesta guardada', received: res.codigo ?? 'error' })
      setError(true)
      setEstado('preguntando')
      return
    }
    // `guardada: false` (sin la 082, o ya no corresponde): no se agradece lo que no se guardó, la tarjeta se cierra.
    setEstado(res.data.guardada ? 'listo' : 'cerrada')
  }

  if (estado === 'cerrada') return null
  return (
    <section ref={seccion} tabIndex={-1} id="como-te-fue" className="scroll-mt-24 space-y-3 rounded-lg border-2 border-accion bg-accion-tenue p-4 outline-none" data-como-te-fue>
      <h2 className="titulo-m text-texto">{T.titulo}</h2>
      {estado === 'listo' ? (
        <>
          <Anuncio texto={P.gracias} />
          <p aria-hidden="true" className="cuerpo-s text-texto">
            {P.gracias}
          </p>
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Boton variante="secundario" disabled={estado === 'guardando'} onClick={() => void contestar('aprobe')}>
            {P.aprobe}
          </Boton>
          <Boton variante="secundario" disabled={estado === 'guardando'} onClick={() => void contestar('no_aprobe')}>
            {P.noAprobe}
          </Boton>
          <Boton variante="secundario" disabled={estado === 'guardando'} onClick={() => void contestar('no_rendi')}>
            {P.noRendi}
          </Boton>
        </div>
      )}
      {error && (
        <p role="alert" className="cuerpo-s text-flojo">
          {P.noSePudo}
        </p>
      )}
    </section>
  )
}

function ComoTeFueDeLaCuenta({
  materiaId,
  fechaExamen,
  alCambiarLaFecha,
}: {
  materiaId: number
  fechaExamen: string | null
  alCambiarLaFecha: (fechaExamen?: string, pase?: string | null) => void
}) {
  const router = useRouter()
  const [paso, setPaso] = useState<'preguntando' | 'fecha' | 'listo'>('preguntando')
  // C533 · Cuál se tocó: solo «Aprobé» archiva.
  const [enCurso, setEnCurso] = useState<ResultadoDeExamen | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function guardar(resultado: ResultadoDeExamen) {
    setEnCurso(resultado)
    const res = await pedirJson<{ ok: boolean; guardada: boolean }>(`/api/autodidacta/${materiaId}/como-te-fue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resultado }),
    })
    if ('error' in res) {
      captureClientInvariant(new Error('como-te-fue: no se guardó la respuesta'), { component: 'ComoTeFue', expected: 'respuesta guardada', received: res.codigo ?? 'error' })
    }
  }

  async function otraFecha(resultado: ResultadoDeExamen) {
    setError(null)
    await guardar(resultado)
    setEnCurso(null)
    setPaso('fecha')
  }

  async function aprobe() {
    setEnCurso('aprobe')
    setError(null)
    await guardar('aprobe')
    const res = await pedirJson<{ archivada: boolean }>(`/api/autodidacta/${materiaId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ archivar: true }),
    })
    setEnCurso(null)
    if ('error' in res) {
      setError(T.noSePudoArchivar)
      return
    }
    router.push('/autodidacta?aprobada=1')
  }

  return (
    <section id="como-te-fue" className="scroll-mt-24 space-y-3 rounded-lg border-2 border-accion bg-accion-tenue p-4" data-como-te-fue>
      <h2 className="titulo-m text-texto">{T.titulo}</h2>
      {paso === 'preguntando' ? (
        <>
          <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
          <div className="flex flex-wrap gap-2">
            <Boton variante="secundario" disabled={enCurso !== null} onClick={() => void aprobe()}>
              {enCurso === 'aprobe' ? T.archivando : T.aprobe}
            </Boton>
            <Boton variante="secundario" disabled={enCurso !== null} onClick={() => void otraFecha('no_aprobe')}>
              {enCurso === 'no_aprobe' ? T.guardando : T.noAprobe}
            </Boton>
            <Boton variante="secundario" disabled={enCurso !== null} onClick={() => void otraFecha('no_rendi')}>
              {enCurso === 'no_rendi' ? T.guardando : T.todaviaNoRendi}
            </Boton>
          </div>
        </>
      ) : paso === 'listo' ? (
        <>
          {/* CK7a: la misma región viva que CambiarFechaDelExamen; el texto visible va oculto a lectores. */}
          <Anuncio texto={AUTODIDACTA.fechaCambiada} />
          <p aria-hidden="true" className="cuerpo-s text-texto">
            {AUTODIDACTA.fechaCambiada}
          </p>
        </>
      ) : (
        <>
          <p className="cuerpo-s text-texto">{T.fechaNueva}</p>
          <CambiarFechaDelExamen materiaId={materiaId} fechaExamen={fechaExamen} abierta
            onCambio={(f, p) => {
              setPaso('listo')
              alCambiarLaFecha(f, p)
            }}
            onCancelar={() => setPaso('preguntando')}
          />
        </>
      )}
      {error && (
        <p role="alert" className="cuerpo-s text-flojo">
          {error}
        </p>
      )}
    </section>
  )
}
