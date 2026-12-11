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
    router.refresh()
  }

  return (
    <form onSubmit={subir} className="space-y-3">
      <div className="space-y-1">
        <label htmlFor={idEntrada} className="nota block font-semibold text-texto">
          {T.subir.etiqueta}
        </label>
        <input
          ref={entrada}
          id={idEntrada}
          type="file"
          multiple
          accept={ACEPTA_PROGRAMA}
          disabled={leyendo}
          className="cuerpo-s block min-h-11 w-full max-w-xl rounded-md border border-borde-fuerte bg-superficie-tarjeta px-2 py-2 text-texto"
        />
      </div>
      <Boton type="submit" disabled={leyendo}>
        {T.subir.boton}
      </Boton>
      <div role="status" aria-live="polite" className="cuerpo-s text-texto-suave">
        {mensaje}
      </div>
      {fallos.length > 0 && (
        <ul className="cuerpo-s space-y-1 text-flojo" aria-label={T.subir.titulo}>
          {fallos.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      )}
    </form>
  )
}
