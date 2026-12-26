#!/usr/bin/env bash
# Run in Dell WSL after pulling the platform's master branch.
set -euo pipefail
umask 022

cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.."
PLATFORM_PUBLIC_ORIGIN=$(node scripts/deploy/platform-origin.cjs)
export PLATFORM_PUBLIC_ORIGIN
output="$(pwd -P)/dist/cartjoin-platform"
live="$output/browser"
command -v rsync >/dev/null || { echo "Install rsync in WSL before deploying." >&2; exit 1; }
mkdir -p -- "$output"
exec 9>"$output/.deploy.lock"
flock -n 9 || { echo "Another platform deployment is running." >&2; exit 1; }

# Build beside the served directory so Angular can safely clear its own output.
stage=$(mktemp -d "$output/.deploy.XXXXXXXX")
publishing=false
cleanup() {
  local status=$?
  if [[ $publishing == true && -d "$stage/previous" ]] && (( status != 0 )); then
    echo "Deployment did not finish. Previous static build: $stage/previous" >&2
    return
  fi
  rm -rf -- "$stage"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

echo "Building the platform for $PLATFORM_PUBLIC_ORIGIN"
bun install --frozen-lockfile
bun run playwright install chromium
bun run ng build --configuration production --output-path "$stage/build"
node scripts/render-public-pages.mjs "$stage/build/browser"
for page in index.html {en,ar}/index.html docs/{en,ar}/index.html sitemap.xml robots.txt; do
  [[ -s "$stage/build/browser/$page" ]] || { echo "Build is missing $page" >&2; exit 1; }
done

if [[ -d "$live" ]]; then
  cp -al -- "$live/." "$stage/previous"
fi
mkdir -p -- "$live"
publishing=true
# rsync replaces individual files atomically. Keep old chunks for already-open tabs.
rsync -rc --exclude='index.html' -- "$stage/build/browser/" "$live/"
rsync -rc --include='*/' --include='index.html' --exclude='*' --delete-after -- "$stage/build/browser/" "$live/"

echo "Restarting the guest tour service"
sudo systemctl restart cartjoin-product-demo
sudo systemctl is-active --quiet cartjoin-product-demo
node scripts/deploy/check-platform.cjs "$PLATFORM_PUBLIC_ORIGIN" "$live"
echo "Platform deployment verified at $PLATFORM_PUBLIC_ORIGIN"
