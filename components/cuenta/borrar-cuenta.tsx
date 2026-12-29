'use client'

import { useCallback, useId, useState } from 'react'
import { signOut } from 'next-auth/react'
import { Boton } from '@/components/sistema/boton'
import { Campo } from '@/components/sistema/campo'
import { Cargando } from '@/components/sistema/cargando'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { useEnvioUnico } from '@/hooks/use-envio-unico'
import { hayAlgo, PALABRA_DE_BAJA, type LoQueSePierde, type MotivoDeBloqueo } from '@/lib/baja-de-cuenta'
import { LEGAL_CONTACT_EMAIL } from '@/lib/legal-config'
import { limpiarLoDeLaPersona } from '@/lib/limpiar-navegador'
import { pedirJson } from '@/lib/pedir-json'
import { sigueVigente, useCargaInicial } from '@/lib/use-carga-inicial'
import { BAJA_DE_CUENTA as T } from '@/lib/textos'

const RUTA = '/api/cuenta/baja'
const DESPUES = '/cuenta-borrada'

interface Estado {
  perdida: LoQueSePierde
  bloqueos: MotivoDeBloqueo[]
}

/** Los renglones de lo que se pierde como docente y como alumno; solo los que tienen algo. */
function renglones({ docente, alumno }: LoQueSePierde) {
  const comoDocente = [
    docente.materias > 0 && T.materias(docente.materias),
    docente.tareas > 0 && T.tareas(docente.tareas),
    docente.grupos > 0 && T.grupos(docente.grupos),
    docente.cursosDelInstituto > 0 && T.cursosDelInstituto(docente.cursosDelInstituto),
    docente.alumnos > 0 && T.alumnos(docente.alumnos),
    docente.intentosDeAlumnos > 0 && T.notasDeAlumnos(docente.intentosDeAlumnos),
    docente.intentosDeInvitados > 0 && T.notasDeInvitados(docente.intentosDeInvitados),
    docente.grupos > 0 && T.devoluciones,
  ].filter((r): r is string => typeof r === 'string')
  const comoAlumno = [
    alumno.tareasEntregadas > 0 && T.tareasEntregadas(alumno.tareasEntregadas),
    alumno.intentos > 0 && T.intentos(alumno.intentos),
    alumno.materiasPersonales > 0 && T.materiasPersonales(alumno.materiasPersonales),
    alumno.grupos > 0 && T.cursosDeAlumno(alumno.grupos),
  ].filter((r): r is string => typeof r === 'string')
  return { comoDocente, comoAlumno }
}

function Lista({ titulo, items }: { titulo: string; items: string[] }) {
  if (items.length === 0) return null
  return (
    <div className="space-y-2">
      <h3 className="cuerpo-s font-bold text-texto">{titulo}</h3>
      <ul className="list-disc space-y-1 pl-5">
        {items.map((item) => (
          <li key={item} className="cuerpo-s text-texto [overflow-wrap:anywhere]">
            {item}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** EQE2.2 (G3) · /cuenta/borrar: qué se pierde, con números, y la confirmación escrita. */
export function BorrarCuenta({ userId, email }: { userId: string; email: string | null }) {
  const [estado, setEstado] = useState<Estado | null>(null)
  const [noSePudo, setNoSePudo] = useState(false)
  const [abierto, setAbierto] = useState(false)
  const [escrito, setEscrito] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [borrada, setBorrada] = useState(false)
  const { enviar, ocupado } = useEnvioUnico()
  const id = useId()

  const leer = useCallback(async (vigencia?: unknown) => {
    setNoSePudo(false)
    const resultado = await pedirJson<Estado>(RUTA)
    if (!sigueVigente(vigencia)) return
    if ('error' in resultado) setNoSePudo(true)
    else setEstado(resultado.data)
  }, [])
  useCargaInicial(leer)

  function cerrar() {
    setAbierto(false)
    setEscrito('')
    setError(null)
  }

  function borrar() {
    if (escrito.trim().toUpperCase() !== PALABRA_DE_BAJA) {
      setError(T.dialogo.falta(PALABRA_DE_BAJA))
      document.getElementById(`${id}-confirmacion`)?.focus()
      return
    }
    void enviar(async () => {
      setError(null)
      const resultado = await pedirJson<{ ok: true }>(RUTA, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmacion: PALABRA_DE_BAJA }),
      })
      if ('error' in resultado) {
        setError(resultado.error || T.fallo)
        // Pudo aparecer un freno (un pago que entró recién): la pantalla se pone al día.
        void leer()
        return
      }
      setBorrada(true)
      limpiarLoDeLaPersona(userId)
      try {
        await signOut({ callbackUrl: DESPUES })
      } catch {
        window.location.replace(DESPUES)
      }
    })
  }

  if (!estado) {
    return noSePudo ? (
      <div className="space-y-3">
        <p role="alert" className="cuerpo-s text-flojo">
          {T.noSePudoContar}
        </p>
        <Boton variante="secundario" onClick={() => void leer()}>
          {T.reintentar}
        </Boton>
      </div>
    ) : (
      <p className="cuerpo-s flex items-center gap-2 text-texto-suave">
        <Cargando />
        {T.contando}
      </p>
    )
  }

  const { perdida, bloqueos } = estado
  const { comoDocente, comoAlumno } = renglones(perdida)
  const vacia = !hayAlgo(perdida.docente) && !hayAlgo(perdida.alumno)

  return (
    <div className="space-y-5">
      <section aria-labelledby={`${id}-que`} className="space-y-4 rounded-lg border border-borde bg-superficie-tarjeta p-4">
        <h2 id={`${id}-que`} className="cuerpo-l text-texto">
          {T.seBorra}
        </h2>
        {vacia ? <p className="cuerpo-s text-texto">{T.nada}</p> : null}
        <Lista titulo={T.comoDocente} items={comoDocente} />
        <Lista titulo={T.comoAlumno} items={comoAlumno} />
        {perdida.planVigente ? <p className="cuerpo-s font-semibold text-flojo">{T.planVigente(perdida.planVigente.hasta)}</p> : null}
        {perdida.beneficiosSeConservan ? <p className="cuerpo-s text-texto-suave">{T.beneficiosSeConservan}</p> : null}
        {perdida.consumoSeConserva ? <p className="cuerpo-s text-texto-suave">{T.consumoSeConserva}</p> : null}
      </section>

      {bloqueos.length > 0 ? (
        <section aria-labelledby={`${id}-bloqueo`} className="space-y-2 rounded-lg border border-borde-fuerte bg-superficie-suave p-4">
          <h2 id={`${id}-bloqueo`} className="cuerpo-l text-texto">
            {T.bloqueado}
          </h2>
          {/* EQE3 · «Esperá a que se resuelva» y «escribí a soporte» juntos se contradicen: primero, el que se resuelve solo. */}
          {bloqueos.filter((motivo) => motivo !== 'tiene_pagos' || !bloqueos.includes('pago_pendiente')).map((motivo) => (
            <p key={motivo} className="cuerpo-s text-texto">
              {T.bloqueos[motivo]}{' '}
              <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className="block w-fit max-w-full font-semibold [overflow-wrap:anywhere] text-accion underline underline-offset-2">
                {LEGAL_CONTACT_EMAIL}
              </a>
            </p>
          ))}
        </section>
      ) : (
        <Boton variante="destructivo" onClick={() => setAbierto(true)} disabled={borrada}>
          {T.abrir}
        </Boton>
      )}

      <ConfirmarAccion
        abierto={abierto}
        titulo={T.dialogo.titulo(email)}
        detalle={T.dialogo.detalle}
        textoConfirmar={T.dialogo.confirmar}
        textoCancelar={T.dialogo.cancelar}
        textoOcupado={T.dialogo.borrando}
        ocupado={ocupado || borrada}
        alConfirmar={borrar}
        alCancelar={cerrar}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            borrar()
          }}
        >
          <Campo
            id={`${id}-confirmacion`}
            etiqueta={T.dialogo.etiqueta(PALABRA_DE_BAJA)}
            value={escrito}
            aria-required="true"
            error={error ?? undefined}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            disabled={ocupado || borrada}
            onChange={(e) => {
              setEscrito(e.target.value)
              setError(null)
            }}
          />
        </form>
      </ConfirmarAccion>
    </div>
  )
}
