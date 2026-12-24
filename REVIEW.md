# Parts Desk review guide

[Back to the project](README.md) · [Saved CLI output](evidence/results.json)

`npm run verify` rebuilds the V5 image from the seven Markdown files with `@knolo/box@0.1.2`, checks identical image and policy bytes and uses `@knolo/mcp@0.2.4` over stdio. It queries every rule, reads its complete content with `knolo_get`, checks all saved receipts with `@knolo/cli@6.2.11` and compares the exact verify and cite outputs. It tries 42 wrong pairings of genuine receipts with unrelated questions. A separate absent-topic query must have zero hits. Then it runs all eleven decisions from the fresh records.

## Reproduce a handoff

The following commands create a fresh response and verify it on the receiving side. Choose a new output directory each time.

```sh
node tools/proof.mjs two-kits handoff
node tools/check-answer.mjs two-kits handoff
```

Use a sample ID, a JSON file, or `-` for stdin instead of `two-kits`. Supply the same trusted input to the receiver. Omit the final directory on the first command to print a decision without saving it. A new run exports real receipts with new IDs, timestamps and file hashes. The image pin and retrieved objects should stay the same. Only the seven fixed rule queries reach MCP. The optional answer file contains the ticket input. Keep private inputs and outputs private.

The receiver compares the image pin and policy bytes with a clean rebuild, checks each portable receipt, binds its source object and citation to the appropriate rule, and recalculates the allocation. The receiver does not need the publisher's home, config, audit files or machine-specific paths. The scripts create fresh temporary homes, set the skills, memory and transcript root lists to empty, and give the publisher a copy of just [catalog](catalog). On Windows the scripts use the regular local CLI because Node 24 may reject permitted directories in `realpath` under the Node permission model. On Linux they also narrow child filesystem access to the temporary home and installed dependencies.

## Inspect one receipt

The saved query `serial cutoff` matches [serial.md](catalog/serial.md). From the root after installation, run

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify evidence/serial.receipt.json --pack evidence/files.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite evidence/serial.receipt.json --pack evidence/files.v5
```

[Pin](evidence/pin.json) · [Portable receipt](evidence/serial.receipt.json) · [Full CLI verification and citation output](evidence/results.json) · [Policy](evidence/policy.json)

| Field | Value |
| --- | --- |
| files.v5 SHA-256 | `9ba3d6dd29dfc894cea4af1c9d5108b958a13d14aed5b8387be061301d5e8736` |
| stateRoot | `sha256-000fd07ce990700f9492c3554a24cea3c291a390f41c12e59455774e75e53fc9` |
| Principal | `box:reader` |
| Mode | `record-and-replay` |

Knolo checks integrity and recorded retrieval. It cannot certify a manufacturer's policy, the customer's input or a business decision. This example uses no real part numbers, customer data or inventory. It places no orders.

## Input and behavior

The [sample batches](examples/batches.json) contain a `batch` object per case. The web page saves that object directly. The JSON for a single custom request looks like this.

```json
{
  "tickets": [
    {"id":"A", "request":"R10", "serial":2500, "tray":null},
    {"id":"B", "request":"R10", "serial":2499, "tray":null}
  ],
  "stock":{"R10":1, "R20":1, "R30":0, "CLIP":0, "SHIM":0}
}
```

One to six tickets represent distinct printers. IDs start with A–Z and contain up to twelve uppercase ASCII letters, digits or hyphens. Stock counts range from 0 to 9999. Use a serial in 1000–4999 or `null` and a tray of `paper`, `film` or `null`. Unknowns on different printers are independent. The program never infers a serial from stock. A native R10 ticket uses its serial. An R20 ticket uses its tray label. R30 requires no other fact.

The [allocator](src/allocate.mjs) reads the positive fit rows directly from the retrieved Markdown. It implements one deliberately small catalog schema. It considers at most three kits per ticket, hence at most 729 combinations. Unknown facts introduce at most 64 completions. It checks the entire batch against one stock ledger. For ASK it minimizes the worst remaining number of questions, including the next question. For HOLD it lists a smallest blocking set, witnesses for its one-ticket deletions, and a separate minimum-piece restock for the entire batch. Costs, part returns and correlated unknowns are outside this model.

To experiment with policy edits, update the source records, schema and independent oracle together. A changed pack needs its own pin and fresh evidence. The supplied proof scripts stop on a pin mismatch. After UI-only changes use `node tools/page.mjs --update` to regenerate the offline page.
