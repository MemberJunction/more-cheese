#!/bin/zsh
# build-demo-db.sh — build the More Cheese demo database from nothing: MJ, the BizApps it composes, collaboration and
# voting, More Cheese's own schema and data, then its spaces, unified inbox, elections, and FP&A showcase.
#
# Install and upgrade normally run migrations only, but this demo also needs what no migration can carry: spaces have
# to be created by their owners, Unified Inbox accounts/rules/threads must be seeded and synced, elections run
# through voting's engines, and FP&A forecasts use live data (see load-spaces.mjs, load-inbox.mjs, load-elections.mjs,
# and load-fpna-showcase.mjs). Until bizapps-collaboration and bizapps-voting are released and listed in mj-app.json,
# this script is how anyone other than the person who built the demo gets one.
#
# It needs an `mj dev workspace`: one parent folder holding MJ and the sibling repos below, built, with
# @mj-biz-apps/collaboration-server, @mj-biz-apps/voting-server and @mj-biz-apps/fpna-server loaded through
# dynamicPackages.server in MJ's mj.config.cjs (a local wiring edit, never committed to MJ). DB_* come from the
# environment or MJ's .env. Whenever the `inbox` step is due (any `--from` up through `inbox`), INBOX_HMAC_SECRET is
# also required for `load-inbox.mjs --sync`; it is resolved up front — before `create` drops the database — from the
# environment, `<workspace>/MJ/packages/MJAPI/.env`, or `<workspace>/MJ/.env` (generate one with `openssl rand -hex 32`
# and add `INBOX_HMAC_SECRET=<value>` to `packages/MJAPI/.env`, matching MJAPI).
#
#   scripts/build-demo-db.sh --ws ~/Projects/mj-spaces-ws --db MJ_MoreCheese_Demo [--presenter you@example.com]
#                            [--logs ../demo-db-logs] [--from <step>] [--with-fpna] [--skip-ml] [--sidecar-url <url>]
#
# --presenter makes your own user as a copy of the template user (mj user clone), seats it where the template sits,
# wires its Unified Inbox connected accounts (`Personal`, `Org Shared`, and `Native Virtual` Collaboration Spaces),
# puts it on the open elections' rolls and gives it voting's Election Inspector role (so standards comments show
# their writers). Sign in with that email afterwards. --from resumes at a step after a failure: create, mj, apps,
# more-cheese, codegen, data, presenter, spaces, inbox, elections, fpna. The create step DROPS the database if it exists.
# If MJAPI is offline, the build finishes and prints a --from fpna command to run after restarting MJAPI
# against this database. --with-fpna and --from fpna always require the loader to succeed.
# --sidecar-url sets the Predictive Studio v2 endpoint for the ML seed; MJAPI must also have
# PREDICTIVE_STUDIO_SIDECAR_URL pointed at that same sidecar and a matching STORAGE_LOCAL_ROOT
# (default ~/.memberjunction/storage) so Sobol+HiGHS optimization and trained model loading succeed.
# --skip-ml loads treasury only (still needs MJAPI).
# See docs/fpna-predictive-studio-showcase.md for setup.
# Restart MJAPI when it finishes (with `MJ_MOCK_COMM_DIR=<more-cheese>/data/inbox` and the same `INBOX_HMAC_SECRET`):
# it caches what it read before the loaders' backdating.
#
# Run from the repo root.

set -u
zmodload zsh/zutil
zparseopts -D -E -F -A opt -ws: -db: -presenter: -logs: -from: -with-fpna -skip-ml -sidecar-url: || exit 2
WS=${opt[--ws]:-}; DB=${opt[--db]:-}; PRESENTER=${opt[--presenter]:-}
REPO=$PWD; LOGS=${opt[--logs]:-$REPO/../demo-db-logs}; FROM=${opt[--from]:-create}
[[ -n $WS && -n $DB ]] || { echo "usage: scripts/build-demo-db.sh --ws <workspace> --db <database> [--presenter <email>] [--from <step>] [--with-fpna] [--skip-ml] [--sidecar-url <url>]"; exit 2; }
[[ -f $REPO/mj-app.json && -d $WS/MJ ]] || { echo "run from the More Cheese repo root, with --ws holding MJ"; exit 2; }
CALLER_INBOX_HMAC_SECRET=${INBOX_HMAC_SECRET:-}
[[ -n ${DB_HOST:-} ]] || { set -a; source $WS/MJ/.env 2>/dev/null || source ~/Projects/MJ/.env; set +a; }
export DB_DATABASE=$DB
export MJ_MIGRATION_REQUEST_TIMEOUT=${MJ_MIGRATION_REQUEST_TIMEOUT:-1800000}
unset NODE_OPTIONS
CLI=$WS/MJ/packages/MJCLI/bin/run.js

# The apps in install order, each repo:schema.
# Committees (C4 v6.3) depends on Common, Tasks, Collaboration, and Voting;
# Sales depends on Common, Tasks, Accounting, Orders, and Contracts. FP&A follows Sales.
# Planning & Referrals depend on Common and Tasks; Marketplace depends on Common and Orders.
APPS=(common:__mj_BizAppsCommon tasks:__mj_BizAppsTasks accounting:__mj_BizAppsAccounting orders:__mj_BizAppsOrders
      collaboration:__mj_BizAppsCollaboration voting:__mj_BizAppsVoting committees:__mj_BizAppsCommittees
      forms:__mj_BizAppsForms community:__mj_BizAppsCommunity issues:__mj_BizAppsIssues sonar:__mj_BizAppsSonar
      secure-messaging:__mj_BizAppsSecureMessaging contracts:__mj_BizAppsContracts planning:__mj_BizAppsPlanning
      sales:__mj_BizAppsSales fpna:__mj_BizAppsFPNA marketplace:__mj_BizAppsMarketplace referrals:__mj_BizAppsReferrals)
# bizapps-issues' .mj-sync.json leaves its predictive-scoring folders out of directoryOrder, so a push takes them
# alphabetically and saves the scoring binding before the ML model it names (an FK failure that rolls back the whole
# push). The demo doesn't use Issues' predictive scoring, so those folders stay out until Issues orders them.
typeset -A SKIP=(issues ml-model-scoring-bindings,ml-models,ml-training-pipelines,record-processes)
STEPS=(create mj apps more-cheese codegen data presenter spaces inbox elections fpna)

step() { echo; echo "===== $(date +%T) $1 ====="; }
ok() { [[ $1 == 0 ]] || { echo "===== STOP: $2 failed (exit $1); log in $LOGS. Resume with --from $3 ====="; exit 1; }; }
due() { (( ${STEPS[(i)$1]} >= ${STEPS[(i)$FROM]} )); }
SQL() { sqlcmd -S ${DB_HOST:-localhost},${DB_PORT:-1433} -U "$DB_USERNAME" -P "$DB_PASSWORD" -d "$DB" -C -h -1 -W -b -Q "SET NOCOUNT ON; $1"; }
push() { node $CLI sync push --dir "$1" --ci --no-interactive ${@:3} > "$LOGS/$2.log" 2>&1; local s=$?
         grep -oE '"created":[0-9]+,"updated":[0-9]+,"unchanged":[0-9]+' "$LOGS/$2.log" | tail -1; return $s; }
migrate() { local log=$LOGS/migrate-$1.log; shift; node $CLI migrate "$@" > $log 2>&1; local s=$?
            grep -E "Migrations complete|failed|Error" $log | tail -2; return $s; }
trim_ws() {
  local v=$1
  v=${v%%$'\r'}
  v=${v#"${v%%[![:space:]]*}"}
  v=${v%"${v##*[![:space:]]}"}
  print -rn -- "$v"
}
resolve_inbox_hmac_secret() {
  local val envfile line
  val=$(trim_ws "$CALLER_INBOX_HMAC_SECRET")
  if [[ -n $val ]]; then
    export INBOX_HMAC_SECRET="$val"
    return 0
  fi
  for envfile in "$WS/MJ/packages/MJAPI/.env" "$WS/MJ/.env"; do
    if [[ -f $envfile ]]; then
      line=$(grep -E '^[[:space:]]*(export[[:space:]]+)?INBOX_HMAC_SECRET=' "$envfile" | tail -1)
      if [[ -n $line ]]; then
        val=$(trim_ws "${line#*=}")
        if [[ ( $val == \"*\" && ${#val} -ge 2 ) || ( $val == \'*\' && ${#val} -ge 2 ) ]]; then
          val=$(trim_ws "${val[2,-2]}")
        fi
        if [[ -n $val ]]; then
          export INBOX_HMAC_SECRET="$val"
          return 0
        fi
      fi
    fi
  done
  return 1
}

if due inbox && ! resolve_inbox_hmac_secret; then
  generated_secret=$(node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))" 2>/dev/null || echo "<generate-with-openssl-rand-hex-32>")
  cat >&2 <<EOF
===== STOP: INBOX_HMAC_SECRET is required for the inbox step (load-inbox.mjs --sync) =====
INBOX_HMAC_SECRET was not found in the environment, $WS/MJ/packages/MJAPI/.env, or $WS/MJ/.env.
Add this line to packages/MJAPI/.env ($WS/MJ/packages/MJAPI/.env) so build-demo-db.sh and MJAPI share the same secret:

INBOX_HMAC_SECRET=$generated_secret

Aborting before the create step so database '$DB' is untouched.
EOF
  exit 2
fi

mkdir -p $LOGS
# Fields CodeGen recorded that no view has, and view columns no field records: both must end empty.
MISMATCH="SELECT e.Name+' / '+ef.Name FROM __mj.EntityField ef JOIN __mj.Entity e ON e.ID=ef.EntityID WHERE e.SchemaName<>'__mj' AND NOT EXISTS (SELECT 1 FROM sys.columns c WHERE c.object_id=OBJECT_ID(QUOTENAME(e.SchemaName)+'.'+QUOTENAME(e.BaseView)) AND c.name=ef.Name)"
UNRECORDED="SELECT e.Name+' / '+c.name FROM __mj.Entity e JOIN sys.columns c ON c.object_id=OBJECT_ID(QUOTENAME(e.SchemaName)+'.'+QUOTENAME(e.BaseView)) WHERE e.SchemaName<>'__mj' AND NOT EXISTS (SELECT 1 FROM __mj.EntityField ef WHERE ef.EntityID=e.ID AND ef.Name=c.name)"

if due create; then
  step "create $DB (dropped first if it exists)"
  sqlcmd -S ${DB_HOST:-localhost},${DB_PORT:-1433} -U "$DB_USERNAME" -P "$DB_PASSWORD" -C -b -Q "IF DB_ID('$DB') IS NOT NULL BEGIN ALTER DATABASE [$DB] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [$DB]; END; CREATE DATABASE [$DB]; ALTER DATABASE [$DB] SET READ_COMMITTED_SNAPSHOT ON;"
  ok $? "create" create
  SQL "IF SUSER_ID('MJ_CodeGen') IS NOT NULL AND DATABASE_PRINCIPAL_ID('MJ_CodeGen') IS NULL CREATE USER [MJ_CodeGen] FOR LOGIN [MJ_CodeGen]; IF DATABASE_PRINCIPAL_ID('MJ_CodeGen') IS NOT NULL ALTER ROLE db_owner ADD MEMBER [MJ_CodeGen];"
fi

cd $WS/MJ
if due mj; then
  step "MJ: migrate, then its metadata"
  MJ_DYNAMIC_PACKAGES=none migrate mj; ok $? "MJ migrate" mj
  MJ_DYNAMIC_PACKAGES=none push metadata mj-metadata; ok $? "MJ metadata push" mj
fi

if due apps; then
  for pair in $APPS; do
    app=${pair%%:*}; schema=${pair##*:}
    step "bizapps-$app: migrate into $schema, then its metadata"
    SQL "IF SCHEMA_ID('$schema') IS NULL EXEC('CREATE SCHEMA [$schema]');"
    MJ_DYNAMIC_PACKAGES=none migrate $app --schema $schema --dir $WS/bizapps-$app/migrations; ok $? "bizapps-$app migrate" apps
    meta=$WS/bizapps-$app/metadata
    # bizapps-voting's remote operations set AllowScopedPrincipal, a Remote Operations column no MJ release has yet
    # (only guest edge voting reads it). Until one does, push a copy of voting's metadata without that field.
    if [[ $app == voting && -z $(SQL "SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID('__mj.RemoteOperation') AND name='AllowScopedPrincipal'") ]]; then
      rm -rf $LOGS/voting-metadata && cp -R $meta $LOGS/voting-metadata && meta=$LOGS/voting-metadata
      node -e "const fs=require('fs'),f=process.argv[1],j=JSON.parse(fs.readFileSync(f));for(const r of j)delete r.fields.AllowScopedPrincipal;fs.writeFileSync(f,JSON.stringify(j,null,2))" $meta/remote-operations/.voting-remote-operations.json
      echo "(voting metadata pushed without AllowScopedPrincipal: this MJ has no such column)"
    fi
    MJ_DYNAMIC_PACKAGES=none push $meta $app-metadata ${SKIP[$app]:+--exclude=${SKIP[$app]}}; ok $? "bizapps-$app metadata push" apps
  done
fi

if due more-cheese; then
  step "More Cheese: migrate into morecheese_members (the baseline and the release seeds)"
  SQL "IF SCHEMA_ID('morecheese_members') IS NULL EXEC('CREATE SCHEMA [morecheese_members]');"
  MJ_DYNAMIC_PACKAGES=none migrate more-cheese --schema morecheese_members --dir $REPO/migrations; ok $? "More Cheese migrate" more-cheese
fi

if due codegen; then
  # A fresh chain can leave fields CodeGen recorded for columns no view has; MJ's own cleanup removes them, then
  # CodeGen runs per app (orders and committees twice: each needs the other's fields in place).
  step "CodeGen, with MJ's cleanup of unneeded fields before and after"
  SQL "EXEC __mj.spDeleteUnneededEntityFields @ExcludedSchemaNames='__mj,sys,staging'"
  for dir in ${APPS%%:*} more-cheese orders committees; do
    [[ $dir == more-cheese ]] && d=$REPO || d=$WS/bizapps-$dir
    (cd $d && MJ_DYNAMIC_PACKAGES=none node $CLI codegen --skipfiles > "$LOGS/codegen-$dir.log" 2>&1); echo "codegen $dir: exit $?"
  done
  SQL "EXEC __mj.spDeleteUnneededEntityFields @ExcludedSchemaNames='__mj,sys,staging'"
  left=$(SQL "$MISMATCH"; SQL "$UNRECORDED")
  [[ -z $left ]] || { echo "$left"; ok 1 "metadata does not match the views" codegen; }
fi

if due data; then
  # From MJ's folder, with the app packages loaded (.claude/rules/metadata-sync.md). config/ carries the users the
  # spaces seat.
  step "More Cheese data: generated/, then config/"
  # Orders and payments stay out: the release seed (above) already holds the orders through the last release, and
  # generated/ no longer fits how bizapps-orders books. Every confirmed order lacks ConfirmedAt, so Orders takes any
  # re-save for a first booking (price-concession checks, journal entries again), historical discounts carry no
  # approved concession, and Loom writes ReversedByOrderHeaderID, a field Orders has never had. Until the generator
  # catches up, the orders placed since the last release seed are missing from a database built this way.
  # A push stamps a sync block on every record it saves, in the folder it pushed from, so push copies and leave the
  # repo's trees untouched.
  rm -rf $LOGS/push && mkdir -p $LOGS/push && cp -R $REPO/generated $REPO/config $REPO/metadata $LOGS/push/
  # Marketplace listings require Administrator actor when pushed by System (listing-entity-server.ts).
  SQL "INSERT __mj.UserRole (ID, UserID, RoleID) SELECT NEWID(), 'ECAFCCEC-6A37-EF11-86D4-000D3A4E707E', r.ID FROM __mj.Role r WHERE r.Name='Marketplace Administrator' AND NOT EXISTS (SELECT 1 FROM __mj.UserRole ur WHERE ur.UserID='ECAFCCEC-6A37-EF11-86D4-000D3A4E707E' AND ur.RoleID=r.ID);"
  NODE_OPTIONS=--max-old-space-size=16384 push $LOGS/push/generated generated --exclude=orders,payments; ok $? "generated/ push" data
  # Sonar stays as the release seed left it: the seed publishes the engagement model, Sonar locks a published model's
  # factors and bands, and config/ has re-tuned the bands since. A release seed made from a fresh database carries
  # the new bands; a top-up on top of the old seed cannot.
  NODE_OPTIONS=--max-old-space-size=16384 push $LOGS/push/config config '--exclude=sonar-*'; ok $? "config/ push" data
  # Push More Cheese metadata/ (ML pipelines, record processes, and flagship MJ Docs/Slides/Sheets artifacts).
  NODE_OPTIONS=--max-old-space-size=16384 push $LOGS/push/metadata more-cheese-metadata; ok $? "metadata/ push" data
fi

if due presenter && [[ -n $PRESENTER ]]; then
  step "presenter: $PRESENTER as a copy of the template user, with voting's Election Inspector role"
  if [[ -z $(SQL "SELECT ID FROM __mj.[User] WHERE Email='$PRESENTER'") ]]; then
    local_part=${PRESENTER%%@*}
    # mj user clone makes the user and then does not exit (MJ 6.2.1), so wait for the user to exist and end it.
    node $CLI user clone --from demo.user@morecheese.org --email $PRESENTER --first ${(C)local_part%%.*} --last ${(C)${local_part#*.}} > "$LOGS/presenter.log" 2>&1 &
    clone=$!
    for i in {1..90}; do
      kill -0 $clone 2>/dev/null || break
      grep -q "^✓ Created" "$LOGS/presenter.log" && sleep 5 && break
      sleep 2
    done
    kill $clone 2>/dev/null
    [[ -n $(SQL "SELECT ID FROM __mj.[User] WHERE Email='$PRESENTER'") ]]; ok $? "mj user clone" presenter
  fi
  SQL "INSERT __mj.UserRole (UserID, RoleID) SELECT u.ID, r.ID FROM __mj.[User] u CROSS JOIN __mj.Role r WHERE u.Email='$PRESENTER' AND r.Name='Election Inspector' AND NOT EXISTS (SELECT 1 FROM __mj.UserRole x WHERE x.UserID=u.ID AND x.RoleID=r.ID);"
  ok $? "Election Inspector role" presenter
fi

cd $REPO
P=(); [[ -n $PRESENTER ]] && P=(--presenter $PRESENTER)
if due spaces; then
  step "spaces (load-spaces.mjs)"
  node scripts/load-spaces.mjs --mj $WS/MJ $P > "$LOGS/load-spaces.log" 2>&1; s=$?; tail -12 "$LOGS/load-spaces.log"; ok $s "load-spaces" spaces
  step "link flagship showcase artifacts (MJ Docs, MJ Slides, MJ Sheets) into Spaces & Permissions"
  node scripts/link-showcase-artifacts.mjs --mj $WS/MJ $P > "$LOGS/link-showcase-artifacts.log" 2>&1; s=$?; tail -12 "$LOGS/link-showcase-artifacts.log"; ok $s "link-showcase-artifacts" spaces
  step "seed pre-rendered ICF Media Studio assets, renditions, and local storage files"
  node scripts/seed-media-studio-assets.mjs --mj $WS/MJ > "$LOGS/seed-media-studio-assets.log" 2>&1; s=$?; tail -12 "$LOGS/seed-media-studio-assets.log"; ok $s "seed-media-studio-assets" spaces
fi
if due inbox; then
  step "unified inbox (load-inbox.mjs --sync)"
  export MJ_MOCK_COMM_DIR="$REPO/data/inbox"
  node scripts/load-inbox.mjs --mj $WS/MJ --fixture-dir "$MJ_MOCK_COMM_DIR" --sync $P > "$LOGS/load-inbox.log" 2>&1; s=$?; tail -12 "$LOGS/load-inbox.log"; ok $s "load-inbox" inbox
fi
if due elections; then
  step "elections (load-elections.mjs)"
  node scripts/load-elections.mjs --mj $WS/MJ $P > "$LOGS/load-elections.log" 2>&1; s=$?; tail -12 "$LOGS/load-elections.log"; ok $s "load-elections" elections
fi
if due fpna; then
  FPNA_ARGS=()
  (( ${+opt[--sidecar-url]} )) && FPNA_ARGS+=(--sidecar-url "${opt[--sidecar-url]}")
  (( ${+opt[--skip-ml]} )) && FPNA_ARGS+=(--skip-ml)
  api=${MJAPI_URL:-http://localhost:${GRAPHQL_PORT:-4000}}
  if [[ $FROM != fpna && ${+opt[--with-fpna]} == 0 ]] && ! curl -sf --max-time 2 "${api%/}/healthcheck" >/dev/null; then
    step "NOTICE: $DB is built. FP&A deferred because MJAPI is not ready at $api."
    print -r -- "Restart MJAPI with DB_DATABASE=$DB, then resume from the More Cheese root:"
    resume=(scripts/build-demo-db.sh --ws "$WS" --db "$DB" --from fpna "${P[@]}" "${FPNA_ARGS[@]}")
    (( ${+opt[--logs]} )) && resume+=(--logs "$LOGS")
    print -r -- "${(@q)resume}"
    exit 0
  fi
  step "FP&A showcase (load-fpna-showcase.mjs)"
  node scripts/load-fpna-showcase.mjs --mj "$WS/MJ" --fpna "$WS/bizapps-fpna" "${P[@]}" "${FPNA_ARGS[@]}" > "$LOGS/load-fpna-showcase.log" 2>&1
  s=$?; tail -12 "$LOGS/load-fpna-showcase.log"; ok $s "load-fpna-showcase" fpna
fi

step "done: $DB is built. Restart MJAPI against it (DB_DATABASE=$DB MJ_MOCK_COMM_DIR=$REPO/data/inbox with the same INBOX_HMAC_SECRET) before signing in."
