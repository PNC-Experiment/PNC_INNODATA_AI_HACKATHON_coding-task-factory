#!/bin/bash
set -euo pipefail
cd /repo
git apply --verbose /solution/feature.patch
