#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p .verification/java
node --experimental-strip-types --test frontend/tests/*.test.ts
node --experimental-strip-types scripts/parity-fixture.ts
if command -v javac >/dev/null 2>&1; then
  javac -d .verification/java backend/coedit-crdt/src/main/java/dev/coedit/crdt/*.java scripts/CrdtAudit.java
else
  java -m jdk.compiler/com.sun.tools.javac.Main -d .verification/java backend/coedit-crdt/src/main/java/dev/coedit/crdt/*.java scripts/CrdtAudit.java
fi
java -cp .verification/java CrdtAudit .verification/parity.tsv
