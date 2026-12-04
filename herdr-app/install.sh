#!/usr/bin/env bash
# Install or update the TiPunch Mission layout and its tp-* mods into Herdr App.
# Idempotent: a second run changes nothing. Never deletes; files that differ are
# backed up under $HERDR_APP_HOME/backups/tipunch-<time>/ before being replaced.
#   herdr-app/install.sh          install / update
#   herdr-app/install.sh --check  report drift only (exit 1 if anything differs), write nothing
set -euo pipefail

src=$(cd -- "$(dirname -- "$0")" && pwd)
dest=${HERDR_APP_HOME:-"$HOME/.config/herdr-app"}
mode=install
case "${1:-}" in
"") ;;
--check) mode=check ;;
*)
	echo "usage: $0 [--check]" >&2
	exit 2
	;;
esac

command -v herdr-app >/dev/null || {
	echo "herdr-app not found in PATH" >&2
	exit 1
}

# Staged in a fresh temp folder (left for the system's tmp cleanup: this script never deletes).
stage=$(mktemp -d -t tipunch-stage.XXXXXX)
mkdir -p "$stage/mods" "$stage/layouts"
cp -R "$src"/mods/* "$stage/mods/"
cp "$src"/layouts/*.json "$stage/layouts/"
for m in "$stage"/mods/*/; do
	if grep -q '"./amw.js"' "$m/main.js" 2>/dev/null; then cp "$src/shared/amw.js" "$m/amw.js"; fi
done

for m in "$stage"/mods/*/; do
	herdr-app check "${m%/}" >/dev/null || {
		echo "check failed: $(basename "$m") — nothing installed" >&2
		exit 1
	}
done

added=0 updated=0 unchanged=0 backup=""
while IFS= read -r rel; do
	target="$dest/$rel"
	if [[ -f $target ]] && cmp -s "$stage/$rel" "$target"; then
		unchanged=$((unchanged + 1))
		continue
	fi
	if [[ $mode == check ]]; then
		if [[ -e $target ]]; then echo "DIFFERS $rel"; else echo "MISSING $rel"; fi
		updated=$((updated + 1))
		continue
	fi
	if [[ -e $target ]]; then
		backup=${backup:-"$dest/backups/tipunch-$(date +%Y%m%dT%H%M%S)"}
		mkdir -p "$(dirname -- "$backup/$rel")"
		cp -p "$target" "$backup/$rel"
		updated=$((updated + 1))
	else
		added=$((added + 1))
	fi
	mkdir -p "$(dirname -- "$target")"
	cp "$stage/$rel" "$target.tipunch-new"
	mv -f "$target.tipunch-new" "$target"
done < <(cd "$stage" && find mods layouts -type f | LC_ALL=C sort)

if [[ $mode == check ]]; then
	echo "check: $unchanged unchanged, $updated differ or missing ($dest)"
	[[ $updated -eq 0 ]]
	exit
fi
for m in "$stage"/mods/*/; do
	herdr-app check "$dest/mods/$(basename "$m")" >/dev/null
done
echo "installed into $dest: $added added, $updated updated, $unchanged unchanged; backup: ${backup:-none}"
echo "show it: herdr-app do layout.switch --name tipunch-native   (previous layout: --name tipunch-mission)"
