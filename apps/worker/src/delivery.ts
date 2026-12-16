// Isolated delivery policy for the provider probe. No real transport is configured.
type Destination =
  | {channel:'email', verified:boolean, suppressed:boolean, address:string}
  | {channel:'push', device:string}
interface Eligibility {
  member:boolean
  enabled:boolean
  destination:Destination
}

export async function deliver(eventId:string, lookup:()=>Promise<Eligibility>,
  submit:(channel:'email'|'push', target:string, payload:Record<string,string>)=>Promise<number>) {
  const {member,enabled,destination:d}=await lookup()
  if (!member || !enabled) return 'suppressed'
  if (d.channel==='email' && (!d.verified || d.suppressed)) return 'suppressed'
  const target=d.channel==='email'?d.address:d.device
  const payload={eventId,title:'Rota update',message:'Open Rota to view changes.'}
  try {
    const status=await submit(d.channel,target,payload)
    if (status>=200 && status<300) return 'accepted'
    if (status===429 || status>=500) return 'retry'
    return 'failed'
  } catch {return 'unknown'}
}
