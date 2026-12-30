import { SessionProvider } from 'next-auth/react'
import { MarcoDeEntrada } from '@/components/entrada/marco-de-entrada'
import { SegunLaPagina } from '@/components/entrada/segun-la-pagina'

/**
 * Marco de las pantallas de entrada: la raíz, el ingreso y el link de grupo (ver `MarcoDeEntrada`).
 *
 * LS41: la entrada no sabe la sesión en el servidor (hay pantallas estáticas, como sin-conexion): la lee el navegador, una
 * vez. El link de grupo (/aula/<código>) vive aparte, en `app/(aula)`, porque sí la trae del servidor.
 *
 * L60-2: las páginas de anuncio no la montan; esa condición vive en `SegunLaPagina`, para que este layout siga siendo de
 * servidor y el marco no entre al JavaScript.
 */
export default function EntradaLayout({ children }: { children: React.ReactNode }) {
  const marco = <MarcoDeEntrada>{children}</MarcoDeEntrada>
  return (
    <SegunLaPagina anuncio={marco}>
      <SessionProvider>
        {marco}
      </SessionProvider>
    </SegunLaPagina>
  )
}
