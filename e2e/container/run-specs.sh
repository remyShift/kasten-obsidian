#!/bin/bash
# Runs the specs on a screen in memory. Leaves their captures in /captures, and in /captures/failed what the window held
# when one failed. Takes Playwright's own arguments.
rm -rf /captures/failed
export DISPLAY=:99
Xvfb "$DISPLAY" -screen 0 1920x1200x24 -noreset >/dev/null 2>&1 &
herbstluftwm >/dev/null 2>&1 &
for _ in $(seq 100); do
  herbstclient version >/dev/null 2>&1 && break
  sleep 0.1
done

node node_modules/@playwright/test/cli.js test --project=plugin --output=/tmp/test-results "$@"
status=$?
cp .cache-e2e/captures/*.png /captures/
[ "$status" -eq 0 ] || cp -r /tmp/test-results /captures/failed
exit "$status"
