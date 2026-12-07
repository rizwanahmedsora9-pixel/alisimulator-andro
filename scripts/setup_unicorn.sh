#!/usr/bin/env bash
set -euo pipefail

REPO_URL="https://github.com/rehmaahmed11/android-simulator-for-mips-32-le.git"
REPO_DIR="/tmp/alisim-repo"
EXTRACT_DIR="/tmp/alisim-extracted"
PY_SITE="/tmp/alisim-py"
SRC_DIR="${EXTRACT_DIR}/alisim portable 3/src"

if [ ! -d "${SRC_DIR}" ]; then
  echo "[setup] Cloning ${REPO_URL}..."
  rm -rf "${REPO_DIR}" "${EXTRACT_DIR}"
  git clone --depth 1 "${REPO_URL}" "${REPO_DIR}"
  mkdir -p "${EXTRACT_DIR}"
  python3 -c "import zipfile; zipfile.ZipFile('${REPO_DIR}/alisim portable 3.zip').extractall('${EXTRACT_DIR}')"
  echo "[setup] Repo extracted to ${EXTRACT_DIR}"
fi

if [ ! -d "${PY_SITE}/unicorn" ]; then
  echo "[setup] Installing Unicorn + Python deps into ${PY_SITE}..."
  mkdir -p "${PY_SITE}"
  if ! python3 -m pip --version >/dev/null 2>&1; then
    curl -sSL https://bootstrap.pypa.io/get-pip.py -o /tmp/get-pip.py
    python3 /tmp/get-pip.py --target="${PY_SITE}" --no-warn-script-location --quiet
    rm -f /tmp/get-pip.py
  fi
  PYTHONPATH="${PY_SITE}" python3 -m pip install \
    --target="${PY_SITE}" \
    --no-warn-script-location \
    --quiet \
    "unicorn==2.1.4" capstone numpy Pillow
  echo "[setup] Python packages ready in ${PY_SITE}"
fi

echo "[setup] READY"
