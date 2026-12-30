import { redirect } from 'next/navigation'
import { Logo } from '@/components/sistema/logo'
import { LegalNotice } from '@/components/legal-notice'
import { EntrarConGoogle } from './entrar-con-google'
import { getViewer } from '@/lib/auth-session'
import { ingresoEnAppDelPedido } from '@/lib/app-de-meta-server'
import { codigoDelLink, destinoDelPrograma, linkDeEntrada } from '@/lib/codigo-del-link'
import { PaginaDelPrograma } from './pagina-del-programa'
import { PREPARAR as T } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/** Es un link para compartir por WhatsApp, no una página para buscar: no se indexa. */
export const metadata = { title: T.titulo, robots: { index: false, follow: false } }

/**
 * BI4 · /preparar y /preparar?codigo=XXXX: el link que un instituto le pasa a
 * su alumno. Sin cuenta, una página corta y «Entrá con Google» (que vuelve acá
 * con el código). Con cuenta, directo al paso que le toca: subir el programa, en /autodidacta
 * (BO2: sin declarar la edad; se pide al pagar el pase). BR2: con `?programa=<slug>` es la página de ese programa
 * (`pagina-del-programa.tsx`). El código no se valida
 * acá: se aplica en el pase de la materia, donde el servidor decide.
 */
export default async function PrepararPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const codigo = codigoDelLink(params.codigo)
  // BR2: con `?programa=` es la página del programa (también si el slug es raro: dice «ya no está activo»).
  if (params.programa !== undefined) return <PaginaDelPrograma programa={params.programa} codigo={codigo} />
  const viewer = await getViewer()
  if (viewer && !viewer.isGuest) redirect(destinoDelPrograma(codigo))
  const ingresoEnApp = await ingresoEnAppDelPedido()

  return (
    <div className="w-full max-w-md space-y-6" data-preparar={codigo ? 'con-codigo' : 'sin-codigo'}>
      <header className="space-y-3 text-center">
        <Logo className="mx-auto" />
        <h1 className="titulo-l text-texto">{T.titulo}</h1>
      </header>
      <ul role="list" className="cuerpo space-y-2 text-texto">
        {T.lineas.map((linea) => (
          <li key={linea}>{linea}</li>
        ))}
      </ul>
      <p className="nota text-texto-suave">{T.mayores}</p>
      {codigo && (
        <p role="status" className="cuerpo-s rounded-lg border border-borde bg-superficie-suave p-3 text-texto">
          {T.conCodigo(codigo)}
        </p>
      )}
      <EntrarConGoogle
        ingresoEnApp={ingresoEnApp}
        codigo={codigo}
        hrefDeRespaldo={linkDeEntrada(codigo)}
        vuelta={codigo ? `/preparar?codigo=${encodeURIComponent(codigo)}` : '/preparar'}
      />
      <LegalNotice action="ingresar" />
    </div>
  )
}
