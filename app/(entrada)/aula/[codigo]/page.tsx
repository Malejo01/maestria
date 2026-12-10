import { LinkDeGrupo } from '@/components/entrada/link-de-grupo'
import { SessionProvider } from 'next-auth/react'
import { getSession } from '@/lib/auth-session'
import { vistaDelGrupo } from '@/lib/vista-del-grupo-server'
import { TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.unirseAUnGrupo }

export const dynamic = 'force-dynamic'

/**
 * El link de un grupo. AM8: la vista previa (materia, docente, alumnos
 * esperando) se lee acá, en el servidor, y la pantalla llega dibujada; antes
 * llegaba un «Buscando el grupo…» y el navegador pedía los datos después de
 * bajar y ejecutar el JavaScript.
 */
export default async function LinkDeGrupoPage({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params
  // La sesión baja con la página: sin ella, quien ya tiene cuenta veía primero el formulario de nombre y después «Entrar como…».
  const [resultado, session] = await Promise.all([vistaDelGrupo(codigo), getSession()])
  // El detalle de un error de la base no baja al navegador.
  const inicial = resultado.ok ? resultado : { ok: false as const, status: resultado.status, error: resultado.error }
  return (
    <SessionProvider session={session}>
      <LinkDeGrupo key={codigo} codigo={codigo} inicial={inicial} />
    </SessionProvider>
  )
}
