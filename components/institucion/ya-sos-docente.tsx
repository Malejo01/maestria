import type { Ref } from 'react'
import { Boton } from '@/components/sistema/boton'
import { INSTITUCION as T } from '@/lib/textos'

/**
 * L46 (C581, C582) · «Listo, ya sos docente de …»: después de «Sumarme» y al volver a abrir una invitación ya usada.
 * CW7 · Enlaces comunes y no `Link`: la navegación del cliente reusa el caparazón de alumna ya pintado (el rol nuevo llega
 * del servidor, y `router.refresh()` recargaría la página con el link ya usado).
 */
export function YaSosDocente({ institucion, conCursos, tituloRef }: { institucion: string; /** Sin cursos con link no hay curso que armar. */ conCursos: boolean; tituloRef?: Ref<HTMLHeadingElement> }) {
  return (
    <div className="space-y-3">
      <h1 ref={tituloRef} tabIndex={-1} className="titulo-l text-texto outline-none [overflow-wrap:anywhere]">{T.unirse.listo(institucion)}</h1>
      {conCursos ? (
        <div className="flex flex-wrap gap-3">
          <Boton variante="principal" asChild>
            <a href="/teacher/institucion/cursos">{T.unirse.armarPrimerCurso}</a>
          </Boton>
          <Boton variante="secundario" asChild>
            <a href="/teacher">{T.unirse.irAlPanel}</a>
          </Boton>
        </div>
      ) : (
        <Boton variante="principal" asChild>
          <a href="/teacher">{T.unirse.irAlPanel}</a>
        </Boton>
      )}
    </div>
  )
}
