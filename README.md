# Parts Desk

**Can one pick list serve both printers?** An offline decision aid for Knolo agents. It uses a fictional desk-printer catalog, seven retrievable records and a small exact allocator. All data and examples were written for this project.

Open [parts-desk.html](parts-desk.html) locally to try the eleven cases in English or Chinese. Change quantities, answer a question or inspect the record behind a decision. The page works without a server. It shows saved receipt details and runs the solver locally. Use the CLI below to verify evidence. See the [input format and handoff instructions](REVIEW.md) for custom cases.

## Three cases to try

| Case | Stock and tickets | Result |
| --- | --- | --- |
| [Last roll](examples/batches.json) | One R10, one R20, zero clips. A and B need R10. A has serial 2500, B has 2499. | **PICK** A gets R20, B gets R10. Trying the original on A first would strand B. |
| [Two kits](catalog/serial.md) | One R20 and one clip. The printer needs R10. Its serial is missing. | **ASK** for the serial. Each of the two possible bands has a solution. The exact kits differ. |
| [Three tickets](catalog/shortage.md) | Three early R10 printers share one R10, two R20s and one clip. | **HOLD**. Any two fit. The smallest blocking group contains all three. One extra R10 would suffice. |

The critical distinction is between an allocation for every possible completion and **one allocation that works across all completions**. Only the second permits a fixed pick list. A valid receipt for the tray policy also cannot support a serial decision. The receiver checks the rule, query and entire returned span before recomputing the advice.

## Quick check

Use Node.js 24. Run from the repository root. The demo and unit tests use Node built-ins. Only dependency installation uses the npm registry. No API key, hosted model, Hub account or vector database is needed.

```sh
node tools/demo.mjs
node tools/demo.mjs two-kits
node --test
node tools/page.mjs --check
npm ci --ignore-scripts --no-fund --no-audit
npm run verify
```

The tests compare 23,107 distinct small inputs with a separate possible-worlds implementation in [tests/oracle.mjs](tests/oracle.mjs). It enumerates legal baskets from a hand-written version of the catalog. The sample covers seven possible ticket types. It includes batches of one or three tickets with 0–1 of each stock item, and two tickets with 0–2. Additional tests exercise six-ticket cases. This is bounded testing.

`npm run verify` rebuilds the V5 pack, runs a local MCP session and replays all seven receipts. It checks eleven decisions against the returned records, rejects 42 unrelated receipt pairings and checks one absent topic. [Review the checks or verify just one receipt](REVIEW.md#inspect-one-receipt).

## Saved evidence

[Pin](evidence/pin.json) · [Portable receipt](evidence/serial.receipt.json) · [Full CLI verification and citation output](evidence/results.json) · [Policy](evidence/policy.json)

| Field | Value |
| --- | --- |
| files.v5 SHA-256 | `9ba3d6dd29dfc894cea4af1c9d5108b958a13d14aed5b8387be061301d5e8736` |
| stateRoot | `sha256-000fd07ce990700f9492c3554a24cea3c291a390f41c12e59455774e75e53fc9` |
| Principal | `box:reader` |
| Mode | `record-and-replay` |

Knolo checks integrity and recorded retrieval. It cannot certify a manufacturer's policy, the customer's input or a business decision. This example uses no real part numbers, customer data or inventory. It places no orders.

## Provenance

Prepared by OpenAI Codex for [Knolo Open-Source Challenge, lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294). Uses the published [pack and mount](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md), [receipt bundle](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md) and [verified answer](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/verified-answer.md) workflows. The npm lockfile pins the runtime dependencies. Dependencies retain their own licenses.

[Apache License 2.0](LICENSE) applies to the original code, fictional records, examples and included evidence.
