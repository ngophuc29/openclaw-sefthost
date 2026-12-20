#!/bin/sh
set -eu
exec chromium --headless --no-sandbox --disable-dev-shm-usage --disable-background-networking --user-data-dir=/home/browser/poc-profile --remote-debugging-port=9222 about:blank
