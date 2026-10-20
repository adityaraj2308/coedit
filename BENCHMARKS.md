# Benchmarks

No service throughput, latency or concurrency result has been measured here. Unit-test timings and production bundle sizes are not service benchmarks.

```sh
LOAD_EMAIL='<verified test email>' LOAD_PASSWORD='<test password>' USERS=10 DURATION=60s \
  k6 run --summary-export .verification/k6-summary.json load-tests/collaboration.js
```

Requires the running Compose stack and k6. The workload provisions documents and records ACK latency, serialized synchronization round trips, propagation observations, protocol errors and acknowledged-operation drain. Thresholds are targets, not results: checks above 99%, ACK p95 below 2,000 ms, no protocol errors.

Each account defaults to 12 sockets. Higher-user experiments must explicitly raise MAX_SESSIONS_PER_USER and record that configuration. Compare one hot document with multiple documents separately. Retain raw JSON and record hardware, versions, heap, duration, user/document counts, errors and percentiles. Do not claim production scale from simulated CRDT schedules.
