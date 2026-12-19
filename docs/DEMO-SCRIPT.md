# Webinar demo script: "What really happens when you click Buy Now?"

**Goal:** make beginners curious. Show the end result first, then peel back each layer.
Total demo time: about 35 minutes. Talking points are in *italics*.

---

## Before the webinar (do this the night before)

- [ ] Install Docker Desktop, and optionally `kind` and `kubectl` (`winget install Kubernetes.kind Kubernetes.kubectl`)
- [ ] Run `docker compose up -d --build` once so all images are downloaded (conference Wi-Fi is slow)
- [ ] Push the project to GitHub and run the pipeline once so there's a green run to show
- [ ] Open these tabs in order: Store (8080), Grafana dashboard (3001), Prometheus alerts (9090/alerts), GitHub Actions page, VS Code with the project
- [ ] Optional: run `.\scripts\k8s-local-up.ps1` so the Kubernetes demo is ready
- [ ] Optional: put a Slack webhook in `monitoring/alertmanager.yml` so alerts land in Slack live

---

## Act 1: The hook (3 min)

1. Open **http://localhost:8080**. Buy a keyboard.
   *"Every time you order on Amazon, Swiggy or Flipkart, about 10 things happen in the background
   that no customer ever sees. Engineers who build and run those 10 things are called DevOps engineers.
   Today I'll show you all 10, running on my laptop."*
2. Point at the top right: **version 1.0.0-local**, **served by container abc123**.
   *"Remember this version number. In 20 minutes I'll change it and it will reach production without me touching a server."*

## Act 2: It's all Linux underneath (5 min)

```powershell
docker compose exec api sh
```
Inside the container: `uname -a`, `cat /etc/os-release`, `ps aux`, `id` (*"not root, that's a security practice"*), `df -h`, `wget -qO- localhost:3000/healthz`.
Then show the `grep | awk | sort | uniq -c` example from `scripts/linux-basics.sh`.
*"Every server, container and Kubernetes node you'll touch is Linux. This is why the roadmap starts here."*

## Act 3: Containers, "it works on my machine" solved (5 min)

1. Open `app/Dockerfile`. Walk through the 3 stages: test → install prod deps → tiny non-root image.
2. Open `docker-compose.yml`. *"One file describes 5 services: app, database, Prometheus, Grafana, Alertmanager. One command starts all of them, identically on every laptop and server."*
3. `docker compose ps`, then `docker images shopnow-api` (show the small size).
4. **Self-healing:** `docker compose kill api`, then `docker compose up -d api` and refresh the store.

## Act 4: CI/CD, code to production automatically (8 min) ⭐

1. Open `.github/workflows/ci-cd.yml` and read the stage names aloud: **test → scan → build → push → deploy dev → release → prod**.
2. **Live change:** in `app/public/index.html` change `🛒 ShopNow` to `🛒 ShopNow, Live Webinar Edition`, then commit and push.
3. Switch to the GitHub Actions tab and watch jobs turn green.
   *"Tests ran. A security scanner checked for vulnerable libraries. An image was built and scanned again. No human logged in to any server."*
4. **Show a failure (big learning moment):** in `tests/app.test.js` change `toBe(158)` to `toBe(999)`, then push.
   The pipeline goes red and **nothing gets deployed**. *"This is why companies trust automation: bad code is blocked before customers see it."* Revert it.
5. Show the `deploy-dev` commit from **shopnow-ci-bot** that changed the image tag in Git, which is GitOps.
6. Tag a release: `git tag v1.1.0; git push --tags`. Watch **Promote to PROD** run by itself and commit the release tag to Git.
   *"Same image that passed every test, promoted with no human touching a server. Many banks add one manual Approve click here; it's a single setting in GitHub."*

## Act 5: Infrastructure as Code (4 min)

Open `infra/terraform/main.tf`.
*"About 120 lines create a private network across 3 data centres, a Kubernetes cluster, a container registry and a managed database with encrypted backups. Doing this by clicking in the AWS console takes a day and nobody can repeat it exactly. With Terraform it takes about 15 minutes, it's reviewed in a pull request, and it's identical every time."*
Point at: `single_nat_gateway = var.environment != "prod"` (cost saving), `multi_az = var.environment == "prod"` (high availability), and `manage_master_user_password` (no passwords in Git).

## Act 6: Kubernetes, scaling and zero downtime (5 min)

Run this if the kind cluster is up; otherwise show the YAML.
```powershell
kubectl get nodes                                  # 3 "servers"
kubectl get pods -n shopnow-dev -o wide            # 2 copies on different nodes
kubectl delete pod -l app=shopnow-api -n shopnow-dev --wait=false
kubectl get pods -n shopnow-dev -w                 # Kubernetes recreates them by itself
kubectl scale deploy/shopnow-api --replicas=5 -n shopnow-dev
kubectl rollout undo deploy/shopnow-api -n shopnow-dev   # instant rollback
```
Refresh the store a few times and watch the **"served by pod"** name change (load balancing).
Open `k8s/base/hpa.yaml`. *"When a sale starts and traffic grows 10x, Kubernetes adds pods automatically, then removes them at night to save money."*

## Act 7: Monitoring, the 3 AM incident (5 min) ⭐

1. Start traffic: `.\scripts\load-test.ps1 -Seconds 300`
2. Open the **Grafana → ShopNow** dashboard: requests/sec, latency p95, orders placed (a *business* metric).
3. **Break production:**
   ```powershell
   Invoke-RestMethod -Method Post http://localhost:8080/api/chaos/on
   ```
   The error-rate panel turns red. After about 30 seconds, Prometheus → Alerts shows **HighErrorRate FIRING**, and so does Slack if it's configured.
   *"This is the moment an on-call DevOps/SRE engineer's phone rings. Their job: find out what broke, fix it, and write a post-mortem so it never happens again."*
4. Fix it: `Invoke-RestMethod -Method Post http://localhost:8080/api/chaos/off`. The graph goes back to green.

## Close: map the demo to the roadmap (2 min)

| What you saw | What to learn | Roadmap month |
|---|---|---|
| `ps`, `df`, `grep`, `awk` | Linux + shell scripting | 1 |
| git push, pull requests | Git & GitHub | 1–2 |
| Dockerfile, compose | Docker | 2–3 |
| GitHub Actions pipeline | CI/CD | 3–4 |
| Terraform → AWS | Cloud (AWS) + IaC | 4–6 |
| pods, HPA, rollbacks | Kubernetes | 6–8 |
| Grafana, alerts | Monitoring / SRE | 8–9 |

*"Everything you saw today is open source and free to learn. This exact project can be your first portfolio project."*

---

## If something breaks live (it happens!)

| Problem | Fix |
|---|---|
| Port 8080 already in use | Change `"8080:3000"` to `"8085:3000"` in docker-compose.yml |
| Grafana shows "No data" | Wait 15s, set time range to "Last 5 minutes", run the load test |
| Pipeline slow on GitHub | Show a previous green run from the night before |
| Docker Desktop not starting | Fall back to `cd app; npm install; npm start` (in-memory mode) |
| Start everything fresh | `docker compose down -v; docker compose up -d --build` |
