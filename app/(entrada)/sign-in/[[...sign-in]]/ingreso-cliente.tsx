'use client'

import { Cargando } from '@/components/sistema/cargando'
import { Suspense, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { useEntrarConGoogle } from '@/hooks/use-entrar-con-google'
import { LegalNotice } from '@/components/legal-notice'
import {
  BajadaEntrada,
  CLASE_ENLACE_ENTRADA,
  CLASE_ENLACE_SUAVE,
  Separador,
  TarjetaEntrada,
  TituloEntrada,
} from '@/components/entrada/tarjeta-entrada'
import { Boton } from '@/components/sistema/boton'
import { GoogleNoAbre } from '@/components/entrada/ingreso-en-app'
import { IngresoConEmail, type PasoDeIngresoConEmail } from '@/components/entrada/ingreso-con-email'
import { almacenLocal, esVueltaDePreparar, olvidarVieneDePreparar, recordarVieneDePreparar } from '@/lib/codigo-del-link'
import { esRolElegido, guardarRolElegido, type RolElegido } from '@/lib/rol-elegido'
import { guardarModalidadElegida, normalizarModalidad } from '@/lib/modalidad'
import { anotarQueVieneDeInstitutos } from '@/lib/aviso-del-instituto'
import { safeCallbackUrl } from '@/lib/safe-callback-url'
import { textoDeErrorDeIngreso } from '@/lib/ingreso-error'
import { esLinkDeInvitacionDeInstituto } from '@/lib/ruta-de-invitacion'
import { ENTRADA, INGRESO, INSTITUCION } from '@/lib/textos'

/**
 * El paso 2 de la entrada: el método de ingreso, DESPUÉS de haber elegido rol.
 *
 * Llega como `/sign-in?rol=docente` o `?rol=alumno`. Tiene URL propia para que
 * el botón Atrás del navegador y recargar funcionen, pero comparte la tarjeta
 * con la entrada, así que se lee como el paso siguiente y no como otra página.
 *
 * Google va primero; si el servidor tiene el correo configurado (AH1), debajo
 * aparece «Entrar con mi email» con código de 6 dígitos.
 * L60-7: adentro de la app de Instagram o Facebook (`enApp`) se invierte: el email va primero.
 */
export function IngresoCliente({ conEmail, enApp = false }: { conEmail: boolean; enApp?: boolean }) {
  return (
    // useSearchParams obliga a un límite de Suspense para poder prerenderizar.
    <Suspense fallback={<Ingreso rol={null} callbackUrl="/" conEmail={conEmail} enApp={enApp} />}>
      <IngresoDesdeLaUrl conEmail={conEmail} enApp={enApp} />
    </Suspense>
  )
}

function IngresoDesdeLaUrl({ conEmail, enApp }: { conEmail: boolean; enApp: boolean }) {
  const params = useSearchParams()
  const rol = params.get('rol')
  // AC1: la modalidad que trae el link (portada, /profes) sobrevive al ingreso
  // en localStorage, como el rol; la bienvenida la guarda con la cuenta.
  const modalidad = normalizarModalidad(params.get('modalidad'))
  useEffect(() => {
    if (modalidad) guardarModalidadElegida(modalidad)
  }, [modalidad])
  // ux68: el panel le dice una vez cómo se activa la página del instituto.
  const origen = params.get('origen')
  useEffect(() => anotarQueVieneDeInstitutos(origen), [origen])
  return (
    <Ingreso
      rol={esRolElegido(rol) ? rol : null}
      callbackUrl={safeCallbackUrl(params.get('callbackUrl'))}
      conEmail={conEmail}
      enApp={enApp}
      errorDeAuth={textoDeErrorDeIngreso(params.get('error'), conEmail)}
    />
  )
}

/**
 * L61-2: con vuelta a /preparar (el botón de /alumnos) viene a preparar un examen. Con cualquier otro destino no, y la marca de
 * otro alumno que haya usado este navegador no le toca.
 */
function marcarSiVieneDePreparar(callbackUrl: string) {
  if (esVueltaDePreparar(callbackUrl.split('?')[0])) recordarVieneDePreparar(almacenLocal())
  else olvidarVieneDePreparar(almacenLocal())
}

function Ingreso({
  rol,
  callbackUrl,
  conEmail,
  enApp,
  errorDeAuth,
}: {
  rol: RolElegido | null
  callbackUrl: string
  conEmail: boolean
  enApp: boolean
  errorDeAuth?: string
}) {
  const router = useRouter()
  const { status } = useSession()
  const { entrar: entrarConGoogle, abriendo, sinRed } = useEntrarConGoogle(callbackUrl, () => {
    // El rol tiene que sobrevivir a la ida y vuelta a Google: la bienvenida lo
    // lee al volver y no pregunta de nuevo. Ver lib/rol-elegido.ts.
    if (rol) guardarRolElegido(rol)
    marcarSiVieneDePreparar(callbackUrl)
  })
  // LS118d: el error viene del servidor y ya está dibujado al cargar; un role="alert" que no aparece después del primer dibujo
  // puede no anunciarse. El foco al montar sí lo hace leer, no mueve nada en pantalla y el aviso queda antes del botón de Google en el orden de Tab.
  const avisoDeError = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (errorDeAuth) avisoDeError.current?.focus({ preventScroll: true })
  }, [errorDeAuth])
  // Con el camino del email abierto, el formulario es lo principal y Google queda arriba como alternativa.
  // EQC8.1: con el código pedido, Google no está: queda sólo escribirlo.
  const [pasoDelEmail, setPasoDelEmail] = useState<PasoDeIngresoConEmail>('cerrado')
  const conEmailAbierto = pasoDelEmail !== 'cerrado'
  const pidiendoCodigo = pasoDelEmail === 'codigo'

  // L60-7: el orden no cambia mientras la pantalla está abierta, así que el formulario del email no se vuelve a montar.
  const emailPrimero = enApp && conEmail
  const porGoogle = !pidiendoCodigo && (
    <>
      <Boton ancho variante={emailPrimero || conEmailAbierto ? 'secundario' : 'principal'} onClick={entrarConGoogle} disabled={abriendo}>
        {abriendo && <Cargando />}
        {abriendo ? INGRESO.abriendoGoogle : INGRESO.conGoogle}
      </Boton>
      {sinRed && (
        <p role="alert" className="nota mt-2 text-flojo">
          {INGRESO.email.sinConexion}
        </p>
      )}
    </>
  )
  const porEmail = (
    <IngresoConEmail
      callbackUrl={callbackUrl}
      principal={emailPrimero}
      alCambiarDePaso={setPasoDelEmail}
      alEntrar={() => {
        if (rol) guardarRolElegido(rol)
        marcarSiVieneDePreparar(callbackUrl)
      }}
    />
  )

  // Con sesión abierta no hay nada que hacer acá.
  useEffect(() => {
    if (status === 'authenticated') router.replace(callbackUrl)
  }, [status, callbackUrl, router])

  const textos = rol ? INGRESO[rol] : INGRESO.sinRol
  const bajada = !rol && conEmail ? INGRESO.sinRol.bajadaConEmail : textos.bajada
  // L37 (C516): quien llega desde el link de un instituto sabe a qué vino y con qué cuenta entrar.
  const porInvitacion = esLinkDeInvitacionDeInstituto(callbackUrl)
  // ux67: quien vuelve a /preparar se prepara solo: ni «tus tareas» ni el código de un profe.
  const paraPreparar = rol === 'alumno' && esVueltaDePreparar(callbackUrl.split('?')[0])

  return (
    <TarjetaEntrada key={rol ?? 'sin-rol'}>
      <TituloEntrada>{textos.titulo}</TituloEntrada>
      <BajadaEntrada>{porInvitacion ? INSTITUCION.unirse.sinSesion : callbackUrl === '/practicar' ? INGRESO.paraPracticar : paraPreparar ? INGRESO.alumno.bajadaParaPreparar : bajada}</BajadaEntrada>

      {errorDeAuth && (
        <p ref={avisoDeError} tabIndex={-1} role="alert" data-error-de-ingreso className="cuerpo-s mb-4 outline-none rounded-lg border border-flojo bg-flojo-fondo p-3 text-texto">
          {errorDeAuth}
        </p>
      )}

      {enApp && !pidiendoCodigo && (
        <GoogleNoAbre conEmail={conEmail} className="mb-4" />
      )}

      {emailPrimero ? (
        <>
          {porEmail}
          {!pidiendoCodigo && <Separador>{INGRESO.email.separador}</Separador>}
          {porGoogle}
        </>
      ) : (
        <>
          {porGoogle}
          {conEmail && !pidiendoCodigo && <Separador>{INGRESO.email.separador}</Separador>}
          {conEmail && porEmail}
        </>
      )}

      <LegalNotice action="ingresar" className="mt-4" />

      {rol === 'alumno' && !paraPreparar && (
        <>
          <Separador>{ENTRADA.separador}</Separador>
          <Link href="/" className={CLASE_ENLACE_ENTRADA}>
            {INGRESO.alumno.tengoCodigo}
          </Link>
        </>
      )}

      <div className="mt-1">
        <Link href="/" className={CLASE_ENLACE_SUAVE}>
          {textos.volver}
        </Link>
      </div>
    </TarjetaEntrada>
  )
}
