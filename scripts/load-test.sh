#!/usr/bin/env bash
# Generates traffic so the Grafana dashboard comes alive.
# Usage: ./scripts/load-test.sh [base_url] [seconds]
BASE_URL="${1:-http://localhost:8080}"
DURATION="${2:-120}"
END=$((SECONDS + DURATION))
echo "Sending traffic to $BASE_URL for ${DURATION}s... (Ctrl+C to stop)"
while [ $SECONDS -lt $END ]; do
  curl -s -o /dev/null "$BASE_URL/api/products" &
  curl -s -o /dev/null "$BASE_URL/api/products/$((RANDOM % 5 + 1))" &
  curl -s -o /dev/null -X POST -H 'Content-Type: application/json' \
       -d "{\"productId\": $((RANDOM % 2 + 1)), \"quantity\": 1}" "$BASE_URL/api/orders" &
  wait
  sleep 0.2
done
echo "done"
