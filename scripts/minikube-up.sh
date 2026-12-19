#!/usr/bin/env bash
# Brings up the whole ShopNow platform on minikube (run inside WSL / Linux):
#   minikube cluster -> ShopNow image -> Argo CD -> GitOps apps (ShopNow + monitoring)
# Usage:  ./scripts/minikube-up.sh
set -euo pipefail
cd "$(dirname "$0")/.."

step() { printf '\n\033[1;32m==> %s\033[0m\n' "$1"; }

step "1/6 Starting minikube (skips if already running)"
if ! minikube status >/dev/null 2>&1; then
  FORCE=""; [ "$(id -u)" -eq 0 ] && FORCE="--force"   # the docker driver refuses root unless forced
  minikube start --driver=docker $FORCE --memory=3072 --cpus=4
fi
minikube addons enable metrics-server >/dev/null   # needed by the autoscaler (HPA)
minikube addons enable ingress >/dev/null          # NGINX ingress controller for the Ingress resource
minikube addons enable dashboard >/dev/null        # Kubernetes Dashboard: pods, logs and a shell in the browser
kubectl get nodes

step "2/6 Building the ShopNow image inside the cluster"
# Until the CI pipeline publishes an image to GHCR, the dev overlay uses shopnow-api:local
# (minikube's containerd runtime builds with buildctl: build args are "opt=build-arg:KEY=VALUE")
minikube image build -t shopnow-api:local -f Dockerfile \
  --build-opt=opt=build-arg:APP_VERSION=1.0.0-minikube "$PWD/app"
minikube image ls | grep -q 'shopnow-api:local' || { echo "image build failed"; exit 1; }

step "3/6 Installing Argo CD (GitOps controller)"
kubectl create namespace argocd --dry-run=client -o yaml | kubectl apply -f -
kubectl apply -n argocd --server-side --force-conflicts \
  -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml >/dev/null
# not needed on a laptop: saves memory
kubectl -n argocd scale deploy argocd-dex-server argocd-notifications-controller --replicas=0 >/dev/null
kubectl -n argocd rollout status deploy/argocd-server --timeout=300s
kubectl -n argocd rollout status deploy/argocd-repo-server --timeout=300s

step "4/6 Handing control to Git: Argo CD now deploys whatever is on GitHub main"
kubectl apply -f argocd/minikube.yaml

step "5/6 Waiting for Argo CD to sync ShopNow and monitoring from GitHub"
for ns in shopnow-dev monitoring; do
  until kubectl get ns "$ns" >/dev/null 2>&1; do sleep 3; done
done
until kubectl -n shopnow-dev get deploy shopnow-api >/dev/null 2>&1; do sleep 3; done
kubectl -n shopnow-dev rollout status statefulset/postgres --timeout=300s
kubectl -n shopnow-dev rollout status deploy/shopnow-api --timeout=300s
until kubectl -n monitoring get deploy grafana >/dev/null 2>&1; do sleep 3; done
kubectl -n monitoring rollout status deploy/prometheus --timeout=300s
kubectl -n monitoring rollout status deploy/grafana --timeout=300s

step "6/6 Done"
kubectl get applications -n argocd
kubectl get pods -A -o wide | grep -E 'NAMESPACE|shopnow|monitoring'
echo
echo "Argo CD login: admin / $(kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath='{.data.password}' | base64 -d)"
echo "Now run:  ./scripts/port-forwards.sh   and open the URLs it prints in your Windows browser."
