# MaestrIA · Pasos manuales para integrar AA + AB + AC (versión final, 28/11)

Verificado el 28/11 a las 16:50: la PR #180 está **abierta y lista para mergear (sin conflictos)**, producción tiene las migraciones **hasta la 049**, y en Vercel ya están `CRON_SECRET`, `MAESTRIA_WHATSAPP_CONTACTO` y las dos variables de precio (con los valores viejos). El orden importa: **precios → merge → repo local → migración → código → verificar**.

---

## Paso 1 · Precios en Vercel (2 min)
Hacelo antes del merge, así el deploy que dispara el merge ya sale con los precios nuevos y no hace falta redeploy.

🔗 https://vercel.com/lizarraga-mauros-projects/v0-malejo-math-app/settings/environment-variables

En el buscador de la página, editá cada una (⋯ → **Edit**) y guardá:

| Variable | Valor nuevo |
|---|---|
| `MAESTRIA_PRECIO_MENSUAL_BLOQUE` | `15000` |
| `MAESTRIA_PRECIO_PASE_BLOQUE` | `35000` |

No toques `CRON_SECRET`: ya está y es la que usa el aviso de los lunes.

## Paso 2 · Mergear la integración (2 min)
🔗 https://github.com/Malejo01/maestria/pull/180

**Merge pull request** → **Confirm merge**. Vercel despliega solo (unos 2 min).

Después, en PowerShell, cerrá las PR de AC (su contenido ya entró con la #180):

```powershell
cd "C:\Programacion\Math Malejo\MalejoMath"
foreach ($n in 172..179) { gh pr close $n --repo Malejo01/maestria --comment "Entró con #180" }
gh pr list --repo Malejo01/maestria --state open
```

La última línea tiene que mostrar solo lo que no es de AA/AB/AC. Si alguna de #158–#171 sigue abierta, cerrala igual: `gh pr close <número> --repo Malejo01/maestria --comment "Entró con #180"`.

## Paso 3 · Poner al día tu repo local (1 min)
Borra solo las copias que dejé sin commitear y que ahora vienen en `main`. **No toca** `docs/calidad/` ni las tandas AD y AE.

```powershell
cd "C:\Programacion\Math Malejo\MalejoMath"
Remove-Item -Recurse -Force docs\founder
Remove-Item docs\tandas\tanda-aa-2026-11-26.md, docs\tandas\tanda-ab-2026-11-27.md, docs\tandas\tanda-ac-2026-11-28.md
git checkout main
git pull
git status -s
```

`git status` tiene que mostrar solo `docs/calidad/…`, `docs/tandas/tanda-ad-2026-11-28.md` y `docs/tandas/tanda-ae-2026-11-28.md`.

## Paso 4 · Migración 050 en producción (2 min)
```powershell
cd "C:\Programacion\Math Malejo\MalejoMath"
npx tsx scripts/run-migration-050.ts
```

Cuando pida confirmar, escribí el id del proyecto:

```
noisy-smoke-23995229
```

Agrega `users.modalidad` y `avisos_guardados`. Si falla, no reintentes: pasame el error.

## Paso 5 · El código fundador (2 min)
🔗 https://maestria-edu.vercel.app/admin/codigos

| Campo | Valor |
|---|---|
| Código | `FUNDADOR` |
| Porcentaje | `33` |
| Aplica a | Particular |
| Forma | Mensual |
| Meses | `3` |
| Usos máximos | `20` |
| Marca fundadora | sí |
| Nota | `Primeros 20 profes · 15.000 → 10.000 por 3 meses` |

## Paso 6 · Verificar en producción (3 min)
- 🔗 https://maestria-edu.vercel.app/precios → arriba solo el plan Particular, **$15.000 por mes**, garantía de 14 días.
- 🔗 https://maestria-edu.vercel.app/profes → «Empezá gratis con 2 alumnos.»
- 🔗 https://maestria-edu.vercel.app/admin/embudo → aparece «Criterio de verificación».
- 🔗 https://vercel.com/lizarraga-mauros-projects/v0-malejo-math-app/deployments → el último deploy de producción en **Ready**.

## Paso 7 · Limpieza (opcional)
```powershell
Remove-Item -Recurse -Force "C:\Programacion\Math Malejo\pruebas-programas\_entrega-27-11"
```

---

## Después: la tanda AE
Con los pasos hechos, pegá el mensaje de `claude/prompt-tanda-ae-maestria-28-11.md` en Antigravity. Va a salir de `main`.
