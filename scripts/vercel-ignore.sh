#!/usr/bin/env bash
# Ignored Build Step de Vercel (vercel.json › ignoreCommand).
#
# Vercel lo corre antes de cada build, desde la raíz del repo:
#   exit 0 = NO construir (Vercel cancela el deploy sin gastar Build CPU)
#   exit 1 = construir
#
# Reglas:
#   - Ramas que no son main (previews): solo si el último commit dice [preview].
#   - main (producción): solo si cambió algo que afecta a la app. Los docs,
#     las maquetas, las capturas, los tests y los e2e no construyen.
#   - main con el mismo SHA que el deploy anterior: es un Redeploy a mano
#     (variables nuevas en Vercel): construir. El 5/12 uno se canceló por esto.
#   - Ante la duda (sin SHA anterior, clone superficial, git falla): construir.
#     Mejor gastar un build de más que saltear un deploy real.
#
# Por qué: en noviembre cada push de una rama de agente armaba un preview completo
# y cada merge a main un deploy de producción (~25 builds por día). La verificación
# la hace GitHub Actions (.github/workflows/ci.yml), no Vercel.
#
# Se puede probar sin Vercel:
#   VERCEL_GIT_COMMIT_REF=mi-rama VERCEL_GIT_COMMIT_MESSAGE="algo [preview]" bash scripts/vercel-ignore.sh
#   bash scripts/vercel-ignore.test.sh

set -u

construir() { echo "vercel-ignore: CONSTRUIR — $1"; exit 1; }
saltear() { echo "vercel-ignore: NO construir — $1"; exit 0; }

ref="${VERCEL_GIT_COMMIT_REF:-}"
mensaje="${VERCEL_GIT_COMMIT_MESSAGE:-}"
anterior="${VERCEL_GIT_PREVIOUS_SHA:-}"
actual="${VERCEL_GIT_COMMIT_SHA:-HEAD}"

# Sin rama conocida (deploy manual desde el panel o la CLI): construir
if [ -z "$ref" ]; then
  construir "sin VERCEL_GIT_COMMIT_REF (deploy manual)"
fi

if [ "$ref" != "main" ]; then
  case "$mensaje" in
    *"[preview]"*) construir "rama $ref con [preview] en el último commit" ;;
    *) saltear "rama $ref sin [preview] en el último commit (la verificación la hace GitHub Actions)" ;;
  esac
fi

# main: ¿cambió algo de la app entre el deploy anterior y este?
if [ -z "$anterior" ]; then
  construir "main sin VERCEL_GIT_PREVIOUS_SHA (primer deploy o redeploy)"
fi

# Mismo commit que el deploy anterior = un Redeploy pedido a mano (por ejemplo, para
# tomar variables de entorno nuevas). Un push a main nunca repite el SHA anterior.
if [ "$anterior" = "$actual" ]; then
  construir "main: redeploy del mismo commit ${actual:0:7} (variables nuevas)"
fi

raiz="$(git rev-parse --show-toplevel 2>/dev/null)" || construir "no se encontró el repo git"

if ! git -C "$raiz" cat-file -e "${anterior}^{commit}" 2>/dev/null; then
  construir "main: el commit anterior ${anterior:0:7} no está en el clone (superficial)"
fi

# Todo el repo menos lo que no llega al build de la app. Ojo: content/**/*.md SÍ es de la app
# (ayuda y novedades), por eso solo se excluyen los .md de la raíz.
rutas=(
  .
  ':(exclude)docs'
  ':(exclude)design-reference'
  ':(exclude)qa-fixtures'
  ':(exclude)e2e'
  ':(exclude)tests'
  ':(exclude).github'
  ':(exclude).claude'
  ':(exclude,glob)*.md'
  ':(exclude,glob)**/*.test.ts'
  ':(exclude,glob)**/*.test.tsx'
)

git -C "$raiz" diff --quiet "$anterior" "$actual" -- "${rutas[@]}"
estado=$?
case "$estado" in
  0) saltear "main sin cambios en la app entre ${anterior:0:7} y ${actual:0:7}" ;;
  1) construir "main con cambios en la app entre ${anterior:0:7} y ${actual:0:7}" ;;
  *) construir "git diff falló (código $estado)" ;;
esac
