# Codex Auth Generator

Convert a ChatGPT session JSON into a Codex-compatible `auth.json`.

> **⚠️ Disclaimer:** This method bypasses phone number verification during Codex login. It is **not fully stable** and may stop working if OpenAI changes their policies. Use with caution and treat it as a temporary workaround. For long-term stability, complete the official verification/SMS flow.

## Quick Start

```bash
node convert.mjs <session.json> [-o auth.json]
```

- Output to stdout: `node convert.mjs session.json`
- Write to file: `node convert.mjs session.json -o auth.json`
- Read from stdin: `cat session.json | node convert.mjs -`

## Getting the Session JSON

Open https://chatgpt.com/api/auth/session in your browser (logged in), then copy the entire page content.

## Field Compatibility

The script tries multiple paths to extract each field:

| Field | Paths tried |
|-------|------------|
| access_token | `accessToken`, `access_token`, `tokens.accessToken`, `tokens.access_token` |
| id_token | `idToken`, `id_token`, `tokens.idToken`, `tokens.id_token`, `token.idToken`, `token.id_token`, `credentials.id_token` |
| account_id | `account.id`, `account_id`, `accountId`, `user.id`, `user_id`, `userId` |
| plan_type | `account.planType`, `account.plan_type`, `planType`, `plan_type`, `providerSpecificData.chatgptPlanType`, `providerSpecificData.chatgpt_plan_type`, `credentials.plan_type` |

If `id_token` is not present, the script synthesizes a JWT (header contains `cpa_synthetic: true`).

## Deploy Path

| System | Path |
|--------|------|
| macOS / Linux | `~/.codex/auth.json` |
| Windows | `%USERPROFILE%\.codex\auth.json` |

## License

MIT — see [LICENSE](./LICENSE).
