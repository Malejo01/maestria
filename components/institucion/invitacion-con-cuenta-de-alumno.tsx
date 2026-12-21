import Link from 'next/link'
import { Boton } from '@/components/sistema/boton'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { CUENTA, INSTITUCION as T, NO_ENCONTRADA } from '@/lib/textos'

/**
 * CX2 · Lo que ve una cuenta de alumno que abre la invitación de un instituto: qué pasa y dónde está el cambio.
 * Sin botón de cambiar ni de aceptar (C186): el cambio de cuenta ya existe en el menú, con su confirmación.
 */
export function InvitacionConCuentaDeAlumno({ nombre }: { nombre: string }) {
  return (
    <EstadoVacio nivel="h1" titulo={T.unirse.titulo(nombre)} detalle={T.unirse.comoAlumno(CUENTA.cambiar.aDocente.item)}
      accion={<Boton variante="secundario" asChild><Link href="/">{NO_ENCONTRADA.irAlInicio}</Link></Boton>} />
  )
}
