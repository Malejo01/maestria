import { captureRouteFailure } from '@/lib/observability'
import { codigoSugerido } from '@/lib/referidos-server'
import Link from 'next/link'
import { Logo } from '@/components/sistema/logo'
import { Boton } from '@/components/sistema/boton'
import { ResumenDePago } from '@/components/pagos/resumen-de-pago'
import { getTeacherViewer, getViewer } from '@/lib/auth-session'
import { leerPedido, precioDeLista, sePuedePagar } from '@/lib/pagos'
import { linkDeWhatsApp } from '@/lib/precios'
import { PAGAR as T, TITULOS } from '@/lib/textos'

export const metadata = { title: TITULOS.pagar, robots: { index: false, follow: false } }

export const dynamic = 'force-dynamic'

/**
 * Ronda T · C2 — /precios/pagar?plan=…&forma=…&cantidad=…: el resumen antes de
 * pagar, con "¿Tenés un código?". Hace falta la cuenta de docente (el plan se
 * acredita a esa cuenta).
 */
/** LS497: el código de un referido es solo una sugerencia que se escribe sola en el campo: si la lectura falla, el campo queda vacío y se puede pagar igual. */
async function codigoSugeridoOpcional(docenteId: string): Promise<string | null> {
  try {
    return await codigoSugerido(docenteId)
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/precios/pagar', operation: 'codigo-sugerido' })
    return null
  }
}

export default async function PagarPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const pedido = leerPedido(params)
  // E2: el pase de alumno lo paga el alumno con cuenta (no invitado); el resto, el docente.
  const esPase = pedido?.plan === 'pase_alumno'
  const viewer = esPase ? await getViewer() : null
  const docente = esPase ? (viewer && !viewer.isGuest ? viewer : null) : await getTeacherViewer()
  const volver = `/precios/pagar?${new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => typeof e[1] === 'string')).toString()}`

  // L63 (ux83): no se pide el ingreso si adentro no hay ni un pago ni, sin precio, a quién escribirle. El pase con un código en
  // el link sí: el código puede regalarlo.
  const sinPorQueEntrar =
    pedido === null || (esPase && params.codigo)
      ? null
      : !sePuedePagar(pedido)
        ? T.todaviaNoSePuede
        : precioDeLista(pedido) === null && !linkDeWhatsApp('')
          ? T.sinPrecioSinContacto
          : null
  const volverAPrecios = (
    <Link href="/precios" className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline underline-offset-4">
      {T.gracias.volverAPrecios}
    </Link>
  )

  return (
    <div className="mx-auto w-full max-w-md space-y-6">
      <header className="space-y-3 text-center">
        <Logo className="mx-auto [[data-con-barra]_&]:hidden" />
        <h1 className="titulo-l text-texto">{T.titulo}</h1>
      </header>
      {!pedido ? (
        <div className="space-y-3 text-center">
          <p className="cuerpo-s text-flojo">{T.pedidoInvalido}</p>
          {volverAPrecios}
        </div>
      ) : !docente && sinPorQueEntrar ? (
        <div className="space-y-3 text-center">
          <p className="cuerpo text-texto">{sinPorQueEntrar}</p>
          {volverAPrecios}
        </div>
      ) : !docente ? (
        <div className="flex flex-col items-center gap-3 text-center">
          <Boton asChild className="h-auto min-h-11 whitespace-normal py-2">
            <Link href={`/sign-in?${esPase ? '' : 'rol=docente&'}callbackUrl=${encodeURIComponent(volver)}`}>{T.entrar}</Link>
          </Boton>
          {volverAPrecios}
        </div>
      ) : (
        <ResumenDePago
          pedido={pedido}
          codigoInicial={typeof params.codigo === 'string' ? params.codigo : esPase ? '' : ((await codigoSugeridoOpcional(docente.id)) ?? '')}
        />
      )}
    </div>
  )
}
