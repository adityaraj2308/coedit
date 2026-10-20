# CRDT design

Java and TypeScript use matching predecessor forests for block order and each block's Unicode scalar characters. IDs combine a Lamport clock and replica ID; `0@root` is the root. Siblings sort deterministically by descending clock and ASCII replica ordering. Traversal ignores tombstoned elements while retaining their anchors.

B+/B- insert/delete blocks; T+/T- insert/delete characters; KIND/CHECK update last-writer-wins registers. Missing predecessors and delete-before-insert are retained. Duplicate valid operations converge; conflicting payloads for one ID are rejected by durable storage. Invalid cycles, IDs and multicharacter inserts are rejected.

Snapshots preserve elements, registers, tombstones and clocks. Reconnect overlays pending operations and preserves the maximum local clock. Restore emits new operations rather than rewinding the durable cursor. Late edits to removed block IDs remain invisible.

Randomized tests exercise four replicas, delays, duplicates, snapshots and offline batches. Java/TypeScript parity uses a shared fixture. These test algorithmic convergence, not service throughput or server durability. No CRDT algorithm redesign was performed in the pre-CI cleanup.
