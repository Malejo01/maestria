import Link from 'next/link'
import { Boton } from '@/components/sistema/boton'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { INSTITUCION as T } from '@/lib/textos'

/** L37 (C516) · Lo que ve, en lugar de un 404, la docente a la que quitaron del instituto. */
export function YaNoSosDocente({ titulo, instituto }: { titulo: string; instituto: string }) {
  return (
    <div className="mx-auto w-full max-w-xl py-8">
      <EstadoVacio
        nivel="h1"
        titulo={titulo}
        detalle={T.yaNoEsDocente.detalle(instituto)}
        accion={
          <Boton variante="secundario" asChild>
            <Link href="/teacher?seccion=alumnos&vista=grupos">{T.yaNoEsDocente.irACursos}</Link>
          </Boton>
        }
      />
    </div>
  )
}
