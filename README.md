# ShopNow: an end-to-end DevOps project

A small e-commerce service ("ShopNow") taken through the whole path a real company uses,
from a developer's laptop to a monitored, autoscaled Kubernetes cluster on AWS.

```
 Developer ──git push──► GitHub ──► GitHub Actions (CI)                         ┌──────────── AWS (Terraform) ────────────┐
                                     │ lint + unit tests                        │                                          │
                                     │ security scan (Trivy)                    │   ALB ──► EKS (Kubernetes)               │
                                     │ docker build ──► image scan ──► push ────┼──► ECR/GHCR   │  pods x2..20 (HPA)       │
                                     │                                          │               ▼                          │
                                     └─► update image tag in Git (GitOps) ◄─────┼── Argo CD syncs cluster   RDS PostgreSQL │
                                                                                │                                          │
                                         Prometheus ──► Grafana dashboards ◄────┤   metrics /metrics                       │
                                         Alertmanager ──► Slack / PagerDuty     └──────────────────────────────────────────┘
```

## What each folder shows

| Folder | DevOps skill | Tools |
|---|---|---|
| `app/` | Application with health checks, metrics, unit tests | Node.js, Express, Jest |
| `app/Dockerfile` | **Containerization**: multi-stage, non-root, healthcheck | Docker |
| `docker-compose.yml` | Full environment on one laptop with a single command | Docker Compose |
| `.github/workflows/ci-cd.yml` | **CI/CD**: test → scan → build → push → deploy dev → release tag → prod | GitHub Actions, Trivy |
| `.github/workflows/terraform.yml` | Infrastructure changes reviewed as a PR (plan → approve → apply) | Terraform, AWS OIDC |
| `infra/terraform/` | **Infrastructure as Code**: VPC, EKS, ECR, RDS | Terraform, AWS |
| `k8s/` | **Orchestration**: Deployment, Service, Ingress, HPA, PDB, dev/prod overlays | Kubernetes, Kustomize |
| `argocd/` | **GitOps**: Git is the single source of truth for what runs | Argo CD |
| `monitoring/` | **Observability**: metrics, dashboards, alerts | Prometheus, Grafana, Alertmanager |
| `scripts/` | Linux fundamentals, load testing, local cluster bootstrap | Bash, PowerShell, kind |

## Quick start (local, about 2 minutes)

Prerequisite: [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```powershell
docker compose up -d --build
```

| URL | What |
|---|---|
| http://localhost:8080 | ShopNow store (shows version + which container served you) |
| http://localhost:3001 | Grafana → Dashboards → ShopNow (admin / admin) |
| http://localhost:9090/alerts | Prometheus alerts |
| http://localhost:9093 | Alertmanager |

Generate traffic: `.\scripts\load-test.ps1`. Break things on purpose: `curl -X POST localhost:8080/api/chaos/on`.

## Run it on Kubernetes locally (minikube in WSL, with GitOps)

Prerequisites inside WSL/Linux: Docker, [minikube](https://minikube.sigs.k8s.io/docs/start/) and kubectl. Give WSL at least 5 GB of memory (`%USERPROFILE%\.wslconfig` → `[wsl2]` `memory=5GB`).

```bash
git clone https://github.com/cloudproclasses/shopnow-devops.git && cd shopnow-devops
./scripts/minikube-up.sh      # cluster + Argo CD; Argo CD then deploys the app and monitoring from GitHub
./scripts/port-forwards.sh    # store :8081, Argo CD :8443, Grafana :3001, Prometheus :9090, Alertmanager :9093
```

From then on, **Git is the only way to change the cluster**: push to `main`, the pipeline builds a new image and commits its tag to `k8s/overlays/dev`, and Argo CD rolls it out.

Fork it? Replace `cloudproclasses` in `argocd/*.yaml` and `k8s/overlays/prod/kustomization.yaml` with your GitHub user, and after the first pipeline run make the `shopnow-api` package public (GitHub → your profile → Packages → shopnow-api → Package settings → Change visibility).

(Windows-only alternative with kind: `.\scripts\k8s-local-up.ps1`.)

## Run it on AWS (real cloud, costs money: roughly $5–8/day for dev)

```bash
cd infra/terraform
# 1. create the state bucket once and put its name in versions.tf
terraform init
terraform plan  -var-file=envs/dev.tfvars
terraform apply -var-file=envs/dev.tfvars
aws eks update-kubeconfig --region ap-south-1 --name shopnow-dev
# 2. install Argo CD and point it at this repo
kubectl create namespace argocd
kubectl apply -n argocd -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml
kubectl apply -f ../../argocd/applications.yaml
# 3. ALWAYS clean up after the demo
terraform destroy -var-file=envs/dev.tfvars
```

For prod, use a separate state key: `terraform init -backend-config="key=shopnow/prod/terraform.tfstate"`.

## Push to GitHub to see the pipeline run

1. Create a GitHub repo and push this folder.
2. Nothing to configure: the `dev` and `production` environments are created by the first run. (Optional: add a required reviewer on `production` to make releases wait for approval.)
3. Push to `main` to run test → scan → build → push → deploy to dev.
4. `git tag v1.0.1 && git push --tags` to run the same pipeline, which then promotes that image to prod automatically.

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/healthz` | Liveness: is the process alive? |
| GET | `/readyz` | Readiness: can it reach the database? |
| GET | `/metrics` | Prometheus metrics |
| GET | `/api/info` | Version, environment, hostname (pod name) |
| GET | `/api/products`, `/api/products/:id` | Catalog |
| GET/POST | `/api/orders` | Place / list orders |
| POST | `/api/chaos/on` / `off` | Simulate 50% failures (only when `CHAOS_ENABLED=true`) |

See [docs/DEMO-SCRIPT.md](docs/DEMO-SCRIPT.md) for the minute-by-minute webinar walkthrough.
