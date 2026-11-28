import bcrypt from 'bcryptjs'
import { arrangements, departments, jobTypes, levels, locations, services } from '../../shared/content.js'
import { write } from '../src/db.js'
import { posts, testimonials } from '../src/legacy-content.js'
import { roleProfiles } from '../src/auth.js'
import { statuses } from '../src/schemas.js'

export const demoPassword = 'NexaTechDemo2026!'
const at = (offset) => new Date(Date.now() + offset*86400_000).toISOString().slice(0,10)
const when = (offset) => new Date(Date.now() + offset*86400_000).toISOString()
function samplePdf() {
  const stream = 'BT /F1 18 Tf 65 700 Td (NexaTech Solutions - Demonstration File) Tj ET\n'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + 'endstream',
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = []
  for (const [i,body] of objects.entries()) {
    offsets.push(pdf.length)
    pdf += (i+1) + ' 0 obj\n' + body + '\nendobj\n'
  }
  const xref = pdf.length
  pdf += 'xref\n0 ' + (offsets.length+1) + '\n0000000000 65535 f \n'
  for (const offset of offsets) pdf += String(offset).padStart(10,'0') + ' 00000 n \n'
  pdf += 'trailer\n<< /Size ' + (offsets.length+1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n'
  return Buffer.from(pdf,'ascii')
}
export async function baseContent(db) {
  for (const [order, item] of services.entries()) await db.put('services',{ ...item, id:item.slug, order })
  for (const item of posts) await db.put('blog_posts',{ ...item, id:item.slug, published:true })
  for (const [order,item] of testimonials.entries()) await db.put('testimonials',{ ...item, id:'testimonial-' + order, published:true })
  await db.put('settings',{ id:'site',companyName:'NexaTech Solutions',contactEmail:'hello@nexatech.example',linkedin:'',github:'' })
}
export async function seed() {
  const passwordHash = await bcrypt.hash(demoPassword,12)
  return write(async (db) => {
    if (await db.get('settings','demo-seed-v1')) return false
    await baseContent(db)
    const people = [
      ['admin','Taylor Morgan'],['director','Maya Raman'],['director2','Theo Wallace'],
      ['employer','Jordan Park'],['employer2','Inez Clarke'],['client','Alex Rivera'],['client2','Camille Roy'],
      ['jobseeker','Avery Johnson'],['jobseeker2','Noah Shah'],['jobseeker3','Samira Ali'],
      ['jobseeker4','Lucas Kim'],['jobseeker5','Mina Diallo'],['jobseeker6','Isabel Chen'],
      ['jobseeker7','Elliot Hughes'],['jobseeker8','Reese Martin'],['jobseeker9','Rina Kapoor'],['jobseeker10','Zara Quinn'],
    ]
    for (const [i,[id,name]] of people.entries()) {
      const role = id.replace(/\d+$/,'')
      const email = id + '@nexatech.example'
      await db.put('users',{ id,name,email,role,passwordHash,approved:true,verified:true,blocked:false,phone:'+1 202 555 ' + (100+i),emailNotifications:true })
      if (roleProfiles[role]) await db.put(roleProfiles[role],{ id,userId:id,name,email,phone:'+1 202 555 ' + (100+i),
        company:role === 'client' ? (id === 'client' ? 'Meridian Financial' : 'Northstar Systems') : role === 'employer' ? 'NexaTech Delivery' : '',
        ...(role === 'jobseeker' ? { headline:'Software and systems specialist',skills:['TypeScript','React','PostgreSQL'],preferredLocation:locations[0],expectedSalary:95000,
          summary:'I build and support tools that improve the way teams work.',education:['BSc, Computer Science'],certifications:['AWS Cloud Practitioner'],languages:['English'],
          experience:[{ title:'Software Developer',company:'Arcwell Labs',period:'2023–present',description:'Built reporting and integration services.' }] } : {}),
      })
    }
    const names = ['Anika Sharma','Daniel Okafor','Mei Tan','Oliver Bennett','Priya Menon','Hana Suzuki','Amir Haddad','Celeste Dubois','Liam O’Connor','Valentina Costa','Ethan Miller','Leila Hassan','Arjun Nair','Aaliyah Johnson','Santiago Ruiz','Nadia Petrova','Grace Wilson','Min-jun Lee','Eva Schneider','Gabriel Silva','Niamh Walsh','Aidan Brooks','Nora Ibrahim','Jules Laurent']
    const titles = ['Digital Engineering Lead','Cloud Architect','Data Scientist','Security Engineer','Strategy Consultant','Talent Partner','Frontend Engineer','Site Reliability Engineer','Analytics Engineer','Security Analyst','Delivery Manager','Recruitment Lead']
    const skillSets = [['React','TypeScript','Accessibility'],['AWS','Terraform','Kubernetes'],['Python','SQL','Machine Learning'],['Identity','Incident Response','Risk Assessment'],['Change Management','Product Strategy','Operations'],['Talent Strategy','Recruitment','Coaching']]
    for (const [i,name] of names.entries()) {
      const department = departments[i % departments.length]
      const title = titles[i % titles.length]
      await db.put('employees',{ id:'employee-' + (i+1), name,title,department,location:locations[i % locations.length],employeeCode:'NX-' + (1001+i),
        level:levels[(i+2) % levels.length],years:2+(i*3)%17,photo:'',email:'employee.' + (i+1) + '@nexatech.example',phone:'+1 202 555 ' + (200+i),
        bio:name.split(' ')[0] + ' works in ' + department + ' at NexaTech Solutions. Their work includes helping teams translate complex requirements into dependable systems and repeatable delivery practices.',
        skills:skillSets[i % skillSets.length],education:['Bachelor’s degree, ' + (i % 3 === 0 ? 'Computer Science' : 'Information Systems')],
        certifications:[['AWS Solutions Architect','Professional Scrum Master','Microsoft Azure Fundamentals','CompTIA Security+'][i % 4]],
        experience:[{ title,company:'NexaTech Solutions',period:'2022–present',description:'Leads delivery and collaborates with client and engineering teams.' },{ title:'Technology Specialist',company:'Arcwell Labs',period:'2019–2022',description:'Developed tools and supported platform improvements.' }],
        projects:['Service operations modernization','Digital platform delivery'],linkedin:'',github:'',managedBy:i%2 ? 'employer2' : 'employer',
      })
    }
    const jobs = ['Senior Frontend Engineer','Cloud Solutions Architect','Data Engineer','Cybersecurity Analyst','Technology Consultant','Talent Acquisition Partner','Full Stack Engineer','DevOps Specialist','Machine Learning Engineer','Cloud Security Consultant','Delivery Manager','People Operations Associate','Backend Developer','Site Reliability Engineer','Business Intelligence Analyst','Platform Engineering Intern','Principal Security Engineer']
    for (const [i,title] of jobs.entries()) {
      const skills = skillSets[i%skillSets.length]
      const id = 'job-' + (i+1)
      const questions = ['Tell us about a project where you used ' + skills[0] + '.']
      await db.put('jobs',{ id,title,department:departments[i%departments.length],location:locations[i%locations.length],type:i === 15 ? 'Internship' : jobTypes[i%7 === 0 ? 2 : 0],
        level:levels[(i+2)%levels.length],arrangement:arrangements[i%arrangements.length],salaryMin:75000 + 4500*i,salaryMax:105000 + 6500*i,skills,
        description:'Join a cross-functional team delivering practical technology for organizations with complex operating needs. You’ll partner with design, engineering, and client teams to turn goals into dependable outcomes.',
        responsibilities:['Own a clear part of delivery from planning through iteration.','Work with colleagues and clients to make tradeoffs and progress visible.','Share knowledge through reviews, documentation and mentoring.'],
        requirements:['Hands-on experience with ' + skills[0] + '.','Ability to explain decisions to technical and nontechnical teammates.','Experience working on cross-functional projects.'],
        benefits:['Learning and development budget','Flexible working arrangements','Health and wellbeing support'],deadline:at(20+i*3),createdAt:when(-i-3),
        employerId:i%4 === 3 ? 'employer2' : 'employer',approval:i === 15 ? 'Pending' : i === 16 ? 'Rejected' : 'Approved',open:true,questions })
      await db.put('screening_questions',{ jobId:id,label:questions[0],position:0 })
    }
    const doc = samplePdf()
    async function sampleFile(id,name,owner,scope) {
      await db.query('INSERT INTO files(id,bytes,name,mime,owner_id,scope) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(id) DO NOTHING',[id,doc,name,'application/pdf',owner,scope])
      return { id,name,mime:'application/pdf',size:doc.length }
    }
    for (let i=0;i<10;i++) {
      const [userId,name] = people[i+7]
      const file = await sampleFile('resume-file-' + i,name.replaceAll(' ','-') + '-Resume.pdf',userId,'resume')
      const resumeId = 'resume-' + i
      await db.put('resumes',{ id:resumeId,userId,version:1,file })
      for (let j=0;j<2;j++) {
        const job = await db.get('jobs','job-' + ((i + j*5 + 1)%15 + 1))
        const status = statuses[(i*2+j)%6]
        const id = 'application-' + i + '-' + j
        const createdAt = when(-7-i*7-j)
        await db.put('applications',{ id,userId,jobId:job.id,jobTitle:job.title,name,email:userId + '@nexatech.example',resumeId,resumeFile:file,
          coverLetter:'I’d like to bring my experience building reliable tools to this team.',expectedSalary:job.salaryMin,noticePeriod:'30 days',availability:at(25),answers:[],status,createdAt,
          ...(status !== 'Applied' ? { reviewedAt:when(-3),feedback:status === 'Shortlisted' ? 'Your platform experience aligns with the role.' : '' } : {}) })
        await db.put('application_status_history',{ applicationId:id,actorId:userId,actorName:name,status:'Applied',createdAt })
        if (status !== 'Applied') await db.put('application_status_history',{ applicationId:id,actorId:job.employerId,actorName:'Recruitment team',status,createdAt:when(-2) })
        if (status === 'Interview Scheduled') await db.put('interviews',{ applicationId:id,at:when(5),link:'https://meet.example.com/nexatech-demo' })
      }
    }
    await db.put('saved_jobs',{ userId:'jobseeker',jobId:'job-1' })
    await db.put('saved_jobs',{ userId:'jobseeker',jobId:'job-7' })
    const projectNames = ['Meridian Cloud Foundation','Veridian Data Platform','Customer Portal Accessibility','Northstar Fulfillment Analytics','Security Posture Review']
    const projectStates = ['In Progress','Under Review','Posted','Completed','Rejected']
    for (const [i,title] of projectNames.entries()) {
      const id = 'project-' + (i+1)
      const directorId = i === 3 ? 'director2' : 'director'
      const employerId = i === 2 ? 'employer2' : 'employer'
      const director = await db.get('users',directorId)
      const employer = await db.get('users',employerId)
      const clientId = i > 2 ? 'client2' : 'client'
      const status = projectStates[i]
      const assignmentId = 'assignment-' + (i+1)
      const active = ['In Progress','Completed'].includes(status)
      const brief = await sampleFile('brief-' + i,'Project-brief.pdf',directorId,'project')
      await db.put('projects',{ id,title,directorId,directorName:director.name,clientId,employerIds:[employerId],teamIds:['employee-' + (i+1),'employee-' + (i+6)],
        priority:['High','Medium','Low','Medium','Critical'][i],department:departments[i],skills:skillSets[i],budget:25000+i*16000,
        startDate:at(-12),deadline:at(12 + i*4),draft:false,cancelled:false,attachments:[brief],
        description:'Deliver a phased improvement plan and a working implementation for the ' + title.toLowerCase() + ' initiative. Include acceptance criteria, operational documentation, and a stakeholder walkthrough.' })
      const done = status === 'Completed'
      const submissionId = done ? 'submission-4' : undefined
      await db.put('project_assignments',{ id:assignmentId,projectId:id,directorId,employerId,employerName:employer.name,status,
        priority:['High','Medium','Low','Medium','Critical'][i],deadline:at(12+i*4),
        ...(active ? { acceptedAt:when(-11) } : {}),...(done ? { submittedAt:when(-5),submissionId,approvedSubmissionId:submissionId } : {}),
        ...(status === 'Rejected' ? { rejectionReason:'Capacity constraints',rejectionComment:'The required team is committed this quarter.' } : {}) })
      if (done) {
        const file = await sampleFile('delivery-4','Delivery-summary.pdf',employerId,'project')
        await db.put('project_submissions',{ id:submissionId,assignmentId,files:[file],notes:'Delivery documentation and implementation walkthrough.',version:1 })
      }
      for (const [position,milestone] of ['Discovery and design','Implementation','Handover'].entries()) {
        await db.put('milestones',{ projectId:id,title:milestone,position,deadline:at((position-1)*8+i),done:done || (active && position === 0) })
      }
      const events = ['Posted',...(active ? ['Accepted','In Progress'] : status === 'Posted' ? [] : [status]),...(done ? ['Submitted for Review','Approved','Completed'] : [])]
      for (const [j,event] of events.entries()) {
        await db.put('project_status_history',{ projectId:id,assignmentId,actorId:j === 0 || j>3 ? directorId : employerId,actorName:j === 0 || j>3 ? director.name : employer.name,status:event,comment:j === 0 ? 'Project brief published.' : '',createdAt:when(-12+j) })
      }
      await db.put('project_comments',{ projectId:id,assignmentId,actorId:directorId,actorName:director.name,body:'Please use this thread to raise questions about scope or dependencies.',createdAt:when(-11) })
      if (status === 'Under Review') await db.put('project_comments',{ projectId:id,assignmentId,actorId:employerId,actorName:employer.name,body:'Can we confirm access to the staging data before we commit to the schedule?',createdAt:when(-9) })
    }
    for (let i=0;i<4;i++) {
      const clientId = i%2 ? 'client2' : 'client'
      await db.put('invoices',{ id:'invoice-' + i,clientId,number:'NX-INV-10' + (i+1),title:projectNames[i],amount:14000+i*3800,dueDate:at(12-i*4),status:i === 0 ? 'Paid' : 'Open' })
    }
    await db.put('service_requests',{ clientId:'client',title:'Request access for our reporting lead',description:'Please confirm how to invite a new stakeholder to the quarterly project review.',type:'Support ticket',projectId:'project-1',status:'In Progress' })
    await db.put('notifications',{ userId:'jobseeker',title:'Welcome to NexaTech Careers',message:'Complete your profile to get more relevant job recommendations.',link:'/jobseeker/profile',read:false,emailPending:false })
    await db.put('settings',{ id:'demo-seed-v1',seeded:true })
    return true
  })
}
