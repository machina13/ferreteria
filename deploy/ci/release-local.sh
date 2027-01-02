#!/usr/bin/env bash
# Install a reviewed copy on the deployment host; never execute a fresh copy as root.
set -Eeuo pipefail
umask 077
CONFIG=/etc/auris-cd/production.env
[[ $EUID == 0 && -f $CONFIG ]] || { echo "Missing root-owned production configuration"; exit 1; }
# shellcheck source=/dev/null
source "$CONFIG"
: "${ROOT:?}" "${ANDROID_TOOLS:?}" "${PUBLIC_ALIAS:?}" "${PUBLIC_APK_URL:?}" "${LOCAL_URL:?}" "${PUBLIC_URL:?}"
REPO=https://github.com/machina13/ferreteria.git
API=https://api.github.com/repos/machina13/ferreteria
STATE=/var/lib/auris-cd
PORTAL="$ROOT/portal"
WEB=odoo-buin-web-1
DB=odoo-buin-db-1
EDGE=odoo-buin-edge-1
PUBLIC_EDGE=ferreteria-odoo-public-edge
MODULE=/var/lib/odoo/addons/19.0/auris
DBNAME=buin
mkdir -p "$STATE/staging" "$STATE/releases"
exec 9>"$STATE/lock"
flock -n 9 || exit 0
mode=${1:---apply}
main_sha(){ git ls-remote "$REPO" refs/heads/main | awk '{print $1}'; }
ci_passed(){
  curl -fsS --max-time 30 -H 'Accept: application/vnd.github+json' "$API/actions/workflows/ci-cd.yml/runs?branch=main&event=push&head_sha=$1&per_page=5" |
    python3 -c 'import json,sys; d=json.load(sys.stdin); r=d.get("workflow_runs",[]); sys.exit(not (r and r[0]["head_sha"]==sys.argv[1] and r[0]["status"]=="completed" and r[0]["conclusion"]=="success"))' "$1"
}
android_tools(){
  local -a mounts=()
  while [[ ${1:-} == -v ]]; do mounts+=("$1" "$2"); shift 2; done
  docker run --rm --network none --cap-drop ALL --security-opt no-new-privileges \
    -v "$ANDROID_TOOLS/android-15:/tools:ro" "${mounts[@]}" eclipse-temurin:17-jdk "$@"
}
live_version(){
  android_tools -v "$PORTAL/descargas/Auris.apk:/previous.apk:ro" \
    /tools/aapt dump badging /previous.apk | sed -n '1p'
}
qa_backend(){
  local s=$1 net="aurisqa-$2" db="aurisqa-db-$2"
  (
    set -Eeuo pipefail
    cleanup(){ docker rm -f "$db" >/dev/null 2>&1 || true; docker network rm "$net" >/dev/null 2>&1 || true; rm -f "$s/qa-db.dump"; }
    trap cleanup EXIT
    docker network create --internal "$net" >/dev/null
    docker run -d --name "$db" --network "$net" --network-alias db --memory 500m \
      -e POSTGRES_USER=odoo -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16-alpine >/dev/null
    for i in $(seq 1 40); do docker exec "$db" pg_isready -U odoo >/dev/null 2>&1 && break; sleep 1; done
    docker exec "$db" pg_isready -U odoo >/dev/null
    docker exec "$DB" pg_dump -U odoo -Fc "$DBNAME" >"$s/qa-db.dump"
    docker exec "$db" createdb -U odoo aurisqa_ci
    docker exec -i "$db" pg_restore --exit-on-error --no-owner -U odoo -d aurisqa_ci <"$s/qa-db.dump"
    local -a args=(--rm --network "$net" --memory 1200m -e HOST=db -e USER=odoo -e PASSWORD=qa
      -v "$s/source/odoo/addons:/mnt/extra-addons:ro")
    docker run "${args[@]}" odoo:19.0 odoo -d aurisqa_ci -u auris --stop-after-init --no-http --max-cron-threads=0 --log-level=warn
    docker run -i "${args[@]}" odoo:19.0 odoo shell -d aurisqa_ci --no-http --max-cron-threads=0 --log-level=error \
      <"$s/source/qa/payment067.py"
    rm -f "$s/qa-db.dump"
  )
}
stage(){
  local sha=$1 s=$2
  mkdir -p "$s/source" "$s/build" "$s/signed" "$s/cache" "$s/live-module"
  git -c core.hooksPath=/dev/null clone -q --no-checkout "$REPO" "$s/git"
  git -C "$s/git" cat-file -e "$sha^{commit}"
  git -C "$s/git" archive "$sha" | tar -x -C "$s/source"
  if find "$s/source/android" "$s/source/web" "$s/source/odoo" "$s/source/qa" -type l -print -quit | grep -q .; then echo "Symlink in deployable source"; return 1; fi
  docker run --rm --network none --cap-drop ALL --security-opt no-new-privileges \
    -v "$s/source:/src:ro" -w /src node:22-alpine sh -ec 'for t in qa/*.cjs; do node "$t"; done; find web/portal android/app/src/main/assets -name "*.js" -print0 | xargs -0 -n1 node --check'
  docker run --rm --network none --cap-drop ALL --security-opt no-new-privileges \
    -v "$s/source:/src:ro" -w /src eclipse-temurin:17-jdk sh -ec \
    'mkdir /tmp/qa; javac -d /tmp/qa android/app/src/main/java/cl/ferreteria/pos/EscPos.java qa/EscPosQA.java; java -cp /tmp/qa cl.ferreteria.pos.EscPosQA'
  python3 - "$s/source" <<'PY'
import pathlib,sys
for p in pathlib.Path(sys.argv[1]).glob('odoo/addons/**/*.py'): compile(p.read_bytes(),str(p),'exec')
PY
  docker cp "$WEB:$MODULE/." "$s/live-module/"
  if diff -qr -x __pycache__ -x '*.pyc' -x LICENSE -x COPYING "$s/live-module" "$s/source/odoo/addons/auris" >/dev/null; then
    echo unchanged >"$s/backend"
  else
    echo changed >"$s/backend"
  fi
  chmod -R a+rX "$s/source/odoo/addons"
  chmod -R a+rX "$s/source/web/portal"
  qa_backend "$s" "${sha:0:12}"
  local versions code version
  versions=$(live_version)
  read -r code version < <(python3 - "$versions" "$STATE/issued.json" "$s/source/android/app/build.gradle" <<'PY'
import re,sys,json,pathlib
s=sys.argv[1]; c=int(re.search("versionCode='([0-9]+)'",s)[1]); v=re.search("versionName='([0-9]+[.][0-9]+[.][0-9]+)'",s)[1]
p=pathlib.Path(sys.argv[2])
if p.exists():
 x=json.loads(p.read_text())
 if x['versionCode']>c: c=x['versionCode'];v=x['version']
a,b,d=map(int,v.split('.'))
if c>=2100000000: raise SystemExit("versionCode limit")
g=pathlib.Path(sys.argv[3]).read_text()
sc=int(re.search(r"aurisVersionCode'\)\.orElse\('([0-9]+)'",g)[1])
sv=re.search(r"aurisVersionName'\)\.orElse\('([0-9.]+)'",g)[1]
nv=max((a,b,d+1),tuple(map(int,sv.split('.'))))
print(max(c+1,sc,20),'.'.join(map(str,nv)))
PY
)
  cp -a "$s/source/android/." "$s/build/"
  python3 - "$s/build/app/src/main/assets/app.js" "$version" <<'PY'
import sys,re,pathlib
p=pathlib.Path(sys.argv[1]); s=p.read_text(); s,n=re.subn(r"const VERSION='[0-9.]+", "const VERSION='"+sys.argv[2],s,count=1)
if n!=1: raise SystemExit("Missing VERSION marker")
p.write_text(s)
PY
  cp -a "$ANDROID_TOOLS/v04/gradlecache/." "$s/cache/"
  docker run --rm --network none --cap-drop ALL --security-opt no-new-privileges \
    --memory 2300m --cpus 2 -v "$s/build:/src" -v "$s/cache:/cache" \
    -v "$ANDROID_TOOLS/android-15:/sdk/build-tools/35.0.0:ro" \
    -v "$ANDROID_TOOLS/android-35:/sdk/platforms/android-35:ro" \
    -v "$ANDROID_TOOLS/emulatorqa/platform-tools:/sdk/platform-tools:ro" \
    -e ANDROID_HOME=/sdk -e GRADLE_USER_HOME=/cache -w /src eclipse-temurin:17-jdk \
    bash gradlew --offline --no-daemon --max-workers=2 assembleRelease -x lintVitalRelease \
    "-PaurisVersionCode=$code" "-PaurisVersionName=$version" "-PaurisLocalUrl=$LOCAL_URL" \
    "-PaurisPublicUrl=$PUBLIC_URL" "-PaurisCloudflareAlias=$PUBLIC_ALIAS" "-PaurisApkUrl=$PUBLIC_APK_URL"
  local apk="$s/build/app/build/outputs/apk/release/app-release-unsigned.apk"
  [[ -f $apk && ! -L $apk && $(realpath "$apk") == "$apk" ]]
  # The build container never sees the signing key. Only this trusted command does.
  android_tools -v "$apk:/unsigned.apk:ro" -v "$s/signed:/signed" \
    -v "$ANDROID_TOOLS/mobile.jks:/key.jks:ro" -v "$ANDROID_TOOLS/pass:/key-pass:ro" \
    /tools/apksigner sign --ks /key.jks --ks-pass file:/key-pass --out /signed/Auris.apk /unsigned.apk
  local oldcert newcert
  oldcert=$(android_tools -v "$PORTAL/descargas/Auris.apk:/app.apk:ro" /tools/apksigner verify --print-certs /app.apk | grep 'certificate SHA-256 digest:' | sort)
  newcert=$(android_tools -v "$s/signed/Auris.apk:/app.apk:ro" /tools/apksigner verify --print-certs /app.apk | grep 'certificate SHA-256 digest:' | sort)
  [[ -n $oldcert && $oldcert == "$newcert" ]] || { echo "Signing identity mismatch"; return 1; }
  android_tools -v "$s/signed/Auris.apk:/app.apk:ro" /tools/zipalign -c 4 /app.apk
  android_tools -v "$s/signed/Auris.apk:/app.apk:ro" /tools/aapt dump badging /app.apk | sed -n '1p' | grep -F "name='cl.ferreteria.pos' versionCode='$code' versionName='$version'"
  python3 - "$s/signed" "$sha" "$code" "$version" "$PUBLIC_APK_URL" <<'PY'
import hashlib,json,pathlib,sys,datetime
p=pathlib.Path(sys.argv[1]); a=p/'Auris.apk'
d=dict(version=sys.argv[4],versionCode=int(sys.argv[3]),sha256=hashlib.sha256(a.read_bytes()).hexdigest(),size=a.stat().st_size,url=sys.argv[5],git_sha=sys.argv[2],published_at=datetime.datetime.now(datetime.timezone.utc).isoformat())
(p/'version.json').write_text(json.dumps(d)+'\n')
print("Signed",d['version'],d['versionCode'],d['sha256'])
PY
  # Do not keep a large build cache or a database snapshot in release history.
  rm -rf "$s/cache" "$s/build" "$s/live-module" "$s/git"
  touch "$s/ready"
}
qa_device(){
  local s=$1 adb="${ANDROID_TOOLS}/emulatorqa/platform-tools/adb" serial="${AURIS_QA_SERIAL:-192.168.1.40:5555}" expected actual
  "$adb" connect "$serial" >/dev/null || return 1
  [[ $("$adb" -s "$serial" get-state 2>/dev/null) == device ]] || return 1
  expected=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["versionCode"])' "$s/signed/version.json")
  "$adb" -s "$serial" install -r "$s/signed/Auris.apk" | grep -Fx Success || return 1
  actual=$("$adb" -s "$serial" shell dumpsys package cl.ferreteria.pos | sed -n 's/.*versionCode=\([0-9]*\).*/\1/p' | head -1)
  [[ $actual == "$expected" ]] || return 1
  "$adb" -s "$serial" shell am force-stop cl.ferreteria.pos || return 1
  "$adb" -s "$serial" shell am start -W -n cl.ferreteria.pos/.MainActivity | grep -F 'Status: ok' || return 1
  sleep 5
  "$adb" -s "$serial" shell pidof cl.ferreteria.pos | grep -Eq '[0-9]+' || return 1
  echo "PASS Huawei install and launch smoke QA: $expected"
}
smoke(){
  local s=$1 origin
  origin=$(curl -fsSL --max-time 45 -o "$s/public-index.html" -w '%{url_effective}' "$PUBLIC_ALIAS" | python3 -c 'import sys,urllib.parse as u;p=u.urlsplit(sys.stdin.read());assert p.scheme=="https";print(p.scheme+"://"+p.netloc)')
  curl -fsS --max-time 30 "$origin/buin/descargas/version.json?sha=$(cat "$s/sha")" >"$s/public-version.json"
  curl -fsSL --max-time 60 "$PUBLIC_APK_URL" >"$s/public.apk"
  cmp "$s/signed/version.json" "$s/public-version.json"
  cmp "$s/signed/Auris.apk" "$s/public.apk"
  grep -qi 'AURIS' "$s/public-index.html"
  rm -f "$s/public.apk" "$s/public-index.html" "$s/public-version.json"
}
health(){
  for i in $(seq 1 60); do
    if docker exec "$WEB" python3 -c 'import urllib.request; r=urllib.request.urlopen("http://127.0.0.1:8069/web/login?db=buin",timeout=3); assert r.status==200' >/dev/null 2>&1; then return 0; fi
    sleep 2
  done
  return 1
}
replace_module(){
  docker run --rm --network none -u 0 --volumes-from "$WEB" -v "$1:/new:ro" --entrypoint sh odoo:19.0 \
    -ec 'rm -rf /var/lib/odoo/addons/19.0/auris.next; mkdir /var/lib/odoo/addons/19.0/auris.next; cp -a /new/. /var/lib/odoo/addons/19.0/auris.next/; rm -rf /var/lib/odoo/addons/19.0/auris; mv /var/lib/odoo/addons/19.0/auris.next /var/lib/odoo/addons/19.0/auris'
}
publish(){
  local s=$1 backup="$STATE/releases/$(date -u +%Y%m%dT%H%M%SZ)-$(cat "$1/sha" | cut -c1-12)" backend
  backend=$(cat "$s/backend")
  mkdir -p "$backup/portal" "$backup/module"
  rsync -a "$PORTAL/" "$backup/portal/"
  if [[ $backend == changed ]]; then
    # Full DB schema rollback is not safe once users may have written new data.
    # A backend change is gated until the reviewed maintenance procedure is approved.
    [[ -f "$STATE/approve-backend" && $(cat "$STATE/approve-backend") == "$(cat "$s/sha")" ]] || {
      echo "Backend QA passed; maintenance approval required for this SHA"; return 42;
    }
    docker cp "$WEB:$MODULE/." "$backup/module/"
  fi
  local edges_stopped=0 portal_touched=0 backend_touched=0
  rollback(){
    local rc=$?
    trap - ERR
    echo "Publication failed (status $rc)"
    if (( portal_touched )); then
      docker stop "$EDGE" "$PUBLIC_EDGE" >/dev/null 2>&1 || true
      edges_stopped=1
      rsync -a --delete "$backup/portal/" "$PORTAL/" || true
    fi
    if (( backend_touched )); then
      # Keep edges and Odoo down. Preserve original and failed-state DB for recovery.
      docker stop "$WEB" >/dev/null 2>&1 || true
      replace_module "$backup/module" || true
      echo "Maintenance remains active; database backup: $backup/db.dump. Never automatically overwrite live sales."
      return "$rc"
    fi
    if (( edges_stopped )); then docker start "$WEB" "$EDGE" "$PUBLIC_EDGE" >/dev/null || true; fi
    return "$rc"
  }
  trap rollback ERR
  docker stop "$EDGE" "$PUBLIC_EDGE" >/dev/null
  edges_stopped=1
  if [[ $backend == changed ]]; then
    docker stop "$WEB" >/dev/null
    docker exec "$DB" pg_dump -U odoo -Fc "$DBNAME" >"$backup/db.dump"
    docker exec -i "$DB" pg_restore -l <"$backup/db.dump" >/dev/null
    docker run --rm --network none --volumes-from "$WEB":ro --entrypoint tar odoo:19.0 \
      czf - -C /var/lib/odoo/filestore "$DBNAME" >"$backup/filestore.tgz"
    tar tzf "$backup/filestore.tgz" >/dev/null
    backend_touched=1
    replace_module "$s/source/odoo/addons/auris"
    (cd "$ROOT"; docker compose run --rm --no-deps web odoo -d "$DBNAME" -u auris --stop-after-init --no-http --max-cron-threads=0)
    docker start "$WEB" >/dev/null
    health
  fi
  portal_touched=1
  rsync -a --delete --exclude=descargas/ "$s/source/web/portal/" "$PORTAL/"
  install -m 0644 "$s/signed/Auris.apk" "$PORTAL/descargas/.Auris.apk.new"
  mv -f "$PORTAL/descargas/.Auris.apk.new" "$PORTAL/descargas/Auris.apk"
  install -m 0644 "$s/signed/version.json" "$PORTAL/descargas/.version.json.new"
  mv -f "$PORTAL/descargas/.version.json.new" "$PORTAL/descargas/version.json"
  cp "$s/signed/version.json" "$STATE/issued.json.new"
  mv -f "$STATE/issued.json.new" "$STATE/issued.json"
  docker start "$EDGE" "$PUBLIC_EDGE" >/dev/null
  edges_stopped=0
  # Once traffic resumes, do not restore a database automatically.
  backend_touched=0
  smoke "$s"
  cp "$s/signed/version.json" "$STATE/deployed.json.new"
  mv -f "$STATE/deployed.json.new" "$STATE/deployed.json"
  rm -f "$STATE/failed.sha" "$STATE/approve-backend"
  trap - ERR
  echo "Published $(cat "$s/sha")"
}
case "$mode" in
  --stage) sha=${2:?commit SHA required};;
  --apply) sha=$(main_sha);;
  *) echo "Usage: $0 --stage SHA | --apply"; exit 2;;
esac
[[ $sha =~ ^[0-9a-f]{40}$ ]]
if [[ $mode == --apply ]]; then
  if [[ -f "$STATE/deployed.json" ]] && python3 -c 'import json,sys;sys.exit(json.load(open(sys.argv[1]))["git_sha"]!=sys.argv[2])' "$STATE/deployed.json" "$sha"; then exit 0; fi
  if [[ -f "$STATE/failed.sha" && $(cat "$STATE/failed.sha") == "$sha" ]]; then echo "Blocked SHA; inspect logs and clear failed.sha after remediation"; exit 0; fi
  ci_passed "$sha" || { echo "Waiting for successful main CI: $sha"; exit 0; }
fi
s="$STATE/staging/$sha"
if [[ ! -f "$s/ready" ]]; then
  [[ ! -e $s ]] || mv "$s" "$s.failed.$(date +%s)"
  mkdir -p "$s"
  printf '%s\n' "$sha" >"$s/sha"
  # Record deterministic build failures, not pending CI.
  trap 'rc=$?; if [[ $mode == --apply && $rc != 0 ]]; then printf "%s\n" "$sha" >"$STATE/failed.sha"; fi' EXIT
  stage "$sha" "$s"
fi
if [[ $mode == --stage ]]; then echo "Staged $sha; production unchanged"; exit 0; fi
[[ $(main_sha) == "$sha" ]] || { echo "main advanced; discard candidate"; exit 0; }
ci_passed "$sha" || exit 0
if [[ $(cat "$s/backend") == changed && ( ! -f "$STATE/approve-backend" || $(cat "$STATE/approve-backend") != "$sha" ) ]]; then
  echo "WAITING_MAINTENANCE_APPROVAL: $sha (candidate signed and staged)"
  exit 0
fi
if ! qa_device "$s"; then
  echo "WAITING_HUAWEI_QA: $sha (device unavailable or smoke failed; production unchanged)"
  exit 0
fi
publish "$s"
