'use client'

import type { MouseEvent } from 'react'
import Link from 'next/link'
import { Boton } from '@/components/sistema/boton'
import { EntrarPorEmail, GoogleNoAbre } from '@/components/entrada/ingreso-en-app'
import type { IngresoEnApp } from '@/lib/app-de-meta'
import { Cargando } from '@/components/sistema/cargando'
import { useEntrarConGoogle } from '@/hooks/use-entrar-con-google'
import { almacenLocal, almacenSesion, recordarCodigo, recordarVieneDePreparar } from '@/lib/codigo-del-link'
import { olvidarPrograma, recordarPrograma } from '@/lib/preparar-programa'
import { guardarRolElegido } from '@/lib/rol-elegido'
import { INGRESO, PORTAL, PREPARAR as T } from '@/lib/textos'

/**
 * BI7c · «Entrá con Google» de /preparar, directo al proveedor: sin la pantalla
 * intermedia de /sign-in. Antes de salir deja marcado el rol alumno (para que la
 * bienvenida no lo pregunte), que viene a preparar un examen y el código del
 * link. BO2: la edad no se declara al entrar (la declaración de
 * mayor de 18 se pide al pagar el pase). Sin JavaScript, el link lleva a /sign-in como antes.
 * L60-7b: adentro de Instagram o Facebook Google no abre: con email, el botón lleva a /sign-in (que vuelve acá).
 */
export function EntrarConGoogle({ codigo, hrefDeRespaldo, vuelta, programa = null, ingresoEnApp = null }: { codigo: string | null; hrefDeRespaldo: string; vuelta: string; programa?: string | null; ingresoEnApp?: IngresoEnApp }) {
  const { entrar, abriendo, sinRed } = useEntrarConGoogle(vuelta, () => {
    guardarRolElegido('alumno')
    recordarVieneDePreparar(almacenLocal())
    recordarCodigo(almacenSesion(), almacenLocal(), codigo)
    // BR2: la bienvenida de quien entra por primera vez lo manda de vuelta al programa.
    // Sin programa (la página de siempre) se borra el de otra persona que haya usado este navegador.
    if (programa) recordarPrograma(almacenLocal(), programa)
    else olvidarPrograma(almacenLocal())
  })

  function alTocar(evento: MouseEvent) {
    evento.preventDefault()
    entrar()
  }

  if (ingresoEnApp === 'con-email') {
    return (
      <div className="w-full space-y-2">
        <GoogleNoAbre conEmail />
        <EntrarPorEmail href={hrefDeRespaldo} className="w-full" />
      </div>
    )
  }

  return (
    <div className="w-full space-y-2">
      {ingresoEnApp && <GoogleNoAbre conEmail={false} />}
      <Boton asChild className="w-full" disabled={abriendo}>
        <Link href={hrefDeRespaldo} onClick={alTocar} aria-disabled={abriendo}>
          {abriendo && <Cargando />}
          {abriendo ? INGRESO.abriendoGoogle : T.entrar}
        </Link>
      </Boton>
      {sinRed && <p role="alert" className="cuerpo-s text-flojo">{PORTAL.errores.sinRed}</p>}
    </div>
  )
}
