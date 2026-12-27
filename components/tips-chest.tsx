'use client'

import { nombreDeTemaParaAlumno } from '@/lib/tema-corto'
import { ExplicacionMarkdown } from '@/components/explicacion-markdown'
import Link from 'next/link'
import { Card } from '@/components/ui/card'
import { Boton } from '@/components/sistema/boton'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { Flashcard3D } from '@/components/flashcard-3d'
import { Sparkles, BookOpen, ChevronRight, RotateCw } from 'lucide-react'
import type { StudentTip } from '@/lib/types'
import { MI_PROGRESO } from '@/lib/textos'

interface TipsChestProps {
  tips: StudentTip[]
  /** When set, renders a compact "sneak peek" header with a link to the full /tips view. */
  limit?: number
}

export function TipsChest({ tips, limit }: TipsChestProps) {
  if (!tips || tips.length === 0) {
    return (
      <EstadoVacio
        nivel="h2"
        titulo={MI_PROGRESO.tips.vacio.titulo}
        detalle={MI_PROGRESO.tips.vacio.detalle}
        accion={
          <Boton asChild>
            <Link href="/practicar">{MI_PROGRESO.tips.vacio.practicar}</Link>
          </Boton>
        }
      />
    )
  }

  const visibleTips = limit ? tips.slice(0, limit) : tips

  return (
    <section className="space-y-4">
      {limit && (
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-flojo flex items-center justify-center text-texto-sobre-accion">
              <Sparkles className="w-4 h-4 fill-texto-sobre-accion" />
            </div>
            <h2 className="titulo-m text-texto">{MI_PROGRESO.tips.resumenTitulo}</h2>
          </div>
          <Link href="/history?tab=tips" className="nota flex min-h-11 shrink-0 items-center gap-1 font-bold text-flojo transition-transform hover:translate-x-0.5">
            {MI_PROGRESO.tips.verTodos}
            <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
      )}

      <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(240px,1fr))]">
        {visibleTips.map((tipItem, idx) => {
          const tipId = tipItem.id ?? `tip-${idx}`
          return (
            <Flashcard3D
              key={tipId}
              front={
                <Card className="h-full w-full p-5 flex flex-col justify-between border-2 border-flojo/80 bg-flojo-fondo/70 rounded-lg">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-lg bg-flojo-fondo border border-flojo/20 flex items-center justify-center text-flojo shrink-0">
                      <BookOpen className="w-5 h-5" />
                    </div>
                    <RotateCw className="w-4 h-4 text-flojo/50" />
                  </div>
                  <div>
                    <p className="etiqueta uppercase text-flojo">
                      {tipItem.subject || MI_PROGRESO.tips.materiaGeneral}
                    </p>
                    <span className="block cuerpo mt-0.5 leading-snug text-texto">{nombreDeTemaParaAlumno(tipItem.topicName)}</span>
                  </div>
                  <p className="nota font-medium text-texto">{MI_PROGRESO.tips.tocarParaVer}</p>
                </Card>
              }
              back={
                <Card className="h-full w-full p-5 flex flex-col justify-between border-2 border-flojo bg-flojo-fondo dark:bg-flojo-fondo/30 rounded-lg overflow-y-auto">
                  <div className="space-y-2">
                    {tipItem.misconceptionType && (
                      <div className="nota font-medium text-flojo">
                        {tipItem.misconceptionType}
                      </div>
                    )}
                    <div className="cuerpo-s font-medium leading-relaxed text-texto">
                      <ExplicacionMarkdown content={tipItem.tip} tamano="compacto" />
                    </div>
                  </div>
                  <p className="nota font-medium text-texto">{MI_PROGRESO.tips.tocarParaVolver}</p>
                </Card>
              }
            />
          )
        })}
      </div>
    </section>
  )
}
