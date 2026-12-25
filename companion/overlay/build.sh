#!/bin/zsh
# Builds the floating orb's page into one file.
set -e
cd "${0:A:h}"
bun build page.ts --target=browser --format=iife --minify --outfile=orb.js >/dev/null
