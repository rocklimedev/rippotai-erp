#!/usr/bin/env bash
set -euo pipefail

root="${INOS_DOCS_ROOT:-/srv/inos-docs}"
mode="${1:-}"
release="${2:-}"
cd "$root"
umask 022
exec 9>.release.lock
flock -x 9

replace_link() {
  local target="$1" link="$2" temporary=".$2.$$"
  ln -s -- "$target" "$temporary"
  mv -Tf -- "$temporary" "$link"
}

valid_release() {
  [[ "$1" =~ ^releases/[a-zA-Z0-9_-]+$ ]] &&
    test -s "$1/index.html" && test -s "$1/sitemap.xml"
}

current=$(readlink current || true)
case "$mode" in
  publish)
    [[ "$release" =~ ^[a-f0-9]{40}-[0-9]+-[0-9]+$ ]]
    candidate="releases/$release"
    incoming="incoming/$release"
    mkdir -p releases
    mkdir -- "$candidate"
    (
      cd "$incoming"
      sha256sum --check site.sha256
    )
    tar --extract --gzip --no-same-owner --no-same-permissions +      --file "$incoming/site.tar.gz" --directory "$candidate"
    valid_release "$candidate"
    test -s "$candidate/404.html"
    if valid_release "$current"; then replace_link "$current" previous; fi
    replace_link "$candidate" current
    ;;
  rollback)
    previous=$(readlink previous || true)
    if [[ -n "$release" ]]; then previous="releases/$release"; fi
    valid_release "$previous"
    if valid_release "$current"; then replace_link "$current" previous; fi
    replace_link "$previous" current
    ;;
  *)
    echo 'Usage: release.sh publish <release-id> | rollback [release-id]' >&2
    exit 2
    ;;
esac
printf 'Active INOS documentation release: %s\n' "$(readlink current)"
