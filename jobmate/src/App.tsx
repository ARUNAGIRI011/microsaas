import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import AuthScreen from './components/AuthScreen';
import { supabase } from './lib/supabase';
import { apiRequest, uploadFile } from './lib/api';
import {
  Activity, ArrowUpRight, Bell, BriefcaseBusiness, CalendarDays, Check,
  ChevronDown, CircleHelp, FileCheck2, FileText, Filter, Gauge, LayoutDashboard,
  Plus, Search, Sparkles, Target, Trash2, Upload, X, CreditCard, LogOut, Users, UserPlus
} from 'lucide-react';

type Stage = 'Saved' | 'Preparing' | 'Applied' | 'Assessment' | 'Interview' | 'Offer' | 'Rejected' | 'Withdrawn';
type Job = { id: string; company: string; role: string; location: string; source: string; url: string; stage: Stage; appliedAt: string; followUp: string; notes: string };
type Resume = { name: string; email: string; phone: string; city: string; headline: string; summary: string; skills: string; experience: string; education: string; projects: string; certifications: string };
const stages: Stage[] = ['Saved','Preparing','Applied','Assessment','Interview','Offer','Rejected','Withdrawn'];
const blankResume: Resume = { name:'Your Name', email:'you@example.com', phone:'+91 90000 00000', city:'Chennai, Tamil Nadu', headline:'Software Engineer | Java | Cloud', summary:'Write a concise 2–3 line professional summary focused on your real experience and strengths.', skills:'Java, Spring Boot, REST APIs, SQL, Linux, AWS, Azure, Git', experience:'Software Engineer — Company Name (2024–Present)\n• Built and maintained REST APIs using Java and Spring Boot.\n• Improved reliability by investigating production issues and documenting fixes.', education:'B.E. Computer Science — College Name (2020–2024)', projects:'Cloud Migration Automation\n• Automated repeatable migration checks using scripts and REST APIs.', certifications:'Microsoft Azure Fundamentals (AZ-900)' };
const keywords = (text: string) => Array.from(new Set((text.toLowerCase().match(/[a-z][a-z0-9+#.-]{1,}/g) || []).filter(w => !['with','and','the','for','from','you','your','will','have','are','our','this','that','years','year','work','role','job','team','good','strong','ability','skills','experience','knowledge'].includes(w))));
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

type Workspace = { id: string; name: string; slug: string; workspace_type: 'personal' | 'career_center'; role: 'owner' | 'admin' | 'counsellor' | 'member' };

export default function App() {
  const [session,setSession] = useState<Session | null>(null);
  const [authReady,setAuthReady] = useState(false);
  const [workspace,setWorkspace] = useState<Workspace | null>(null);
  const [bootError,setBootError] = useState('');

  useEffect(() => {
    if (!supabase) { setAuthReady(true); return; }
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) { setSession(data.session); setAuthReady(true); }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event,nextSession) => {
      setSession(nextSession);
      if (!nextSession) setWorkspace(null);
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!session) { setWorkspace(null); setBootError(''); return; }
    let active = true;
    apiRequest<{ workspace: Workspace }>('/bootstrap', session.access_token, { method: 'POST' })
      .then(result => { if (active) { setWorkspace(result.workspace); setBootError(''); } })
      .catch(error => { if (active) setBootError(error instanceof Error ? error.message : 'Could not prepare your workspace.'); });
    return () => { active = false; };
  }, [session?.access_token]);

  if (!authReady) return <div className="auth-loading">Preparing JobMate…</div>;
  if (!session) return <AuthScreen/>;
  if (bootError) return <div className="auth-loading"><p>{bootError}</p><button className="secondary" onClick={() => supabase?.auth.signOut()}>Sign out</button></div>;
  if (!workspace) return <div className="auth-loading">Creating your secure workspace…</div>;

  return <JobMateWorkspace accessToken={session.access_token} workspace={workspace} onWorkspaceChange={setWorkspace} onSignOut={() => supabase?.auth.signOut()}/>;
}

function JobMateWorkspace({ accessToken, workspace, onWorkspaceChange, onSignOut }: { accessToken: string; workspace: Workspace; onWorkspaceChange: (workspace: Workspace) => void; onSignOut: () => void }) {
  const [activeWorkspace,setActiveWorkspace] = useState<Workspace>(workspace);
  const [workspaces,setWorkspaces] = useState<Workspace[]>([workspace]);
  const [tab,setTab] = useState<'overview'|'resume'|'applications'|'workflows'|'billing'|'team'>('overview');
  const [jobs,setJobs] = useState<Job[]>([]);
  const [resume,setResume] = useState<Resume>(blankResume);
  const [dataReady,setDataReady] = useState(false);
  const [subscription,setSubscription] = useState<{status:string;plan_code:string;quantity?:number;cancel_at_period_end?:boolean}>({status:'free',plan_code:'free'});
  const [billingBusy,setBillingBusy] = useState(false);
  const [resumeFileUploaded,setResumeFileUploaded] = useState(false);
  const [resumeFileName,setResumeFileName] = useState<string | null>(null);
  const [fileBusy,setFileBusy] = useState(false);
  const [members,setMembers] = useState<Array<{userId:string;email:string;fullName:string;role:string}>>([]);
  const [inviteEmail,setInviteEmail] = useState('');
  const [inviteRole,setInviteRole] = useState<'admin'|'counsellor'|'member'>('member');
  const [teamBusy,setTeamBusy] = useState(false);
  useEffect(() => { setActiveWorkspace(workspace); }, [workspace.id]);
  useEffect(() => {
    apiRequest<{workspaces: Workspace[]}>('/workspaces', accessToken)
      .then(result => setWorkspaces(result.workspaces))
      .catch(error => setNotice(error instanceof Error ? error.message : 'Could not load workspaces'));
  }, [accessToken]);
  const [query,setQuery] = useState('');
  const [filter,setFilter] = useState('All');
  const [showAdd,setShowAdd] = useState(false);
  const [jobForm,setJobForm] = useState({company:'',role:'',location:'',source:'Company website',url:'',followUp:'',notes:''});
  const [jd,setJd] = useState('');
  const [notice,setNotice] = useState('');
  const [language,setLanguage] = useState('English');
  useEffect(() => {
    if (activeWorkspace.workspace_type !== 'career_center') { setMembers([]); return; }
    apiRequest<{members: Array<{userId:string;email:string;fullName:string;role:string}>}>('/workspaces/members', accessToken, { workspaceId: activeWorkspace.id })
      .then(result => setMembers(result.members))
      .catch(error => setNotice(error instanceof Error ? error.message : 'Could not load team members'));
  }, [accessToken, activeWorkspace.id, activeWorkspace.workspace_type]);

  useEffect(() => {
    let active = true;
    setDataReady(false);
    Promise.all([
      apiRequest<{ applications: Job[] }>('/applications', accessToken, { workspaceId: activeWorkspace.id }),
      apiRequest<{ resume: Resume | null; fileUploaded?: boolean; fileName?: string | null }>('/resume', accessToken, { workspaceId: activeWorkspace.id }),
      apiRequest<{ subscription: { status: string; plan_code: string; quantity?: number; cancel_at_period_end?: boolean } }>('/billing/subscription', accessToken, { workspaceId: activeWorkspace.id })
    ]).then(([applicationData,resumeData,billingData]) => {
      if (!active) return;
      setJobs(applicationData.applications);
      if (resumeData.resume) setResume(resumeData.resume);
      setResumeFileUploaded(Boolean(resumeData.fileUploaded));
      setResumeFileName(resumeData.fileName ?? null);
      setSubscription(billingData.subscription);
    }).catch(error => {
      if (active) setNotice(error instanceof Error ? error.message : 'Could not load workspace data');
    }).finally(() => { if (active) setDataReady(true); });
    return () => { active = false; };
  }, [accessToken, activeWorkspace.id]);

  useEffect(() => {
    if (!dataReady) return;
    const timer = window.setTimeout(() => {
      apiRequest('/resume', accessToken, { method: 'PUT', workspaceId: activeWorkspace.id, body: resume })
        .catch(error => setNotice(error instanceof Error ? error.message : 'Resume could not be saved'));
    }, 800);
    return () => window.clearTimeout(timer);
  }, [resume, dataReady, accessToken, activeWorkspace.id]);
  useEffect(()=>{ if(!notice) return; const t=window.setTimeout(()=>setNotice(''),2600); return ()=>window.clearTimeout(t); },[notice]);

  const dueJobs = jobs.filter(j=>j.followUp && j.followUp <= today() && !['Rejected','Withdrawn','Offer'].includes(j.stage));
  const active = jobs.filter(j=>!['Rejected','Withdrawn','Offer'].includes(j.stage)).length;
  const matched = useMemo(()=>{ const terms=keywords(jd); const cv=keywords([resume.headline,resume.summary,resume.skills,resume.experience,resume.projects].join(' ')); return {terms,found:terms.filter(t=>cv.includes(t)),missing:terms.filter(t=>!cv.includes(t))}; },[jd,resume]);
  const atsChecks = [
    {label:'Contact details are present',ok:!!(resume.name && resume.email && resume.phone)},
    {label:'Professional summary is present',ok:resume.summary.trim().length>35},
    {label:'Skills section is present',ok:resume.skills.trim().length>5},
    {label:'Experience or project details are present',ok:resume.experience.trim().length>10 || resume.projects.trim().length>10},
    {label:'Education section is present',ok:resume.education.trim().length>5},
    {label:'Single-column, text-first layout',ok:true}
  ];
  const score = Math.round(atsChecks.filter(c=>c.ok).length/atsChecks.length*100);
  const filteredJobs = jobs.filter(j=>(filter==='All'||j.stage===filter) && (j.company+' '+j.role+' '+j.location).toLowerCase().includes(query.toLowerCase()));

  function updateResume(key:keyof Resume,value:string){ setResume(prev=>({...prev,[key]:value})); }
  async function addJob(e:FormEvent){
    e.preventDefault();
    if(!jobForm.company.trim()||!jobForm.role.trim()) return;
    try {
      const result = await apiRequest<{ application: Job }>('/applications', accessToken, { method: 'POST', workspaceId: activeWorkspace.id, body: jobForm });
      setJobs(prev=>[result.application,...prev]);
      setJobForm({company:'',role:'',location:'',source:'Company website',url:'',followUp:'',notes:''});
      setShowAdd(false);
      setNotice('Job added to your secure workspace');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not save application'); }
  }
  async function updateStage(id:string,stage:Stage){
    try {
      await apiRequest('/applications/'+id, accessToken, { method:'PATCH', workspaceId:activeWorkspace.id, body:{stage} });
      setJobs(prev=>prev.map(j=>j.id===id?{...j,stage}:j));
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not update application'); }
  }
  async function removeJob(id:string){
    try {
      await apiRequest('/applications/'+id, accessToken, { method:'DELETE', workspaceId:activeWorkspace.id });
      setJobs(prev=>prev.filter(j=>j.id!==id));
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not remove application'); }
  }
  async function createCareerCentre(){
    const name = window.prompt('Name your career centre workspace');
    if (!name || name.trim().length < 2) return;
    try {
      const result = await apiRequest<{workspace: Workspace}>('/workspaces', accessToken, { method:'POST', body:{name:name.trim(),workspaceType:'career_center'} });
      setWorkspaces(prev=>[...prev,result.workspace]);
      setActiveWorkspace(result.workspace);
      onWorkspaceChange(result.workspace);
      setNotice('Career centre workspace created');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not create workspace'); }
  }
  function switchWorkspace(id:string){
    const next = workspaces.find(item=>item.id===id);
    if (!next) return;
    setActiveWorkspace(next);
    onWorkspaceChange(next);
  }
  async function uploadResumeFile(file: File){
    setFileBusy(true);
    try {
      const result = await uploadFile<{fileName:string}>('/resume/upload', accessToken, activeWorkspace.id, file);
      setResumeFileUploaded(true);
      setResumeFileName(result.fileName);
      setNotice('Resume file uploaded privately');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Resume upload failed'); }
    finally { setFileBusy(false); }
  }
  async function openResumeFile(){
    try {
      const result = await apiRequest<{url:string}>('/resume/file-url', accessToken, { workspaceId: activeWorkspace.id });
      window.open(result.url, '_blank', 'noopener,noreferrer');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not open resume file'); }
  }
  async function deleteResumeFile(){
    setFileBusy(true);
    try {
      await apiRequest('/resume/file', accessToken, { method:'DELETE', workspaceId: activeWorkspace.id });
      setResumeFileUploaded(false);
      setResumeFileName(null);
      setNotice('Uploaded resume file removed');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not remove resume file'); }
    finally { setFileBusy(false); }
  }
  async function inviteMember(event:FormEvent){
    event.preventDefault();
    if(!inviteEmail.trim()) return;
    setTeamBusy(true);
    try {
      await apiRequest('/workspaces/invite', accessToken, { method:'POST', workspaceId:activeWorkspace.id, body:{email:inviteEmail.trim(),role:inviteRole} });
      setInviteEmail('');
      const result = await apiRequest<{members: Array<{userId:string;email:string;fullName:string;role:string}>}>('/workspaces/members', accessToken, { workspaceId:activeWorkspace.id });
      setMembers(result.members);
      setNotice('Invitation sent to ' + inviteEmail.trim());
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not send invitation'); }
    finally { setTeamBusy(false); }
  }
  async function removeMember(userId:string){
    if(!window.confirm('Remove this member from the career-centre workspace?')) return;
    try {
      await apiRequest('/workspaces/members/'+userId, accessToken, { method:'DELETE', workspaceId:activeWorkspace.id });
      setMembers(prev=>prev.filter(member=>member.userId!==userId));
      setNotice('Workspace member removed');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not remove member'); }
  }
  async function upgradeToPro(){
    setBillingBusy(true);
    try {
      const result = await apiRequest<{checkoutUrl:string}>('/billing/subscribe', accessToken, { method:'POST', workspaceId:activeWorkspace.id, body:{planCode:'pro_monthly'} });
      window.location.assign(result.checkoutUrl);
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Billing is not configured yet'); }
    finally { setBillingBusy(false); }
  }
  async function cancelPro(){
    if (!window.confirm('Schedule cancellation of JobMate Pro at the end of the current billing period?')) return;
    setBillingBusy(true);
    try {
      await apiRequest('/billing/cancel', accessToken, { method:'POST', workspaceId:activeWorkspace.id, body:{cancelAtCycleEnd:true} });
      setSubscription(prev=>({...prev,cancel_at_period_end:true}));
      setNotice('Cancellation scheduled for the end of the current billing period');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not schedule cancellation'); }
    finally { setBillingBusy(false); }
  }
  function exportCsv(){ const rows=[['Company','Role','Location','Stage','Applied date','Follow-up','Source'],...jobs.map(j=>[j.company,j.role,j.location,j.stage,j.appliedAt,j.followUp,j.source])]; const csv=rows.map(r=>r.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\n'); const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'})); a.download='jobmate-applications.csv'; a.click(); URL.revokeObjectURL(a.href); }
  function exportResume(){ window.print(); }
  const nav=[{id:'overview',label:'Overview',icon:LayoutDashboard},{id:'resume',label:'Resume builder',icon:FileText},{id:'applications',label:'Job tracker',icon:BriefcaseBusiness},{id:'workflows',label:'Workflows',icon:Activity},{id:'billing',label:'Plan & billing',icon:CreditCard},{id:'team',label:'Team',icon:Users}] as const;

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">J</div><div><b>JobMate</b><small>INDIA</small></div></div>
      <div className="workspace-label">YOUR WORKSPACE</div>
      <nav>{nav.map(n=><button key={n.id} className={tab===n.id?'nav-item active':'nav-item'} onClick={()=>setTab(n.id)}><n.icon size={18}/><span>{n.label}</span>{n.id==='applications'&&<em>{jobs.length}</em>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="help-card"><CircleHelp size={18}/><b>Need a little help?</b><p>Build your resume and keep every application in one place.</p><button onClick={()=>setTab('workflows')}>See quick guides <ArrowUpRight size={14}/></button></div><div className="user-mini"><div className="avatar">J</div><div><b>{activeWorkspace.name}</b><small>{subscription.plan_code==='pro_monthly'?'JobMate Pro':'Free workspace'}</small></div><button className="signout-mini" onClick={onSignOut} title="Sign out"><LogOut size={16}/></button></div></div>
    </aside>
    <main className="main">
      <header className="topbar"><div className="mobile-brand"><div className="brand-mark">J</div><b>JobMate India</b></div><div className="crumb"><select className="workspace-select" aria-label="Active workspace" value={activeWorkspace.id} onChange={e=>switchWorkspace(e.target.value)}>{workspaces.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select><span>/</span> {nav.find(n=>n.id===tab)?.label}</div><div className="top-actions"><button className="icon-btn" title="Create career centre workspace" onClick={createCareerCentre}><Plus size={17}/></button><button className="language" onClick={()=>setLanguage(language==='English'?'தமிழ்':'English')}>{language} <ChevronDown size={14}/></button><button className="icon-btn" title="Notifications" onClick={()=>setNotice(dueJobs.length?dueJobs.length+' follow-ups are due':'No pending notifications')}><Bell size={18}/>{dueJobs.length>0&&<i/>}</button><button className="icon-btn" title="Sign out" onClick={onSignOut}><LogOut size={18}/></button></div></header>
      <div className="content">
        {!dataReady ? <div className="loading-panel">Loading your private workspace…</div> : <>
        {tab==='overview'&&<><section className="welcome-row"><div><div className="eyebrow">YOUR CAREER WORKSPACE</div><h1>Make your next move. <span>With clarity.</span></h1><p>One place for your resume, applications and interview follow-ups.</p></div><button className="primary" onClick={()=>setTab('resume')}><FileText size={16}/> Build my resume</button></section>
          <section className="stat-grid"><Stat icon={BriefcaseBusiness} label="Applications tracked" value={String(jobs.length)} note="Across all stages"/><Stat icon={Activity} label="Active applications" value={String(active)} note="Still in progress"/><Stat icon={CalendarDays} label="Follow-ups due" value={String(dueJobs.length)} note={dueJobs.length?'Needs your attention':'You are up to date'}/><Stat icon={Target} label="Resume readiness" value={score+'%'} note="Basic format checklist"/></section>
          <div className="two-col"><section className="panel"><div className="panel-head"><div><h2>Application pipeline</h2><p>See where your opportunities stand.</p></div><button className="text-btn" onClick={()=>setTab('applications')}>View tracker <ArrowUpRight size={15}/></button></div><div className="pipeline">{stages.slice(0,6).map(s=><div className="pipeline-item" key={s}><span>{s}</span><b>{jobs.filter(j=>j.stage===s).length}</b><div className="bar"><i style={{width:(jobs.length?jobs.filter(j=>j.stage===s).length/jobs.length*100:0)+'%'}}/></div></div>)}</div></section>
          <section className="panel"><div className="panel-head"><div><h2>Next actions</h2><p>Small steps keep the search moving.</p></div><Bell size={18} className="muted"/></div>{dueJobs.length?dueJobs.slice(0,3).map(j=><div className="action-row" key={j.id}><div className="action-dot"/><div><b>{j.company} · {j.role}</b><small>Follow up due {j.followUp}</small></div><button onClick={()=>setTab('applications')}>Open</button></div>):<div className="empty-small"><Check size={20}/><b>No overdue follow-ups</b><span>Add a follow-up date to any application.</span></div>}</section></div>
          <section className="panel recent"><div className="panel-head"><div><h2>Recent applications</h2><p>Your latest job-search activity.</p></div><button className="text-btn" onClick={()=>setTab('applications')}>See all <ArrowUpRight size={15}/></button></div><JobTable jobs={jobs.slice(0,4)} onStage={updateStage} onRemove={removeJob}/></section>
        </>}
        {tab==='resume'&&<><section className="page-heading"><div><div className="eyebrow">RESUME STUDIO</div><h1>Build a resume that reads clearly.</h1><p>Simple, single-column and text-first. Your facts stay your facts.</p></div><button className="primary" onClick={exportResume}><FileCheck2 size={16}/> Export / Print PDF</button></section><div className="resume-layout"><section className="panel editor"><div className="panel-head"><div><h2>Your details</h2><p>Changes save securely to your JobMate workspace.</p><div className="resume-file-actions">{resumeFileUploaded?<><span className="resume-file-name">{resumeFileName}</span><button type="button" className="text-btn" onClick={openResumeFile}>Open file</button><button type="button" className="text-btn danger-link" disabled={fileBusy} onClick={deleteResumeFile}>Remove</button></>:<label className="upload-control"><Upload size={13}/>{fileBusy?'Uploading…':'Attach PDF / DOCX'}<input type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" disabled={fileBusy} onChange={e=>{const file=e.currentTarget.files?.[0];if(file) void uploadResumeFile(file);e.currentTarget.value='';}}/></label>}</div></div><span className="saved"><Check size={13}/> Autosaved</span></div><div className="form-grid"><Field label="Full name" value={resume.name} onChange={v=>updateResume('name',v)}/><Field label="Professional headline" value={resume.headline} onChange={v=>updateResume('headline',v)}/><Field label="Email" value={resume.email} onChange={v=>updateResume('email',v)}/><Field label="Phone" value={resume.phone} onChange={v=>updateResume('phone',v)}/><Field label="City / State" value={resume.city} onChange={v=>updateResume('city',v)}/><div className="field full"><label>Professional summary</label><textarea value={resume.summary} onChange={e=>updateResume('summary',e.target.value)} rows={3}/></div><div className="field full"><label>Skills <small>Separate skills with commas</small></label><textarea value={resume.skills} onChange={e=>updateResume('skills',e.target.value)} rows={2}/></div><div className="field full"><label>Work experience <small>Role, company, dates and achievement bullets</small></label><textarea value={resume.experience} onChange={e=>updateResume('experience',e.target.value)} rows={5}/></div><div className="field full"><label>Education</label><textarea value={resume.education} onChange={e=>updateResume('education',e.target.value)} rows={2}/></div><div className="field full"><label>Projects</label><textarea value={resume.projects} onChange={e=>updateResume('projects',e.target.value)} rows={3}/></div><div className="field full"><label>Certifications</label><textarea value={resume.certifications} onChange={e=>updateResume('certifications',e.target.value)} rows={2}/></div></div><div className="editor-foot"><button className="secondary" onClick={()=>{setResume(blankResume);setNotice('Demo resume restored')}}>Reset sample</button><button className="primary" onClick={exportResume}>Preview & export <ArrowUpRight size={15}/></button></div></section>
          <aside className="resume-side"><section className="panel score-panel"><div className="panel-head"><div><h2>Readability checklist</h2><p>Basic document checks, not an ATS guarantee.</p></div><Gauge size={19} className="muted"/></div><div className="score"><strong>{score}</strong><span>/ 100</span></div><div className="score-track"><i style={{width:score+'%'}}/></div>{atsChecks.map(c=><div className="check-row" key={c.label}><span className={c.ok?'check-ok':'check-no'}>{c.ok?<Check size={13}/>:<X size={13}/>}</span>{c.label}</div>)}</section>
          <section className="panel match-panel"><h2>Compare with a job description</h2><p>Paste the job requirements to compare wording with your resume.</p><textarea value={jd} onChange={e=>setJd(e.target.value)} rows={5} placeholder="Paste job description here..."/>{jd.trim()&&<><div className="match-summary"><b>{matched.found.length}</b> matched <span>·</span> <b>{matched.missing.length}</b> not found</div><div className="chips">{matched.found.slice(0,18).map(t=><span className="chip good" key={t}>{t}</span>)}{matched.missing.slice(0,18).map(t=><span className="chip missing" key={t}>{t}</span>)}</div><small className="disclaimer">Keyword presence only. Add a term only if it accurately describes your experience.</small></>}</section></aside></div><div className="print-resume"><ResumePreview resume={resume}/></div></>}
        {tab==='applications'&&<><section className="page-heading"><div><div className="eyebrow">JOB SEARCH TRACKER</div><h1>Your opportunities, organised.</h1><p>Track applications, stages, recruiter follow-ups and interview notes.</p></div><div className="heading-actions"><button className="secondary" onClick={exportCsv}><Upload size={15}/> Export CSV</button><button className="primary" onClick={()=>setShowAdd(true)}><Plus size={16}/> Add application</button></div></section><section className="panel"><div className="toolbar"><div className="searchbox"><Search size={16}/><input placeholder="Search company, role or location" value={query} onChange={e=>setQuery(e.target.value)}/></div><div className="filterbox"><Filter size={15}/><select value={filter} onChange={e=>setFilter(e.target.value)}><option>All</option>{stages.map(s=><option key={s}>{s}</option>)}</select></div></div><JobTable jobs={filteredJobs} onStage={updateStage} onRemove={removeJob}/>{filteredJobs.length===0&&<div className="empty-state">No applications match this filter. Try another search or add a job.</div>}</section>{showAdd&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setShowAdd(false)}}><form className="modal" onSubmit={addJob}><div className="modal-head"><div><h2>Add an application</h2><p>Keep the details you need for your next follow-up.</p></div><button type="button" className="icon-btn" onClick={()=>setShowAdd(false)}><X size={18}/></button></div><div className="form-grid"><Field label="Company *" value={jobForm.company} onChange={v=>setJobForm(p=>({...p,company:v}))}/><Field label="Job title *" value={jobForm.role} onChange={v=>setJobForm(p=>({...p,role:v}))}/><Field label="Location" value={jobForm.location} onChange={v=>setJobForm(p=>({...p,location:v}))}/><div className="field"><label>Source</label><select value={jobForm.source} onChange={e=>setJobForm(p=>({...p,source:e.target.value}))}><option>Company website</option><option>LinkedIn</option><option>Naukri</option><option>Referral</option><option>College placement</option><option>Other</option></select></div><Field label="Job URL" value={jobForm.url} onChange={v=>setJobForm(p=>({...p,url:v}))}/><Field label="Follow-up date" type="date" value={jobForm.followUp} onChange={v=>setJobForm(p=>({...p,followUp:v}))}/><div className="field full"><label>Notes</label><textarea rows={3} value={jobForm.notes} onChange={e=>setJobForm(p=>({...p,notes:e.target.value}))}/></div></div><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setShowAdd(false)}>Cancel</button><button className="primary" type="submit">Save application</button></div></form></div>}</>}
        {tab==='billing'&&<><section className="page-heading"><div><div className="eyebrow">YOUR PLAN</div><h1>Simple pricing. No surprises.</h1><p>Start free and upgrade when your job search needs more room.</p></div></section><div className="two-col billing-grid"><section className="panel"><div className="panel-head"><div><h2>Free</h2><p>For starting your job search.</p></div><span className="workflow-tag">CURRENT BASE TIER</span></div><div className="billing-price">₹0 <small>/ forever</small></div><ul className="billing-list"><li><Check size={15}/> Resume builder and basic checks</li><li><Check size={15}/> Job description keyword comparison</li><li><Check size={15}/> Up to 30 tracked applications</li><li><Check size={15}/> CSV export</li></ul></section><section className="panel pro-plan"><div className="panel-head"><div><h2>JobMate Pro</h2><p>For an active job search.</p></div><span className="workflow-tag">PROPOSED PLAN</span></div><div className="billing-price">₹199 <small>/ member / month</small></div><ul className="billing-list"><li><Check size={15}/> Unlimited job applications</li><li><Check size={15}/> Private PDF / DOC / DOCX storage</li><li><Check size={15}/> Resume builder and keyword matching</li><li><Check size={15}/> CSV export and workspace switching</li></ul><button className="primary" disabled={billingBusy||subscription.status==='active'||!['owner','admin'].includes(activeWorkspace.role)} onClick={upgradeToPro}>{billingBusy?'Opening secure checkout…':subscription.status==='active'?'Pro subscription active':'Upgrade with Razorpay'}</button><small className="disclaimer">Payment is enabled only after Razorpay plan and server secrets are configured. Subscription activation is confirmed by a signed webhook, not the browser redirect. Seat quantity is fixed at checkout for now.</small></section></div><section className="panel"><div className="panel-head"><div><h2>Subscription status</h2><p>Workspace: {activeWorkspace.name}</p></div><span className="workflow-tag">{subscription.status.toUpperCase()}</span></div><p className="billing-status">Current plan: <b>{subscription.plan_code==='pro_monthly'?'JobMate Pro':'Free'}</b>{subscription.quantity?<> · Billed seats: <b>{subscription.quantity}</b></>:null}</p><small className="disclaimer">Seat quantity is fixed when the subscription is created. Adding or removing members does not yet automatically adjust an existing Razorpay subscription.</small>{subscription.status==='active'&&['owner','admin'].includes(activeWorkspace.role)&&<button className="secondary" disabled={billingBusy||subscription.cancel_at_period_end} onClick={cancelPro}>{subscription.cancel_at_period_end?'Cancellation scheduled':'Cancel at period end'}</button>}</section></>}
        {tab==='team'&&<><section className="page-heading"><div><div className="eyebrow">CAREER CENTRE WORKSPACE</div><h1>Manage your team.</h1><p>Invite counsellors and members to collaborate inside {activeWorkspace.name}.</p></div><span className="workflow-tag">{members.length} MEMBERS</span></section>{activeWorkspace.workspace_type!=='career_center'?<section className="panel"><h2>Team workspaces</h2><p className="match-summary">Create a career-centre workspace to invite counsellors and manage access for your coaching team.</p><button className="primary" onClick={createCareerCentre}>Create career-centre workspace</button></section>:<>{['owner','admin'].includes(activeWorkspace.role)?<section className="panel"><div className="panel-head"><div><h2>Invite a member</h2><p>Supabase Auth sends the invitation email using your configured Auth email provider.</p></div><UserPlus size={18} className="muted"/></div><form className="invite-form" onSubmit={inviteMember}><div className="field"><label>Email address</label><input type="email" required placeholder="counsellor@example.com" value={inviteEmail} onChange={e=>setInviteEmail(e.target.value)}/></div><div className="field"><label>Workspace role</label><select value={inviteRole} onChange={e=>setInviteRole(e.target.value as 'admin'|'counsellor'|'member')}><option value="member">Member</option><option value="counsellor">Counsellor</option><option value="admin">Admin</option></select></div><button className="primary" disabled={teamBusy}>{teamBusy?'Sending…':'Send invitation'}</button></form><small className="disclaimer">Inviting an email that already has a JobMate account may require a separate existing-user invitation flow. Configure Supabase Auth email delivery before inviting real users.</small></section>:<section className="panel"><h2>Member permissions</h2><p className="match-summary">Only workspace owners and admins can invite or remove members.</p></section>}<section className="panel"><div className="panel-head"><div><h2>Workspace members</h2><p>Billing quantity is based on workspace member records at checkout; pending invitations reserve a seat.</p></div></div>{members.map(member=><div className="member-row" key={member.userId}><div className="avatar">{(member.fullName||member.email||'U').slice(0,1).toUpperCase()}</div><div className="member-detail"><b>{member.fullName||member.email||'Invited user'}</b><small>{member.email}</small></div><span className="workflow-tag">{member.role}</span>{member.role!=='owner'&&activeWorkspace.role==='owner'&&<button className="delete-btn" title="Remove member" onClick={()=>removeMember(member.userId)}><Trash2 size={15}/></button>}</div>)}</section></>}</>}
        {tab==='workflows'&&<><section className="page-heading"><div><div className="eyebrow">SIMPLE AUTOMATIONS</div><h1>Let the small tasks run themselves.</h1><p>Configurable workflows for your job search. No paid AI calls required.</p></div></section><div className="workflow-grid"><Workflow icon={Bell} title="Application follow-up" trigger="A follow-up date arrives" steps="Create an in-app reminder → optional email → mark delivery." tag="Ready for backend integration"/><Workflow icon={CalendarDays} title="Interview reminder" trigger="Interview is within 24 hours" steps="Show a reminder → add interview notes checklist → log outcome." tag="Ready for backend integration"/><Workflow icon={FileCheck2} title="Resume quality check" trigger="You click Check resume" steps="Check sections, contact details, text layout and date consistency." tag="Local deterministic check"/><Workflow icon={Target} title="Job description match" trigger="You paste a job description" steps="Compare keywords → show matches and gaps → you approve edits." tag="Local deterministic check"/><Workflow icon={Activity} title="Weekly job-search digest" trigger="Monday at 8:00 AM" steps="Summarise applications, upcoming interviews and overdue actions." tag="Opt-in scheduled workflow"/><Workflow icon={Check} title="Application status history" trigger="You change an application stage" steps="Record stage change and timestamp → refresh pipeline metrics." tag="Ready for backend integration"/></div><section className="panel workflow-note"><div className="note-icon"><Sparkles size={19}/></div><div><h3>Open-source automation engine</h3><p>Planned integration: self-hosted Activepieces Community Edition for operator-managed notifications. JobMate keeps workflow settings in its own database; customers get simple toggles and schedules, not access to automation secrets or arbitrary workflow code.</p><a href="https://www.activepieces.com/docs/about/license" target="_blank" rel="noreferrer">Review Activepieces licensing <ArrowUpRight size={13}/></a></div></section></>}
        </>}
      </div>
      <footer className="footer"><span>JobMate India · Prototype</span><span>Your resume is your story. Keep it accurate.</span></footer>
    </main>
    {notice&&<div className="toast"><Check size={16}/>{notice}<button onClick={()=>setNotice('')}><X size={14}/></button></div>}
  </div>;
}

function Stat({icon:Icon,label,value,note}:{icon:typeof Activity;label:string;value:string;note:string}){return <div className="stat-card"><div className="stat-icon"><Icon size={18}/></div><span>{label}</span><strong>{value}</strong><small>{note}</small></div>}
function Field({label,value,onChange,type='text'}:{label:string;value:string;onChange:(v:string)=>void;type?:string}){return <div className="field"><label>{label}</label><input type={type} value={value} onChange={e=>onChange(e.target.value)}/></div>}
function JobTable({jobs,onStage,onRemove}:{jobs:Job[];onStage:(id:string,s:Stage)=>void;onRemove:(id:string)=>void}){return <div className="table-wrap"><table><thead><tr><th>Company / Role</th><th>Location</th><th>Applied</th><th>Next follow-up</th><th>Status</th><th/></tr></thead><tbody>{jobs.map(j=><tr key={j.id}><td><b>{j.company}</b><small>{j.role}</small>{j.notes&&<small className="row-note">{j.notes}</small>}</td><td>{j.location||'—'}</td><td>{j.appliedAt}</td><td>{j.followUp||'—'}</td><td><select className={'status-select stage-'+j.stage.toLowerCase()} value={j.stage} onChange={e=>onStage(j.id,e.target.value as Stage)}>{stages.map(s=><option key={s}>{s}</option>)}</select></td><td><button className="delete-btn" title="Remove application" onClick={()=>onRemove(j.id)}><Trash2 size={15}/></button></td></tr>)}</tbody></table></div>}
function Workflow({icon:Icon,title,trigger,steps,tag}:{icon:typeof Bell;title:string;trigger:string;steps:string;tag:string}){return <article className="workflow-card"><div className="workflow-icon"><Icon size={18}/></div><h3>{title}</h3><div className="workflow-trigger"><small>WHEN</small><b>{trigger}</b></div><p>{steps}</p><span className="workflow-tag">{tag}</span></article>}
function ResumePreview({resume:r}:{resume:Resume}){return <article className="resume-paper"><h1>{r.name}</h1><div className="resume-contact">{r.email} · {r.phone} · {r.city}</div><h2>{r.headline}</h2><section><h3>Professional Summary</h3><p>{r.summary}</p></section><section><h3>Skills</h3><p>{r.skills}</p></section><section><h3>Experience</h3><p className="preline">{r.experience}</p></section><section><h3>Education</h3><p className="preline">{r.education}</p></section><section><h3>Projects</h3><p className="preline">{r.projects}</p></section><section><h3>Certifications</h3><p className="preline">{r.certifications}</p></section></article>}
