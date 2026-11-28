# Database schema

PostgreSQL is the storage engine in both environments. The local runtime uses PGlite. A deployed service connects through `pg`. Schema initialization is defined in [db.js](../server/src/db.js). The domain tables use a stable text primary key and validated JSONB records. The files table uses relational columns for upload metadata and bytes.

| Table | Key fields and relationships |
| --- | --- |
| `users` | Unique normalized email. Role, bcrypt password hash, verification, approval, blocked state, notification preference |
| `jobseeker_profiles` | ID matches user ID. Personal details, education, work experience, skills, qualifications, salary and links |
| `employer_profiles`, `client_profiles`, `director_profiles` | ID matches user ID. Employer profiles can store team records keyed by seven fixed slots. Team photos reference private file records |
| `employees` | Unique employee code. Public name, designation, public contact details, bio and qualifications. Optional `managedBy` Employer user ID |
| `jobs` | Employer ID, hiring fields, approval state, open flag, deadline and screening question labels |
| `screening_questions` | Job ID, position and prompt |
| `applications` | Unique job ID and candidate user ID pair. Resume ID, snapshot of the application and screening answers, state, review data and optional conversion state |
| `application_status_history` | Application ID, responsible user, event time, status and feedback |
| `interviews` | Application ID, interview timestamp and link |
| `saved_jobs` | Unique candidate and job pair |
| `saved_searches` | Candidate ID, name, filters and email alert flag |
| `resumes` | Candidate ID, private file metadata and version |
| `projects` | Director ID, linked client ID, assignees, team IDs, brief, priority, budget, dates, draft and cancel flags, attachment metadata |
| `project_assignments` | Unique project and Employer pair. Stores named employee assignments, project and Director IDs, priority, deadline, status, rejection reason, accepted/submitted timestamps and active submission IDs |
| `project_comments` | Project and assignment IDs, actor ID, body and timestamp |
| `project_submissions` | Assignment ID, file metadata, notes and version |
| `project_status_history` | Project, optional assignment, actor, state, timestamp, sequence and comment |
| `milestones` | Project ID, position, title, deadline and completion flag |
| `service_requests` | Client ID, optional project ID, type, description, status and response |
| `invoices` | Client ID, invoice number, title, amount, due date and payment state |
| `services` | Unique slug, descriptions, capabilities and display order |
| `blog_posts` | Unique slug, title, category, publish date, body and published flag |
| `testimonials` | Quote, author, title and published flag |
| `contact_messages` | Submitter, email, topic, consent and message |
| `newsletter_subscribers` | Unique normalized email |
| `notifications` | User ID, message, link, read flag and email-delivery state |
| `activity_logs` | Actor snapshot, action, resource type, resource ID, detail and event time |
| `sessions` | Session ID, user ID, SHA-256 refresh-token digest and expiry |
| `auth_tokens` | SHA-256 token digest as ID, user ID, token purpose and expiry |
| `settings` | Public company settings under `site` plus internal initialization marker |
| `files` | `id,bytes,name,mime,owner_id,scope,created_at`. Files use a private authenticated endpoint |
| `write_lock` | Single lock row protecting cross-record transitions and ownership checks |

Every domain record has an ID and creation and update timestamps. PostgreSQL unique indexes enforce identity, duplicate-application prevention, bookmarks and unique per-employer assignments. GIN and expression indexes cover common JSONB filters. Relationships are validated in application transactions. Deleting a posting or project archives the record so applications and audit history retain their references. Deleting a business account removes its credentials and profile and leaves a scrubbed user ID for owned records.

## Recruitment

New or edited Employer postings require Admin approval. Open positions remain visible through the deadline date in UTC. Applications retain the resume and screening answers supplied at submission. Withdrawing is allowed while the status is Applied. Review changes write their history and notification in one transaction. Candidate-facing responses omit internal HR notes and ratings.

## Project assignments

A Director can publish one project to multiple Employers. Each assignee has an independent state, thread and versioned submissions. The project’s aggregate status reflects active work across its assignments. The Director and Admin may see every assignment. Clients see their linked projects, limited status events and approved deliveries.

| Actor | Action | Allowed source state | Result |
| --- | --- | --- | --- |
| Director or Admin | Post | New or Draft | Posted |
| Employer | Review | Posted or Reassigned | Under Review |
| Employer | Accept | Posted, Reassigned or Under Review | Accepted audit event, then In Progress |
| Employer | Reject | Posted, Reassigned or Under Review | Rejected with reason and explanation |
| Employer | Submit | In Progress or Changes Requested | Submitted for Review |
| Director or Admin | Approve | Submitted for Review | Approved, with client access to the approved version |
| Director or Admin | Request changes | Submitted for Review | Changes Requested with feedback |
| Director or Admin | Reject work | Submitted for Review | Rejected with feedback |
| Director or Admin | Complete | Approved | Completed |
| Director or Admin | Reassign | Pending, Under Review, Rejected, Cancelled, In Progress or Changes Requested | Reassigned to an eligible employer |
| Director or Admin | Cancel or reopen project | Branch depends on current state | Cancel open work, or reopen cancelled assignments for response |

Every transition writes an event with its actor, timestamp and comment. An administrator override writes the same audit history and requires a reason. Rejected or cancelled work must be reassigned before acceptance. Optional reminders are generated when a deadline is within three days.

## Storage and retention

The embedded database file persists across restarts. The integration suite uses a temporary in-memory database. Production uses a managed PostgreSQL service and application backups include its private file bytes. Removing an unused resume deletes its bytes. Deleting a Job Seeker removes their personal applications, resumes, saved records, notifications and active sessions.
