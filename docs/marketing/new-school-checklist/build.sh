#!/bin/sh
# Prints checklist.html to public/guides/new-school-records-checklist.pdf with Google Chrome.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
out="$here/../../../public/guides/new-school-records-checklist.pdf"
profile=$(mktemp -d)
"${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}" --headless=new --disable-gpu \
  --user-data-dir="$profile" --no-pdf-header-footer --allow-file-access-from-files \
  --print-to-pdf="$out" "file://$here/checklist.html"
rm -rf "$profile"
