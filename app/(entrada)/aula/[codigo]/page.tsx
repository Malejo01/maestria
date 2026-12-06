import { LinkDeGrupo } from '@/components/entrada/link-de-grupo'
import { SessionProvider } from 'next-auth/react'
import { getSession } from '@/lib/auth-session'
import { vistaDelGrupo } from '@/lib/vista-del-grupo-server'

/**
 * El link de un grupo. AM8: la vista previa (materia, docente, alumnos
 * esperando) se lee acá, en el servidor, y la pantalla llega dibujada; antes
 * llegaba un «Buscando el grupo…» y el navegador pedía los datos después de
 * bajar y ejecutar el JavaScript.
 */
export default async function LinkDeGrupoPage({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params
  // La sesión baja con la página: sin ella, quien ya tiene cuenta veía primero el formulario de nombre y después «Entrar como…».
  const [inicial, session] = await Promise.all([vistaDelGrupo(codigo), getSession()])
  return (
    <SessionProvider session={session}>
      <LinkDeGrupo codigo={codigo} inicial={inicial} />
    </SessionProvider>
  )
}
