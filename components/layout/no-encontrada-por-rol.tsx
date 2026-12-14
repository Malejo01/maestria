import { PaginaNoEncontrada } from '@/components/layout/pagina-no-encontrada'
import { getViewer } from '@/lib/auth-session'
import { inicioPorRol } from '@/lib/inicio-por-rol'

/**
 * BD10 + LS458 · La 404 con «Ir al inicio» según el rol de quien mira. La usan la raíz y cada sección con marco propio
 * (`app/(app)/not-found.tsx`, `app/admin/not-found.tsx`): ahí Next la dibuja adentro del marco y la barra se conserva.
 * Si leer la sesión falla, se muestra igual, con «Ir al inicio» hacia «/».
 */
export async function NoEncontradaPorRol() {
  let inicio = '/'
  try {
    inicio = inicioPorRol(await getViewer())
  } catch {
    inicio = '/'
  }
  return <PaginaNoEncontrada inicio={inicio} />
}
