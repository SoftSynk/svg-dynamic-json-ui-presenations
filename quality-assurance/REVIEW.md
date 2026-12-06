# Historical verification of Studio 1.0.1

The 30 November 2026 review exercised the 1.0.1 production build under `/studio/` on macOS Apple Silicon, using the v1.0 presentation contract. The v1.1.0 tag and release archive preserve that review, its raw logs and dependency audit snapshots under `quality-assurance/`. [Tagged evidence directory](https://github.com/SoftSynk/svg-dynamic-json-ui-presenations/tree/v1.1.0/quality-assurance)

| Scope of the historical run | Recorded result |
| --- | --- |
| Contract and renderer | 142 Node checks passed. Independent validation covered 36 example documents, 90 fixture SVGs and six reference SVGs. |
| Browsers | 81 React browser checks passed and 11 were skipped. Twelve portable editor checks passed. The run included WebKit and emulated phone profiles. |
| Visuals and accessibility | Eight reviewed PNG baselines matched. Automated keyboard, transcript, axe and enlarged-text checks passed in the tested states. |
| Performance and delivery | Ordinary edits reached the updated frame at 167 ms p95 on the recorded host. The local subpath server passed 192 requests from 16 concurrent clients. |

The review left public HTTPS delivery, target low-end hardware, standalone Safari, physical iOS and Android devices and manual screen-reader operation open. Record fresh results against the candidate revision using the [release checklist](../checklists/RELEASE.md) and [testing guide](../testing/README.md).
