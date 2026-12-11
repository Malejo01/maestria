'use client'

import { useEffect, useState, type MouseEvent } from 'react'
import Link from 'next/link'
import { signIn } from 'next-auth/react'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { almacenLocal, almacenSesion, recordarCodigo, recordarVieneDePreparar } from '@/lib/codigo-del-link'
import { olvidarPrograma, recordarPrograma } from '@/lib/preparar-programa'
import { guardarRolElegido } from '@/lib/rol-elegido'
import { INGRESO, PREPARAR as T } from '@/lib/textos'

/**
 * BI7c · «Entrá con Google» de /preparar, directo al proveedor: sin la pantalla
 * intermedia de /sign-in. Antes de salir deja marcado el rol alumno (para que la
 * bienvenida no lo pregunte), que viene a preparar un examen y el código del
 * link. BO2: la edad no se declara al entrar (la declaración de
 * mayor de 18 se pide al pagar el pase). Sin JavaScript, el link lleva a /sign-in como antes.
 */
export function EntrarConGoogle({ codigo, hrefDeRespaldo, vuelta, programa = null }: { codigo: string | null; hrefDeRespaldo: string; vuelta: string; programa?: string | null }) {
  const [abriendo, setAbriendo] = useState(false)

  // Al volver atrás desde Google la página sale del bfcache con el estado de «abriendo»: se destraba.
  useEffect(() => {
    const alMostrar = () => setAbriendo(false)
    window.addEventListener('pageshow', alMostrar)
    return () => window.removeEventListener('pageshow', alMostrar)
  }, [])

  function entrar(evento: MouseEvent) {
    evento.preventDefault()
    if (abriendo) return
    setAbriendo(true)
    guardarRolElegido('alumno')
    recordarVieneDePreparar(almacenLocal())
    recordarCodigo(almacenSesion(), almacenLocal(), codigo)
    // BR2: la bienvenida de quien entra por primera vez lo manda de vuelta al programa.
    // Sin programa (la página de siempre) se borra el de otra persona que haya usado este navegador.
    if (programa) recordarPrograma(almacenLocal(), programa)
    else olvidarPrograma(almacenLocal())
    signIn('google', { callbackUrl: vuelta }).catch(() => setAbriendo(false))
  }

  return (
    <Boton asChild className="w-full" disabled={abriendo}>
      <Link href={hrefDeRespaldo} onClick={entrar} aria-disabled={abriendo}>
        {abriendo && <Cargando />}
        {abriendo ? INGRESO.abriendoGoogle : T.entrar}
      </Link>
    </Boton>
  )
}
