'use client'

import { useEffect, useRef, useState } from 'react'
import { TemasPorUnidad } from '@/components/alumno/temas-por-unidad'
import { vistaDelAulaParaAlumno } from '@/lib/aula-pendiente'
import { pedirJson } from '@/lib/pedir-json'
import { MIS_TAREAS_ALUMNO } from '@/lib/textos'
import type { StudentClassroom } from '@/lib/types'

const T = MIS_TAREAS_ALUMNO.secciones

/**
 * AK2 · En /practicar, para quien está en un grupo: arriba «Temas de tu profe»
 * (un clic practica un tema abierto, sin nota) y debajo queda el flujo libre.
 * Sin grupo, o sin sesión, no se dibuja nada y /practicar queda como estaba.
 */
export function TemasDeTuProfe({ alResolver, inicial }: { alResolver?: () => void; inicial?: StudentClassroom[] } = {}) {
  const [armando, setArmando] = useState(false)
  const resolver = useRef(alResolver)
  useEffect(() => {
    resolver.current = alResolver
  })
  const [grupos, setGrupos] = useState<StudentClassroom[] | null>(inicial ?? null)

  useEffect(() => {
    // AQ1: si la página ya trajo los grupos desde el servidor no se vuelven a pedir.
    if (inicial) return
    let vigente = true
    void pedirJson<{ classrooms?: StudentClassroom[] }>('/api/student/classrooms').then((r) => {
      if (!vigente) return
      setGrupos('error' in r ? [] : (r.data.classrooms ?? []))
      // AL3: avisa que ya se sabe si hay grupos, para que la pantalla no se empuje después.
      resolver.current?.()
    })
    return () => {
      vigente = false
    }
  }, [inicial])

  const abiertos = (grupos ?? []).filter((g) => g.status !== 'closed' && vistaDelAulaParaAlumno(g) === 'material')
  if (abiertos.length === 0) return null

  return (
    <section aria-labelledby="temas-de-tu-profe" className="mx-auto flex max-w-3xl flex-col gap-3 px-4 pt-2" data-seccion="temas-de-tu-profe">
      <div>
        <h2 id="temas-de-tu-profe" className="titulo-m text-texto">
          {T.temasDeTuProfe}
        </h2>
        <p className="cuerpo-s text-texto-suave">{T.temasDeTuProfeDetalle}</p>
      </div>
      {abiertos.map((grupo) => {
        const temas = (grupo.unidadesDePractica ?? grupo.units ?? []).flatMap((u) => u.topics)
        return (
          <div key={grupo.id} className="rounded-lg border border-borde bg-superficie-tarjeta p-4" data-practica-grupo={grupo.id}>
            <h3 className="cuerpo mb-2 text-texto">{grupo.subjectName}</h3>
            {temas.length === 0 ? (
              <p className="cuerpo-s text-texto-suave">{T.sinTemas}</p>
            ) : (
              <TemasPorUnidad classroom={grupo} bloqueado={armando} alCambiar={setArmando} />
            )}
          </div>
        )
      })}
      <h2 className="titulo-m mt-2 text-texto">{T.porTuCuenta}</h2>
    </section>
  )
}
