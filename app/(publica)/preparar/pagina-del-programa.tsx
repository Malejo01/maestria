import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Boton } from '@/components/sistema/boton'
import { Logo } from '@/components/sistema/logo'
import { LegalNotice } from '@/components/legal-notice'
import { EntrarConGoogle } from './entrar-con-google'
import { EmpezarConElPrograma, IrALaMateria } from './empezar-con-el-programa'
import { getViewer } from '@/lib/auth-session'
import { ingresoEnAppDelPedido } from '@/lib/app-de-meta-server'
import { materiaDelProgramaDe } from '@/lib/materia-del-programa-server'
import { linkDeEntradaAlPrograma, programaDelLink, vueltaDelPrograma } from '@/lib/preparar-programa'
import { obtenerPublicadoPorSlug } from '@/lib/programas-compartidos-server'
import { PREPARAR as T } from '@/lib/textos'

/**
 * BR2 · `/preparar?programa=<slug>[&codigo=…]`: el link de un programa que armó MaestrIA para una materia.
 *
 *  - Slug que no existe, borrador o archivado (o sin la migración 071): «Este link ya no está activo».
 *  - Sin cuenta: el nombre de la materia y su carrera, qué es MaestrIA en 3 líneas y «Entrá con Google», que vuelve acá
 *    con el programa y el código dentro del `callbackUrl`.
 *  - Con cuenta: si ya tiene la materia de este programa, va a ella (no se duplica); si no, «¿Cuándo rendís?», la casilla de
 *    compartir y el diagnóstico.
 * El código no se valida acá: se aplica en el pase de la materia, donde el servidor decide. Uno inválido o vencido no frena nada.
 */
export async function PaginaDelPrograma({ programa: valor, codigo }: { programa: unknown; codigo: string | null }) {
  const slug = programaDelLink(valor)
  const programa = slug ? await obtenerPublicadoPorSlug(slug) : null
  if (!slug || !programa) {
    return (
      <div className="mx-auto w-full max-w-md space-y-6 text-center" data-preparar="programa-inactivo">
        <Logo className="mx-auto" />
        <h1 className="titulo-l text-texto">{T.programa.linkInactivo}</h1>
        {/* BR12 · Una salida: quien no tiene a quién pedirle otro link puede preparar su materia por su cuenta. */}
        <Boton asChild variante="secundario">
          <Link href="/preparar">{T.programa.prepararPorMiCuenta}</Link>
        </Boton>
      </div>
    )
  }

  const viewer = await getViewer()
  const conCuenta = Boolean(viewer && !viewer.isGuest)
  if (viewer && conCuenta) {
    const existente = await materiaDelProgramaDe(viewer.id, programa.id)
    if (existente !== null) {
      const destino = `/autodidacta/${existente}`
      if (!codigo) redirect(destino)
      return (
        <div className="mx-auto w-full max-w-md" data-preparar="programa-ya-tiene-la-materia">
          <IrALaMateria destino={destino} codigo={codigo} />
        </div>
      )
    }
  }

  const ingresoEnApp = conCuenta ? null : await ingresoEnAppDelPedido()

  return (
    <div className="mx-auto w-full max-w-md space-y-6" data-preparar={conCuenta ? 'programa-con-cuenta' : 'programa-sin-cuenta'}>
      <header className="space-y-3 text-center">
        {/* L6 · Con sesión la barra ya trae el logo: no se repite. */}
        {!conCuenta && <Logo className="mx-auto" />}
        <h1 className="titulo-l text-texto">{programa.nombre}</h1>
        {programa.carrera && <p className="cuerpo text-texto-suave">{T.programa.carreraDe(programa.carrera, programa.anio)}</p>}
      </header>
      {/* BR8 · El folleto («qué es MaestrIA») es para quien llega sin sesión. Quien ya entró va directo a «¿Cuándo rendís?». */}
      {!conCuenta && (
        // LS213: la frase y las líneas van en un mismo bloque (el mismo aire entre todas), no una suelta con el espacio de la página.
        <div className="space-y-2">
          <p className="cuerpo font-normal text-texto">{T.programa.paraEstaMateria}</p>
          <ul role="list" className="cuerpo space-y-2 font-normal text-texto">
            {T.programaLineas.map((linea) => (
              <li key={linea}>{linea}</li>
            ))}
          </ul>
        </div>
      )}
      {/* LS213: el código se muestra también con sesión (se sigue aplicando en el pase, como siempre). */}
      {conCuenta && codigo && <p className="cuerpo-s rounded-lg border border-borde bg-superficie-suave p-3 text-texto">{T.programa.conCodigo(codigo)}</p>}
      {conCuenta ? (
        <EmpezarConElPrograma slug={slug} codigo={codigo} />
      ) : (
        <>
          <p className="nota text-texto-suave">{T.mayores}</p>
          {codigo && (
            <p className="cuerpo-s rounded-lg border border-borde bg-superficie-suave p-3 text-texto">
              {T.programa.conCodigo(codigo)}
            </p>
          )}
          <EntrarConGoogle ingresoEnApp={ingresoEnApp} codigo={codigo} programa={slug} hrefDeRespaldo={linkDeEntradaAlPrograma(slug, codigo)} vuelta={vueltaDelPrograma(slug, codigo)} />
          <p className="nota -mt-3 text-center text-texto-suave">{T.programa.paraGuardar}</p>
          <LegalNotice action="ingresar" />
        </>
      )}
    </div>
  )
}
