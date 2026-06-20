#!/usr/bin/env node
/**
 * ChatGPT session JSON → Codex auth.json converter
 *
 * Usage:
 *   node convert.mjs <session.json>              # output to stdout
 *   node convert.mjs <session.json> -o auth.json # write to file
 *   cat session.json | node convert.mjs -        # read from stdin
 */

import { readFileSync, writeFileSync } from "fs";

// ── Field extraction (compatible with multiple session formats) ──

function firstNonEmpty(...values) {
  for (const v of values) {
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return "";
}

function safeString(value) {
  return typeof value === "string" ? value : "";
}

function epochSecondsFromValue(value) {
  if (value === undefined || value === null || value === "") return undefined;
  const numeric = Number(value);
  if (Number.isFinite(numeric)) {
    return Math.trunc(numeric > 1e11 ? numeric / 1000 : numeric);
  }
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? Math.trunc(parsed / 1000) : undefined;
}

function getAllowedAccountId(session) {
  return firstNonEmpty(
    session?.account?.id,
    session?.account_id,
    session?.accountId,
    session?.user?.id,
    session?.user_id,
    session?.userId
  );
}

function getAccessToken(session) {
  return firstNonEmpty(
    session?.accessToken,
    session?.access_token,
    session?.tokens?.accessToken,
    session?.tokens?.access_token
  );
}

function getIdToken(session) {
  return firstNonEmpty(
    session?.idToken,
    session?.id_token,
    session?.tokens?.idToken,
    session?.tokens?.id_token,
    session?.token?.idToken,
    session?.token?.id_token,
    session?.credentials?.id_token
  );
}

function getUserId(session) {
  return firstNonEmpty(
    session?.user?.id,
    session?.user_id,
    session?.userId,
    session?.chatgptUserId,
    session?.providerSpecificData?.chatgptUserId,
    session?.providerSpecificData?.chatgpt_user_id
  );
}

function getPlanType(session) {
  return firstNonEmpty(
    session?.account?.planType,
    session?.account?.plan_type,
    session?.planType,
    session?.plan_type,
    session?.providerSpecificData?.chatgptPlanType,
    session?.providerSpecificData?.chatgpt_plan_type,
    session?.credentials?.plan_type
  );
}

function getExpiresAt(session) {
  return firstNonEmpty(
    session?.expires,
    session?.expiresAt,
    session?.expired,
    session?.expires_at
  );
}

// ── JWT synthesis ───────────────────────────────────────────

function encodeBase64UrlJson(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function buildSyntheticIdToken(profile) {
  if (!profile.accountId) return "";
  const now = Math.trunc(Date.now() / 1000);
  const resolvedExpires = epochSecondsFromValue(profile.expiresAt);
  const expires = resolvedExpires !== undefined ? resolvedExpires : now + 90 * 24 * 60 * 60;

  const authInfo = { chatgpt_account_id: profile.accountId };
  if (profile.planType) authInfo.chatgpt_plan_type = profile.planType;
  if (profile.userId) {
    authInfo.chatgpt_user_id = profile.userId;
    authInfo.user_id = profile.userId;
  }

  const payload = { iat: now, exp: expires, "https://api.openai.com/auth": authInfo };
  if (profile.email) payload.email = profile.email;

  const header = encodeBase64UrlJson({ alg: "none", typ: "JWT", cpa_synthetic: true });
  return `${header}.${encodeBase64UrlJson(payload)}.synthetic`;
}

// ── Main conversion logic ───────────────────────────────────

function sanitizeSession(session) {
  if (!session || typeof session !== "object" || Array.isArray(session)) return null;
  const user = session.user && typeof session.user === "object" ? session.user : {};

  return {
    name: safeString(user.name),
    email: safeString(user.email),
    accountId: getAllowedAccountId(session),
    accessToken: getAccessToken(session),
    idToken: getIdToken(session),
    userId: getUserId(session),
    planType: getPlanType(session),
    expiresAt: getExpiresAt(session),
  };
}

function buildAuthJson(profile) {
  const finalIdToken = firstNonEmpty(profile.idToken, buildSyntheticIdToken(profile));
  return {
    auth_mode: "chatgpt",
    OPENAI_API_KEY: null,
    tokens: {
      id_token: finalIdToken || "",
      access_token: profile.accessToken || "",
      refresh_token: "",
      account_id: profile.accountId || "",
    },
    last_refresh: new Date().toISOString(),
  };
}

// ── CLI ─────────────────────────────────────────────────────

function usage() {
  console.error("Usage: node convert.mjs <session.json> [-o auth.json]");
  console.error("       cat session.json | node convert.mjs -");
  process.exit(1);
}

const args = process.argv.slice(2);
if (args.length === 0) usage();

const inputFile = args[0];
const outputIdx = args.indexOf("-o");

let outputFile = null;
if (outputIdx !== -1) {
  outputFile = args[outputIdx + 1];
  if (!outputFile || outputFile.startsWith("-")) {
    console.error("Error: -o requires a filename argument.");
    usage();
  }
}

let raw;
if (inputFile === "-") {
  raw = readFileSync(0, "utf-8");
} else {
  raw = readFileSync(inputFile, "utf-8");
}

let session;
try {
  session = JSON.parse(raw);
} catch {
  // Try fixing missing opening {
  const fixed = raw.startsWith("{") ? raw : "{" + raw;
  try {
    session = JSON.parse(fixed);
  } catch (e) {
    console.error("JSON parse failed:", e.message);
    process.exit(1);
  }
}

const profile = sanitizeSession(session);
if (!profile) {
  console.error("No usable session object found.");
  process.exit(1);
}

if (!profile.accessToken) {
  console.error("Warning: no access_token extracted. The generated auth.json may not work.");
}

const authJson = buildAuthJson(profile);
const output = JSON.stringify(authJson, null, 2);

if (outputFile) {
  writeFileSync(outputFile, output, "utf-8");
  console.error(`Written to ${outputFile}`);
} else {
  console.log(output);
}
