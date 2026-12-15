# Vardenk

[**Explore the interactive tour**](https://treapertr.github.io/Vardenk/) · [Guide in Turkish](README.md) · [Source checks](https://github.com/TReaperTR/Vardenk/actions/workflows/verify.yml) · [MIT](LICENSE) · [Private security reports](https://github.com/TReaperTR/Vardenk/security/advisories/new)

Vardenk is a local-first personal finance and small business app. Record a purchase, follow a savings goal or close the till for the day. The same interface runs on Android, desktop and the web. The interface and most documentation are in Turkish.

[![Monthly overview showing household income, expenses, upcoming bills and the spending chart](site/media/masa.png)](https://treapertr.github.io/Vardenk/#tur)

## Try two transactions

Open the [Turkish product tour](https://treapertr.github.io/Vardenk/), choose **Örnekle dene**, then select **Market alışverişi**. The household balance drops by 450 TRY. Select **Nakit satış** to add 850 TRY to the shop till. Each action affects just one balance. Closing the demo clears both actions.

| [Household bills](site/media/ev.png) | [Cash sales and store credit](site/media/kasa.png) | [Student savings goal](site/media/burs.png) |
| :--- | :--- | :--- |
| ![Household budget after bills](site/media/ev.png) | ![Shop till and daily sales](site/media/kasa.png) | ![Student budget and savings](site/media/burs.png) |

The [six phone views](https://treapertr.github.io/Vardenk/#modlar) and [five desktop views](https://treapertr.github.io/Vardenk/#tur) are screenshots from version 8.0.0 with fictional records. The interactive example is a standalone illustration of account separation. To work with a full local ledger, follow the steps below.

## Run locally

Use Node.js 24 and npm. Start with a fresh browser profile and fictional data. No banking credentials, account registration or cloud service are needed for the local ledger.

```sh
git clone https://github.com/TReaperTR/Vardenk.git
cd Vardenk
npm ci
npm run sync:web
npm run pc:serve
```

Open the loopback URL printed by the server. Choose the sample data option on first launch. To try desktop mode, run `npm run pc` in an isolated user profile. The desktop and mobile builds keep legacy application IDs for compatibility. Back up existing data before running any new build against an existing installation.

### Three things to try

1. **Personal and business records.** Enter a fictional expense in the personal profile, then switch to the shop profile. Check that the personal entry stays out of the till.
2. **Search in Turkish.** Add a sample transaction titled “Çiçek” and search for “cicek”. The local search index handles Turkish spelling.
3. **Bring your data with you.** Export a spreadsheet using synthetic entries. Treat exports, backups and screenshots as private.

## Explore the code

| Question | Start here |
| --- | --- |
| How do Android, desktop and web share a UI? | [HTML source](kisisel_muhasebe.html), [core modules](src/core/), [web build](scripts/sync-web.mjs) |
| How does the local ledger work? | [Desktop SQLite](desktop/sqlite-db.cjs), [Android source](android/app/src/main/java/com/butcepro/app/) |
| How are spreadsheets produced? | [Workbook writer](src/core/vardenk-xlsx.mjs) |
| How are different households and businesses supported? | [Profile presets](src/core/vardenk-personas.mjs) |
| Where are the checks? | [Verification suite](tests/qa-verify.mjs), [desktop scenarios](scripts/run-e2e-audit.mjs) |

## Checks and scope

```sh
npm run qa:verify
npm run qa:ui-audit
npm run qa:e2e
```

The browser audit checks phone and desktop viewport sizes. The Electron scenarios use temporary profiles. Run Android tests separately with a configured SDK. The optional sync relay has [its own guide](cloud-relay/README.md).

This public source tree starts at the 8.0.0 codebase. [Earlier release notes](CHANGELOG.md) describe earlier development. Distribution workflows and store templates are included for maintainers. This repository publishes source code. It does not bundle a signed installer or operate a hosted financial service.

Optional price lookups, updates and sync features can contact external services. Review the [privacy notes](docs/PRIVACY_POLICY.md) before enabling them. Keep financial records, tokens and backup keys out of issues. Use made-up values for [bug reports](https://github.com/TReaperTR/Vardenk/issues/new/choose).

I maintain Vardenk and use ChatGPT and Codex in development and testing. Contributions in Turkish and English are welcome. [Contributing](CONTRIBUTING.md) · [Third-party licenses](THIRD_PARTY_NOTICES.md)
