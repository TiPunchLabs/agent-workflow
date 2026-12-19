#!/usr/bin/env bash
# Install or update the TiPunch Mission layouts, their tp-* mods and themes into Herdr App, and the homes of
# the detached Attention Center and Statistics windows ($HERDR_APP_HOME-amw-attention, -amw-stats).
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

command -v jq >/dev/null || {
	echo "jq not found in PATH (needed for the detached windows' settings)" >&2
	exit 1
}
command -v herdr-app >/dev/null || {
	echo "herdr-app not found in PATH" >&2
	exit 1
}

# Staged in fresh temp folders (left for the system's tmp cleanup: this script never deletes).
# Main home: every mod and layout. Detached windows (mission 2026-12-18-attention-float): one home
# each next to the main one, holding its mod, tp-quiet (no doubled toasts), tp-detached-bar (title
# bar: drag, window buttons) and its one layout.
stage_root=$(mktemp -d -t tipunch-stage.XXXXXX)
stage="$stage_root/main"
mkdir -p "$stage/mods" "$stage/layouts" "$stage/themes"
cp -R "$src"/mods/* "$stage/mods/"
cp "$src"/layouts/*.json "$stage/layouts/"
# Themes (mission 2026-12-18-amw-papier): Papier Light/Dark and the historical tipunch-ink, in every
# home, so a detached window can name the same themes as the main one.
cp "$src"/themes/*.json "$stage/themes/"
detached=("amw-attention:tp-attention" "amw-stats:tp-stats")
for d in "${detached[@]}"; do
	name=${d%%:*} mod=${d#*:}
	ds="$stage_root/$name"
	mkdir -p "$ds/mods" "$ds/layouts" "$ds/themes"
	cp -R "$src/mods/$mod" "$src/detached/mods/tp-quiet" "$src/detached/mods/tp-detached-bar" "$ds/mods/"
	cp "$src"/themes/*.json "$ds/themes/"
	cp "$src/detached/layouts/$name.json" "$ds/layouts/"
	# Papier fonts (and their OFL licences) for this window too: a mod's fonts/ folder is loaded
	# app-wide, and a detached home has no tp-brand. Staged copy only, nothing duplicated in git.
	cp -R "$src/mods/tp-brand/fonts" "$ds/mods/tp-detached-bar/"
done
# The detached-only mods are checked on copies: herdr-app check writes typing files into a mod
# folder without them.
mkdir -p "$stage_root/check"
cp -R "$src/detached/mods/tp-quiet" "$src/detached/mods/tp-detached-bar" "$stage_root/check/"
for m in "$stage_root"/*/mods/*/ "$stage_root"/check/*/; do
	if grep -q '"./amw.js"' "$m/main.js" 2>/dev/null; then cp "$src/shared/amw.js" "$m/amw.js"; fi
	# The identity descriptor has one source (tp-brand); a mod that imports it gets a staged copy.
	if [ "$(basename "$m")" != tp-brand ] && grep -q '"./brand.js"' "$m/main.js" 2>/dev/null; then cp "$src/mods/tp-brand/brand.js" "$m/brand.js"; fi
done
for m in "$stage_root"/main/mods/*/ "$stage_root"/check/*/; do
	herdr-app check "${m%/}" >/dev/null || {
		echo "check failed: $(basename "$m") — nothing installed" >&2
		exit 1
	}
done

added=0 updated=0 unchanged=0 backup=""
stamp=$(date +%Y%m%dT%H%M%S)
# Copies one staged tree into one home (backup of what differs), or reports drift in --check.
sync_tree() {
	local stage=$1 dest=$2 rel target
	while IFS= read -r rel; do
		target="$dest/$rel"
		if [[ -f $target ]] && cmp -s "$stage/$rel" "$target"; then
			unchanged=$((unchanged + 1))
			continue
		fi
		if [[ $mode == check ]]; then
			if [[ -e $target ]]; then echo "DIFFERS $target"; else echo "MISSING $target"; fi
			updated=$((updated + 1))
			continue
		fi
		if [[ -e $target ]]; then
			backup="$dest/backups/tipunch-$stamp"
			mkdir -p "$(dirname -- "$backup/$rel")"
			cp -p "$target" "$backup/$rel"
			updated=$((updated + 1))
		else
			added=$((added + 1))
		fi
		mkdir -p "$(dirname -- "$target")"
		cp "$stage/$rel" "$target.tipunch-new"
		mv -f "$target.tipunch-new" "$target"
		# Order: themes, then mods, then layouts. A layout naming a missing theme is refused by the
		# app, and a running app loads mod fonts on the look change a layout write triggers.
	done < <(cd "$stage" && {
		find themes -type f | LC_ALL=C sort
		find mods -type f | LC_ALL=C sort
		find layouts -type f | LC_ALL=C sort
	})
}

# App-written state of a detached home: only the keys below are set (jq merge, other keys kept):
# its layout shown, welcome screen skipped, sounds and app updates off, the « Updated to » notice of
# this version already seen (the launcher refreshes it at each start too). --check reports drift.
ensure_json() {
	local dest=$1 file=$2 filter=$3 cur new
	cur=$(jq -cS . "$dest/$file" 2>/dev/null || echo '{}')
	new=$(jq -cS "$filter" <<<"$cur")
	[[ $cur == "$new" && -e $dest/$file ]] && return
	if [[ $mode == check ]]; then
		if [[ -e $dest/$file ]]; then echo "DIFFERS $dest/$file"; else echo "MISSING $dest/$file"; fi
		updated=$((updated + 1))
		return
	fi
	mkdir -p "$dest"
	if [[ -e $dest/$file ]]; then
		backup="$dest/backups/tipunch-$stamp"
		mkdir -p "$backup"
		cp -p "$dest/$file" "$backup/$file"
		updated=$((updated + 1))
	else
		added=$((added + 1))
	fi
	jq -S . <<<"$new" >"$dest/$file.tipunch-new"
	mv -f "$dest/$file.tipunch-new" "$dest/$file"
}

version=$(herdr-app --version | awk '{print $2}')
sync_tree "$stage" "$dest"
for d in "${detached[@]}"; do
	name=${d%%:*}
	sync_tree "$stage_root/$name" "$dest-$name"
	ensure_json "$dest-$name" shared.json ".layout = \"$name\" | .\"frame.welcomed\" = \"skipped\""
	ensure_json "$dest-$name" settings.json '.sounds.enabled = false | .updates = "off"'
	ensure_json "$dest-$name" update-notes.json ".last_run = \"$version\" | .presented = (.presented // [])"
done

if [[ $mode == check ]]; then
	echo "check: $unchanged unchanged, $updated differ or missing ($dest, $dest-amw-attention, $dest-amw-stats)"
	[[ $updated -eq 0 ]]
	exit
fi
for m in "$stage"/mods/*/; do
	herdr-app check "$dest/mods/$(basename "$m")" >/dev/null
done
echo "installed into $dest (+ -amw-attention, -amw-stats): $added added, $updated updated, $unchanged unchanged; backup: ${backup:-none}"
echo "show it: herdr-app do layout.switch --name tipunch-native   (previous layout: --name tipunch-mission)"
