#!/bin/sh
# Print the version this run publishes.
#
#   scripts/next-version.sh [version]
#
# An explicit version wins. Otherwise a rolling release gets the patch bump of
# the newest vX.Y.Z tag on origin. Tags that are not plain X.Y.Z are ignored.
# With no such tag (or no reachable origin) the version in package.json is used.
set -eu
cd "$(dirname "$0")/.."

if [ -n "${1:-}" ]; then
    printf '%s\n' "$1"
    exit 0
fi

if ! REFS=$(git ls-remote --tags --refs origin 'v*' 2>/dev/null); then
    echo "warning: cannot list tags on origin; falling back to package.json" >&2
    REFS=""
fi

NEWEST=$(printf '%s\n' "$REFS" | awk -F/ '{print $NF}' \
    | sed -n 's/^v\([0-9][0-9]*\)\.\([0-9][0-9]*\)\.\([0-9][0-9]*\)$/\1 \2 \3/p' \
    | sort -k1,1n -k2,2n -k3,3n | tail -n 1)

if [ -z "$NEWEST" ]; then
    echo "warning: no vX.Y.Z tags on origin; using the version in package.json" >&2
    node -p 'require("./package.json").version'
    exit 0
fi

printf '%s\n' "$NEWEST" | awk '{ print $1 "." $2 "." $3 + 1 }'
