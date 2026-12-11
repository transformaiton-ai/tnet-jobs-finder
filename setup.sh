#!/bin/sh
set -eu
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
curl -fLsS https://github.com/transformaiton-ai/tnet-jobs-finder/archive/refs/heads/main.tar.gz -o "$stage/source.tar.gz"
tar -xzf "$stage/source.tar.gz" -C "$stage"
bash "$stage/tnet-jobs-finder-main/install.sh"
