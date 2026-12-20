'use client'

import { useId, useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Boton } from '@/components/sistema/boton'
import { ACEPTA_PROGRAMA } from '@/lib/lectura-programa'
import { pedirJson } from '@/lib/pedir-json'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { PROGRAMAS_ADMIN as T } from '@/lib/textos'

interface RespuestaDeSubida {
  resultados: { archivo: string; ok: boolean; id?: number; error?: string }[]
}

/**
 * BR1 · Subir varios programas de una vez. Se manda un archivo por pedido, de a uno: cada lectura tarda
 * y así un archivo roto no frena a los demás. Cada archivo se lee UNA vez y queda como borrador.
 * La región de estado está siempre montada.
 */
export function SubirProgramas() {
  const router = useRouter()
  const idEntrada = useId()
  const entrada = useRef<HTMLInputElement>(null)
  const [leyendo, setLeyendo] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [fallos, setFallos] = useState<string[]>([])
  const [nombres, setNombres] = useState<string[]>([])

  async function subir(evento: FormEvent) {
    evento.preventDefault()
    const archivos = Array.from(entrada.current?.files ?? [])
    setFallos([])
    if (archivos.length === 0) {
      setMensaje(T.subir.sinArchivos)
      return
    }
    setLeyendo(true)
    setMensaje(T.subir.leyendo(archivos.length))
    let ok = 0
    const malos: string[] = []
    for (const archivo of archivos) {
      const cuerpo = new FormData()
      cuerpo.append('file', archivo)
      const res = await pedirJson<RespuestaDeSubida>('/api/admin/programas', { method: 'POST', body: cuerpo })
      if ('error' in res) {
        malos.push(T.subir.fallo(archivo.name, errorParaMostrar(res) ?? res.error))
        continue
      }
      for (const r of res.data.resultados) {
        if (r.ok) ok += 1
        else malos.push(T.subir.fallo(r.archivo, r.error ?? T.errores.noSePudoLeer))
      }
    }
    setLeyendo(false)
    setFallos(malos)
    setMensaje(T.subir.resumen(ok, malos.length))
    if (entrada.current) entrada.current.value = ''
    setNombres([])
    router.refresh()
  }

  return (
    <form onSubmit={subir} className="space-y-3">
      <div className="space-y-1">
        <p id={`${idEntrada}-etiqueta`} className="nota block font-semibold text-texto">
          {T.subir.etiqueta}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {/* El selector nativo sale en el idioma del navegador: el input queda accesible pero fuera de la vista y el botón es su label. */}
          <label className="cuerpo-s inline-flex min-h-11 cursor-pointer items-center rounded-md border border-borde-control bg-superficie-tarjeta px-4 font-bold text-texto hover:border-texto focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accion has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60">
            {T.subir.elegir}
            <input
              ref={entrada}
              id={idEntrada}
              className="sr-only"
              type="file"
              multiple
              accept={ACEPTA_PROGRAMA}
              disabled={leyendo}
              aria-labelledby={`${idEntrada}-etiqueta`}
              aria-describedby={`${idEntrada}-nombres`}
              onChange={(e) => setNombres(Array.from(e.target.files ?? []).map((f) => f.name))}
            />
          </label>
          <span id={`${idEntrada}-nombres`} className="nota min-w-0 text-texto-suave" data-archivos-elegidos>
            {nombres.length === 0 ? T.subir.ningunoElegido : nombres.join(', ')}
          </span>
        </div>
      </div>
      <Boton type="submit" disabled={leyendo}>
        {T.subir.boton}
      </Boton>
      <div role="status" aria-live="polite" className="cuerpo-s text-texto-suave">
        {mensaje}
      </div>
      {fallos.length > 0 && (
        <ul role="list" className="cuerpo-s space-y-1 text-flojo" aria-label={T.subir.titulo}>
          {fallos.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      )}
    </form>
  )
}
