#!/bin/sh
# Runs every test: the rules, the lessons, accuracy, the page, then speed on its own so that nothing disturbs it.
# Needs Blood, Node 20 or newer, and Playwright with Chromium for the page.
cd "$(dirname "$0")" || exit 1
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
start() { name=$1; shift; { "$@" > "$out/$name" 2>&1; echo $? > "$out/$name.code"; } & }
start 1-blood sh -c 'blood check && blood lint && blood test --release'
start 2-lessons node test/lessons.mjs
start 2-daily node test/daily.mjs
start 2-import node test/import.mjs
start 2-level node test/level.mjs
start 2-stats node test/stats.mjs
start 2-clock node test/clock.mjs
start 2-safety node test/safety.mjs
start 2-studied node test/studied.mjs
start 3-accuracy node test/accuracy.mjs
start 4-page node test/ui.mjs
start 4-offline node test/offline.mjs
start 4-sync node test/sync.mjs
wait
start 5-speed node test/speed.mjs; wait
start 6-feel node test/fluid.mjs; wait
bad=0
for f in "$out"/*.code; do
    name=${f%.code}
    echo "== ${name##*/}"; cat "$name"
    [ "$(cat "$f")" = 0 ] || bad=1
done
[ $bad = 0 ] && echo "ALL PASSED" || echo "SOMETHING FAILED"
exit $bad
