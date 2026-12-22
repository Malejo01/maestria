'use client'

import { useState } from 'react'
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
export function ComoTeFue({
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
  const [archivando, setArchivando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function guardar(resultado: ResultadoDeExamen) {
    setArchivando(true)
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
    setArchivando(true)
    await guardar(resultado)
    setArchivando(false)
    setPaso('fecha')
  }

  async function aprobe() {
    setArchivando(true)
    setError(null)
    await guardar('aprobe')
    const res = await pedirJson<{ archivada: boolean }>(`/api/autodidacta/${materiaId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ archivar: true }),
    })
    setArchivando(false)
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
            <Boton variante="secundario" disabled={archivando} onClick={() => void aprobe()}>
              {archivando ? T.archivando : T.aprobe}
            </Boton>
            <Boton variante="secundario" disabled={archivando} onClick={() => void otraFecha('no_aprobe')}>
              {T.noAprobe}
            </Boton>
            <Boton variante="secundario" disabled={archivando} onClick={() => void otraFecha('no_rendi')}>
              {T.todaviaNoRendi}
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
