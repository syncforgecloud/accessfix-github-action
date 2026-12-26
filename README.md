# AccessFix EU EAA & WCAG 2.2 AA GitHub Action

Run deterministic real-DOM **WCAG 2.2 Level AA** and **EU European Accessibility Act (Directive 2019/882 / EN 301 549)** checks automatically on every Pull Request using [AccessFix on Apify Store](https://apify.com/syncforgecloud/accessfix-eaa-wcag-auditor-mcp).

- **Zero monthly SaaS retainer:** Pay-Per-Event billing (`$0.09` start + `$0.49`/page + `$0.09`/fix) with a built-in `max_cost_usd` spend cap.
- **Zero dependencies:** Pure Node 20 runtime with strict HTTPS-only SSRF protection and automatic token masking.
- **Actionable output:** Generates a Pull Request Job Summary table plus direct links to exact `#RRGGBB` W3C contrast fixes and HTML/ARIA patches.

## Quickstart Workflow

Add `.github/workflows/accessfix-wcag.yml` to your repository and save your Apify API token as `APIFY_TOKEN` in **Settings -> Secrets and variables -> Actions**:

```yaml
name: WCAG 2.2 & EU EAA Accessibility Check
on:
  pull_request:
    branches: [main]

jobs:
  accessibility-audit:
    runs-on: ubuntu-latest
    steps:
      - name: Run AccessFix WCAG 2.2 AA Audit
        uses: syncforgecloud/accessfix-github-action@v1.0.0
        with:
          apify_token: ${{ secrets.APIFY_TOKEN }}
          urls: |
            https://your-staging-site.com
            https://your-staging-site.com/pricing
          max_pages: '5'
          max_cost_usd: '5.00'
          fail_on_critical: 'false'
```

## Security & Cost Guardrails
- `max_pages` defaults to `5` (clamped `1` to `50`) and `max_cost_usd` defaults to `$5.00` (clamped `$0.50` to `$25.00`) so CI loops never trigger surprise bills.
- Only public `https://` URLs are accepted; `localhost`, private RFC1918 ranges, and cloud metadata IPs are blocked.
- `apify_token` is automatically masked via `::add-mask::`.

## Companion Apify MCP Actor: EntityStack (GLEIF LEI, DNS Security & Tech Stack)
Running B2B compliance or AI-agent enrichment alongside accessibility CI? Pair AccessFix with **EntityStack** on Apify Store:
- **EntityStack Live Actor:** https://apify.com/syncforgecloud/entitystack-lei-tech-intel
- **EntityStack 1-Click Example:** https://apify.com/syncforgecloud/entitystack-lei-tech-intel/examples/entitystack-lei-tech-intel-task

## Support & Documentation
- **AccessFix Live Actor:** https://apify.com/syncforgecloud/accessfix-eaa-wcag-auditor-mcp
- **AccessFix 1-Click Example:** https://apify.com/syncforgecloud/accessfix-eaa-wcag-auditor-mcp/examples/accessfix-eaa-wcag-auditor-mcp-task
- **CI/CD & MCP Integration Guide:** https://syncforgecloud.com/accessfix-github-action
- **Self-Serve Troubleshooter:** https://syncforgecloud.com/support?app=accessfix
- **Engineering Support:** `support@syncforgecloud.com`
