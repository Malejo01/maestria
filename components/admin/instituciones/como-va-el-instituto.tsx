import { useId } from 'react'
import Link from 'next/link'
import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import type { FilaDelInstituto } from '@/lib/como-va-el-instituto-server'
import { ALUMNOS_DEL_PROGRAMA as T } from '@/lib/textos'

/** CX3 · Los números sin nombre de BR3, un programa por fila. Solo recibe conteos ya leídos. */
export function ComoVaElInstituto({ filas }: { filas: readonly FilaDelInstituto[] }) {
  const titulo = useId()
  return (
    <section className="space-y-3" aria-labelledby={titulo} data-como-va-el-instituto>
      <h2 id={titulo} className="titulo-m text-texto">{T.titulo}</h2>
      <p className="nota text-texto-suave">{T.numeros}</p>
      <TablaConScroll etiqueta={T.titulo} primeraFija className="rounded-lg border border-borde bg-superficie-tarjeta">
        <table aria-label={T.titulo} className="cuerpo-s w-full text-left">
          <thead>
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold"><span className="sr-only">{T.titulo}</span></th>
              <th scope="col" className="whitespace-nowrap px-4 py-3 font-semibold">{T.entraron}</th>
              <th scope="col" className="px-4 py-3 font-semibold">{T.diagnostico}</th>
              <th scope="col" className="px-4 py-3 font-semibold">{T.practicaron}</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.programaId} className="border-t border-borde" data-programa={f.programaId}>
                <th scope="row" className="px-4 py-3 font-semibold text-texto">
                  <Link href={`/admin/programas/${f.programaId}/alumnos`} className="inline-flex min-h-11 items-center text-accion hover:underline">{f.nombre}</Link>
                </th>
                <td className="whitespace-nowrap px-4 py-3 tabular-nums text-texto">{f.entraron}</td>
                <td className="whitespace-nowrap px-4 py-3 tabular-nums text-texto">
                  {f.diagnostico}
                  {f.sobre === 'aceptaron' && <span className="nota text-texto-suave">{T.soloAceptaronEtiqueta}</span>}
                </td>
                <td className="whitespace-nowrap px-4 py-3 tabular-nums text-texto">
                  {f.practicaron}
                  {f.sobre === 'aceptaron' && <span className="nota text-texto-suave">{T.soloAceptaronEtiqueta}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TablaConScroll>
    </section>
  )
}
