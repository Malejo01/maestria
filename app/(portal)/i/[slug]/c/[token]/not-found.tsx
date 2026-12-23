import type { Metadata } from 'next'
import { Boton } from '@/components/sistema/boton'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { CURSOS_INSTITUTO } from '@/lib/textos'
import { IrAlInstituto } from './ir-al-instituto'

const T = CURSOS_INSTITUTO.sumarse.linkNoSirve

export const metadata: Metadata = { title: T.titulo, robots: { index: false, follow: false } }

/**
 * BZ5 (P1-4) · El link de un curso que no sirve. Sigue siendo un 404 y NO distingue el motivo (vencido, renovado, curso cerrado, inventado
 * o sin las llaves): quien lo recibe no aprende nada del curso. Pide un link nuevo a la docente.
 * DD3 (C245): «Ir al inicio» vuelve al portal del mismo instituto (`/i/<slug>`), no a la portada pública (la decisión de BZ5).
 */
export default function LinkDeCursoQueNoSirve() {
  return (
    <div className="w-full max-w-md" data-link-de-curso-no-sirve>
      <EstadoVacio
        nivel="h1"
        titulo={T.titulo}
        detalle={T.detalle}
        accion={
          <Boton variante="principal" asChild>
            <IrAlInstituto>{T.irAlInicio}</IrAlInstituto>
          </Boton>
        }
      />
    </div>
  )
}
