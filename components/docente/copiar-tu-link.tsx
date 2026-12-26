'use client'

import { useEffect, useState } from 'react'
import { Check, ChevronDown, Copy } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { tituloDe } from '@/lib/buscar-alumno'
import { pedirJson } from '@/lib/pedir-json'
import { MIS_GRUPOS } from '@/lib/textos'

/**
 * AG2 · «Copiar tu link» en la cabecera de Alumnos (docente particular): el
 * link para que sus alumnos entren, sin pasar por una lista de grupos. Con un
 * grupo abierto lo copia directo; con dos o más, pregunta de cuál (EQC9.3); sin
 * ninguno, no se dibuja.
 */
type Grupo = { join_code: string; status: string; name: string; subject_name: string }

export function CopiarTuLink({ refrescarCon }: { refrescarCon?: unknown }) {
  const [grupos, setGrupos] = useState<Grupo[]>([])
  const [estado, setEstado] = useState<'nada' | 'copiado' | 'fallo'>('nada')
  // EQC9.3 · Cuál se copió, cuando había para elegir.
  const [cual, setCual] = useState<string | null>(null)

  useEffect(() => {
    let vigente = true
    void pedirJson<{ classrooms: Grupo[] }>('/api/teacher/classrooms').then((res) => {
      if (!vigente || 'error' in res) return
      setGrupos(res.data.classrooms.filter((g) => g.status === 'open'))
    })
    return () => {
      vigente = false
    }
  }, [refrescarCon])

  if (grupos.length === 0) return null

  async function copiar(codigo: string, nombre: string | null = null) {
    setCual(nombre)
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/aula/${codigo}`)
      setEstado('copiado')
    } catch {
      setEstado('fallo')
    }
  }

  const contenido = (
    <>
      {estado === 'copiado' ? <Check aria-hidden="true" strokeWidth={TRAZO_ICONO} /> : <Copy aria-hidden="true" strokeWidth={TRAZO_ICONO} />}
      <span aria-live="polite" className={grupos.length > 1 ? 'min-w-0 whitespace-normal break-words text-left' : undefined}>
        {estado !== 'copiado' ? MIS_GRUPOS.copiarTuLink : cual ? MIS_GRUPOS.copiadoDe(cual) : MIS_GRUPOS.copiado}
      </span>
    </>
  )

  return (
    <div className="flex flex-wrap items-center justify-end gap-2 max-sm:basis-full max-sm:justify-start" data-copiar-tu-link>
      {grupos.length === 1 ? (
        <Boton variante="secundario" onClick={() => void copiar(grupos[0].join_code)}>
          {contenido}
        </Boton>
      ) : (
        <DropdownMenu modal={false} onOpenChange={(abre) => abre && setEstado('nada')}>
          <DropdownMenuTrigger asChild>
            <Boton variante="secundario" className="max-w-full whitespace-normal">
              {contenido}
              <ChevronDown aria-hidden="true" strokeWidth={TRAZO_ICONO} />
            </Boton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-w-[calc(100vw-2rem)] rounded-lg border-borde-fuerte p-2">
            <DropdownMenuLabel className="px-3 text-xs text-texto-suave">{MIS_GRUPOS.linkDeCual}</DropdownMenuLabel>
            {grupos.map((g) => (
              <DropdownMenuItem key={g.join_code} className="min-h-11 cursor-pointer break-words rounded-sm px-3 text-sm text-texto focus:bg-superficie-suave focus:text-texto" onSelect={() => void copiar(g.join_code, tituloDe({ materia: g.subject_name, grupo: g.name }))}>
                {tituloDe({ materia: g.subject_name, grupo: g.name })}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {estado === 'fallo' && <p className="nota text-flojo">{MIS_GRUPOS.noSeCopio}</p>}
    </div>
  )
}
