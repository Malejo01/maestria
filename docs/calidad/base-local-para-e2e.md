# La app y los e2e sin Neon, contra una base local

30/12/2026. Una base PGlite (Postgres en memoria) con todas las migraciones de `scripts/*.sql` y sin datos. Contesta el protocolo HTTP del cliente de Neon, y `desvio.cjs` manda ahí cualquier pedido a Neon: nada llega a la base real. Con la app en `next dev`, `eqh1` pasó 4 de 4.

**Límites:** no están los usuarios del seed de staging (Irina, Sofía): sirven los specs que crean sus datos, como todos los `eq*`. Es una sola conexión, así que no prueba concurrencia. Se borra al apagarla. `next dev` crece con cada pantalla (llegó a 7 GB): un solo servidor a la vez entre los dos equipos, y reiniciarlo cada tanto.

**Uso:** en una carpeta fuera del repo, `npm install @electric-sql/pglite`, los tres archivos de abajo, y desde el worktree `bash e2e.sh <spec> <spec>` (sin `.spec.ts`). Las rutas de `e2e.sh` son las de la carpeta temporal donde se armó: hay que cambiarlas.

## servidor.mjs

```js
// Base local para la app: habla el protocolo HTTP del cliente de Neon sobre PGlite. Uso: node servidor.mjs <carpeta scripts> [puerto]
import { createServer } from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import { PGlite, types } from '@electric-sql/pglite'
const [,, dir, puerto = '3490'] = process.argv
const db = new PGlite()
for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) await db.exec(readFileSync(`${dir}/${f}`, 'utf8'))
await db.exec("UPDATE deployment_env SET environment='staging'")
const igual = new Proxy({}, { get: () => (x) => x })
const oids = [...new Set([...Object.values(types), ...(await db.query('SELECT oid::int AS o FROM pg_type')).rows.map((r) => r.o)])].filter((x) => typeof x === 'number')
const parsers = Object.fromEntries(oids.map((o) => [o, (x) => x]))
const serializers = Object.fromEntries(oids.map((o) => [o, (x) => (typeof x === 'string' ? x : typeof x === 'object' ? JSON.stringify(x) : String(x))]))
const una = async (q, { query, params = [] }) => {
  const r = await q.query(query, params, { rowMode: 'array', parsers, serializers })
  return { command: /^\s*(\w+)/.exec(query)?.[1]?.toUpperCase() ?? '', rowCount: r.rows.length || r.affectedRows || 0, fields: r.fields.map((f) => ({ name: f.name, dataTypeID: f.dataTypeID })), rows: r.rows }
}
let n = 0, bytes = 0
createServer((req, res) => {
  if (req.url === '/cuenta') { const x = JSON.stringify({ n, bytes }); n = 0; bytes = 0; return res.end(x) }
  let c = ''
  req.on('data', (d) => (c += d)).on('end', async () => {
    try {
      const b = JSON.parse(c)
      const r = b.queries ? { results: await db.transaction(async (tx) => { const o = []; for (const q of b.queries) o.push(await una(tx, q)); return o }) } : await una(db, b)
      const x = JSON.stringify(r); n++; bytes += x.length
      res.setHeader('content-type', 'application/json').end(x)
    } catch (e) {
      res.statusCode = 400
      res.end(JSON.stringify({ message: e.message, code: e.code, detail: e.detail, constraint: e.constraint, column: e.column, table: e.table, severity: e.severity }))
    }
  })
}).listen(Number(puerto), '127.0.0.1', () => console.log('listo'))
```

## desvio.cjs

```js
// Todo pedido a Neon (el que sea) va a la base local. Nada sale a la base real.
const real = globalThis.fetch
globalThis.fetch = function (u, o) {
  if (/base-local\.invalid|neon\.tech/.test(String(u?.url ?? u))) return real('http://127.0.0.1:3490/', { method: 'POST', body: o.body })
  return real.call(this, u, o)
}
```

## e2e.sh

```bash
# uso (desde eqc15.3): e2e.sh spec1 spec2 ...   Un archivo por vez; saltea lo ya corrido en este commit. Arranca lo que falte y reinicia el dev si pasa de 4 GB.
S=C:/Users/lizar/AppData/Local/Temp/claude/s/720692234523/scratchpad; C=$(git rev-parse --short HEAD); mkdir -p $S/e2e-$C
pid(){ netstat -ano | grep ":$1 .*LISTENING" | awk '{print $NF}' | head -1; }
[ -n "$(pid 3100)" ] && { echo "A tiene el turno (3100 prendido)"; exit 1; }
[ -z "$(pid 3490)" ] && (cd $S/pg; nohup node servidor.mjs "C:/Programacion/Math Malejo/MaestrIA-B/.claude/worktrees/eqc15.3/scripts" > servidor.log 2>&1 &)
for i in $(seq 40); do [ -n "$(pid 3490)" ] && break; sleep 1; done
SEC=$(sed -n 's/^AUTH_SECRET=//p' .env.staging.local | tr -d "\"'\r"); export NODE_OPTIONS="--require $S/pg/desvio.cjs"
arranca(){ (DATABASE_URL="postgresql://u:p@ep.base-local.invalid/db" AUTH_SECRET="$SEC" DEV_LOGIN=1 AUTH_TRUST_HOST=1 nohup npx next dev -p 3410 > $S/dev.log 2>&1 &); for i in $(seq 60); do [ -n "$(pid 3410)" ] && break; sleep 1; done; }
for f in "$@"; do
 o=$S/e2e-$C/$f.json; [ -s $o ] && continue
 P=$(pid 3410)
 if [ -n "$P" ]; then M=$(tasklist //FI "PID eq $P" //FO CSV //NH | sed 's/.*,"//; s/[^0-9]//g'); [ "${M:-0}" -gt 4000000 ] && { taskkill //F //T //PID $P >/dev/null; sleep 2; }; fi
 [ -z "$(pid 3410)" ] && arranca
 L=$(powershell -NoProfile -Command "[int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1MB)"); [ "$L" -lt 3 ] && { echo "poca memoria ($L GB): corto"; exit 1; }
 E2E_BASE=http://localhost:3410 npx playwright test e2e/$f.spec.ts --project=escritorio --workers=1 --reporter=json --output=$S/pw/$f > $o.tmp 2>&1; mv $o.tmp $o
 PYTHONUTF8=1 python - $o $f <<'P'
import json,sys,re
t=open(sys.argv[1],encoding='utf-8',errors='replace').read()
try: d=json.loads(t[t.index('{\n'):])
except Exception: print(sys.argv[2],'SIN JSON',t[-300:]); sys.exit()
s=d['stats']; print(sys.argv[2],'ok',s['expected'],'mal',s['unexpected'],'salt',s['skipped'],[e['message'][:200] for e in d.get('errors',[])])
def r(x):
    for y in x.get('suites',[]): r(y)
    for y in x.get('specs',[]):
        for z in y['tests']:
            if z['status']=='unexpected': print('   ✗',y['line'],y['title'][:100],'|',re.sub(r'\x1b\[[0-9;]*m','',(z['results'][-1].get('error') or {}).get('message','')).replace('\n',' ')[:260])
r(d)
P
done
```
