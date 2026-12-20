'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Boton } from '@/components/sistema/boton'
import { CambiarFechaDelExamen } from '@/components/alumno/cambiar-fecha-del-examen'
import { pedirJson } from '@/lib/pedir-json'
import { AUTODIDACTA } from '@/lib/textos'

const T = AUTODIDACTA.comoTeFue

/**
 * BK3 · «¿Cómo te fue?», desde el día después del examen. «Aprobé» archiva la materia (sale de la lista
 * principal; está en «Archivadas») y vuelve a la lista. «No aprobé» y «Todavía no rendí» piden la fecha
 * nueva (el mismo formulario de siempre, ya abierto) y, al guardarla, `alCambiarLaFecha` relee el plan.
 * Solo en la app: sin mails.
 */
export function ComoTeFue({
  materiaId,
  fechaExamen,
  alCambiarLaFecha,
}: {
  materiaId: number
  fechaExamen: string | null
  alCambiarLaFecha: () => void
}) {
  const router = useRouter()
  const [paso, setPaso] = useState<'preguntando' | 'fecha'>('preguntando')
  const [archivando, setArchivando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function aprobe() {
    setArchivando(true)
    setError(null)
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
            <Boton variante="secundario" disabled={archivando} onClick={() => setPaso('fecha')}>
              {T.noAprobe}
            </Boton>
            <Boton variante="secundario" disabled={archivando} onClick={() => setPaso('fecha')}>
              {T.todaviaNoRendi}
            </Boton>
          </div>
        </>
      ) : (
        <>
          <p className="cuerpo-s text-texto">{T.fechaNueva}</p>
          <CambiarFechaDelExamen materiaId={materiaId} fechaExamen={fechaExamen} abierta
            onCambio={alCambiarLaFecha}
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
