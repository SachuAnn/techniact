# REST API

All paths below are relative to `/api`. Except where noted, request and response bodies use JSON. A successful upload returns metadata. Download responses return bytes with an attachment filename. Errors return `{"message":"…"}`.

Protected routes require `Authorization: Bearer <accessToken>`. Successful login and refresh return `{user, accessToken}` and set the HTTP-only `nx_refresh` cookie. Browser calls to auth routes must include credentials. A 401 means authentication is required or expired, 403 means an authenticated role or origin lacks access, 404 covers unavailable or out-of-scope resources, 409 covers conflicts or invalid transitions, and 413 covers oversized uploads.

## Public and authentication

| Method | Path | Body, filters or result |
| --- | --- | --- |
| GET | `/health` | Process health |
| GET | `/jobs` | `q, department, location, type, level, arrangement, min, max, sort, page, limit`. Only approved, open and unexpired jobs |
| GET | `/jobs/:id` | `{job, similar, questions}` |
| GET | `/employees` | `q, department, location, level, sort, page, limit`. Sort by `name` or `experience` |
| GET | `/employees/:id` | Public employee profile |
| GET | `/content` | Published posts and testimonials, services and public settings |
| POST | `/contact` | `{name, email, organization?, topic, message, consent: true}` |
| POST | `/newsletter` | `{email}`; duplicate signup succeeds idempotently |
| POST | `/auth/register` | `{name, email, phone, password, role}`; Admin creation is private |
| POST | `/auth/login` | `{email, password, role?}` |
| POST | `/auth/refresh` | Rotates the cookie and returns a fresh access token. Returns 204 when there is no refresh cookie |
| POST | `/auth/logout` | Revokes the cookie-backed session |
| POST | `/auth/verify-email` | `{token}` |
| POST | `/auth/resend-verification` | `{email}` |
| POST | `/auth/forgot-password` | `{email}` |
| POST | `/auth/reset-password` | `{token, password}`; revokes prior sessions |
| GET | `/auth/me` | Bearer token required |
| PATCH | `/auth/settings` | Bearer token; `{emailNotifications}` |
| PATCH | `/auth/password` | Bearer token; `{currentPassword, password}` |
| DELETE | `/auth/account` | Job Seeker only; `{password, confirmation:"DELETE"}` |

Paginated routes return `{items,total,page,pages,limit}`. Job sort accepts `newest` or `deadline`. Salary filters match overlapping USD ranges. Dates use `YYYY-MM-DD`, and time values use ISO 8601 with an offset.

## Job Seeker

| Method | Path | Body or behavior |
| --- | --- | --- |
| GET | `/jobseeker/dashboard` | Application counts, completion, recommendations and notifications |
| GET, PUT | `/jobseeker/profile` | View or replace the current profile |
| GET, POST | `/jobseeker/resume` | List versions or upload one PDF/DOC via multipart field `file`, 5 MB max |
| DELETE | `/jobseeker/resume/:id` | Remove an unused resume version |
| GET | `/jobseeker/applications` | Own applications, status history, feedback and interviews |
| POST | `/jobseeker/applications` | `{jobId,resumeId,coverLetter?,expectedSalary?,noticePeriod?,availability?,answers?:[{questionId,answer}]}` |
| PATCH | `/jobseeker/applications/:id/withdraw` | Withdraw an application before review |
| GET | `/jobseeker/saved-jobs` | Own bookmarks and job availability |
| POST, DELETE | `/jobseeker/saved-jobs/:jobId` | Add or remove a bookmark |
| GET, POST | `/jobseeker/saved-searches` | List or create with `{name,filters,alerts}` |
| PATCH, DELETE | `/jobseeker/saved-searches/:id` | Set `{alerts}` or remove the saved search |

A candidate profile accepts `name,phone,photo,headline,summary,education,experience,skills,certifications,languages,expectedSalary,preferredLocation,linkedin,github,portfolio`. Experience entries use `{title,company,period,description}`. Skills, languages, education and certifications are arrays of strings.

## Employer

| Method | Path | Body or behavior |
| --- | --- | --- |
| GET | `/employer/dashboard` | Recruitment and delivery metrics |
| GET, PUT | `/employer/profile` | Own company profile |
| PUT, DELETE | `/employer/profile/photo` | Upload a private company profile photo via multipart field `photo`, or remove the saved photo |
| GET | `/employer/profile/team` | Own team profiles keyed by slot ID |
| PUT | `/employer/profile/team/:slot` | Save team details and optionally upload or remove a photo |
| DELETE | `/employer/profile/team/:slot` | Clear the slot and delete its stored photo |
| GET, POST | `/employer/jobs` | Owned jobs or create a pending posting |
| GET, PUT, DELETE | `/employer/jobs/:id` | View, edit or delete own posting. Editing resubmits for approval. Deleted postings retain their application references |
| PATCH | `/employer/jobs/:id/close` | Close posting to applications |
| GET | `/employer/jobs/:id/applications` | Search by `q` and `status`; includes internal data |
| PATCH | `/employer/jobs/:id/applications/bulk` | `{ids,status}`; accepts Under Review, Shortlisted, Rejected or Selected |
| PATCH | `/employer/applications/:id/status` | `{status,feedback?,note?,rating?,interviewAt?,interviewLink?}` |
| POST | `/employer/applications/:id/convert` | Request conversion of a Selected applicant |
| GET, POST | `/employer/employees` | View directory records or create a managed record |
| PUT | `/employer/employees/:id` | Update an employee managed by the current Employer |
| GET | `/employer/projects` | Own assignments with project summaries |
| GET | `/employer/projects/:id` | Own detail, brief, private thread and work history |
| PATCH | `/employer/projects/:id/accept` | `{comment?}`; records Accepted then In Progress |
| PATCH | `/employer/projects/:id/reject` | `{reason,comment}`; both required |
| PATCH | `/employer/projects/:id/review` | `{comment}`; moves to Under Review and opens discussion |
| POST | `/employer/projects/:id/submit` | `{files:[fileId],notes}`; stores a new submission version |
| POST | `/employer/uploads` | One PDF, DOC or ZIP via multipart field `file`, 10 MB max |

A job requires `title,department,location,type,level,arrangement,salaryMin,salaryMax,description,deadline`. Optional `skills,questions,responsibilities,requirements,benefits` are string arrays. An interview scheduling update requires a future `interviewAt` and a valid `interviewLink`.

Team slots are `director-1` through `director-2` and `employee-1` through `employee-5`. A team update uses multipart fields `name`, `designation`, optional `department`, `email`, `phone`, `bio`, and optional file `photo`. JPEG, PNG and WebP images are limited to 5 MB. Send `removePhoto=true` without an image to remove the saved photo. Photos use the authenticated files endpoint.

Employee records accept `name,title,employeeCode,department,location,level,years,photo,email,phone,bio,skills,education,certifications,experience,projects,linkedin,github`. Only intended public contact details should be entered in the employee record.

## Director

| Method | Path | Body or behavior |
| --- | --- | --- |
| GET | `/director/dashboard` | Project counts, employer performance and hiring totals |
| GET | `/director/options` | Approved employers, clients, Directors and employee choices |
| GET, PUT | `/director/profile` | Own profile |
| GET, POST | `/director/projects` | List or create own projects |
| GET, PATCH | `/director/projects/:id` | View or replace editable project details |
| PATCH | `/director/projects/:id/lifecycle` | `{action:"cancel"|"reopen"|"reassign",reason,assignmentId?,employerId?,employeeIds?}` |
| PATCH | `/director/projects/:id/review` | `{assignmentId,action:"approve"|"changes"|"decline"|"complete",feedback?}` |
| POST | `/director/uploads` | PDF, DOC or ZIP project file via multipart field `file`, 10 MB max |
| POST | `/director/hiring-requests` | `{employerId,title,description}` |

A project body contains `title,description,department,skills?,priority,budget,startDate,deadline,clientId?,employerIds?,staffing?,teamIds?,attachments?,draft?,milestones?`. Each staffing entry uses `{employerId,employeeIds}`. IDs come from the selected employer’s `employees` list in `/director/options` or `/admin/options`. Posting requires at least one employee per Employer. Reassignment requires the assignment ID, destination Employer ID and destination employee IDs. Attachments contain uploaded file IDs. A milestone uses `{title,deadline,done?}`. Changes and declinations require feedback. Employer rejection reasons include Capacity constraints, Skills mismatch, Timeline conflict, Budget constraints and Other.

## Client

| Method | Path | Body or behavior |
| --- | --- | --- |
| GET | `/client/dashboard` | Project, ticket and invoice summary |
| GET, PUT | `/client/profile` | Own company profile |
| GET | `/client/projects` | Own linked, posted projects |
| GET | `/client/projects/:id` | Team, milestone data, documents, public-facing status history and approved deliveries |
| GET, POST | `/client/requests` | List or create with `{title,description,type,projectId?}` |
| GET | `/client/invoices` | Own invoice and payment states |

Company profiles accept `name,phone,photo,title,company,website,address,summary`. Request type is Service request, Support ticket or Project feedback. Project feedback requires an owned project ID.

## Administrator

| Method | Path | Body or behavior |
| --- | --- | --- |
| GET | `/admin/dashboard` | Users by role, application totals by month, project flow and hiring pipeline |
| GET, POST | `/admin/users` | Search by `q`, or create with `{name,email,phone?,role,password,approved?}` |
| PATCH, DELETE | `/admin/users/:id` | Change user fields, role, approval or block state; or delete |
| GET | `/admin/options` | Reference lists for admin forms |
| GET, POST | `/admin/jobs` | List or create with job fields plus `employerId` |
| GET, PUT, DELETE | `/admin/jobs/:id` | Review, edit or delete a posting |
| PATCH | `/admin/jobs/:id/approval` | `{approval:"Approved"|"Rejected",reason?}`; rejection requires a reason |
| PATCH | `/admin/jobs/:id/close` | `{open:false}` to close or `{open:true}` to reopen |
| GET, POST | `/admin/applications` | All applications or create with the candidate application fields plus `userId` |
| PATCH | `/admin/applications/:id/status` | Update an application using the Employer status fields |
| DELETE | `/admin/applications/:id` | Remove an application and its interviews and history |
| PATCH | `/admin/applications/:id/conversion` | `{approved, workEmail?}`; approval requires the public work email |
| GET | `/admin/candidates/:id/resumes` | Resume options for a Job Seeker |
| GET | `/admin/clients` | Client profiles; create or delete the associated account via `/admin/users` |
| PUT | `/admin/clients/:id` | Update a client profile |
| GET, POST | `/admin/projects` | All projects or create with project fields plus `directorId` |
| GET, PATCH, DELETE | `/admin/projects/:id` | View, edit or delete any project. Deletion hides the project and retains its audit records |
| PATCH | `/admin/projects/:id/review` | Director-review payload |
| PATCH | `/admin/projects/:id/lifecycle` | Director lifecycle payload |
| PATCH | `/admin/projects/:id/override` | `{assignmentId,status,reason}`; audited, with reassignment required after rejection or cancellation |
| POST | `/admin/uploads` | Same multipart upload as Director |
| GET, POST | `/admin/employees`, `/admin/services`, `/admin/posts`, `/admin/testimonials`, `/admin/invoices` | List or create a record |
| GET, PUT, DELETE | Same CRUD paths plus `/:id` | Detail, replace editable fields or delete |
| GET | `/admin/requests` | Service and support inbox |
| PATCH | `/admin/requests/:id` | `{status:"Open"|"In Progress"|"Resolved",response?}` |
| GET | `/admin/activity`, `/admin/contact`, `/admin/newsletter` | Activity, contact inquiries and subscriptions |
| GET, PUT | `/admin/settings` | `{companyName,contactEmail,linkedin?,github?}` |

Content payloads use `{name,slug,icon?,description,detail,capabilities?}` for services, `{title,slug,category,date,description,body?,icon?,published?}` for posts, and `{quote,name,role,published?}` for testimonials. Invoices use `{clientId,number,title,amount,dueDate,status}`.

## Shared authenticated routes

| Method | Path | Access and behavior |
| --- | --- | --- |
| POST | `/projects/:id/comments` | Project Director, assigned Employer or Admin. Body `{assignmentId,body}` |
| GET | `/files/:id` | File owner, authorized employer/project participant, linked Client for approved material, or Admin |
| GET | `/notifications` | Own notifications |
| PATCH | `/notifications/:id` | Mark an owned notification read |
| PATCH | `/notifications/read-all` | Mark all owned notifications read |
