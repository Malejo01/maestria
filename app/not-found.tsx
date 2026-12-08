import type { Metadata } from 'next'
import { PaginaNoEncontrada } from '@/components/layout/pagina-no-encontrada'
import { getViewer } from '@/lib/auth-session'
import { inicioPorRol } from '@/lib/inicio-por-rol'
import { NO_ENCONTRADA } from '@/lib/textos'

/**
 * BD10 · La 404 de toda la app (también la de /teacher, /aulas y /admin: están
 * bajo el layout raíz, así que no hacen falta not-found por grupo). El proxy
 * reescribe /admin sin permiso a una ruta inexistente y cae acá.
 * Si leer la sesión falla, se muestra igual, con «Ir al inicio» hacia «/».
 */
export const metadata: Metadata = { title: NO_ENCONTRADA.tituloPestana }

export default async function NotFound() {
  let inicio = '/'
  try {
    inicio = inicioPorRol(await getViewer())
  } catch {
    inicio = '/'
  }
  return <PaginaNoEncontrada inicio={inicio} />
}
