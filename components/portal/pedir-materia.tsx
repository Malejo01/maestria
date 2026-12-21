'use client'

import { useId, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { Boton } from '@/components/sistema/boton'
import { Campo, CLASES_DE_CAMPO, Etiqueta } from '@/components/sistema/campo'
import { SelectorDeArchivo } from '@/components/sistema/selector-de-archivo'
import { PESO_MAXIMO_BYTES } from '@/lib/lectura-programa'
import { ANIO_MAXIMO, esArchivoDePedido } from '@/lib/pedido-de-materia'
import { PEDIR_MATERIA as T } from '@/lib/textos'

const ACEPTA = '.pdf,.docx,.doc,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword'
const ANIOS = Array.from({ length: Math.min(ANIO_MAXIMO, 6) }, (_, i) => i + 1)

type Errores = Partial<Record<'nombre' | 'anio' | 'carrera' | 'archivo' | 'email' | 'tuNombre' | 'general', string>>

/**
 * BW1b · El formulario de «Pedí tu materia» (`/i/<slug>/pedir`). Sin cuenta: si todavía no entró nadie pide el nombre y entra como
 * invitado (`POST /api/i/<slug>/entrar`) antes de mandar el pedido (`POST /api/i/<slug>/pedir-materia`, multipart). Valida en el
 * navegador lo mismo que el servidor (que es quien manda). La región de estado está siempre montada.
 */
export function PedirMateria({
  slug,
  instituto,
  carreras,
  anioInicial,
  carreraInicial,
  yaEntro,
}: {
  slug: string
  instituto: string
  carreras: string[]
  anioInicial: number | null
  carreraInicial: string
  yaEntro: boolean
}) {
  const id = useId()
  const [nombre, setNombre] = useState('')
  const [anio, setAnio] = useState(anioInicial && ANIOS.includes(anioInicial) ? String(anioInicial) : '')
  const [carrera, setCarrera] = useState(carreras.includes(carreraInicial) ? carreraInicial : carreras.length === 1 ? carreras[0] : '')
  const [archivo, setArchivo] = useState<File | null>(null)
  const [email, setEmail] = useState('')
  const [tuNombre, setTuNombre] = useState('')
  const [errores, setErrores] = useState<Errores>({})
  const [enviando, setEnviando] = useState(false)
  const [listo, setListo] = useState(false)
  const [entro, setEntro] = useState(yaEntro)
  const enCurso = useRef(false)

  function elegirArchivo(f: File | null) {
    setArchivo(f)
    if (f && !esArchivoDePedido(f.name, f.type)) setErrores((e) => ({ ...e, archivo: T.errores.tipoInvalido }))
    else if (f && f.size > PESO_MAXIMO_BYTES) setErrores((e) => ({ ...e, archivo: T.errores.muyGrande }))
    else setErrores((e) => ({ ...e, archivo: undefined }))
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (enCurso.current) return
    const nuevos: Errores = {}
    if (nombre.trim().length < 2) nuevos.nombre = T.errores.faltaNombre
    if (!anio) nuevos.anio = T.errores.faltaAnio
    if (carreras.length > 1 && !carrera) nuevos.carrera = T.errores.faltaCarrera
    if (!archivo) nuevos.archivo = T.errores.faltaArchivo
    else if (!esArchivoDePedido(archivo.name, archivo.type)) nuevos.archivo = T.errores.tipoInvalido
    else if (archivo.size > PESO_MAXIMO_BYTES) nuevos.archivo = T.errores.muyGrande
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) nuevos.email = T.errores.emailInvalido
    if (!entro && !tuNombre.trim()) nuevos.tuNombre = T.errores.faltaTuNombre
    setErrores(nuevos)
    if (Object.keys(nuevos).length > 0 || !archivo) return

    enCurso.current = true
    setEnviando(true)
    try {
      if (!entro) {
        const r = await fetch(`/api/i/${encodeURIComponent(slug)}/entrar`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nombre: tuNombre.trim() }),
        })
        if (!r.ok) {
          setErrores({ general: r.status === 429 ? T.errores.topeInvitado : T.errores.red })
          return
        }
        setEntro(true)
      }
      const cuerpo = new FormData()
      cuerpo.append('nombre', nombre.trim())
      cuerpo.append('anio', anio)
      cuerpo.append('carrera', carrera)
      cuerpo.append('email', email.trim())
      cuerpo.append('file', archivo)
      const r = await fetch(`/api/i/${encodeURIComponent(slug)}/pedir-materia`, { method: 'POST', body: cuerpo })
      if (!r.ok) {
        const datos = (await r.json().catch(() => null)) as { error?: string } | null
        setErrores({ general: datos?.error ?? T.errores.red })
        return
      }
      setListo(true)
    } catch {
      setErrores({ general: T.errores.red })
    } finally {
      enCurso.current = false
      setEnviando(false)
    }
  }

  function otroPedido() {
    setNombre('')
    setArchivo(null)
    setEmail('')
    setErrores({})
    setListo(false)
  }

  const volver = (
    <Link href={`/i/${slug}`} className="inline-flex min-h-11 items-center rounded-sm cuerpo-s font-semibold text-accion hover:text-accion-hover">
      {T.volverAlPortal(instituto)}
    </Link>
  )

  if (listo) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="cuerpo text-texto" data-pedido-enviado>
          {T.gracias}
        </p>
        <Boton type="button" variante="secundario" onClick={otroPedido}>
          {T.otroPedido}
        </Boton>
        {volver}
      </div>
    )
  }

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-4" aria-busy={enviando || undefined}>
      {!entro && (
        <Campo
          id={`${id}-tu-nombre`}
          etiqueta={T.tuNombre}
          ayuda={T.tuNombreAyuda}
          name="tuNombre"
          type="text"
          value={tuNombre}
          onChange={(e) => setTuNombre(e.target.value)}
          autoComplete="given-name"
          maxLength={80}
          aria-required="true"
          error={errores.tuNombre}
        />
      )}
      <Campo
        id={`${id}-nombre`}
        etiqueta={T.nombre}
        name="nombre"
        type="text"
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        maxLength={120}
        autoComplete="off"
        aria-required="true"
        error={errores.nombre}
      />
      <div className="flex flex-col gap-2">
        <Etiqueta htmlFor={`${id}-anio`}>{T.anio}</Etiqueta>
        <select
          id={`${id}-anio`}
          name="anio"
          className={CLASES_DE_CAMPO}
          value={anio}
          onChange={(e) => setAnio(e.target.value)}
          aria-required="true"
          aria-invalid={errores.anio ? true : undefined}
          aria-describedby={errores.anio ? `${id}-anio-error` : undefined}
        >
          <option value="">{T.anioSinElegir}</option>
          {ANIOS.map((n) => (
            <option key={n} value={n}>
              {T.anioDe(n)}
            </option>
          ))}
        </select>
        {errores.anio && (
          <p id={`${id}-anio-error`} role="alert" className="nota text-flojo">
            {errores.anio}
          </p>
        )}
      </div>
      {carreras.length > 1 && (
        <div className="flex flex-col gap-2">
          <Etiqueta htmlFor={`${id}-carrera`}>{T.carrera}</Etiqueta>
          <select
            id={`${id}-carrera`}
            name="carrera"
            className={CLASES_DE_CAMPO}
            value={carrera}
            onChange={(e) => setCarrera(e.target.value)}
            aria-required="true"
            aria-invalid={errores.carrera ? true : undefined}
            aria-describedby={errores.carrera ? `${id}-carrera-error` : undefined}
          >
            <option value="">{T.carreraSinElegir}</option>
            {carreras.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          {errores.carrera && (
            <p id={`${id}-carrera-error`} role="alert" className="nota text-flojo">
              {errores.carrera}
            </p>
          )}
        </div>
      )}
      <div className="flex flex-col gap-1">
        <SelectorDeArchivo id={`${id}-archivo`} etiqueta={T.programa} accept={ACEPTA} archivo={archivo} onElegir={elegirArchivo} error={errores.archivo} disabled={enviando} />
        <p className="nota text-texto-suave">{T.programaAyuda}</p>
      </div>
      <Campo
        id={`${id}-email`}
        etiqueta={T.email}
        ayuda={T.emailAyuda}
        name="email"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        autoComplete="email"
        inputMode="email"
        maxLength={254}
        error={errores.email}
      />
      {errores.general && (
        <p role="alert" className="cuerpo-s text-flojo">
          {errores.general}
        </p>
      )}
      <Boton type="submit" ancho disabled={enviando} aria-busy={enviando || undefined}>
        {enviando ? T.enviando : T.enviar}
      </Boton>
      {volver}
    </form>
  )
}
