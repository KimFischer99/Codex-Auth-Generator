---
name: codex-auth-generator
description: Convert a ChatGPT session JSON into a Codex auth.json and deploy it to the system config directory. Use this skill whenever the user wants to generate Codex credentials, bypass Codex phone verification, set up Codex authentication, or convert a ChatGPT session for Codex use.
compatibility:
  tools:
    - Bash (node, cp, mkdir)
  dependencies:
    - Node.js
---

# Codex Auth Generator

Convert a ChatGPT session into Codex `auth.json` and deploy it to the system config directory.

## Workflow

### Step 1: Prepare

Create an empty file in the current working directory:

```bash
touch OpenAI_OA.txt
```

Then prompt the user (use exact wording below):

> 请在浏览器打开 https://chatgpt.com/api/auth/session ，确认已登录后，复制页面全部内容，粘贴到以下文件中：
>
> ```
> <CWD>/OpenAI_OA.txt
> ```
>
> ⚠️ 请勿将 token 内容直接粘贴到对话框中。
>
> 完成后回复 OK。

Wait for the user to reply.

### Step 2: Validate Input

After the user confirms, run the following checks in order. On any failure, try auto-fix first; if that fails, ask the user to re-fetch and overwrite the file.

**2a. JSON syntax check**

```bash
node -e "JSON.parse(require('fs').readFileSync('OpenAI_OA.txt','utf-8'))" 2>&1
```

If it fails, try prepending a missing `{` and re-check. If it still fails, ask the user to re-fetch.

**2b. Field completeness check**

At least one value must exist for each required field:

| Field | Accepted paths |
|-------|---------------|
| access_token | `accessToken`, `access_token`, `tokens.accessToken`, `tokens.access_token` |
| account_id | `account.id`, `account_id`, `accountId`, `user.id`, `user_id`, `userId` |

If any required field is missing, ask the user to confirm they are logged into the correct ChatGPT account and re-fetch.

### Step 3: Convert

```bash
node <SKILL_DIR>/convert.mjs OpenAI_OA.txt -o auth.json
```

Replace `<SKILL_DIR>` with the absolute path to this Skill's directory.

If conversion fails, show the error to the user.

### Step 4: Deploy

Detect the OS and determine the Codex config path:

| System | Path |
|--------|------|
| macOS / Linux | `~/.codex/auth.json` |
| Windows | `%USERPROFILE%\.codex\auth.json` |

```bash
mkdir -p ~/.codex/
test -f ~/.codex/auth.json && cp ~/.codex/auth.json ~/.codex/auth.json.bak
cp auth.json ~/.codex/auth.json
```

### Step 5: Verify

```bash
node -e "
const d = JSON.parse(require('fs').readFileSync('auth.json','utf-8'));
const t = d.tokens?.access_token || '';
if (d.auth_mode !== 'chatgpt') throw Error('bad auth_mode');
if (!t || t === '未返回') throw Error('access_token is empty or placeholder');
console.log('OK');
"
```

If `codex` CLI is available, try `codex --version` to check reachability.

### Step 6: Report

Report results to the user:
- auth.json generation status
- Deploy path
- Whether the old file was backed up
