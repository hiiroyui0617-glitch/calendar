#!/usr/bin/env bash
# Use bash release.sh check | publish | update . Only dist/ is served.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
mode=${1:-check}
case "$mode" in check|publish|update) ;; *) echo 'check / publish / update のいずれかを指定してください。'; exit 2;; esac
archive="${YOTELIQ_ZIP:-$HOME/Yoteliq_Spark_Private_5.zip}"
if ! test -f "$archive"; then echo "管理者用ZIPをホームにアップロードしてください。 $archive" >&2; exit 1; fi
for cmd in firebase node npm unzip java curl; do command -v "$cmd" >/dev/null || { echo "$cmd が必要です";exit 1; };done
if [[ "$mode" != check ]];then
  [[ "$(git branch --show-current)" == firebase ]] || { echo 'firebase ブランチで実行してください。'; exit 1; }
  git diff --exit-code --quiet HEAD -- || { echo '未反映の変更を確認してください。';exit 1; }
  [[ "$(gcloud config get-value project 2>/dev/null)" == yoteliq ]] || { echo 'プロジェクトが yoteliq ではありません。';exit 1; }
fi
# Save only the internal Web App URL outside the repository. Never package it in Git.
urlfile="$HOME/.yoteliq-sync-url"
sync_url="${YOTELIQ_SYNC_URL:-}"
if [[ -z "$sync_url" && -f "$urlfile" ]]; then sync_url=$(cat "$urlfile"); fi
if [[ "$mode" != check && -z "$sync_url" ]]; then
  read -r -p "Apps Script のウェブアプリ URL（末尾 /exec）を貼り付けて Enter: " sync_url
fi
if [[ -n "$sync_url" || "$mode" != check ]]; then
  [[ "$sync_url" =~ ^https://script[.]google[.]com/(a/macros/[a-zA-Z0-9.-]+|macros)/s/[A-Za-z0-9_-]{12,}/exec$ ]] || { echo 'Apps Script の /exec URL を確認してください。';exit 1; }
fi
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work/public/static" "$work/dist/static"
cp static/{app.js,ui.js,edit.js,plan.js} "$work/public/static/"
cp static/{styles.css,mark.svg} "$work/dist/static/"
cp static/index.html "$work/dist/"
cp firebase.json "$work/"
cp -R tests "$work/"
mv "$work/tests" "$work/public/tests"
cd "$work"
echo "b8ea58e23c03aef38b0ae5cb2db6e35839aba2b845a0ab7ff3e6516df74e9cf0  $archive" | sha256sum --check --status || { echo "ZIP を確認してください。";exit 1; }
unzip -q "$archive"
test "$(cat secure/version)" = 5
echo '1/4　画面の組み立て'
npm ci --ignore-scripts --no-audit --no-fund
node_modules/.bin/esbuild public/static/app.js --define:YOTELIQ_SYNC_URL="\"$sync_url\"" --bundle --minify --format=esm --target=es2022 --outfile=dist/static/app.js
echo '2/4　画面のテストと仮想データベースでの権限テスト'
node --test public/tests/ui.test.mjs check/*.test.mjs
firebase emulators:exec --project demo-yoteliq --only firestore "node check/rest.mjs && node check/bridge.mjs && node check/test.mjs && node check/team.mjs"
if [[ "$mode" == check ]];then echo '検証成功。公開先の変更はありません。';exit 0;fi
account=$(cat secure/account)
[[ "$(gcloud config get-value account 2>/dev/null)" == "$account" ]] || { echo 'Google Cloud のアカウントが指定と異なります。'; exit 1; }
fb(){ firebase --account "$account" --project yoteliq --non-interactive "$@"; }
fb hosting:sites:list
echo '3/4　データベースの権限設定'
if [[ "$mode" == publish ]];then
  fb deploy --only firestore:rules
else
  echo '画面更新のため既存ルールを維持します。'
fi
echo '4/4　ログイン画面を含む Web アプリを公開'
fb deploy --only hosting
printf '%s\n' "$sync_url" > "$urlfile"
echo 'Hosting URL を開いてください。'

