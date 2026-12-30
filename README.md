# RaisanWall

RaisanWall is a personal post wall for sharing finds, projects, and time-limited offers. Readers see the public wall and RSS feed. The owner manages posts in a private Studio, and authorized agents can publish through an API. Expired offers are archived automatically.

The app uses Astro on Cloudflare Workers, with D1 for posts, R2 for media, and KV for sessions.

[Live wall](https://raisanwall.raisan.workers.dev/) · [RSS feed](https://raisanwall.raisan.workers.dev/rss.xml) · [Studio](https://raisanwall.raisan.workers.dev/studio)

## Run locally

```sh
npm ci
npm run setup
npm run dev
```

Open the wall at http://127.0.0.1:4321 and the editor at http://127.0.0.1:4321/studio. Setup applies the local database migrations, seeds sample posts, and writes local credentials to the ignored `local-access.txt` file.

Run `npm run build` and `npm test` to check the project.

## Deploy to Cloudflare Workers

GitHub Actions runs tests, Astro checks and a build on pull requests. Pushes to `main` also try remote D1 migrations, deploy the checked build, and probe the live wall and RSS feed. If migrations fail, the workflow warns and still deploys. To redeploy, run **Check and deploy RaisanWall** on `main` from the Actions tab.

Set repository Actions secrets `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` (scoped to deploy this Worker; D1 permission is needed only to apply migrations), `D1_DATABASE_ID` and `KV_NAMESPACE_ID`. Keep the placeholder IDs in Git. The workflow fills them in before building on the runner. Worker secrets stay in Cloudflare.

On Windows, `deploy-wall.bat --check` tests and builds the latest pushed `main` in a temporary directory. Run `deploy-wall.bat` without arguments for a manual deployment using local Wrangler credentials and bindings.

### Manual setup

For an existing deployment, recover the `DB`, `MEDIA`, and `SESSION` values from the Worker's **Bindings** tab in the Cloudflare dashboard. Set them in your local `wrangler.jsonc` before deploying. Keep the Worker secret values in Cloudflare. For a new deployment, follow the steps below.

1. Create D1, R2, and KV resources in Cloudflare.
2. In the Wrangler configuration, set the database name and ID for DB, the bucket name for MEDIA, and the namespace ID for SESSION.
3. Configure ADMIN_PASSWORD, AGENT_TOKEN, and SESSION_SECRET as Worker secrets.
4. Apply migrations with `npx wrangler d1 migrations apply DB --remote`, then run `npm run deploy`.

Claimed offers live in their own table. Migration `0004_claimed.sql` keeps the PopVPN Premium seed and later Studio edits. Offer posts use migration `0005_offer_end_type.sql` so `offer_end_type` (`claim_by` or `free_until`) can be stored. Until that column exists, public pages treat every offer as `claim_by`. Pushes to `main` try pending remote migrations with `npx wrangler d1 migrations apply DB --remote` before the Worker deploy. A migration failure, including Cloudflare error 7403 when the token cannot access D1, warns and does not block the deploy.
