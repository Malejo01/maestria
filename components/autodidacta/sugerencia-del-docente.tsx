'use client'

import { Boton } from '@/components/sistema/boton'
import { CURSOS_INSTITUTO } from '@/lib/textos'

const T = CURSOS_INSTITUTO.sugerencia

/**
 * CI3 · «{docente} sugiere practicar: X · Y.» en la materia de la alumna que está en un curso. La ven todas las del curso, compartan o no,
 * y no dice cuántas la ven ni quién la practicó. «Practicar estos temas» pide la práctica de siempre con esos temas (la página decide si
 * se puede: sin `alPracticar` el botón queda apagado). Lo dibuja `CompartirConElDocente`, aparte de la tarjeta del consentimiento.
 */
export function SugerenciaDelDocente({ docente, temas, alPracticar }: { docente: string; temas: readonly string[]; alPracticar?: (temas: string[]) => void }) {
  if (temas.length === 0) return null
  return (
    <section aria-label={T.etiqueta} className="space-y-2 rounded-lg border border-accion-tenue-borde bg-accion-tenue p-4" data-sugerencia-del-docente>
      <p className="cuerpo font-semibold text-texto">{T.titulo(docente, temas)}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Boton variante="principal" disabled={!alPracticar} onClick={() => alPracticar?.([...temas])}>
          {T.practicar}
        </Boton>
        {!alPracticar && <p className="nota text-texto-suave">{T.sinPracticas}</p>}
      </div>
      <p className="nota text-texto-suave">{T.nota}</p>
    </section>
  )
}
