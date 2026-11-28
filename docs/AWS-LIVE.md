# Techniact AWS deployment

The deployment uses the existing EC2 instance in Sydney and a temporary hostname supplied by sslip.io.

| Item | Deployment value |
| --- | --- |
| Public URL | https://techniact.13-237-209-252.sslip.io |
| Region | Sydney, `ap-southeast-2` |
| Instance | `techniact`, `i-07adeb203620b7aee`, `t3.small` |
| Elastic IP | `13.237.209.252` |
| VPC | `vpc-0f6608d3e47586ab4` |
| Web security group | `sg-0cd29d28ea7863768`, `techniact-web-sg` |
| Server directory | `/opt/techniact` |
| Application | React build and Express API in the `app` Docker Compose service |
| HTTPS | Caddy in the `proxy` service with persistent certificate volumes |
| PostgreSQL | PostgreSQL 17 in the `db` service, Docker volume `techniact_postgres_data` |
| Daily backups | `/opt/techniact/backups`, retained for approximately seven days, scheduled at 03:15 UTC plus up to ten minutes of random delay |

This configuration uses one EC2 instance for the app and database. The instance's role denied RDS discovery, and an RDS endpoint was unavailable during deployment. The cloud database starts with the service catalog and a new Admin. Existing Windows records remain in the local PGlite database and require a separate migration if wanted.

The initial Admin login is saved privately in `artifacts/Techniact AWS Login.txt`. Its email, `admin@techniact.example`, is a placeholder login. Production email verification, password resets and notification emails need SMTP sender configuration. Add the sender settings to `/opt/techniact/production.env` and recreate the app service once an email provider is available.

The web security group allows SSH from the approved connection address and public HTTP and HTTPS. If the connection's public IP changes, update the SSH source rule to that address with `/32` before connecting. The deployment uses a restricted copy of the SSH key in the Windows temporary directory, `techniact-deployment/techniact-ssh.pem`. The repository's `artifacts/aws-techniact-known-hosts` file records the server key.

After connecting over SSH, use these commands to inspect and maintain the deployment.

```bash
cd /opt/techniact
sudo docker compose ps
sudo docker compose logs --tail=100 app proxy
curl -fsS https://techniact.13-237-209-252.sslip.io/api/health
sudo systemctl list-timers techniact-backup.timer --no-pager
```

To make a manual backup, run `sudo systemctl start techniact-backup.service`. These backups are stored on the same EC2 disk as the database. Copy a backup to an independent location or take an EBS snapshot when preserving data beyond the instance's lifetime.

For an update, upload a fresh source archive, extract it under `/opt/techniact/source`, and run `sudo docker compose up -d --build --wait`. Keep the production environment, database and certificate volumes between releases. A deployment may briefly interrupt the website while its one application container restarts.

When a company domain is available, point its A record to the Elastic IP and update `CLIENT_URL` in `production.env`, `VITE_SITE_URL` in `compose.yaml` and the hostname in `Caddyfile`. Rebuild the app and recreate the services. Update the URL in the deployment verification script and these notes too.

Nodemailer was updated to 10.6.0 during deployment. The isolated REST integration checks passed, and the updated dependency installation reported zero known vulnerabilities.
