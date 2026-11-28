import { useSearchParams } from 'react-router-dom'
import { api, useApi } from '../api.js'
import { Button, dateLabel, Field, money, Option, Status, useAction } from '../ui.jsx'
import { FormFields, FormPanel, toOptions } from './Forms.jsx'
import { Load, PortalTitle, Table } from './Layout.jsx'

export function Invoices() {
  const invoices = useApi('/client/invoices',[])
  return <div className="spacing"><PortalTitle title="Invoices">Review invoices and payment status for your account.</PortalTitle><Load source={invoices} emptyTitle="No invoices yet">{(rows) => <Table rows={rows} columns={[
    ['Invoice','number'],['Description','title'],['Amount',(row) => money(row.amount)],['Due',(row) => dateLabel(row.dueDate)],['Payment state',(row) => <Status>{row.status}</Status>],
  ]} />}</Load></div>
}
export function Requests() {
  const [params] = useSearchParams()
  const id = params.get('project') || ''
  const requests = useApi('/client/requests',[])
  const projects = useApi('/client/projects',[])
  const action = useAction()
  return <div className="spacing"><PortalTitle title="Service Requests & Support">Open a request, share feedback, or track a response from Techniact.</PortalTitle>
    <FormPanel key={id} title="New request" submit="Submit request" action={action} onSubmit={(body,form) => action.run(async () => { await api.post('/client/requests',body);form.reset();requests.reload() },'Request submitted.')}>
      <div className="form-grid"><Field label="Request type"><Option name="type" defaultValue={id ? 'Project feedback' : 'Service request'} empty={false} values={['Service request','Support ticket','Project feedback']} required /></Field><Field label="Related project"><Option name="projectId" empty="No linked project" key={projects.value.length + id} defaultValue={id} values={toOptions(projects.value)} /></Field></div>
      <FormFields fields={[[ 'title','Subject' ],['description','Description','textarea',{ max:5000 }]]} />
    </FormPanel>
    <Load source={requests} emptyTitle="No requests submitted">{(rows) => rows.map((item) => <article key={item.id} className="panel spacing"><div className="inline spread"><h2>{item.title}</h2><Status>{item.status}</Status></div><p>{item.type} · {dateLabel(item.createdAt)}</p><p className="whitespace-pre-wrap">{item.description}</p>{item.response && <p>Reply · {item.response}</p>}</article>)}</Load>
  </div>
}
