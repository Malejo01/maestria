#!/usr/bin/env bash
# Casos de scripts/vercel-ignore.sh sobre un repo git temporal (no toca este repo).
# Uso: bash scripts/vercel-ignore.test.sh   → sale con 1 si algún caso falla.

set -u
script="$(cd "$(dirname "$0")" && pwd)/vercel-ignore.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

cd "$tmp" || exit 1
git init -q -b main .
git config user.email "test@example.com"
git config user.name "test"
commit() { mkdir -p "$(dirname "$1")"; echo "$RANDOM" >> "$1"; git add -A; git commit -q -m "$2"; git rev-parse HEAD; }

base=$(commit app/page.tsx "base")
app=$(commit app/teacher/page.tsx "cambio en la app")
doc=$(commit docs/roadmap.md "docs")
readme=$(commit README.md "readme")
test=$(commit lib/planes.test.ts "test")
e2e=$(commit e2e/flujo.spec.ts "e2e")
lib=$(commit lib/planes.ts "lib")
ayuda=$(commit content/ayuda/planes.md "ayuda")
lock=$(commit package-lock.json "dependencias")
agente=$(commit .claude/agents/qa.md "agente")

fallas=0
caso() {
  local nombre="$1" esperado="$2"; shift 2
  local salida codigo
  salida=$(cd "$tmp"; env -i PATH="$PATH" HOME="$HOME" "$@" bash "$script")
  codigo=$?
  if [ "$codigo" = "$esperado" ]; then echo "ok   $nombre ($salida)"; else echo "FALLA $nombre: esperaba $esperado, dio $codigo ($salida)"; fallas=$((fallas+1)); fi
}

# exit 0 = no construir, exit 1 = construir
caso "rama sin [preview]"           0 VERCEL_GIT_COMMIT_REF=tanda-aj/aj3 VERCEL_GIT_COMMIT_MESSAGE="arreglo"
caso "rama con [preview]"           1 VERCEL_GIT_COMMIT_REF=tanda-aj/aj3 VERCEL_GIT_COMMIT_MESSAGE="pantalla nueva [preview]"
caso "deploy manual sin rama"       1
caso "main sin SHA anterior"        1 VERCEL_GIT_COMMIT_REF=main VERCEL_GIT_COMMIT_SHA="$app"
caso "main con SHA desconocido"     1 VERCEL_GIT_COMMIT_REF=main VERCEL_GIT_PREVIOUS_SHA=0123456789abcdef0123456789abcdef01234567 VERCEL_GIT_COMMIT_SHA="$app"
caso "main: cambio en la app"       1 VERCEL_GIT_COMMIT_REF=main VERCEL_GIT_PREVIOUS_SHA="$base" VERCEL_GIT_COMMIT_SHA="$app"
caso "main: solo docs"              0 VERCEL_GIT_COMMIT_REF=main VERCEL_GIT_PREVIOUS_SHA="$app" VERCEL_GIT_COMMIT_SHA="$doc"
caso "main: solo README"            0 VERCEL_GIT_COMMIT_REF=main VERCEL_GIT_PREVIOUS_SHA="$doc" VERCEL_GIT_COMMIT_SHA="$readme"
caso "main: solo un test unitario"  0 VERCEL_GIT_COMMIT_REF=main VERCEL_GIT_PREVIOUS_SHA="$readme" VERCEL_GIT_COMMIT_SHA="$test"
caso "main: solo e2e"               0 VERCEL_GIT_COMMIT_REF=main VERCEL_GIT_PREVIOUS_SHA="$test" VERCEL_GIT_COMMIT_SHA="$e2e"
caso "main: código de lib"          1 VERCEL_GIT_COMMIT_REF=main VERCEL_GIT_PREVIOUS_SHA="$e2e" VERCEL_GIT_COMMIT_SHA="$lib"
caso "main: texto de ayuda (content)" 1 VERCEL_GIT_COMMIT_REF=main VERCEL_GIT_PREVIOUS_SHA="$lib" VERCEL_GIT_COMMIT_SHA="$ayuda"
caso "main: lockfile"               1 VERCEL_GIT_COMMIT_REF=main VERCEL_GIT_PREVIOUS_SHA="$ayuda" VERCEL_GIT_COMMIT_SHA="$lock"
caso "main: solo .claude"            0 VERCEL_GIT_COMMIT_REF=main VERCEL_GIT_PREVIOUS_SHA="$lock" VERCEL_GIT_COMMIT_SHA="$agente"
caso "main: redeploy del mismo commit (docs)" 1 VERCEL_GIT_COMMIT_REF=main VERCEL_GIT_PREVIOUS_SHA="$agente" VERCEL_GIT_COMMIT_SHA="$agente"
caso "main: docs + app juntos"      1 VERCEL_GIT_COMMIT_REF=main VERCEL_GIT_PREVIOUS_SHA="$base" VERCEL_GIT_COMMIT_SHA="$readme"

echo "fallas: $fallas"
[ "$fallas" -eq 0 ]
