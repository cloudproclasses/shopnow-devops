#!/usr/bin/env bash
# "Linux is the foundation of DevOps" - live commands for the first part of the webinar.
# Run inside any Linux box / WSL / the running container:  docker compose exec api sh
# Each block maps to something a DevOps engineer does daily.

set -euo pipefail
section() { printf '\n\033[1;32m==== %s ====\033[0m\n' "$1"; }

section "1. Where am I? (system info)"
uname -a                     # kernel + architecture
cat /etc/os-release | head -3
uptime                       # load average -> is the server busy?

section "2. Files & permissions"
ls -la /etc | head -10
id                           # which user am I? (containers should NOT run as root)

section "3. Processes - what's running?"
ps aux | head -10

section "4. Resources - why is the server slow?"
free -m 2>/dev/null || cat /proc/meminfo | head -3
df -h /                      # disk full is the #1 cause of 3 AM incidents

section "5. Networking - can service A reach service B?"
cat /etc/hosts | head -5
(command -v ss >/dev/null && ss -tlnp) || netstat -tln 2>/dev/null || true
wget -qO- http://localhost:3000/healthz 2>/dev/null || curl -s http://localhost:3000/healthz || echo "(app not reachable from here)"

section "6. Logs - the first thing you check in an incident"
echo "docker compose logs -f api        # container logs"
echo "kubectl logs -f deploy/shopnow-api -n shopnow-dev   # Kubernetes logs"
echo "journalctl -u nginx --since '10 min ago'           # systemd service logs"

section "7. Text processing - grep / awk / sort / uniq"
cat <<'EOF' > /tmp/access.log
10.0.0.1 GET /api/products 200
10.0.0.2 POST /api/orders 201
10.0.0.1 GET /api/products 500
10.0.0.3 GET /api/products 200
10.0.0.2 POST /api/orders 500
EOF
echo "Count of requests per status code:"
awk '{print $4}' /tmp/access.log | sort | uniq -c | sort -rn
echo "Which IPs got 500 errors?"
grep ' 500$' /tmp/access.log | awk '{print $1}' | sort -u
