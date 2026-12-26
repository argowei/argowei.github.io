#!/usr/bin/env bash
set -euo pipefail

root=$(cd -- "$(dirname -- "$0")/.." && pwd)
revision=$(<"$root/upstream-frontend.sha")
if [[ ! "$revision" =~ ^[0-9a-f]{40}$ || $# -gt 1 ]]; then
  printf 'Expected a full upstream commit and at most one local source checkout.\n' >&2
  exit 1
fi

stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
if [[ $# -eq 1 ]]; then
  source=$1
else
  source="$stage/upstream"
  git init --quiet "$source"
  git -C "$source" -c credential.helper= fetch --quiet --depth=1 --no-tags \
    https://github.com/argowei/argowei.git "$revision"
fi

git -C "$source" archive "$revision" frontend | tar -x -C "$stage"
git -C "$stage/frontend" apply "$root/demo/frontend.patch"
cp -a "$root/demo/src/." "$stage/frontend/src/"
cp "$root/scripts/build-pages.mjs" "$root/scripts/build-pages.test.mjs" "$stage/frontend/"

mkdir -p "$root/.build/frontend"
rsync -a --delete --exclude='/node_modules' --exclude='/.angular' --exclude='/dist' \
  "$stage/frontend/" "$root/.build/frontend/"
