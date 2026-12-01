'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import { Aparecer } from '@/components/sistema/aparecer'
import { Boton } from '@/components/sistema/boton'
import { EVENTO_VER_DETALLE_SEMANA, type LecturaDeLaSemana } from '@/components/docente/use-esta-semana'
import { abrirAvisos, useAvisosSinLeer } from '@/lib/avisos/almacen'
import { armarInicio } from '@/lib/inicio-docente'
import { necesitaRevision } from '@/lib/revisa-y-aproba'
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
  alAgregarAlumno,
}: {
  tareas: TeacherQuiz[]
  lectura: LecturaDeLaSemana
  /** undefined = el arranque todavía no se leyó: no se dibuja nada hasta saberlo. */
  arranque: 'lista' | 'listo' | null | undefined
  alAgregarAlumno: () => void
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
        avisosSinLeer,
        arranque: arranque ?? null,
      }),
    [datos, tareas, avisosSinLeer, arranque],
  )

  if (arranque === undefined || (inicio.urgentes.length === 0 && !inicio.accesos)) return null

  return (
    <Aparecer>
      <section aria-labelledby="inicio-titulo" className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4 sm:p-5" data-inicio-docente>
        {inicio.urgentes.length > 0 && (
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
        )}
        {inicio.urgentes.length === 0 && inicio.accesos && (
          <h2 id="inicio-titulo" className="sr-only">
            {T.titulo}
          </h2>
        )}
        {inicio.accesos && (
          <nav aria-label={T.accesosEtiqueta} className="flex flex-wrap gap-2">
            <Boton onClick={alAgregarAlumno}>{T.accesos.agregarAlumno}</Boton>
            <Boton variante="secundario" asChild>
              <Link href="/teacher?seccion=tareas&armar=1">{T.accesos.armarTarea}</Link>
            </Boton>
            <Boton variante="secundario" asChild>
              <Link href="/teacher?seccion=materias">{T.accesos.misMaterias}</Link>
            </Boton>
          </nav>
        )}
      </section>
    </Aparecer>
  )
}
