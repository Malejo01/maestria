'use client'

import { useId } from 'react'
import { AnclaASeccion } from '@/components/sistema/ancla-a-seccion'
import { AUTODIDACTA_PROGRESO as P } from '@/lib/textos'
import { resumenDeLaMateria, type EstadoConConteo, type NivelDeTema } from '@/lib/autodidacta-progreso'

const RELLENO: Record<NivelDeTema, string> = { bien: 'bg-logrado', regular: 'bg-accion', flojo: 'bg-flojo', sin_datos: 'bg-borde' }

/**
 * P3-17 (C299) · «Tu avance»: cuántos temas del programa van firmes, en una cifra, una barra decorativa y una línea de detalle.
 * La cuenta es `resumenDeLaMateria` (la suma de lo que ya muestra «Cómo vas en cada unidad»). La barra es `aria-hidden`:
 * el dato está en texto. Sin resultados, sin temas o con todos los temas «Sin datos» no se dibuja (un «0 de N» se lee
 * como una nota). La barra es estática: al volver de una práctica la página se recarga y una animación no se llega a ver.
 */
export function ResumenDeAvance({
  unidades,
  estados,
  conResultados,
}: {
  unidades: readonly { id: string; name: string; topics: readonly { name: string }[] }[]
  estados: readonly EstadoConConteo[]
  conResultados: boolean
}) {
  const idTitulo = useId()
  if (!conResultados) return null
  const r = resumenDeLaMateria(unidades, estados)
  if (r.total === 0 || r.sinDatos === r.total) return null
  const partes = [r.flojo > 0 ? P.avance.aReforzar(r.flojo) : null, r.regular > 0 ? P.avance.enRegular(r.regular) : null, r.sinDatos > 0 ? P.resumenSinDatos(r.sinDatos) : null].filter(Boolean)
  const segmentos: { nivel: NivelDeTema; n: number }[] = [
    { nivel: 'bien', n: r.bien },
    { nivel: 'regular', n: r.regular },
    { nivel: 'flojo', n: r.flojo },
    { nivel: 'sin_datos', n: r.sinDatos },
  ]
  return (
    <section aria-labelledby={idTitulo} className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-resumen-de-avance="">
      <h2 id={idTitulo} className="titulo-m text-texto">
        {P.avance.titulo}
      </h2>
      <p className="cuerpo-s font-semibold text-texto" data-avance-cifra="">
        {r.bien === r.total ? P.avance.todoEnBien : P.resumen(r.bien, r.total)}
      </p>
      <div aria-hidden="true" className="flex h-2 overflow-hidden rounded-sm bg-superficie-suave" data-avance-barra="">
        {segmentos
          .filter((s) => s.n > 0)
          .map((s) => (
            <div key={s.nivel} className={`h-full ${RELLENO[s.nivel]}`} data-nivel={s.nivel} style={{ width: `${(s.n / r.total) * 100}%` }} />
          ))}
      </div>
      {partes.length > 0 && (
        <p className="nota text-texto-suave" data-avance-detalle="">
          {partes.join(' · ')}
        </p>
      )}
      <AnclaASeccion
        destino="progreso-unidades"
        className="nota inline-flex min-h-11 items-center text-accion underline hover:text-accion-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
      >
        {P.avance.verPorUnidad}
      </AnclaASeccion>
    </section>
  )
}
