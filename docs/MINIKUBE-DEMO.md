# Live demo on minikube (WSL terminal)

Everything runs in your Ubuntu WSL terminal. Windows Terminal with **3 tabs** works best:

| Tab | Runs | Leave it… |
|---|---|---|
| **1 · tunnels** | `./scripts/port-forwards.sh` | running the whole time |
| **2 · watch** | `kubectl get pods -n shopnow-dev -w` | visible on half the screen |
| **3 · demo** | the commands below | |

Browser tabs, in order: store `http://localhost:8081`, Argo CD `https://localhost:8443`, Grafana `http://localhost:3001` (Dashboards → ShopNow), Prometheus alerts `http://localhost:9090/alerts`, and GitHub Actions at `github.com/cloudproclasses/shopnow-devops/actions`.

## Before the webinar (the night before and 30 min before)

```bash
cd /mnt/d/devops-webinar-project
./scripts/minikube-up.sh        # idempotent: safe to run again; prints the Argo CD password
./scripts/port-forwards.sh      # tab 1
```

One-time setup in WSL:

```bash
# reach the store through the Ingress, which spreads requests across pods
echo "$(minikube ip) dev.shopnow.example.com" >> /etc/hosts
# let git in WSL push with your Windows GitHub login (Git Credential Manager)
git config --global credential.helper "/mnt/c/Program\ Files/Git/ucrt64/bin/git-credential-manager.exe"
```

Checklist: all Argo CD apps **Synced / Healthy**, Grafana shows data, and there's a green pipeline run on GitHub.

---

## Act 1 · The store (2 min)

Open `http://localhost:8081`, buy something, and point at the corner: **version** and **served by pod**.

> *“Remember this version. I’ll change it without logging in to anything.”*

## Act 2 · It’s all Linux (4 min)

```bash
kubectl exec -it deploy/shopnow-api -n shopnow-dev -- sh
cat /etc/os-release; id; ps aux; df -h; wget -qO- localhost:3000/healthz
touch /tmp/hack     # -> "Read-only file system"
exit
```

> *“The container runs as a normal user on a read-only disk. If an attacker gets in, they can’t install anything. That’s security by design.”*

Then, in WSL itself, `./scripts/linux-basics.sh` for grep, awk, sort and uniq on a log.

## Act 3 · Kubernetes heals itself (5 min) ⭐

```bash
kubectl get nodes
kubectl get pods -n shopnow-dev -o wide
```

> *“I’m about to delete a running server. Vote in the chat: will the store go down?”*

```bash
kubectl delete pod -l app=shopnow-api -n shopnow-dev --wait=false
```

Watch tab 2: new pods appear within seconds, and the store keeps working.

**Load balancing.** Run this and watch the pod name change:

```bash
for i in $(seq 6); do curl -s http://dev.shopnow.example.com/api/info; echo; done
```

## Act 4 · GitOps: Git is the boss (5 min) ⭐

Play an intruder who swaps the running app for an old, unapproved build:

```bash
kubectl set image deploy/shopnow-api -n shopnow-dev api=shopnow-api:local
kubectl get deploy shopnow-api -n shopnow-dev -o jsonpath='{.spec.template.spec.containers[0].image}'; echo
```

Run the second line again after about 5 seconds: Argo CD has put the image from Git back by itself (self-heal), and tab 2 shows the pods rolling back.

Argo CD guards the fields Git defines (image, replicas, ports and so on). A field added by hand that Git never mentions, such as a new env var, is not treated as drift.

> *“Nobody can change production by hand, not even me. If it’s not in Git, it doesn’t exist.”*

Open Argo CD and click **shopnow-dev**: the tree of everything running and where it came from in Git.

## Act 5 · The pipeline: code to cluster (8 min) ⭐

Edit the title in `app/public/index.html` (`🛒 ShopNow` → `🛒 ShopNow, Live Webinar Edition`), then:

```bash
git add -A && git commit -m "feat: webinar edition" && git push
```

1. GitHub Actions: lint → tests → security scan → build → image scan → push → **deploy-dev** commits the new image tag to `k8s/overlays/dev`.
2. Argo CD: press **Refresh** on shopnow-dev, or wait about 3 minutes. A rolling update starts.
3. Tab 2: new pods start **before** old ones stop (`maxUnavailable: 0`), so there's zero downtime.
4. The store shows the new title, and the version is now the Git commit.

**Show a failure.** In `app/tests/app.test.js` change `toBe(158)` to `toBe(999)`, then push. The pipeline goes red and nothing deploys. Change it back.

**Rollback the GitOps way.** Undo the bot’s deploy commit, and Argo CD rolls the cluster back to the previous image:

```bash
git pull && git revert --no-edit HEAD && git push
```

## Act 6 · Autoscaling (4 min)

```bash
kubectl get hpa -n shopnow-dev -w        # tab 2
kubectl run load -n shopnow-dev --image=busybox --restart=Never -- \
  sh -c 'while true; do wget -q -O /dev/null http://shopnow-api/api/products; done'
```

CPU climbs, and the HPA adds pods (up to 6). Stop the load with `kubectl delete pod load -n shopnow-dev`, and pods scale back down after about 5 minutes.

## Act 7 · The 3 AM incident (5 min) ⭐

```bash
./scripts/load-test.sh http://dev.shopnow.example.com 600 &   # background traffic
```

Show Grafana in the green, then break production. This turns on chaos mode in every pod:

```bash
for p in $(kubectl get pods -n shopnow-dev -l app=shopnow-api -o name); do
  kubectl exec -n shopnow-dev $p -- wget -qO- --post-data= http://localhost:3000/api/chaos/on; echo
done
```

The error-rate panel turns red, and after about 30 seconds Prometheus shows **HighErrorRate FIRING**, with Alertmanager receiving it.

> *“An on-call engineer’s phone is ringing right now. What would you check first?”*

Fix it (same loop with `chaos/off`), or the Kubernetes way: `kubectl rollout restart deploy/shopnow-api -n shopnow-dev`. Fresh pods start with chaos off.

---

## If something breaks live

| Symptom | Fix |
|---|---|
| `localhost:8081` stops answering | Tab 1 restarts tunnels by itself; if not, Ctrl+C and rerun `./scripts/port-forwards.sh` |
| Pods `ImagePullBackOff` after a pipeline run | The GHCR package is private: GitHub → Packages → shopnow-api → Package settings → Change visibility → Public |
| Argo CD slow to notice a push | Press **Refresh** on the app |
| Cluster gone after a reboot | `./scripts/minikube-up.sh` (it reuses the existing cluster) |
| Start completely fresh | `minikube delete && ./scripts/minikube-up.sh` |
