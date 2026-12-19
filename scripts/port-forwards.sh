#!/usr/bin/env bash
# Opens every UI of the demo on localhost. WSL2 shares localhost with Windows,
# so these URLs work in your normal Windows browser. Ctrl+C stops all of them.
set -uo pipefail

forward() {  # namespace  service  local-port  service-port
  while true; do   # restart the tunnel if a pod is replaced (e.g. during a rollout demo)
    kubectl -n "$1" port-forward "svc/$2" "$3:$4" --address 0.0.0.0 >/dev/null 2>&1
    sleep 1
  done &
}

trap 'kill $(jobs -p) 2>/dev/null; exit 0' INT TERM

forward shopnow-dev shopnow-api  8081 80
forward argocd      argocd-server 8443 443
forward monitoring  grafana      3001 3000
forward monitoring  prometheus   9090 9090
forward monitoring  alertmanager 9093 9093

cat <<'EOF'

  ShopNow store   http://localhost:8081
  Argo CD         https://localhost:8443   (admin / password printed by minikube-up.sh;
                                            accept the self-signed certificate warning)
  Grafana         http://localhost:3001    (admin / admin)  Dashboards > ShopNow
  Prometheus      http://localhost:9090/alerts
  Alertmanager    http://localhost:9093

  Leave this running. Press Ctrl+C to stop all tunnels.
EOF
wait
