import assert from 'node:assert/strict'
import { once } from 'node:events'
import { test } from 'node:test'

process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = ''
process.env.LOCAL_DB_DIR = 'memory'
process.env.SMTP_HOST = ''
process.env.COOKIE_SECURE = 'false'
process.env.COOKIE_SAME_SITE = 'lax'

const { app } = await import('../src/app.js')
const { closeDb,write } = await import('../src/db.js')
const { seed, demoPassword } = await import('../fixtures/legacy-demo.js')
const { initializeSiteData } = await import('../src/site-data.js')

test('Techniact REST workflows', async (t) => {
  t.mock.method(console,'info',() => {})
  await seed()
  const server = app.listen(0,'127.0.0.1')
  await once(server,'listening')
  const origin = 'http://127.0.0.1:' + server.address().port + '/api'
  t.after(async () => { await new Promise((resolve) => server.close(resolve));await closeDb() })

  async function call(path, { method = 'GET', body, session, cookie, status = 200 } = {}) {
    const headers = {}
    if (session) headers.Authorization = 'Bearer ' + session.accessToken
    if (cookie) headers.Cookie = cookie
    if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json'
    const response = await fetch(origin + path,{ method,headers,body:body instanceof FormData ? body : body && JSON.stringify(body) })
    const data = response.headers.get('content-type')?.includes('json') ? await response.json() : await response.arrayBuffer()
    assert.equal(response.status,status,method + ' ' + path + ' · ' + JSON.stringify(data))
    return { data,cookie:response.headers.getSetCookie()[0]?.split(';')[0] }
  }
  const login = async (name, role = name) => {
    const { data,cookie } = await call('/auth/login',{ method:'POST',body:{ email:name + '@nexatech.example',role,password:demoPassword } })
    return { ...data,cookie }
  }
  const patch = (path,session,body,status) => call(path,{ method:'PATCH',session,body,status })
  const post = (path,session,body,status) => call(path,{ method:'POST',session,body,status })
  const future = new Date(Date.now()+30*86400_000).toISOString().slice(0,10)
  const admin = await login('admin')
  const director = await login('director')
  const director2 = await login('director2','director')
  const employer = await login('employer')
  const employer2 = await login('employer2','employer')
  const seeker = await login('jobseeker')
  const client = await login('client')
  const client2 = await login('client2','client')

  await t.test('public visibility, role isolation and refresh rotation', async () => {
    assert.equal((await call('/employees')).data.total,24)
    assert.equal((await call('/jobs')).data.total,15)
    await call('/jobs/job-16',{ status:404 })
    await call('/admin/users',{ status:401 })
    await call('/admin/users',{ session:director,status:403 })
    for (const [role,session] of [['admin',admin],['director',director],['employer',employer],['jobseeker',seeker],['client',client]]) {
      assert.ok((await call('/' + role + '/dashboard',{ session })).data.counts)
    }
    const { data,cookie } = await call('/auth/refresh',{ method:'POST',cookie:client2.cookie })
    assert.notEqual(cookie,client2.cookie)
    assert.equal(data.user.role,'client')
    await call('/auth/refresh',{ method:'POST',cookie:client2.cookie,status:401 })
    await call('/auth/logout',{ method:'POST',cookie })
    await call('/client/dashboard',{ session:data,status:401 })
  })

  await t.test('Employer team details and photo permissions', async () => {
    const team = '/employer/profile/team'
    const slot = team + '/director-1'
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXioAAAAASUVORK5CYII=','base64')
    function profile(image) {
      const body = new FormData()
      body.append('name','Integration Test Director')
      body.append('designation','Technical Director')
      if (image) body.append('photo',new Blob([image],{ type:'image/png' }),'profile.png')
      return body
    }
    await call(team,{ session:client,status:403 })
    await call(team + '/director-3',{ method:'PUT',body:profile(),session:employer,status:400 })
    await call(slot,{ method:'PUT',body:profile('invalid image'),session:employer,status:400 })
    const saved = (await call(slot,{ method:'PUT',body:profile(png),session:employer })).data
    assert.equal(saved.designation,'Technical Director')
    assert.ok(saved.photo.id)
    assert.equal((await call(team,{ session:employer })).data['director-1'].name,saved.name)
    assert.deepEqual((await call(team,{ session:employer2 })).data,{})
    await call('/files/' + saved.photo.id,{ session:employer2,status:404 })
    assert.deepEqual(Buffer.from((await call('/files/' + saved.photo.id,{ session:employer })).data),png)
    const companyImage = new FormData()
    companyImage.append('photo',new Blob([png],{ type:'image/png' }),'company.png')
    const companyPhoto = (await call('/employer/profile/photo',{ method:'PUT',body:companyImage,session:employer })).data
    await call('/files/' + companyPhoto.id,{ session:employer2,status:404 })
    assert.deepEqual(Buffer.from((await call('/files/' + companyPhoto.id,{ session:employer })).data),png)
    await call('/employer/profile',{ method:'PUT',session:employer,body:{ name:'Employer profile name' } })
    assert.equal((await call('/employer/profile',{ session:employer })).data.companyPhoto.id,companyPhoto.id)
    assert.equal((await call(team,{ session:employer })).data['director-1'].photo.id,saved.photo.id)
    for (const key of ['director-2','employee-1','employee-2','employee-3','employee-4','employee-5']) {
      await call(team + '/' + key,{ method:'PUT',session:employer,body:profile() })
    }
    assert.equal(Object.keys((await call(team,{ session:employer })).data).length,7)
    const replaced = (await call(slot,{ method:'PUT',body:profile(png),session:employer })).data
    assert.equal(replaced.id,saved.id)
    await call('/files/' + saved.photo.id,{ session:employer,status:404 })
    await call(slot,{ method:'DELETE',session:employer })
    await call('/files/' + replaced.photo.id,{ session:employer,status:404 })
    await call('/employer/profile/photo',{ method:'DELETE',session:employer })
    await call('/files/' + companyPhoto.id,{ session:employer,status:404 })
  })

  await t.test('email verification, Director approval and one-use password reset', async () => {
    const email = 'verification@nexatech.example'
    const draft = { name:'Test Director',email,phone:'+1 202 555 0100',password:'IntegrationOnly123!',role:'director' }
    const { data:registration } = await post('/auth/register',null,draft)
    await post('/auth/login',null,draft,403)
    const token = registration.developmentToken
    assert.ok(token)
    await post('/auth/verify-email',null,{ token })
    await post('/auth/verify-email',null,{ token },400)
    await post('/auth/login',null,draft,403)
    const approved = (await call('/admin/users?q=verification',{ session:admin })).data[0]
    assert.equal(approved.approved,false)
    await patch('/admin/users/' + approved.id,director,{ approved:true },403)
    await patch('/admin/users/' + approved.id,admin,{ approved:true })
    const { data:session } = await post('/auth/login',null,draft)
    const { data:reset } = await post('/auth/forgot-password',null,{ email })
    const password = 'DifferentTestPass123!'
    await post('/auth/reset-password',null,{ token:reset.developmentToken,password })
    await post('/auth/reset-password',null,{ token:reset.developmentToken,password },400)
    await call('/auth/me',{ session,status:401 })
    assert.equal((await post('/auth/login',null,{ email,password,role:'director' })).data.user.role,'director')
  })

  await t.test('job approval, upload, duplicate prevention, status and withdrawal', async () => {
    const search = (await post('/jobseeker/saved-searches',seeker,{ name:'Integration openings',filters:{ q:'Test Integration Engineer' },alerts:true })).data
    const job = (await post('/employer/jobs',employer,{ title:'Test Integration Engineer',department:'Engineering',location:'Singapore',
      type:'Full-time',level:'Senior',arrangement:'Remote',salaryMin:100000,salaryMax:140000,description:'Build an integration platform.',deadline:future,skills:['TypeScript'] })).data
    await call('/jobs/' + job.id,{ status:404 })
    await patch('/admin/jobs/' + job.id + '/approval',admin,{ approval:'Approved' })
    assert.equal((await call('/jobs/' + job.id)).data.job.title,job.title)
    const note = (await call('/notifications',{ session:seeker })).data.find((item) => item.jobAlert && item.link === '/careers/' + job.id)
    assert.ok(note && !note.read)
    await patch('/notifications/' + note.id,employer,{},404)
    assert.equal((await patch('/notifications/' + note.id,seeker,{})).data.read,true)
    assert.equal((await patch('/jobseeker/saved-searches/' + search.id,seeker,{ alerts:false })).data.alerts,false)
    await call('/jobseeker/saved-searches/' + search.id,{ method:'DELETE',session:seeker })
    await post('/jobseeker/saved-jobs/' + job.id,seeker)
    await post('/jobseeker/saved-jobs/' + job.id,seeker)
    const savedJobs = (await call('/jobseeker/saved-jobs',{ session:seeker })).data
    assert.equal(savedJobs.filter((item) => item.jobId === job.id).length,1)
    await call('/jobseeker/saved-jobs/' + job.id,{ method:'DELETE',session:seeker })
    assert.ok(!(await call('/jobseeker/saved-jobs',{ session:seeker })).data.some((item) => item.jobId === job.id))

    const invalid = new FormData()
    invalid.append('file',new Blob(['bad payload']),'resume.pdf')
    await post('/jobseeker/resume',seeker,invalid,400)
    const multipart = new FormData()
    multipart.append('file',new Blob(['%PDF-1.7\nDemo résumé\n%%EOF']),'test-resume.pdf')
    const resume = (await post('/jobseeker/resume',seeker,multipart)).data
    const params = { jobId:job.id,resumeId:resume.id,coverLetter:'Hello from the test suite' }
    const app = (await post('/jobseeker/applications',seeker,params)).data
    await post('/jobseeker/applications',seeker,params,409)
    const secondSeeker = await login('jobseeker2','jobseeker')
    const secondResume = (await call('/jobseeker/resume',{ session:secondSeeker })).data[0]
    const withdrawn = (await post('/jobseeker/applications',secondSeeker,{ jobId:job.id,resumeId:secondResume.id })).data
    assert.equal((await patch('/jobseeker/applications/' + withdrawn.id + '/withdraw',secondSeeker,{})).data.status,'Withdrawn')
    await call('/files/' + resume.file.id,{ session:employer2,status:404 })
    assert.ok((await call('/files/' + resume.file.id,{ session:employer })).data.byteLength > 0)
    await patch('/employer/applications/' + app.id + '/status',employer2,{ status:'Under Review' },404)
    await patch('/employer/applications/' + app.id + '/status',employer,{ status:'Under Review',note:'Private reviewer note.' })
    await patch('/jobseeker/applications/' + app.id + '/withdraw',seeker,{},409)
    const ownApp = (await call('/jobseeker/applications',{ session:seeker })).data.find((row) => row.id === app.id)
    assert.equal(ownApp.status,'Under Review')
    assert.equal(Object.hasOwn(ownApp,'notes'),false)
    assert.equal((await call('/notifications',{ session:seeker })).data.some((note) => note.title === 'Application update'),true)
    const interviewAt = new Date(Date.now() + 86400_000).toISOString()
    const interviewLink = 'https://meet.example.test/interview'
    await patch('/employer/applications/' + app.id + '/status',employer,{ status:'Interview Scheduled',interviewAt,interviewLink })
    const scheduled = (await call('/jobseeker/applications',{ session:seeker })).data.find((row) => row.id === app.id)
    assert.equal(scheduled.status,'Interview Scheduled')
    assert.equal(scheduled.interviews[0].link,interviewLink)
    await patch('/employer/jobs/' + job.id + '/applications/bulk',employer,{ ids:[app.id],status:'Selected' })
    await post('/employer/applications/' + app.id + '/convert',employer)
    const workEmail = 'integration-employee@example.test'
    assert.equal((await patch('/admin/applications/' + app.id + '/conversion',admin,{ approved:true,workEmail })).data.conversionStatus,'Approved')
    const employee = (await call('/employees?q=avery')).data.items.find((row) => row.title === job.title)
    assert.ok(employee)
    assert.equal((await call('/employees/' + employee.id)).data.email,workEmail)
    await call('/admin/employees/' + employee.id,{ method:'DELETE',session:admin })
    await call('/employer/jobs/' + job.id,{ method:'DELETE',session:employer })
    await call('/jobs/' + job.id,{ status:404 })
    assert.ok((await call('/jobseeker/applications',{ session:seeker })).data.some((row) => row.id === app.id))
  })

  await t.test('client support and invoice access', async () => {
    const otherClient = await login('client2','client')
    const request = { title:'Check delivery documents',description:'Please confirm when the final notes will be available.',type:'Project feedback',projectId:'project-1' }
    await post('/client/requests',otherClient,request,404)
    const feedback = (await post('/client/requests',client,request)).data
    assert.equal(feedback.status,'Open')
    assert.ok((await call('/notifications',{ session:director })).data.some((item) => item.link === '/director/projects/project-1' && item.message === request.description))
    assert.ok((await call('/admin/requests',{ session:admin })).data.some((item) => item.id === feedback.id))
    const response = 'The notes will be available during handover.'
    await patch('/admin/requests/' + feedback.id,admin,{ status:'Resolved',response })
    assert.equal((await call('/client/requests',{ session:client })).data.find((item) => item.id === feedback.id).response,response)
    assert.ok(!(await call('/client/requests',{ session:otherClient })).data.some((item) => item.id === feedback.id))

    const invoiceBody = { clientId:client.user.id,number:'INV-TEST-2026',title:'Integration testing',amount:200,dueDate:future,status:'Open' }
    const invoice = (await post('/admin/invoices',admin,invoiceBody)).data
    assert.ok((await call('/client/invoices',{ session:client })).data.some((item) => item.id === invoice.id))
    assert.ok(!(await call('/client/invoices',{ session:otherClient })).data.some((item) => item.id === invoice.id))
    await call('/admin/invoices/' + invoice.id,{ method:'PUT',session:admin,body:{ ...invoiceBody,status:'Paid' } })
    assert.equal((await call('/client/invoices',{ session:client })).data.find((item) => item.id === invoice.id).status,'Paid')
  })

  await t.test('public inquiry, newsletter and Admin publishing', async () => {
    const email = 'inquiry@example.test'
    const message = { name:'Integration Contact',email,topic:'Technology consulting',message:'Tell us about your consulting services.' }
    await post('/contact',null,{ ...message,consent:false },400)
    await post('/contact',null,{ ...message,consent:true })
    await call('/admin/contact',{ status:401 })
    assert.ok((await call('/admin/contact',{ session:admin })).data.some((item) => item.email === email && item.message === message.message))
    await post('/newsletter',null,{ email })
    await post('/newsletter',null,{ email })
    assert.equal((await call('/admin/newsletter',{ session:admin })).data.filter((item) => item.email === email).length,1)

    const body = { slug:'integration-news',title:'Integration news',category:'Release',date:future,description:'A short update.',body:['Integration test content.'],published:false }
    const postRecord = (await post('/admin/posts',admin,body)).data
    assert.ok(!(await call('/content')).data.posts.some((item) => item.id === postRecord.id))
    await call('/admin/posts/' + postRecord.id,{ method:'PUT',session:admin,body:{ ...body,published:true } })
    assert.ok((await call('/content')).data.posts.some((item) => item.id === postRecord.id))
    await call('/admin/posts/' + postRecord.id,{ method:'DELETE',session:admin })
    assert.ok(!(await call('/content')).data.posts.some((item) => item.id === postRecord.id))
  })

  await t.test('director broadcast, scoped replies, rejection, reassignment and client delivery', async () => {
    const privateTeam = (await call('/employer/profile/team',{ session:employer })).data
    const employeeId = 'team:' + privateTeam['employee-1'].id
    const directorOptions = (await call('/director/options',{ session:director })).data
    const employerRoster = directorOptions.employers.find((item) => item.id === 'employer').employees
    assert.ok(employerRoster.some((item) => item.id === employeeId))
    assert.ok(employerRoster.every((item) => !Object.hasOwn(item,'email') && !Object.hasOwn(item,'photo')))
    const projectBody = { title:'Test Platform Migration',department:'Engineering',
      priority:'High',budget:75000,startDate:future,deadline:future,description:'Move integration workloads.',clientId:'client',
      employerIds:['employer','employer2'],teamIds:['employee-1'],milestones:[{ title:'Delivery',deadline:future,done:false }] }
    await post('/director/projects',director,projectBody,400)
    await post('/director/projects',director,{ ...projectBody,staffing:[{ employerId:'employer',employeeIds:['employee-2'] }] },400)
    const staffing = [{ employerId:'employer',employeeIds:[employeeId] },{ employerId:'employer2',employeeIds:['employee-2'] }]
    const created = (await post('/director/projects',director,{ ...projectBody,staffing,draft:true })).data
    const route = '/director/projects/' + created.id
    assert.deepEqual((await call(route,{ session:director })).data.staffing,staffing)
    await patch(route,director,projectBody)
    await call(route,{ session:director2,status:404 })
    const { assignments } = (await call(route,{ session:director })).data
    const item = assignments.find((row) => row.employerId === 'employer')
    const secondary = assignments.find((row) => row.employerId === 'employer2')
    assert.deepEqual(item.employees.map(({ id }) => id),[employeeId])
    assert.deepEqual(secondary.employees.map(({ id }) => id),['employee-2'])
    const assignment = '/employer/projects/' + item.id
    assert.deepEqual((await call(assignment,{ session:employer })).data.assignments.map((record) => record.employees[0].id),[employeeId])
    await patch(assignment + '/accept',employer2,{},404)
    await patch(assignment + '/reject',employer,{ comment:'Capacity unavailable.' },400)
    await patch(assignment + '/review',employer,{ comment:'Can we clarify integration dependencies?' })
    assert.equal((await call(assignment,{ session:employer })).data.status,'Under Review')
    assert.equal((await call('/employer/projects/' + secondary.id,{ session:employer2 })).data.comments.length,0)
    await patch(assignment + '/reject',employer,{ reason:'Capacity constraints',comment:'Capacity unavailable.' })
    await patch(assignment + '/accept',employer,{},409)
    await patch(route + '/lifecycle',director,{ action:'reassign',assignmentId:item.id,employerId:'employer',reason:'Confirmed capacity.' },400)
    await patch(route + '/lifecycle',director,{ action:'reassign',assignmentId:item.id,employerId:'employer',employeeIds:[employeeId],reason:'Confirmed capacity.' })
    await patch(assignment + '/accept',employer,{})
    const events = (await call(assignment,{ session:employer })).data.history.map((row) => row.status)
    assert.deepEqual(events.slice(-2),['Accepted','In Progress'])

    const attachment = new FormData()
    attachment.append('file',new Blob(['%PDF-1.7\nDelivery\n%%EOF']),'deliverable.pdf')
    const file = (await post('/employer/uploads',employer,attachment)).data
    await post(assignment + '/submit',employer,{ files:[file.id],notes:'First delivery.' })
    const clientRoute = '/client/projects/' + created.id
    assert.equal((await call(clientRoute,{ session:client })).data.submissions.length,0)
    await call('/files/' + file.id,{ session:client,status:404 })
    await patch(route + '/review',director,{ assignmentId:item.id,action:'changes',feedback:'Include operational notes.' })
    await post(assignment + '/submit',employer,{ files:[file.id],notes:'Operational notes added.' })
    await patch(route + '/review',director,{ assignmentId:item.id,action:'approve' })
    await patch(route + '/review',director,{ assignmentId:item.id,action:'complete' })
    const clientView = (await call(clientRoute,{ session:client })).data
    assert.equal(clientView.submissions[0].version,2)
    assert.equal(Object.hasOwn(clientView,'comments'),false)
    assert.equal(Object.hasOwn(clientView,'staffing'),false)
    assert.equal(Object.hasOwn(clientView,'assignments'),false)
    assert.ok((await call('/files/' + file.id,{ session:client })).data.byteLength > 0)
    await call(clientRoute,{ session:admin,status:403 })
    await call('/admin/projects/' + created.id,{ method:'DELETE',session:admin })
    await call(clientRoute,{ session:client,status:404 })
    await call('/files/' + file.id,{ session:client,status:404 })
  })

  await t.test('Admin assigns a named Employer and publishes a Careers opening', async () => {
    await call('/employer/profile',{ session:employer,method:'PUT',body:{ name:employer.user.name,company:'Integration Services' } })
    const adminOptions = (await call('/admin/options',{ session:admin })).data
    const hiringEmployer = adminOptions.employers.find((item) => item.id === employer.user.id)
    assert.equal(hiringEmployer.company,'Integration Services')
    assert.equal(hiringEmployer.email,employer.user.email)
    assert.ok((await call('/director/options',{ session:director })).data.employers.every((item) => !Object.hasOwn(item,'email')))
    const projectDetails = { title:'Admin project assignment',department:'Engineering',priority:'High',budget:10000,
      startDate:future,deadline:future,description:'Prepare a delivery plan.',directorId:director.user.id }
    await post('/admin/projects',admin,projectDetails,400)
    const assignedEmployee = hiringEmployer.employees.find((item) => item.id === 'employee-1')
    const created = (await post('/admin/projects',admin,{ ...projectDetails,employerIds:[hiringEmployer.id],staffing:[{ employerId:hiringEmployer.id,employeeIds:[assignedEmployee.id] }] })).data
    const projectRoute = '/admin/projects/' + created.id
    const dashboard = (await call('/admin/dashboard',{ session:admin })).data
    assert.deepEqual(dashboard.flow.projects.find((item) => item.id === created.id).employers,[{
      id:hiringEmployer.id,name:hiringEmployer.name,company:hiringEmployer.company,status:'Posted',employees:[assignedEmployee],
    }])
    const { assignments } = (await call(projectRoute,{ session:admin })).data
    await patch(projectRoute + '/lifecycle',admin,{ action:'reassign',assignmentId:assignments[0].id,employerId:employer2.user.id,employeeIds:['employee-2'],reason:'Transfer the assignment.' })
    const reassigned = (await call('/admin/projects',{ session:admin })).data.find((item) => item.id === created.id)
    assert.deepEqual(reassigned.employers.map((item) => item.id),[employer2.user.id])
    await patch(projectRoute,admin,{ ...projectDetails,employerIds:[employer2.user.id] })

    const jobDetails = { title:'Admin Careers opening',department:'Engineering',location:'Singapore',type:'Full-time',
      level:'Senior',arrangement:'Remote',salaryMin:100000,salaryMax:140000,deadline:future,description:'Build tooling for integrations.' }
    await post('/admin/jobs',admin,jobDetails,400)
    const job = (await post('/admin/jobs',admin,{ ...jobDetails,employerId:hiringEmployer.id })).data
    const jobRoute = '/admin/jobs/' + job.id
    assert.equal((await call(jobRoute,{ session:admin })).data.careersStatus,'Hidden')
    await call('/jobs/' + job.id,{ status:404 })
    await patch(jobRoute + '/approval',admin,{ approval:'Approved' })
    assert.equal((await call(jobRoute,{ session:admin })).data.careersStatus,'Live')
    assert.equal((await call('/employer/jobs/' + job.id,{ session:employer })).data.careersStatus,'Live')
    assert.ok((await call('/jobs?q=Admin%20Careers%20opening')).data.items.some((item) => item.id === job.id))
    await patch(jobRoute + '/close',admin,{ open:false })
    assert.equal((await call(jobRoute,{ session:admin })).data.careersStatus,'Closed')
    await call('/jobs/' + job.id,{ status:404 })
  })
  await t.test('startup removes legacy demo data and preserves independently added records', async () => {
    await write(async (db) => {
      await db.put('blog_posts',{ id:'real-article',slug:'real-article',title:'Operator article',published:true,date:future })
      await db.put('contact_messages',{ id:'real-contact',name:'Operator contact' })
      await initializeSiteData(db)
      await initializeSiteData(db)
      assert.equal((await db.list('users',{ email:'verification@nexatech.example' })).length,1)
      assert.ok(await db.get('contact_messages','real-contact'))
      assert.equal((await db.list('invoices')).length,0)
      assert.equal((await db.list('projects')).length,0)
      assert.equal(await db.get('settings','demo-seed-v1'),undefined)
    })
    assert.equal((await call('/employees')).data.total,0)
    assert.equal((await call('/jobs')).data.total,0)
    const content = (await call('/content')).data
    assert.equal(content.settings.companyName,'Techniact')
    assert.equal(content.settings.contactEmail,'')
    assert.deepEqual(content.posts.map((item) => item.id),['real-article'])
    assert.deepEqual(content.testimonials,[])
    await call('/auth/me',{ session:admin,status:401 })
  })
})
