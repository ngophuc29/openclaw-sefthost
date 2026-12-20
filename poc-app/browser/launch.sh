#!/bin/sh
set -eu
socat TCP-LISTEN:9223,fork,reuseaddr TCP:127.0.0.1:9222 &
exec chromium --headless --no-sandbox --disable-dev-shm-usage --disable-background-networking --user-data-dir=/home/browser/poc-profile --remote-debugging-port=9222 about:blank
