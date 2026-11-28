import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

export default function Charts({ datasets }) {
  return <div className="content-grid">{datasets.map(([title,data]) => <section className="panel" key={title}><h2>{title}</h2><div role="img" aria-label={title + '. ' + data.map(({ label,value }) => label + ' ' + value).join(', ')} className="chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ left:-26,right:5,bottom:16 }}><CartesianGrid vertical={false} stroke="#e3eaf6" /><XAxis dataKey="label" tick={{ fontSize:10 }} interval={0} angle={-18} textAnchor="end" height={43} /><YAxis allowDecimals={false} tick={{ fontSize:11 }} /><Tooltip /><Bar dataKey="value" fill="#2863df" radius={[4,4,0,0]} /></BarChart></ResponsiveContainer></div></section>)}</div>
}
