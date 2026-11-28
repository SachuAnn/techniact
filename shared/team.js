export const employerTeamGroups = [
  { label:'Directors', slots:['director-1','director-2'] },
  { label:'Employees', slots:['employee-1','employee-2','employee-3','employee-4','employee-5'] },
]

export const employerTeamSlots = employerTeamGroups.flatMap(({ slots }) => slots)
export const teamEmployeeSlots = employerTeamGroups.find(({ label }) => label === 'Employees').slots
export const teamMemberId = (member,slot) => member.id || 'legacy-' + slot
