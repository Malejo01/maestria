'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { signIn } from 'next-auth/react'
import { hayConexionParaEntrar } from '@/lib/hay-conexion-para-entrar'
import { Boton } from '@/components/sistema/boton'
import { Campo } from '@/components/sistema/campo'
import { Cargando } from '@/components/sistema/cargando'
import { CLASE_ENLACE_SUAVE } from '@/components/entrada/tarjeta-entrada'
import { EMAIL_PROVIDER_ID, normalizarCodigo, normalizarEmail } from '@/lib/ingreso-email-formato'
import { INGRESO } from '@/lib/textos'

const T = INGRESO.email

export type PasoDeIngresoConEmail = 'cerrado' | 'email' | 'codigo'
type Paso = PasoDeIngresoConEmail

/** Segundos antes de poder pedir otro código. */
const ESPERA_PARA_OTRO = 30

/**
 * AH1: entrar con email y un código de 6 dígitos. Tres pasos en el mismo
 * lugar: botón cerrado, email, código. El rol y la modalidad se guardan antes
 * de entrar (`alEntrar`), igual que con Google.
 */
export function IngresoConEmail({
  callbackUrl,
  alEntrar,
  alCambiarDePaso,
}: {
  callbackUrl: string
  alEntrar: () => void
  /** AQ4: para que la pantalla ponga a Google como alternativa mientras se escribe el email o el código. */
  alCambiarDePaso?: (paso: PasoDeIngresoConEmail) => void
}) {
  const [paso, setPasoLocal] = useState<Paso>('cerrado')
  function setPaso(nuevo: Paso) {
    setPasoLocal(nuevo)
    alCambiarDePaso?.(nuevo)
  }
  const [email, setEmail] = useState('')
  const [codigo, setCodigo] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [ocupado, setOcupado] = useState(false)
  const [espera, setEspera] = useState(0)
  const [aviso, setAviso] = useState<string | undefined>()
  /** El código venció o se agotaron los intentos: lo que sigue es pedir otro. */
  const [hayQuePedirOtro, setHayQuePedirOtro] = useState(false)

  useEffect(() => {
    if (espera <= 0) return
    const t = setTimeout(() => setEspera((e) => e - 1), 1000)
    return () => clearTimeout(t)
  }, [espera])

  async function pedir(evento?: FormEvent, otro = false) {
    evento?.preventDefault()
    const limpio = normalizarEmail(email)
    if (!limpio) {
      setError(T.emailInvalido)
      return
    }
    setError(undefined)
    setAviso(undefined)
    setOcupado(true)
    try {
      const res = await fetch('/api/ingreso/codigo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: limpio }),
      })
      if (res.ok) {
        setEmail(limpio)
        setCodigo('')
        setHayQuePedirOtro(false)
        setEspera(ESPERA_PARA_OTRO)
        setPaso('codigo')
        if (otro) {
          setAviso(T.otroCodigoListo)
          setTimeout(() => document.getElementById('ingreso-codigo')?.focus(), 0)
        }
      } else if (res.status === 429) setError(T.limite)
      else if (res.status === 400) setError(T.emailInvalido)
      else setError(T.noSePudoEnviar)
    } catch {
      setError(T.sinConexion)
    } finally {
      setOcupado(false)
    }
  }

  async function entrar(evento: FormEvent) {
    evento.preventDefault()
    const limpio = normalizarCodigo(codigo)
    if (!limpio) {
      setError(T.codigoInvalido)
      return
    }
    setError(undefined)
    setOcupado(true)
    try {
      // EQC8.5: sin red, `signIn` saca de la app.
      if (!(await hayConexionParaEntrar())) {
        setError(T.sinConexion)
        setOcupado(false)
        return
      }
      alEntrar()
      const res = await signIn(EMAIL_PROVIDER_ID, { email, codigo: limpio, redirect: false })
      if (res?.error && res.error !== 'CredentialsSignin') {
        // No falló el código sino el servidor: el mismo sirve para probar de nuevo.
        setError(INGRESO.errores.configuracion)
        setOcupado(false)
        return
      }
      if (res?.error) {
        setError(
          res.code === 'codigo_vencido' ? T.vencido : res.code === 'codigo_sin_intentos' ? T.sinIntentos : T.incorrecto,
        )
        setAviso(undefined)
        setHayQuePedirOtro(res.code === 'codigo_vencido' || res.code === 'codigo_sin_intentos')
        setOcupado(false)
        return
      }
      // Recarga completa: así la sesión nueva ya está en la primera pantalla.
      window.location.assign(callbackUrl)
    } catch {
      setError(T.sinConexion)
      setOcupado(false)
    }
  }

  if (paso === 'cerrado') {
    return (
      <Boton ancho variante="secundario" onClick={() => setPaso('email')}>
        {T.abrir}
      </Boton>
    )
  }

  if (paso === 'email') {
    return (
      <form onSubmit={pedir} noValidate className="flex flex-col gap-3">
        <Campo
          id="ingreso-email"
          etiqueta={T.etiquetaEmail}
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="go"
          aria-required="true"
          placeholder={T.ejemploEmail}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={error}
        />
        <Boton ancho type="submit" disabled={ocupado}>
          {ocupado && <Cargando />}
          {ocupado ? T.enviando : T.pedirCodigo}
        </Boton>
        <button
          type="button"
          className={CLASE_ENLACE_SUAVE}
          onClick={() => {
            setError(undefined)
            setPaso('cerrado')
          }}
        >
          {T.volver}
        </button>
      </form>
    )
  }

  return (
    <form onSubmit={entrar} noValidate className="flex flex-col gap-3">
      <p className="nota text-texto-suave">{T.enviadoA(email)}</p>
      <p className="nota text-texto-suave">{T.revisaSpam}</p>
      <p className="nota text-texto" role="status">
        {aviso}
      </p>
      <Campo
        id="ingreso-codigo"
        etiqueta={T.etiquetaCodigo}
        inputMode="numeric"
        autoComplete="one-time-code"
        enterKeyHint="go"
        pattern="[0-9]*"
        maxLength={7}
        autoFocus
        aria-required="true"
        value={codigo}
        onChange={(e) => setCodigo(e.target.value)}
        error={error}
      />
      <Boton ancho type="submit" variante={hayQuePedirOtro ? 'secundario' : 'principal'} disabled={ocupado}>
        {ocupado && <Cargando />}
        {ocupado ? T.entrando : T.entrar}
      </Boton>
      <div className="flex flex-wrap gap-x-4">
        {hayQuePedirOtro ? (
          <Boton ancho disabled={ocupado || espera > 0} onClick={() => void pedir(undefined, true)}>
            {espera > 0 ? T.otroCodigoEn(espera) : T.pedirOtro}
          </Boton>
        ) : (
          <button type="button" className={CLASE_ENLACE_SUAVE} disabled={ocupado || espera > 0} onClick={() => void pedir(undefined, true)}>
            {espera > 0 ? T.otroCodigoEn(espera) : T.pedirOtro}
          </button>
        )}
        <button
          type="button"
          className={CLASE_ENLACE_SUAVE}
          onClick={() => {
            setError(undefined)
            setPaso('email')
          }}
        >
          {T.cambiarEmail}
        </button>
      </div>
    </form>
  )
}
