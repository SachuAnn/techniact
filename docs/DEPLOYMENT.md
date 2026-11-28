# Deployment

## AWS

The existing Sydney deployment is described in [Techniact AWS deployment](AWS-LIVE.md), including its temporary URL, PostgreSQL storage and maintenance commands.

Follow the [Techniact AWS hosting guide](AWS-HOSTING.md) for the EC2, RDS, DNS and SES console settings and the deployment commands.

## Backend on Render or Railway

Use the repository root and pin Node.js 22.12 or later. Create a managed PostgreSQL database alongside the service and set `DATABASE_URL` to its connection string. Keep the database and API in the same region when the provider supports private connections.

| Host | Build or install command | Start command |
| --- | --- | --- |
| Render Web Service | `npm ci --omit=dev` | `npm start` |
| Railway service | `npm ci --omit=dev` | `npm start` |

Set `NODE_ENV=production`, the frontend `CLIENT_URL`, two random JWT secrets, database and SMTP variables, and the bootstrap administrator variables. The API listens on the platform-provided `PORT`. Configure `/api/health` as the HTTP health check. The API creates its schema and initial public content on startup. After the initial sign-in, remove the bootstrap password from deployment settings and manage accounts through Admin.

[Render Express setup](https://render.com/docs/deploy-node-express-app) · [Railway PostgreSQL setup](https://docs.railway.com/guides/postgresql)

## Frontend on Vercel or Netlify

Use the repository root, install with `npm ci`, build with `npm run build`, and publish `client/dist`. The repository includes SPA fallback rules for both hosts. Set `VITE_SITE_URL` to your HTTPS frontend origin.

Set `VITE_API_ORIGIN` to the HTTPS API origin if deploying to same-site custom domains, such as `www.example.com` and `api.example.com`. Set the API’s `CLIENT_URL` to the exact frontend origin. With this layout the default SameSite=Lax refresh cookie works across the two origins.

On unrelated hosting domains, proxy `/api` through the frontend origin for reliable cookie behavior in browsers with third-party cookie restrictions. Leave `VITE_API_ORIGIN` empty. Add a host rewrite ahead of the SPA fallback. Make sure the proxy preserves request bodies, `Set-Cookie` headers, and the API’s 10 MB file limit plus multipart overhead.

- Vercel rewrite example — `{"source":"/api/:path*","destination":"https://YOUR-API-HOST/api/:path*"}`. [Vercel configuration](https://vercel.com/docs/project-configuration/vercel-json)
- Netlify rewrite example — `/api/* https://YOUR-API-HOST/api/:splat 200`, above the SPA fallback in `client/public/_redirects`. [Netlify rewrites and proxies](https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/)

To use one HTTPS origin before setting up a split deployment, build with `npm ci && npm run build` on Render or Railway and run Express with `npm start`. Set both `CLIENT_URL` and `VITE_SITE_URL` to that service’s public URL.

## Red Hat OpenShift

The repository includes an OpenShift-compatible [Dockerfile](../Dockerfile) (unprivileged port `8080`, root-group `GID 0` permissions for `restricted-v2` SCC arbitrary UIDs, and single-origin SPA + API serving) and a Kubernetes/OpenShift template in [openshift/manifest.example.yaml](../openshift/manifest.example.yaml). Copy the template to `openshift/manifest.yaml`, fill in the deployment values and credentials, and keep the local manifest private. Git excludes that configured file.

1. **Log in and select your project:**
   ```powershell
   oc login <cluster-url>
   oc new-project myproject
   ```
2. **Provision PostgreSQL (or use a managed database):**
   ```powershell
   oc new-app postgresql-persistent `
     -p POSTGRESQL_USER=techniact `
     -p POSTGRESQL_PASSWORD=<db-password> `
     -p POSTGRESQL_DATABASE=techniact
   ```
3. **Build the container image in OpenShift:**
   ```powershell
   oc new-build --name=techniact --binary --strategy=docker `
     --build-arg VITE_SITE_URL=https://techniact-myproject.apps.<cluster-domain>
   oc start-build techniact --from-dir=. --follow
   ```
4. **Configure and apply the manifests:**
   Update `openshift/manifest.yaml` with your namespace/image reference, `CLIENT_URL` (matching the HTTPS Route URL), `DATABASE_URL`, SMTP credentials, and two distinct 32+ character JWT secrets, then apply:
   ```powershell
   oc apply -f openshift/manifest.yaml
   oc get route techniact
   ```

## Operational checks

Verify login, browser session refresh, verification and reset link delivery, and an upload and download across the actual deployment path. Enable PostgreSQL backups and monitor the notification email queue and API errors. Configure your public contact details in Admin → Site Settings. The background email and reminder workers run in Express. Start with one API instance if using its built-in per-process rate limiting.
