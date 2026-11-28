# Host Techniact on AWS

This guide deploys the Techniact website and all five portals to a single HTTPS address. One Ubuntu EC2 instance runs the repository's Docker image and a Caddy reverse proxy. Amazon RDS for PostgreSQL stores accounts, projects, jobs and uploaded files. Amazon SES sends verification emails, password resets and notifications.

This is a starting configuration for a small site. The web server and database each have one instance. Plan for a brief interruption during a web server restart or redeploy.

## Before you start

| Item | Value used in this guide |
| --- | --- |
| AWS Region | **Asia Pacific (Mumbai)**, `ap-south-1` |
| Website hostname | `app.example.com` |
| Public site address | `https://app.example.com` |
| SES sending domain | `example.com` |
| Sender address | `no-reply@example.com` |
| First Admin email | `admin@example.com`, replaced with a mailbox you control |

Replace every example domain and email with your own. Use the same Region for the VPC, EC2, RDS and SES. You need access to the domain's DNS and permission in AWS to create the resources below. Windows PowerShell commands run on your PC. Bash commands run on Ubuntu after you connect over SSH.

Check the monthly estimate before launching. In the AWS Pricing Calculator, select Mumbai and add one Linux `t3.small` for 730 hours, 30 GiB of gp3 EBS, one public IPv4, one Single-AZ RDS PostgreSQL `db.t4g.micro` for 730 hours with 20 GiB of gp3, and your estimated SES volume and data transfer. If you use Route 53, include one public hosted zone and any domain registration. In **Billing and Cost Management → Budgets → Create budget**, choose **Customize (advanced) → Cost budget**, name it `techniact-monthly`, set **Monthly**, enter your spending target and add email alerts at 80% and 100% of actual spend. Alerts do not stop charges. [AWS Pricing Calculator](https://calculator.aws/) · [Public IPv4 pricing](https://aws.amazon.com/vpc/pricing/) · [AWS Budgets](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-create.html)

## 1. Create the network

Open **VPC → Your VPCs → Create VPC**.

| Console field | Enter or select |
| --- | --- |
| Resources to create | **VPC and more** |
| Name tag auto-generation | Enabled, prefix `techniact` |
| IPv4 CIDR block | `10.0.0.0/16` |
| IPv6 CIDR block | No IPv6 CIDR block |
| Tenancy | Default |
| Availability Zones | 2 |
| Public subnets | 2 |
| Private subnets | 2 |
| Subnet CIDR blocks | Keep the wizard's generated values |
| NAT gateways | None |
| VPC endpoints | None |
| DNS resolution and DNS hostnames | Both enabled |

Choose **Create VPC**. In **VPC → Subnets**, identify the two public and two private subnets by the wizard's tags. EC2 goes in one public subnet. The two private subnets, in separate Availability Zones, go in the RDS subnet group. [VPC creation options](https://docs.aws.amazon.com/vpc/latest/userguide/create-vpc.html)

Open **VPC → Security groups → Create security group** and create these two groups in `techniact-vpc` in this order. Keep the default outbound rule on each.

| Name | Description | Inbound rules |
| --- | --- | --- |
| `techniact-web-sg` | Public website and restricted SSH | **SSH** TCP 22 from **My IP**. **HTTP** TCP 80 and **HTTPS** TCP 443 from **Anywhere-IPv4** (`0.0.0.0/0`). |
| `techniact-db-sg` | Database access from the app server | **PostgreSQL** TCP 5432 from **Custom**. Search for and select the security group ID for `techniact-web-sg`. |

Use these groups for the resources below. If your PC's public IP changes, update the SSH source to the new **My IP** value. The web security group needs only the three inbound rules listed above. [VPC security group rules](https://docs.aws.amazon.com/vpc/latest/userguide/vpc-security-groups.html)

## 2. Launch EC2 and reserve its public IP

Open **EC2 → Instances → Launch instances**.

| Console field | Enter or select |
| --- | --- |
| Name | `techniact-web` |
| Application and OS image | Canonical **Ubuntu Server 24.04 LTS**, 64-bit (x86) |
| Instance type | `t3.small`, On-Demand |
| Key pair | **Create new key pair** → `techniact-ssh` → RSA → `.pem`. Keep the downloaded file. |
| Network settings → VPC | `techniact-vpc` |
| Subnet | First **public** subnet in that VPC |
| Auto-assign public IP | Disable. Assign an Elastic IP in the next step. |
| Firewall (security groups) | Select existing → `techniact-web-sg` |
| Configure storage | One **gp3** root volume, **30 GiB**, encryption enabled with the default EBS key |
| Advanced details → Metadata version | **V2 only (token required)** |
| Number of instances | 1 |

Leave the other launch settings at their defaults. Choose **Launch instance**. Then open **EC2 → Network & Security → Elastic IPs → Allocate Elastic IP address**, choose Amazon's IPv4 pool, and allocate the address. Select it and choose **Actions → Associate Elastic IP address → Instance → techniact-web**. Use its primary private IP if asked. Copy the associated public IPv4 address as `YOUR_ELASTIC_IP`. [EC2 launch fields](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-instance-launch-parameters.html) · [Elastic IP allocation and association](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/working-with-eips.html)

## 3. Create the PostgreSQL database

In **RDS → Subnet groups → Create DB subnet group**, enter `techniact-db-subnets` as the name and `Private subnets for Techniact PostgreSQL` as the description. Select `techniact-vpc`, the two Availability Zones, and the two **private** subnets from step 1. Create the group. [RDS subnet groups](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_VPC.WorkingWithRDSInstanceinaVPC.html#USER_VPC.Subnets)

Open **RDS → Databases → Create database**.

| Console field | Enter or select |
| --- | --- |
| Creation method | Standard create |
| Engine type | PostgreSQL |
| Engine version | Latest PostgreSQL **17.x** offered in the Region |
| Templates | Dev/Test. If your account shows Sandbox instead, select it and apply the values below. |
| Availability & durability | **Single DB instance** (Single-AZ) |
| DB instance identifier | `techniact-db` |
| Master username | `techniactowner` |
| Credentials management | **Self managed**. Generate and save a strong unique master password in your password manager. |
| Instance configuration | Burstable classes, `db.t4g.micro`. If unavailable for the selected version, use `db.t3.micro` if offered and update your estimate. |
| Storage type and allocated storage | General Purpose SSD (**gp3**), **20 GiB** |
| Storage autoscaling | Enabled with a maximum of **100 GiB** |
| Compute resource | **Don't connect to an EC2 compute resource**. The security groups already define access. |
| Network type | IPv4 |
| VPC and DB subnet group | `techniact-vpc`, `techniact-db-subnets` |
| Public access | **No** |
| VPC security group | Choose existing → only `techniact-db-sg` |
| Availability Zone | EC2's Availability Zone when selectable |
| Database port | `5432` |
| Database authentication | Password authentication |
| Monitoring | Database Insights **Standard** if shown. Leave Enhanced Monitoring and extra log exports off for this setup. |
| Additional configuration → Initial database name | `techniact` |
| Backups | Automated backups enabled, **7 days** retention |
| Encryption | Enabled, default RDS AWS-managed key |
| Maintenance | Auto minor version upgrade enabled |
| Deletion protection | Enabled |

Leave optional features such as RDS Proxy off. Keep the default parameter group and certificate authority. Choose **Create database**. When the status is **Available**, open **Connectivity & security** and copy **Endpoint** as `YOUR_RDS_ENDPOINT`. Copy the full hostname without a protocol or port. [RDS creation and settings](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_CreateDBInstance.Settings.html) · [Supported DB instance classes](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.DBInstanceClass.Support.html)

## 4. Point your domain to EC2

At your domain's current DNS provider, create this record in the zone for your domain.

| Record field | Enter or select |
| --- | --- |
| Name or host | `app` for `app.example.com` |
| Type | A |
| Value | `YOUR_ELASTIC_IP` |
| TTL | 300 seconds |
| Routing policy, if shown | Simple |
| Alias or DNS proxy, if shown | Off |

If Route 53 already serves your domain, use **Route 53 → Hosted zones → your public domain → Create record**. If you create a new Route 53 public hosted zone, its four NS values must be set at your registrar before that zone can serve DNS. Copy existing records into the new zone before switching nameservers if the domain already serves a website or mail. For an apex deployment, enter the apex notation your DNS provider uses and replace `app.example.com` in the rest of this guide with that hostname. [Route 53 records](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/resource-record-sets-creating.html) · [Delegating DNS to Route 53](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/MigratingDNS.html)

Check from Windows PowerShell that the A record returns the Elastic IP.

```powershell
Resolve-DnsName app.example.com -Type A
```

## 5. Configure SES email

Open **Amazon SES** in **Mumbai**. Go to **Configuration → Verified identities → Create identity**. Enter these values.

| Console field | Enter or select |
| --- | --- |
| Identity type | Domain |
| Domain | `example.com`, replaced with your sending domain |
| DKIM configuration | Easy DKIM, **2048-bit** |
| Custom MAIL FROM domain | Leave unset for this setup |

Publish the three **CNAME** records SES generates at your authoritative DNS provider. If that provider adds the domain automatically, enter only the record-name part before the domain. For a proxied DNS provider, set these records to **DNS only**. Wait for the SES identity and DKIM status to show verified or successful. [SES domain verification and DKIM](https://docs.aws.amazon.com/ses/latest/dg/creating-identities.html)

Open **SMTP settings → Create SMTP credentials**. Set the user name to `techniact-ses-smtp` and choose **Create user**. Save both the **SMTP username** and **SMTP password**. These are the values for `SMTP_USER` and `SMTP_PASSWORD` below. The Mumbai server is `email-smtp.ap-south-1.amazonaws.com`, port **587** with STARTTLS. [Creating SES SMTP credentials](https://docs.aws.amazon.com/ses/latest/dg/smtp-credentials.html) · [Regional endpoints](https://docs.aws.amazon.com/general/latest/gr/ses.html) · [SMTP TLS and ports](https://docs.aws.amazon.com/ses/latest/dg/smtp-connect.html)

For public registration, go to **Account dashboard → Request production access**. Choose **Transactional** as the mail type and enter your actual website URL. If AWS requests usage details, describe Techniact's verification emails, password resets and opted-in job alerts or account notifications. Complete the form with your real operational contact and consent practices. If the website needs to be live for review, submit after step 9. During sandbox testing, verify a recipient you control under **Verified identities → Create identity → Email address**. Public recipients can receive email once AWS grants production access in that Region. [SES production-access form and sandbox limits](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html)

## 6. Upload the source from Windows

Run this in **Windows PowerShell**. Replace the IP placeholder and adjust the key path if you saved the PEM elsewhere. The archive contains the build inputs. Your local database, `.env` files and uploaded records stay on your PC.

```powershell
Set-Location 'C:\Users\achut\Downloads\NexaTech Solutions'
$awsServerIp = 'YOUR_ELASTIC_IP'
$keyFile = Join-Path $env:USERPROFILE 'Downloads\techniact-ssh.pem'
$sourceArchive = Join-Path $env:TEMP 'techniact-source.tar.gz'

tar.exe -czf $sourceArchive Dockerfile .dockerignore package.json package-lock.json client/package.json client/index.html client/vite.config.js client/seo.js client/public client/src server/package.json server/src shared
if ($LASTEXITCODE -ne 0) { throw 'Could not create the Techniact archive.' }
scp.exe -i $keyFile $sourceArchive "ubuntu@${awsServerIp}:~/techniact-source.tar.gz"
if ($LASTEXITCODE -ne 0) { throw 'Could not upload the Techniact archive.' }
ssh.exe -i $keyFile "ubuntu@$awsServerIp"
```

The remaining commands run inside that **Ubuntu SSH session**. If SSH times out, check the Elastic IP association, EC2 status checks, subnet and SSH rule. [Connect to Ubuntu on EC2](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/connect-linux-inst-ssh.html)

## 7. Prepare Ubuntu and create the application DB user

Install Docker Engine, the Compose plugin and the PostgreSQL client. These commands are for a fresh Ubuntu 24.04 EC2 instance.

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl openssl postgresql-client
sudo install -d -m 0755 /etc/apt/keyrings /opt/techniact/source
sudo curl -fsSLo /etc/apt/keyrings/docker.asc https://download.docker.com/linux/ubuntu/gpg
sudo chmod a+r /etc/apt/keyrings/docker.asc
printf 'Types: deb\nURIs: https://download.docker.com/linux/ubuntu\nSuites: noble\nComponents: stable\nArchitectures: amd64\nSigned-By: /etc/apt/keyrings/docker.asc\n' |
  sudo tee /etc/apt/sources.list.d/docker.sources >/dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
sudo docker compose version
sudo tar -xzf ~/techniact-source.tar.gz -C /opt/techniact/source
```

The Compose configuration below uses raw environment-file values, supported by Docker Compose 2.30 or later. [Install Docker Engine on Ubuntu](https://docs.docker.com/engine/install/ubuntu/) · [Compose environment-file formats](https://docs.docker.com/reference/compose-file/services/#format)

Download the RDS CA bundle, then connect as the RDS master user. Replace the endpoint with the one you copied from RDS. Enter the master password when prompted.

```bash
cd /opt/techniact
sudo curl -fsSLo rds-global-bundle.pem https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem
sudo chmod 0644 rds-global-bundle.pem
RDS_HOST='YOUR_RDS_ENDPOINT'
psql "host=$RDS_HOST port=5432 dbname=techniact user=techniactowner sslmode=verify-full sslrootcert=/opt/techniact/rds-global-bundle.pem connect_timeout=10" -W
```

At the `psql` prompt, run the following once. For the application DB password, use the output of `openssl rand -hex 32` from a separate SSH session. Save it and enter it twice at the `\password` prompts. A hex-only password can go directly in the connection URL below.

```sql
CREATE ROLE techniact_app LOGIN;
\password techniact_app
GRANT CONNECT ON DATABASE techniact TO techniact_app;
GRANT USAGE, CREATE ON SCHEMA public TO techniact_app;
\q
```

Express uses this role to create its tables and indexes and to read and write its own records. The CA bundle and `sslmode=verify-full` let the app verify the RDS server's identity. [Connect to RDS PostgreSQL](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_ConnectToPostgreSQLInstance.html) · [RDS TLS certificates](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/UsingWithRDS.SSL.html)

## 8. Set the app environment and HTTPS proxy

From `/opt/techniact`, create the production environment file for the first deployment.

```bash
cd /opt/techniact
sudo install -m 0600 /dev/null production.env
sudoedit production.env
```

Paste the following and replace the placeholders. Generate each JWT secret separately with `openssl rand -hex 32`. Choose a fresh production Admin password of at least 16 characters with uppercase, lowercase, digits and a symbol, and save it in your password manager. Use the SMTP credentials from step 5. In this raw environment file, enter values directly after `=` without surrounding quotes.

```dotenv
NODE_ENV=production
PORT=8080
CLIENT_URL=https://app.example.com
DATABASE_URL=postgresql://techniact_app:REPLACE_WITH_APP_DB_PASSWORD@YOUR_RDS_ENDPOINT:5432/techniact?sslmode=verify-full&sslrootcert=/run/techniact/rds-global-bundle.pem
JWT_ACCESS_SECRET=REPLACE_WITH_FIRST_RANDOM_VALUE
JWT_REFRESH_SECRET=REPLACE_WITH_SECOND_RANDOM_VALUE
COOKIE_SECURE=true
COOKIE_SAME_SITE=lax
SMTP_HOST=email-smtp.ap-south-1.amazonaws.com
SMTP_PORT=587
SMTP_USER=REPLACE_WITH_SES_SMTP_USERNAME
SMTP_PASSWORD=REPLACE_WITH_SES_SMTP_PASSWORD
MAIL_FROM=Techniact <no-reply@example.com>
BOOTSTRAP_ADMIN_EMAIL=admin@example.com
BOOTSTRAP_ADMIN_PASSWORD=REPLACE_WITH_NEW_ADMIN_PASSWORD
```

Use the exact HTTPS origin in `CLIENT_URL`, with no trailing slash. The matching frontend `VITE_SITE_URL` is set at build time below. The frontend calls `/api` on the same domain, so leave `VITE_API_ORIGIN` unset. The bootstrap variables apply when the database has no active Admin. [Techniact settings](../server/.env.example)

Open `sudoedit /opt/techniact/compose.yaml` and paste this configuration. Replace the domain in `VITE_SITE_URL`.

```yaml
name: techniact
services:
  app:
    build:
      context: ./source
      args:
        VITE_SITE_URL: https://app.example.com
    env_file:
      - path: ./production.env
        format: raw
    volumes:
      - ./rds-global-bundle.pem:/run/techniact/rds-global-bundle.pem:ro
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:8080/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 30s
  proxy:
    image: caddy:2
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy_data:/data
      - caddy_config:/config
    restart: unless-stopped
volumes:
  caddy_data:
  caddy_config:
```

Open `sudoedit /opt/techniact/Caddyfile` and paste this, replacing the hostname.

```caddyfile
app.example.com {
    reverse_proxy app:8080
}
```

Caddy provisions and renews the HTTPS certificate after DNS points to EC2 and ports 80 and 443 are reachable. Its named volumes retain certificate data across container recreation. Only Caddy has public ports. [Caddy automatic HTTPS](https://caddyserver.com/docs/automatic-https) · [Official Caddy container](https://hub.docker.com/_/caddy)

## 9. Start the site and verify it

For a new database, run the following. If you have existing records to carry over, read **Existing local data** first.

```bash
cd /opt/techniact
sudo docker compose config --quiet
sudo docker compose up -d --build
sudo docker compose ps
sudo docker compose logs --tail=50 app proxy
curl -fsS https://app.example.com/api/health
```

The health endpoint should return `{"status":"ok"}`. In a browser, open your HTTPS address and check the homepage and Careers page. Open `/login`, choose **Admin**, and enter the bootstrap credentials you configured. Once Admin works, remove both `BOOTSTRAP_ADMIN_` lines from `production.env` and apply the change with `sudo docker compose up -d --force-recreate app`. The administrator account is stored in RDS.

In **Admin → Site Settings**, enter your public contact email and social links. Then verify a registration email and password reset, sign in and refresh a portal page, and upload and download a test file through a portal. Test email with a verified recipient while SES is in the sandbox. The app container keeps running when you close SSH and starts again after an EC2 reboot through Docker's restart policy.

## Existing local data

A clean deployment creates its schema, service catalog and first Admin on RDS. Your Windows preview uses embedded PostgreSQL in `server/.data/postgres`. The Windows Admin, employees, jobs, projects and private files are stored there and need a logical migration to appear on AWS. Keep that local database as a backup.

If you want to move existing records, plan the import before starting the new app. Stop the local preview before taking a consistent copy of its database. Use a PGlite-compatible logical SQL export from that copy and restore it to the empty RDS database from EC2 as `techniact_app`, with owner and privilege statements omitted so the app role owns its tables. Include the `files` table and exclude session and one-time token data. Confirm row counts, sign-in and file downloads after restoring. An imported Admin takes precedence over bootstrap settings. Local account passwords should be changed for public use. [PGlite SQL export tools](https://pglite.dev/docs/pglite-tools) · [PostgreSQL dump and restore](https://www.postgresql.org/docs/17/backup-dump.html)

## Troubleshooting and updates

| Symptom | Check |
| --- | --- |
| Connection refused or timed out | Verify the DNS A record, EC2 Elastic IP, web security group and the `proxy` container in `sudo docker compose ps`. |
| Certificate provisioning fails | Check that the public A record resolves to EC2, no stale AAAA record points elsewhere, and TCP 80 and 443 are reachable. View `sudo docker compose logs --tail=100 proxy`. |
| HTTPS works but the app returns 502 | Run `sudo docker compose logs --tail=100 app`. Check the app startup and RDS connection before changing DNS. |
| Database connection times out | Verify the RDS endpoint, its **Available** status, same VPC and the inbound RDS rule from `techniact-web-sg`. |
| Database password or TLS error | Check the `techniact_app` password, full endpoint and mounted CA bundle path. Keep hostname verification enabled. |
| Login fails after a domain change | Make `CLIENT_URL`, `VITE_SITE_URL` and the Caddy hostname match the actual public URL. Rebuild and recreate the containers. |
| Registration or password reset email fails | Check the verified SES sending identity, the SMTP credentials for the selected Region and sandbox or production status. Review app logs. |

For a later release, keep a copy of the current working source and take an RDS snapshot when changing the data schema. Upload a new archive with step 6 and extract it into a fresh source folder, then point `build.context` to that folder. Run `sudo docker compose up -d --build` and verify the health endpoint and portal sign-in again. Keep `production.env` and the Caddy data volumes in place between releases.
