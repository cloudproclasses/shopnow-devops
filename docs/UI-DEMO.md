# ShopNow demo, entirely through the browser

Everything below is clicks in web UIs, so the audience *sees* each idea. The terminal is only used before the webinar, to start things.

## Before the webinar (terminal, off-screen)

```bash
cd /mnt/d/devops-webinar-project
./scripts/minikube-up.sh      # prints the Argo CD admin password
./scripts/port-forwards.sh    # leave running
```

Open these tabs, in this order, and log in to Argo CD and GitHub:

| # | Tab | URL |
|---|---|---|
| 1 | Store | http://localhost:8081 |
| 2 | Ops page | http://localhost:8081/ops.html |
| 3 | GitHub repo | https://github.com/cloudproclasses/shopnow-devops |
| 4 | GitHub Actions | https://github.com/cloudproclasses/shopnow-devops/actions |
| 5 | Argo CD | https://localhost:8443 → **shopnow-dev** (user `admin`) |
| 6 | Kubernetes Dashboard | http://localhost:8082 → **Skip** → namespace **shopnow-dev** |
| 7 | Grafana | http://localhost:3001 → Dashboards → ShopNow → **ShopNow - Service Overview** |
| 8 | Prometheus alerts | http://localhost:9090/alerts |
| 9 | Alertmanager | http://localhost:9093 |

> Tip: put Argo CD (tree view) and the Ops page side by side; most of the "wow" happens there.

---

## Act 1 · The store (tab 1)

1. Click **Buy now** on a product; the order appears under **Recent orders**.
2. Point at the top-right corner: **version** (the Git commit) and **served by pod**.

> *“Remember this version. I’ll change it from a web page, without touching a server.”*

## Act 2 · Look inside: Linux in a pod (tab 6, Kubernetes Dashboard)

1. **Workloads → Pods**: two `shopnow-api` pods and one `postgres-0`.
2. Click a `shopnow-api` pod, then the **⋮** menu (top right) → **Exec**. A Linux shell opens in the browser.
3. Type: `cat /etc/os-release` · `id` · `ps aux` · `df -h` · `touch /tmp/x`

> *“It runs as a normal user on a read-only disk, so `touch` fails. That’s security by design.”*

4. **⋮ → Logs**: every request the pod served, as JSON lines.

## Act 3 · Load balancing and self-healing (tab 2 Ops page + tab 6 Dashboard)

1. On the Ops page click **▶ Start traffic**. The **Which pod answered?** table shows two pods sharing traffic about 50/50.
2. In the Dashboard: **Workloads → Deployments → shopnow-api → ⋮ → Scale** → `4` → **Scale**.
   Within seconds the Ops table shows **4 pods** sharing the traffic.

> *“Black Friday? One click, four times the capacity.”*

3. **Delete a pod while customers are shopping**: Pods → a shopnow-api pod → **⋮ → Delete**.
   Ask the chat first: *“Will customers see errors?”* The Ops table marks it `gone?`, a new pod appears, and the success rate stays at **100%**.

> The autoscaler later brings the count back to what it calculates (minimum 2). That’s expected.

## Act 4 · GitOps: Git is the boss (tab 5 Argo CD + tab 6)

1. Argo CD → **shopnow-dev** → tree view: Git → Deployment → ReplicaSet → Pods. Everything running came from the repository.
2. Play an intruder: Dashboard → Deployments → shopnow-api → **⋮ → Edit**. Change the image (`ghcr.io/cloudproclasses/shopnow-api:…`) to `shopnow-api:local` → **Update**.
3. Watch Argo CD: **OutOfSync** for a few seconds, then it puts the Git version back by itself (self-heal), and new pods roll out.

> *“Nobody changes production by hand, not even an admin. If it’s not in Git, it doesn’t exist.”*

4. Argo CD → **History and rollback**: every deployment, with the Git commit that caused it.

## Act 5 · The pipeline: change code from a web page (tabs 3 → 4 → 5 → 1) ⭐

1. GitHub → `app/public/index.html` → ✏️ **Edit**. Change the `<h1>` title (for example `🛒 ShopNow, Live Webinar Edition`).
2. **Commit changes…** → message `feat: webinar edition` → *Commit directly to main* → **Commit changes**.
3. **Actions** tab → click the new run. Watch the graph: lint & tests → security scan → manifest check → **build, scan & push image** → **Deploy to DEV (GitOps)**.
4. Back on the repo's **commits**: the bot added `deploy(dev): shopnow-api <sha>`, which is the new image tag written into Git.
5. Argo CD → **Refresh**. A new ReplicaSet appears, new pods go green **before** old ones stop (zero downtime). Keep the Ops page traffic running: the success rate stays at 100% during the rollout.
6. Refresh the store: new title, and the version is now the new commit.

**Show a failure.** Edit `app/tests/app.test.js` and change `toBe(158)` to `toBe(999)`, then commit. The run goes ❌ red at **Lint & unit tests**; click it to see *Expected: 999, Received: 158*. Nothing was deployed: Argo CD is untouched and the store is unchanged. Edit it back to `158`.

> *“A robot just stopped broken code from reaching customers.”*

## Act 6 · The 3 AM incident (tabs 2, 7, 8, 9) ⭐

1. Ops page: **▶ Start traffic**, with the speed slider at about 6. Grafana: everything green, error rate 0%.
2. Click **💥 Break it**. Within seconds the Ops success rate drops to about 50% and the per-pod bars turn red.
3. Grafana: the **Error rate** panel goes red. Prometheus → Alerts: **HighErrorRate** turns *Pending*, then **Firing** after about 30 s. Alertmanager shows the alert; in a company this is the moment Slack or PagerDuty wakes someone.

> *“An on-call engineer’s phone is ringing right now. What would you check first?”* Take answers from the chat.

4. Click **🩹 Fix it**. The graphs recover and the alert resolves.

### Variant: a bad config change, all through Git

Most real outages are config changes. This one shows it:

1. GitHub → `k8s/overlays/dev/kustomization.yaml` → ✏️ → change `CHAOS_FAILURE_RATE=0` to `CHAOS_FAILURE_RATE=0.5` → commit to main.
2. Argo CD → **Refresh** → it syncs, the pods restart with the new config, and errors climb in Grafana and the Ops page.
3. The fix is also a Git change: edit it back to `0` and commit, then **Refresh** Argo CD.

> *“Rollback in GitOps = put the old line back in Git. Every change, and every fix, is audited.”*

## Act 7 · Autoscaling (tab 6 Dashboard)

1. Dashboard → **+** (top right, *Create new resource*) → paste this → **Upload**:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: load-generator
  namespace: shopnow-dev
spec:
  replicas: 3
  selector: { matchLabels: { app: load-generator } }
  template:
    metadata: { labels: { app: load-generator } }
    spec:
      containers:
        - name: load
          image: busybox:1.36
          command: ["sh", "-c", "while true; do wget -q -O /dev/null http://shopnow-api/api/products; done"]
```

2. Watch **Workloads → Pods** and the HPA (Dashboard → *Horizontal Pod Autoscalers*): CPU rises above 70%, and new shopnow-api pods appear (up to 6). The Ops table shows the new pods.
3. Delete the `load-generator` deployment (**⋮ → Delete**). After about 5 minutes the extra pods go away.

## Act 8 · Release to production (tab 3 → 4)

1. GitHub → **Releases → Draft a new release** → *Choose a tag* → type `v1.1.0` → **Create new tag** → **Publish release**.
2. Actions: the same pipeline runs, then **Promote to PROD** commits `release(prod): shopnow-api v1.1.0`. It's fully automated, with no approval step.
3. Show that commit: Git records exactly which tested image went to production, and when.

> On minikube only dev runs, so prod is a Git commit here; on EKS Argo CD would deploy it.

---

## If something goes wrong live

| Symptom | Fix |
|---|---|
| A page stops loading | The tunnels restart by themselves; if not, Ctrl+C and rerun `./scripts/port-forwards.sh` |
| Argo CD slow to pick up a commit | Click **Refresh** (it polls about every 3 minutes) |
| Ops page shows chaos in only some pods | Click **Break it** again (it's delivered through the load balancer) |
| Grafana “No data” | Time range *Last 15 minutes*, wait 15 s with traffic running |
| Dashboard asks for a token | Click **Skip** |
