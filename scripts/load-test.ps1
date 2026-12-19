# Windows version of load-test.sh - generates traffic so the Grafana dashboard comes alive.
# Usage: .\scripts\load-test.ps1 [-BaseUrl http://localhost:8080] [-Seconds 120]
param(
  [string]$BaseUrl = "http://localhost:8080",
  [int]$Seconds = 120
)
$end = (Get-Date).AddSeconds($Seconds)
Write-Host "Sending traffic to $BaseUrl for $Seconds s... (Ctrl+C to stop)"
$ok = 0; $fail = 0
while ((Get-Date) -lt $end) {
  foreach ($req in @(
      @{ Uri = "$BaseUrl/api/products"; Method = 'GET' },
      @{ Uri = "$BaseUrl/api/products/$(Get-Random -Minimum 1 -Maximum 6)"; Method = 'GET' },
      @{ Uri = "$BaseUrl/api/orders"; Method = 'POST'; Body = (@{ productId = (Get-Random -Minimum 1 -Maximum 3); quantity = 1 } | ConvertTo-Json); ContentType = 'application/json' }
    )) {
    try { Invoke-RestMethod @req -TimeoutSec 5 | Out-Null; $ok++ } catch { $fail++ }
  }
  Write-Host -NoNewline "`rsuccess: $ok   failed: $fail   "
  Start-Sleep -Milliseconds 150
}
Write-Host "`ndone"
