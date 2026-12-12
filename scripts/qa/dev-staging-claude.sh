#!/usr/bin/env bash
# Dev server de staging con todos los usos fijados a Claude Haiku (sin Gemini, ni de respaldo).
# Uso: bash scripts/qa/dev-staging-claude.sh   (loop del 5/12: el defecto del código es Gemini, con tope USD 0)
H=anthropic/claude-haiku-5-5
for u in GENERAR_CUESTIONARIO CORREGIR EXPLICAR_ERROR REVANCHA PISTA LEER_PROGRAMA EXTRAER_PROGRAMA GUIA_PROGRAMA ENSAYO RUBRICA_ENSAYO CORREGIR_TIPOS DIVIDIR_PARRAFO AYUDA; do export MAESTRIA_MODELO_$u=$H; done
# AS0: el verificador de claves, con Sonnet (lo eligió la medición de docs/calidad/claves-2026-12-07.md)
export MAESTRIA_MODELO_VERIFICAR_PREGUNTA=anthropic/claude-sonnet-5-5
export MAESTRIA_MODELO_EVALUAR_CALIDAD=anthropic/claude-opus-5
# LS254b: GENERAR_CUESTIONARIO sin razonamiento, como producción (sin la variable el defecto es `ninguno`). Con `bajo`, Haiku
# gastaba los 8000 tokens de salida pensando y el diagnóstico de Martín volvía vacío (502).
for u in CORREGIR EXPLICAR_ERROR REVANCHA PISTA ENSAYO AYUDA; do export MAESTRIA_ESFUERZO_$u=bajo; done
export MAESTRIA_ESFUERZO_GENERAR_CUESTIONARIO=ninguno
for u in LEER_PROGRAMA EXTRAER_PROGRAMA GUIA_PROGRAMA RUBRICA_ENSAYO CORREGIR_TIPOS DIVIDIR_PARRAFO VERIFICAR_PREGUNTA; do export MAESTRIA_ESFUERZO_$u=ninguno; done
export MAESTRIA_MODELO_RESPALDO=ninguno
cd "$(dirname "$0")/../.." && exec node scripts/dev-staging.mjs
