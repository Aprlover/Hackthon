#!/usr/bin/env bash
set -euo pipefail
umask 022

if [[ "${EUID}" != 0 ]]; then
    echo "Run with sudo on the dedicated deployment server." >&2
    exit 1
fi

source_dir="$(realpath "${1:?Usage: sudo bash release.sh REPO COMMIT}")"
commit="$(git -c safe.directory="$source_dir" -C "$source_dir" rev-parse --verify "${2:?A commit is required}^{commit}")"
root=/opt/calculus-gambit
state=/var/lib/calculus-gambit
install -d -m 0755 "$root/releases"
install -d -o gambit -g gambit -m 0700 "$state"
exec 9>"$root/release.lock"
flock -n 9

release="$root/releases/$(date -u +%Y%m%dT%H%M%SZ)-${commit:0:12}"
mkdir "$release"
git -c safe.directory="$source_dir" -C "$source_dir" archive "$commit" | tar -x -C "$release"
chown -R gambit:gambit "$release"
runuser -u gambit -- bash -euo pipefail -c '
    cd "$1"
    python3 -m venv .venv
    .venv/bin/python -m pip install -r requirements.txt -c scripts/deploy/python-constraints.txt
    cd frontend
    npm ci --no-audit --no-fund
    npm run build
    cd ..
    .venv/bin/python tests/test_math_engine.py
    .venv/bin/python tests/test_public_demo.py
    .venv/bin/python tests/test_classroom.py
' _ "$release"
chown -R root:root "$release"

# The service stores each guest in its own SQLite file. Use the online backup API.
python3 - "$state" "$release" <<'PY'
from contextlib import closing
from pathlib import Path
import sqlite3
import sys

state = Path(sys.argv[1])
files = sorted(state.glob("*.db")) + sorted((state / "visitors").glob("*.sqlite3"))
if files:
    target = state / "backups" / Path(sys.argv[2]).name
    target.mkdir(parents=True, mode=0o700, exist_ok=False)
    for source in files:
        destination = target / source.relative_to(state)
        destination.parent.mkdir(parents=True, exist_ok=True)
        with closing(sqlite3.connect(source.as_uri() + "?mode=ro", uri=True)) as active:
            with closing(sqlite3.connect(destination)) as snapshot:
                active.backup(snapshot)
PY

current="$root/current"
previous="$(readlink "$current" || true)"
ln -s "$release" "$root/.current.$$"
mv -Tf "$root/.current.$$" "$current"

probe() {
    curl --fail --silent --max-time 2 http://127.0.0.1:8000/api/health > /dev/null &&
        curl --fail --silent --max-time 2 http://127.0.0.1:8000/ > /dev/null
}

if systemctl restart calculus-gambit; then
    for _ in {1..15}; do
        if probe; then
            printf 'Active commit: %s\n' "$commit"
            exit 0
        fi
        sleep 1
    done
fi

if [[ -n "$previous" ]]; then
    ln -s "$previous" "$root/.rollback.$$"
    mv -Tf "$root/.rollback.$$" "$current"
    systemctl restart calculus-gambit
else
    systemctl stop calculus-gambit
    unlink "$current"
fi
echo "Release failed local health checks. Inspect journalctl -u calculus-gambit." >&2
exit 1
