'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import { Aparecer } from '@/components/sistema/aparecer'
import { Boton } from '@/components/sistema/boton'
import { EVENTO_VER_DETALLE_SEMANA, type LecturaDeLaSemana } from '@/components/docente/use-esta-semana'
import { abrirAvisos, useAvisosSinLeer } from '@/lib/avisos/almacen'
import { armarInicio, arranqueSabidoPorLaSemana } from '@/lib/inicio-docente'
import { EsqueletoParaHoy } from '@/components/docente/esqueletos'
import { TarjetaDelLunes } from '@/components/docente/tarjeta-del-lunes'
import { armarResumenDelLunes, esLunesEnArgentina } from '@/lib/resumen-lunes'
import { necesitaRevision } from '@/lib/revisa-y-aproba'
import { entregoSinPracticar, entregoTarea } from '@/lib/esta-semana'
import { INICIO_DOCENTE as T } from '@/lib/textos'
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
  // EQB8.5 · Con la semana ya leída (en el servidor), «Para hoy» no espera al arranque cuando éste no puede cambiar lo que se ve.
  const arranqueEfectivo = arranque === undefined && datos ? arranqueSabidoPorLaSemana((datos.resumen.filas ?? []).filter(entregoTarea).length) : arranque
  // AY1 · Los lunes (en Argentina), el resumen de la semana, con lo mismo que el mail y un solo botón.
  const resumenLunes = useMemo(() => (datos && esLunesEnArgentina(new Date()) ? armarResumenDelLunes(datos) : null), [datos])
  // C494 · Las tareas que el resumen ya cuenta (una línea por curso con tarea).
  const tareasDelResumen = useMemo(() => (resumenLunes ? (datos?.cursos ?? []).flatMap((c) => (c.tarea ? [c.tarea.id] : [])) : []), [datos, resumenLunes])

  const inicio = useMemo(
    () =>
      armarInicio({
        examenes: datos?.examenes ?? [],
        tareasSinAprobar: tareas.filter(necesitaRevision).length,
        primeraSinAprobar: tareas.find(necesitaRevision)?.id ?? null,
        alumnosTotal: datos?.resumen.total ?? 0,
        sinPracticar: (datos?.resumen.filas ?? []).filter((f) => !f.practico).map((f) => f.nombre),
        sinPracticarQueEntregaron: (datos?.resumen.filas ?? []).filter(entregoSinPracticar).map((f) => f.nombre),
        entregaron: (datos?.resumen.filas ?? []).filter(entregoTarea).map((f) => f.nombre),
        ultimaEntrega: datos?.ultimaEntrega ?? null,
        entregasPorTarea: datos?.entregasPorTarea,
        tareasDelResumen,
        vencidas: datos?.vencidas,
        cerradas: datos?.cerradas,
        rindiendoAhora: datos?.rindiendoAhora ?? null,
        paraCorregir: datos?.paraCorregir ?? 0,
        cortasParaRevisar: datos?.cortasParaRevisar ?? 0,
        notasBajas: datos?.notasBajas,
        avisosSinLeer,
        arranque: arranqueEfectivo ?? null,
      }),
    [datos, tareas, avisosSinLeer, arranqueEfectivo, tareasDelResumen],
  )

  // BD4 · Mientras no se sabe qué hay, se reserva el alto de «Para hoy»: lo que llega después no empuja lo de abajo.
  if (arranqueEfectivo === undefined || (!datos && !lectura.fallo)) return <EsqueletoParaHoy />
  if (inicio.urgentes.length === 0 && !resumenLunes) return null

  return (
    <>
      {resumenLunes && <TarjetaDelLunes resumen={resumenLunes} />}
      {inicio.urgentes.length > 0 && (
        <Aparecer>
          <section aria-labelledby="inicio-titulo" className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4 sm:p-5" data-inicio-docente>
            <>
                <h2 id="inicio-titulo" className="cuerpo font-bold text-texto">
                  {T.titulo}
                </h2>
                <ul role="list" className="divide-y divide-borde rounded-md border border-borde">
                  {inicio.urgentes.map((u) => (
                    <li key={u.clave} className="flex flex-col items-stretch gap-2 px-3 py-2 sm:flex-row sm:items-center sm:gap-3" data-urgente={u.tipo}>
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
