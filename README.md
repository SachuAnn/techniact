# Techniact

A corporate site for a technology consultancy with separate Admin, Director, Employer, Client and Job Seeker portals. The frontend uses React, Vite, Tailwind CSS, React Router and Axios. Express exposes the REST API. PostgreSQL stores accounts, business records and private uploads. Local development uses embedded PostgreSQL through PGlite.

## Run locally

Use Node.js 22.12 or later and npm. Copy `server/.env.example` to `server/.env` and set `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` to credentials you choose. Use a password of at least 10 characters. To create the first administrator, run the API with both values set and sign in under the Admin role. The API reads those variables only when the database has no administrator account.

```powershell
npm ci
npm run dev
```

Open [the local site](http://127.0.0.1:5174/). Vite proxies `/api` to Express on port 4000. The API creates the local database in `server/.data/postgres`. On startup, databases initialized by the previous demo seed have their known fixtures and demo account sessions removed. The site starts with its service catalog and empty job, employee, project and invoice listings. Add your work email and company social links through Admin → Site Settings.

Register an Employer account or create one from Admin → Users. Registered Employers need a verified email and administrator approval. In **Company Profile**, upload the company photo or add team cards under **Team profiles**. The section has two Director slots and five Employee slots. Each stores a full name, designation, photo, department, work email, phone and short bio. Upload a JPEG, PNG or WebP photo up to 5 MB. The saved images are displayed in the Employer profile.

In **Director → Projects → Create project**, select one or more approved Employers and at least one employee from each selected Employer’s team. The selector includes Employee cards from Company Profile and directory employees managed by that Employer. The assigned Employer sees the named employees on the project. Admin can also create the assignment on behalf of a selected Director. Use **Reassign** on the project page to select the destination Employer and employees.

Choose **Post a job** from the Admin dashboard and select the hiring Employer. Save the opening, then select **Approve for Careers**. Employers can also submit jobs from **Recruitment → Post a job** for Admin approval. An approved job appears on Careers while it is open and through its application deadline. Use **View on Careers** to open the public listing.

Copy `client/.env.example` to `client/.env` if you need to change the browser configuration. For a different development port, update both `VITE_DEV_PORT` and `CLIENT_URL`. If you change the API port, also set `VITE_DEV_API`.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite with hot reload and the Express API |
| `npm run build` | Build the website, assets, sitemap and robots.txt in `client/dist` |
| `npm start` | Start Express and serve the site when `client/dist` exists |
| `npm test` | Run REST integration checks against an isolated in-memory PostgreSQL database |

Restart Express after changing server source or configuration. To serve a built site and API from one local port, stop the development API, set the site and client URLs, and build before starting Express.

```powershell
$env:VITE_SITE_URL = 'http://127.0.0.1:4000'
$env:CLIENT_URL = 'http://127.0.0.1:4000'
npm run build
npm start
```

## Configuration

| Environment variable | Purpose |
| --- | --- |
| `PORT` | Express listen port, defaults to 4000 |
| `CLIENT_URL` | Exact frontend origin and base URL for account links |
| `DATABASE_URL` | PostgreSQL connection string. Required in production |
| `LOCAL_DB_DIR` | Embedded database path relative to `server/`. Use `memory` for ephemeral runs |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Distinct random secrets of at least 32 characters in production |
| `COOKIE_SECURE`, `COOKIE_SAME_SITE` | Refresh-cookie controls. Production requires Secure. Default SameSite is Lax |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | SMTP connection and sender. Port 465 uses implicit TLS |
| `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` | Create the first administrator when the database has none |
| `VITE_API_ORIGIN` | API HTTPS origin for a split deployment. Leave empty when proxying `/api` or serving the site from Express |
| `VITE_SITE_URL` | Frontend URL for sitemap and social metadata at build time |
| `VITE_DEV_PORT`, `VITE_DEV_API` | Vite listen port and development API address |

Local development without SMTP offers account verification and reset links in the UI. Production requires SMTP for account email delivery, a hosted PostgreSQL connection, secure cookies, a frontend origin and distinct production secrets.

## Reference

- [REST API](docs/API.md)
- [Database schema](docs/DATABASE.md)
- [Design system](docs/DESIGN.md)
- [Deployment notes](docs/DEPLOYMENT.md)

The public page hierarchy and navigation used [Cognizant’s corporate site](https://www.cognizant.com/) as a structural reference. The copy, logo and homepage artwork were created for Techniact.
