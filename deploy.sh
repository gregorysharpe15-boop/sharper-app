#!/bin/sh
# Build a deploy folder: repo files + official app icons from the Sharper brand pack.
set -e
B=https://raw.githubusercontent.com/gregorysharpe15-boop/future-proof-score/main/brand/png
mkdir -p assets
curl -sfL -o assets/icon-512.png $B/sharper-training-mark-dark-512.png
curl -sfL -o assets/icon-180.png $B/sharper-training-mark-dark-180.png
