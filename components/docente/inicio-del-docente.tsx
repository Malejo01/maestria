'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import { Aparecer } from '@/components/sistema/aparecer'
import { Boton } from '@/components/sistema/boton'
import { EVENTO_VER_DETALLE_SEMANA, type LecturaDeLaSemana } from '@/components/docente/use-esta-semana'
import { abrirAvisos, useAvisosSinLeer } from '@/lib/avisos/almacen'
import { armarInicio } from '@/lib/inicio-docente'
import { armarResumenDelLunes, esLunesEnArgentina, parrafosDelResumen } from '@/lib/resumen-lunes'
import { necesitaRevision } from '@/lib/revisa-y-aproba'
import { INICIO_DOCENTE as T, RESUMEN_LUNES as R } from '@/lib/textos'
import type { TeacherQuiz } from '@/lib/types'

/**
 * AG3 · «Para hoy»: lo urgente en una línea cada cosa, con su botón, y los
 * accesos a lo más usado. Sólo usa lecturas que ya existen (Esta semana, las
 * tareas del panel y los avisos de la campanita). Con el arranque guiado a la
 * vista se omite lo que el arranque ya pide. Sin nada que mostrar no dibuja nada.
 */
export function InicioDelDocente({
  tareas,
  lectura,
  arranque,
}: {
  tareas: TeacherQuiz[]
  lectura: LecturaDeLaSemana
  /** undefined = el arranque todavía no se leyó: no se dibuja nada hasta saberlo. */
  arranque: 'lista' | 'listo' | null | undefined
}) {
  // El conteo lo publica la campanita (una sola lectura de avisos para las dos).
  const avisosSinLeer = useAvisosSinLeer() ?? 0

  const { datos } = lectura
  const inicio = useMemo(
    () =>
      armarInicio({
        examenes: datos?.examenes ?? [],
        tareasSinAprobar: tareas.filter(necesitaRevision).length,
        primeraSinAprobar: tareas.find(necesitaRevision)?.id ?? null,
        alumnosTotal: datos?.resumen.total ?? 0,
        sinPracticar: (datos?.resumen.filas ?? []).filter((f) => !f.practico).map((f) => f.nombre),
        sinPracticarQueEntregaron: (datos?.resumen.filas ?? []).filter((f) => !f.practico && ((f.tareasEntregadas ?? 0) > 0 || typeof f.notaDeTareas === 'number')).map((f) => f.nombre),
        avisosSinLeer,
        arranque: arranque ?? null,
      }),
    [datos, tareas, avisosSinLeer, arranque],
  )

  // AY1 · Los lunes (en Argentina), el resumen de la semana, con lo mismo que el mail y un solo botón.
  const resumenLunes = useMemo(() => (datos && esLunesEnArgentina(new Date()) ? armarResumenDelLunes(datos) : null), [datos])

  if (arranque === undefined || (inicio.urgentes.length === 0 && !resumenLunes)) return null

  return (
    <>
      {resumenLunes && (
        <Aparecer>
          <section aria-labelledby="resumen-lunes-titulo" className="mb-3 space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4 sm:p-5" data-resumen-lunes>
            <h2 id="resumen-lunes-titulo" className="cuerpo font-bold text-texto">
              {R.tarjeta.titulo}
            </h2>
            <div className="space-y-1">
              {parrafosDelResumen(resumenLunes).map((linea) => (
                <p key={linea} className="cuerpo-s text-texto">
                  {linea}
                </p>
              ))}
            </div>
            <Boton variante="secundario" asChild>
              <a href="#esta-semana-titulo" aria-label={R.tarjeta.etiqueta} onClick={() => window.dispatchEvent(new Event(EVENTO_VER_DETALLE_SEMANA))}>
                {R.tarjeta.boton}
              </a>
            </Boton>
          </section>
        </Aparecer>
      )}
      {inicio.urgentes.length > 0 && (
    <Aparecer>
      <section aria-labelledby="inicio-titulo" className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4 sm:p-5" data-inicio-docente>
        <>
            <h2 id="inicio-titulo" className="cuerpo font-bold text-texto">
              {T.titulo}
            </h2>
            <ul className="divide-y divide-borde rounded-md border border-borde">
              {inicio.urgentes.map((u) => (
                <li key={u.clave} className="flex items-center gap-3 px-3 py-2" data-urgente={u.tipo}>
                  <p className="cuerpo-s min-w-0 flex-1 text-texto">
                    {u.texto}
                  </p>
                  {u.href === null ? (
                    <Boton variante="secundario" className="shrink-0" aria-label={u.etiqueta} onClick={abrirAvisos}>
                      {u.boton}
                    </Boton>
                  ) : u.href.startsWith('#') ? (
                    <Boton variante="secundario" asChild className="shrink-0">
                      <a href={u.href} aria-label={u.etiqueta} onClick={() => window.dispatchEvent(new Event(EVENTO_VER_DETALLE_SEMANA))}>
                        {u.boton}
                      </a>
                    </Boton>
                  ) : (
                    <Boton variante="secundario" asChild className="shrink-0">
                      <Link href={u.href} aria-label={u.etiqueta}>
                        {u.boton}
                      </Link>
                    </Boton>
                  )}
                </li>
              ))}
            </ul>
        </>
      </section>
    </Aparecer>
      )}
    </>
  )
}
