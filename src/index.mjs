import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const ACTOR_SLUG = 'syncforgecloud~accessfix-eaa-wcag-auditor-mcp';

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^0\./,
  /^\[?::1\]?$/,
  /^\[?fe80:/i,
  /^\[?fc00:/i,
  /^\[?fd/i,
  /\.local$/i,
  /\.internal$/i
];

export function parseAndValidateUrls(rawUrls) {
  const parts = String(rawUrls || '')
    .split(/[\r\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    throw new Error('Provide at least one public https:// URL in the "urls" input.');
  }

  const valid = [];
  for (const raw of parts) {
    let parsed;
    try {
      parsed = new URL(raw);
    } catch {
      throw new Error(`Invalid URL format: ${raw}`);
    }
    if (parsed.protocol !== 'https:') {
      throw new Error(`Only public https:// URLs are allowed (got ${parsed.protocol}): ${raw}`);
    }
    const host = parsed.hostname.toLowerCase();
    if (PRIVATE_HOST_PATTERNS.some((rx) => rx.test(host))) {
      throw new Error(`Blocked non-public or internal host (SSRF protection): ${host}`);
    }
    valid.push({ url: parsed.toString() });
  }
  return valid;
}

export function clampConfig({ maxPages = 5, maxCostUsd = 5.0 }) {
  const pages = Math.min(50, Math.max(1, parseInt(String(maxPages), 10) || 5));
  const rawCost = Number(maxCostUsd);
  const cost = Math.min(25.0, Math.max(0.5, Number.isFinite(rawCost) ? rawCost : 5.0));
  return { maxPages: pages, maxCostUsd: Number(cost.toFixed(2)) };
}

export function formatMarkdownSummary({ pagesAudited, criticalIssues, totalIssues, datasetUrl, runUrl }) {
  const status = criticalIssues === 0 ? 'PASS (0 critical issues)' : `ATTENTION (${criticalIssues} critical issues)`;
  return [
    '## AccessFix EU EAA & WCAG 2.2 AA Audit Summary',
    '',
    `| Metric | Result |`,
    `|---|---|`,
    `| **Status** | ${status} |`,
    `| **Pages Audited** | ${pagesAudited} |`,
    `| **Critical Issues** | ${criticalIssues} |`,
    `| **Total Findings** | ${totalIssues} |`,
    `| **Full Patches & Report** | [Open Apify Dataset](${datasetUrl}) |`,
    `| **Run Log** | [Inspect Run](${runUrl}) |`,
    '',
    '_Powered by [AccessFix on Apify Store](https://apify.com/syncforgecloud/accessfix-eaa-wcag-auditor-mcp) (SyncForge Cloud Studio)._'
  ].join('\n');
}

function setGitHubOutput(name, value) {
  const outFile = process.env.GITHUB_OUTPUT;
  const clean = String(value ?? '').replace(/[\r\n]+/g, ' ');
  if (outFile) {
    fs.appendFileSync(outFile, `${name}=${clean}\n`, 'utf8');
  }
}

export async function runAction(env = process.env, fetchImpl = fetch) {
  const token = String(env.INPUT_APIFY_TOKEN || '').trim();
  if (!token) {
    throw new Error('Missing required input: apify_token');
  }
  console.log(`::add-mask::${token}`);

  const startUrls = parseAndValidateUrls(env.INPUT_URLS);
  const { maxPages, maxCostUsd } = clampConfig({
    maxPages: env.INPUT_MAX_PAGES || 5,
    maxCostUsd: env.INPUT_MAX_COST_USD || 5.0
  });
  const failOnCritical = String(env.INPUT_FAIL_ON_CRITICAL || 'false').toLowerCase() === 'true';

  const runEndpoint = `https://api.apify.com/v2/acts/${ACTOR_SLUG}/runs?waitForFinish=120&maxTotalChargeUsd=${maxCostUsd}`;
  const runRes = await fetchImpl(runEndpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'SyncForge-AccessFix-GitHub-Action/1.0'
    },
    body: JSON.stringify({ startUrls, maxPages })
  });

  if (!runRes.ok) {
    const errText = await runRes.text();
    throw new Error(`Apify run failed (${runRes.status}): ${errText.slice(0, 300)}`);
  }

  const runJson = await runRes.json();
  const data = runJson?.data || {};
  const runId = data.id || '';
  const datasetId = data.defaultDatasetId || '';
  const status = data.status || 'UNKNOWN';
  if (status !== 'SUCCEEDED') {
    throw new Error(`AccessFix run did not succeed (status=${status}, runId=${runId})`);
  }

  const itemsRes = await fetchImpl(`https://api.apify.com/v2/datasets/${datasetId}/items?limit=100`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const items = itemsRes.ok ? await itemsRes.json() : [];

  let criticalIssues = 0;
  let totalIssues = 0;
  for (const item of Array.isArray(items) ? items : []) {
    const violations = Array.isArray(item.violations) ? item.violations : [];
    totalIssues += violations.length;
    for (const v of violations) {
      if (String(v.severity || v.impact || '').toLowerCase() === 'critical') {
        criticalIssues += 1;
      }
    }
  }

  const pagesAudited = Array.isArray(items) ? items.length : 0;
  const datasetUrl = `https://console.apify.com/storage/datasets/${datasetId}`;
  const runUrl = `https://console.apify.com/actors/gZ9peTWQRLNqiVLqP/runs/${runId}`;
  const summary = formatMarkdownSummary({ pagesAudited, criticalIssues, totalIssues, datasetUrl, runUrl });

  if (env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(env.GITHUB_STEP_SUMMARY, `${summary}\n`, 'utf8');
  }
  setGitHubOutput('pages_audited', pagesAudited);
  setGitHubOutput('critical_issues', criticalIssues);
  setGitHubOutput('dataset_url', datasetUrl);

  console.log(`AccessFix complete: pages=${pagesAudited}, critical=${criticalIssues}, total=${totalIssues}`);
  if (failOnCritical && criticalIssues > 0) {
    throw new Error(`Failing CI build: ${criticalIssues} critical WCAG 2.2 AA issue(s) found.`);
  }
  return { pagesAudited, criticalIssues, totalIssues, datasetUrl, runUrl };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  runAction().catch((err) => {
    console.error(`::error::${err.message}`);
    process.exit(1);
  });
}
