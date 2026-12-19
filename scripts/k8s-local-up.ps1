# Spins up a local Kubernetes cluster (kind) and deploys ShopNow to it - same manifests as AWS EKS.
# Prereqs: Docker Desktop, kind (winget install Kubernetes.kind), kubectl (winget install Kubernetes.kubectl)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent

Write-Host "==> Creating kind cluster 'shopnow' (skips if it exists)" -ForegroundColor Green
$clusters = kind get clusters 2>$null
if ($clusters -notcontains 'shopnow') {
  kind create cluster --name shopnow --config "$root\k8s\kind-cluster.yaml"
}

Write-Host "==> Building image and loading it into the cluster" -ForegroundColor Green
docker build -t shopnow-api:local --build-arg APP_VERSION=1.0.0-k8s "$root\app"
kind load docker-image shopnow-api:local --name shopnow

Write-Host "==> Installing metrics-server (needed for autoscaling)" -ForegroundColor Green
kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/download/v0.7.2/components.yaml
kubectl patch deployment metrics-server -n kube-system --type=json `
  -p '[{"op":"add","path":"/spec/template/spec/containers/0/args/-","value":"--kubelet-insecure-tls"}]' 2>$null

Write-Host "==> Deploying the dev overlay" -ForegroundColor Green
kubectl apply -k "$root\k8s\overlays\dev"
kubectl set image deployment/shopnow-api api=shopnow-api:local -n shopnow-dev
kubectl rollout status statefulset/postgres -n shopnow-dev --timeout=180s
kubectl rollout status deployment/shopnow-api -n shopnow-dev --timeout=180s

kubectl get pods,svc,hpa -n shopnow-dev
Write-Host ""
Write-Host "Open the app with:  kubectl port-forward svc/shopnow-api 8081:80 -n shopnow-dev   ->  http://localhost:8081" -ForegroundColor Cyan
