# Interview guide

Describe CoEdit as a collaborative-editor prototype with explicit validation limits.

Explain the transactional ACK boundary, per-document row lock, contiguous cursor versus ACK distinction, Redis as a disposable notification layer, additive IndexedDB outbox, deterministic predecessor ordering, retained tombstones and snapshot restore policy. Explain why eventual convergence does not preserve every user's semantic intent and why a hot document can remain a database bottleneck despite multiple backend nodes.

Use VERIFICATION.md for actual test results. Randomized simulations do not prove latency, durability or deployed scale. Discuss missing tombstone collection, collaborative undo, per-device session management and infrastructure validation candidly. Do not invent users, business impact, benchmarks or availability.
