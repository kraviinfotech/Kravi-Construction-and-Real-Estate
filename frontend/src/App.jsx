import { BrowserRouter, Navigate, Route, Routes, Link, useLocation, useParams } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useMutation, useQuery } from '@tanstack/react-query';
import { LayoutDashboard, Building2, FolderKanban, Users, Bell, LogOut, Menu, Plus, Search, ShieldCheck, HardHat, ArrowRight, Check, ChevronDown, Smartphone, Wallet, Boxes, BarChart3, CalendarDays, FileCheck2, MapPin, ShoppingCart, Wrench, ClipboardCheck } from 'lucide-react';
import { useState } from 'react';
import api, { setActiveCompany } from './api';
import { useAuthStore } from './store';
import { constructionPages, realEstatePages, financePages, GenericModulePage } from './Operations';
import loginBackground from './assets/Build Smarter Construction Scene.png';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });

const moduleCatalog = [
  ['Project Management', '/projects', 'Projects, budgets, milestones and documents'],
  ['Site Management', '/construction/sites', 'Sites, daily reports, photos and progress'],
  ['Planning & Tasks', '/construction/tasks', 'Schedules, assignments and milestones'],
  ['BOQ & Costing', '/construction/boq', 'Estimation, quantities and cost control'],
  ['Materials & Inventory', '/construction/inventory', 'Stock, warehouses and consumption'],
  ['Purchase & Vendors', '/construction/vendors', 'Vendors, quotations and purchase orders'],
  ['Contractors', '/construction/contractors', 'Work orders, bills and retention'],
  ['Labour & HR', '/construction/labour', 'Labour registration and attendance'],
  ['Machinery & Equipment', '/construction/equipment', 'Assets, rentals and maintenance'],
  ['Quality & Safety', '/construction/quality', 'Inspections, incidents and corrective actions'],
  ['CRM & Leads', '/real-estate/leads', 'Lead sources, follow-ups and site visits'],
  ['Property Dealing', '/real-estate/units', 'Manage flats, shops, offices, plots and customer deals'],
  ['Bookings & Agreements', '/real-estate/bookings', 'Reservations, agreements and customers'],
  ['Collections', '/real-estate/collections', 'Installments, receipts and outstanding'],
  ['Accounts & Finance', '/finance/accounts', 'Ledgers, expenses, invoices and payments'],
  ['Documents', '/company', 'Project, contract and compliance documents'],
];

function getModuleIcon(title){
  if(title.includes('Project')) return FolderKanban;
  if(title.includes('Site')) return MapPin;
  if(title.includes('Planning')) return CalendarDays;
  if(title.includes('BOQ') || title.includes('Cost')) return BarChart3;
  if(title.includes('Property')) return Building2;
  if(title.includes('Material') || title.includes('Inventory')) return Boxes;
  if(title.includes('Purchase') || title.includes('Collection')) return ShoppingCart;
  if(title.includes('Contractor') || title.includes('Machinery')) return Wrench;
  if(title.includes('Labour') || title.includes('CRM') || title.includes('Customer')) return Users;
  if(title.includes('Quality') || title.includes('Safety')) return ShieldCheck;
  if(title.includes('Booking') || title.includes('Agreement')) return ClipboardCheck;
  if(title.includes('Finance') || title.includes('Accounts')) return Wallet;
  if(title.includes('Document')) return FileCheck2;
  if(title.includes('AI')) return Smartphone;
  return Building2;
}

function AuthLayout({ children }) {
  return <div className="relative min-h-screen bg-cover bg-center" style={{ backgroundImage: `url(${loginBackground})` }}><div className="absolute inset-0 bg-slate-950/10" />{children}</div>;
}

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const login = useAuthStore((s) => s.login);
  const submit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const { data } = await api.post('/auth/login', { email, password });
      login(data.data);
      if (data.data.activeCompanyId) setActiveCompany(data.data.activeCompanyId);
      window.location.href = '/dashboard';
    } catch (e) {
      const apiError=e.response?.data?.error;
      console.error('[Login] Request failed', {
        status:e.response?.status ?? null,
        code:apiError?.code || e.code || null,
        message:apiError?.message || e.message || 'Unable to sign in',
        requestId:e.response?.data?.requestId || e.response?.headers?.['x-request-id'] || null,
        endpoint:e.config?.url || '/auth/login',
        networkError:e.response ? null : e.message,
      });
      setError(apiError?.message || e.message || 'Unable to sign in');
    }
  };
  return <AuthLayout>
    <div className="relative z-10 flex min-h-screen items-center justify-end p-5 sm:p-8 lg:pr-[10%]">
      <form onSubmit={submit} className="relative w-full max-w-[500px] space-y-3 rounded-[1.75rem] border border-white/70 bg-white/70 p-5 shadow-2xl backdrop-blur-md sm:p-7">
        <span aria-hidden="true" className="pointer-events-none absolute left-0 top-0 z-10 h-14 w-14 rounded-tl-[1.5rem] border-l-4 border-t-4 border-[#f5b400]" />
        <div className="text-center"><div className="flex items-center justify-center gap-1 text-2xl font-bold text-[#173c72]"><Building2 className="text-[#f5b400]" size={34}/>KRAVI <span className="text-[#f5b400]">BUILD</span></div><p className="text-xs font-medium text-[#173c72]">Construction Management System</p><h1 className="!mb-0 !mt-3 !text-3xl !font-bold text-slate-950">Welcome Back</h1><p className="!mt-0 text-sm text-slate-600">Sign in to your account</p></div>
        {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        <input required aria-label="Email" type="email" placeholder="Enter your email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base outline-none focus:border-[#173c72]" />
        <input required aria-label="Password" type="password" placeholder="Enter your password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base outline-none focus:border-[#173c72]" />
        <div className="flex items-center justify-between text-sm font-semibold"><label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-[#173c72]"/>Remember me</label><Link className="font-bold text-blue-700" to="/forgot-password">Forgot password?</Link></div>
        <button className="w-full rounded-full bg-[#ffc21a] px-4 py-3 text-lg font-bold text-slate-950 shadow-md hover:bg-[#f5b400]">Sign In <span className="ml-2 text-2xl">→</span></button>
        <p className="text-center text-sm font-semibold text-slate-700">Don't have an account? <Link className="font-bold text-blue-700" to="/register">Register now</Link></p>
      </form>
    </div>
  </AuthLayout>;
}

function Register() {
  const [form, setForm] = useState({ companyName:'',companyCode:'',businessType:'Construction',email:'',mobile:'',address:'',state:'',city:'',pincode:'',country:'India',ownerName:'',ownerEmail:'',ownerPassword:'' });
  const [feedback,setFeedback]=useState(null);
  const [submitting,setSubmitting]=useState(false);
  const submit=async(e)=>{
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      await api.post('/companies/register',form);
      setFeedback({ type:'success', text:'Company registered successfully. You can now sign in.' });
    } catch (error) {
      const apiError=error.response?.data?.error;
      const fieldErrors=apiError?.details?.fieldErrors;
      const fieldErrorText=fieldErrors
        ? Object.entries(fieldErrors).flatMap(([field,errors])=>errors.map((message)=>`${field}: ${message}`)).join('; ')
        : '';
      const message=apiError?.message || error.message || 'Registration failed';
      const requestId=error.response?.data?.requestId || error.response?.headers?.['x-request-id'];
      console.error('[Company registration] Request failed', {
        status:error.response?.status ?? null,
        code:apiError?.code || error.code || null,
        message,
        fieldErrors:fieldErrors || null,
        requestId:requestId || null,
        endpoint:error.config?.url || '/companies/register',
        networkError:error.response ? null : error.message,
      });
      setFeedback({
        type:'error',
        text:[message,fieldErrorText,requestId ? `Request ID: ${requestId}` : ''].filter(Boolean).join(' — '),
      });
    } finally {
      setSubmitting(false);
    }
  };
  const field=(key,label,type='text',inputProps={})=> <label className="block text-sm font-medium">{label}<input required value={form[key]} type={type} {...inputProps} onChange={e=>setForm({...form,[key]:e.target.value})} className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3"/></label>;
  return <div className="min-h-screen bg-slate-100 py-10"><form onSubmit={submit} className="mx-auto max-w-3xl rounded-xl bg-white p-8 shadow-sm"><h1 className="mb-6 text-2xl font-semibold">Register your company</h1>{feedback&&<div role="status" className={`mb-5 rounded-lg px-4 py-3 text-sm ${feedback.type==='error'?'border border-red-200 bg-red-50 text-red-700':'bg-teal-50 text-teal-800'}`}>{feedback.text}</div>}<div className="grid gap-5 md:grid-cols-2">{field('companyName','Company name')}{field('companyCode','Company code')}{field('businessType','Business type')}{field('email','Company email','email')}{field('mobile','Mobile')}{field('address','Address')}{field('state','State')}{field('city','City')}{field('pincode','Pincode')}{field('country','Country')}{field('ownerName','Owner name')}{field('ownerEmail','Owner email','email')}{field('ownerPassword','Owner password','password',{minLength:8,pattern:'(?=.*[A-Z])(?=.*[0-9]).*',title:'Use at least 8 characters, including an uppercase letter and a number.'})}</div><button type="submit" disabled={submitting} className="mt-6 rounded-lg bg-teal-700 px-5 py-3 text-white disabled:cursor-not-allowed disabled:opacity-60">{submitting?'Creating company...':'Create company'}</button><Link className="ml-4 text-sm text-teal-700" to="/login">Back to login</Link></form></div>;
}

function ForgotPassword(){const [email,setEmail]=useState('');const [sent,setSent]=useState(false);return <div className="flex min-h-screen items-center justify-center bg-slate-100"><form onSubmit={async(e)=>{e.preventDefault();await api.post('/auth/forgot-password',{email});setSent(true)}} className="w-full max-w-md rounded-xl bg-white p-8 shadow-sm"><h1 className="text-2xl font-semibold">Reset password</h1>{sent?<p className="mt-4 text-sm text-teal-700">If the email exists, a reset link has been sent.</p>:<><input required type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="Email" className="mt-5 w-full rounded-lg border px-4 py-3"/><button className="mt-4 w-full rounded-lg bg-teal-700 py-3 text-white">Send reset link</button></>}<Link className="mt-5 block text-sm text-teal-700" to="/login">Back to login</Link></form></div>}

function Shell(){
  const auth=useAuthStore(s=>s.data);
  const location=useLocation();
  const [mobile,setMobile]=useState(false);
  const logout=useAuthStore(s=>s.logout);
  const nav=[
    ['/dashboard','Dashboard',LayoutDashboard],
    ['/projects','Projects',FolderKanban],
    ['/construction/sites','Construction',HardHat],
    ['/real-estate/leads','Real Estate',Building2],
    ['/finance/accounts','Finance',ShieldCheck],
    ['/users','Users',Users],
    ['/roles','Roles & Permissions',ShieldCheck],
  ];
  return <div className="min-h-screen bg-[#f4f6f8]">
    <header className="sticky top-0 z-20 border-b border-[#d9e0ea] bg-[#102f59] text-white shadow-lg">
      <div className="flex min-h-16 items-center gap-4 px-5 lg:px-8">
        <div className="flex shrink-0 items-center gap-2 text-lg font-bold"><Building2 className="text-[#ffc21a]"/>KRAVI <span className="text-[#ffc21a]">BUILD</span></div>
        <nav className="hidden min-w-0 flex-1 items-center justify-center gap-1 xl:flex">{nav.map(([to,label,Icon])=><Link key={to} to={to} className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-semibold transition 2xl:px-4 2xl:text-base ${location.pathname.startsWith(to)?'bg-[#ffc21a] text-slate-950':'text-slate-100 hover:bg-white/15'}`}><Icon size={17}/>{label}</Link>)}</nav>
        <button onClick={()=>setMobile(!mobile)} className="ml-auto rounded-lg p-2 hover:bg-white/15 xl:hidden"><Menu/></button>
        <div className="flex items-center gap-4"><Link to="/notifications"><Bell size={19}/></Link><div className="hidden text-right text-sm sm:block"><p className="font-medium">{auth?.user?.name||'User'}</p><p className="text-xs text-slate-300">{auth?.activeCompanyId?'Active company':'No company'}</p></div><button title="Logout" className="rounded-lg bg-red-500 px-3 py-2 text-white transition hover:bg-red-600" onClick={()=>{logout();window.location.href='/login'}}><LogOut size={19}/></button></div>
      </div>
      {mobile&&<nav className="grid grid-cols-2 gap-2 border-t border-white/15 p-3 xl:hidden">{nav.map(([to,label,Icon])=><Link key={to} to={to} onClick={()=>setMobile(false)} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${location.pathname.startsWith(to)?'bg-[#ffc21a] text-slate-950':'bg-white/10 text-white'}`}><Icon size={16}/>{label}</Link>)}</nav>}
    </header>
    <aside className="fixed right-0 top-16 z-20 hidden h-[calc(100vh-4rem)] w-16 border-l border-white/10 bg-[#0b1f3a] py-4 shadow-lg xl:block"><nav className="flex flex-col items-center gap-2">{moduleCatalog.filter(([,to])=>!['/projects','/construction/sites','/real-estate/leads','/finance/accounts'].includes(to)).map(([title,to])=>{const Icon=getModuleIcon(title);return <Link key={to} to={to} aria-label={title} className={`group relative flex h-10 w-10 items-center justify-center rounded-xl border transition ${location.pathname.startsWith(to)?'border-[#ffc21a] bg-[#ffc21a] text-[#0b1f3a] shadow-md':'border-white/10 bg-white/5 text-slate-300 hover:border-[#ffc21a]/60 hover:bg-white/15 hover:text-[#ffc21a]'}`}><Icon size={19} strokeWidth={2.2}/><span className="pointer-events-none absolute right-12 top-1/2 z-50 hidden -translate-y-1/2 whitespace-nowrap rounded-lg bg-[#07172b] px-3 py-2 text-xs font-semibold text-white shadow-xl ring-1 ring-white/10 group-hover:block">{title}</span></Link>})}</nav></aside>
    <main className="p-5 lg:p-8 xl:pr-20"><Routes><Route path="/dashboard" element={<Dashboard/>}/><Route path="/projects/*" element={<Projects/>}/><Route path="/construction/:module" element={<OperationsRouter division="construction"/>}/><Route path="/real-estate/:module" element={<OperationsRouter division="realEstate"/>}/><Route path="/finance/:module" element={<OperationsRouter division="finance"/>}/><Route path="/users" element={<UsersPage/>}/><Route path="/users/role/:roleId" element={<UsersByRolePage/>}/><Route path="/roles" element={<RolesPage/>}/><Route path="/company" element={<CompanyPage/>}/><Route path="/notifications" element={<Notifications/>}/><Route path="/profile" element={<Profile/>}/><Route path="*" element={<Navigate to="/dashboard"/>}/></Routes></main>
  </div>;
}

function PageHeader({title,subtitle,action}){return <div className="mb-6 flex items-center justify-between"><div><h1 className="text-2xl font-semibold">{title}</h1>{subtitle&&<p className="mt-1 text-sm text-slate-500">{subtitle}</p>}</div>{action}</div>}
function Empty({text='No records yet.'}){return <div className="rounded-xl border border-dashed bg-white py-16 text-center text-sm text-slate-500">{text}</div>}

function Dashboard(){
  const platform=useAuthStore(s=>s.data?.user?.platformRole==='Super Admin');
  const {data,error,isLoading}=useQuery({queryKey:['dashboard',platform?'platform':'company'],queryFn:async()=> (await api.get(platform?'/dashboard/platform':'/dashboard/company')).data.data});
  if(isLoading)return <div className="grid gap-4 md:grid-cols-4">{[1,2,3,4].map(i=> <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-200"/>)}</div>;
  if(error)return <Empty text={error.response?.data?.error?.message||'Unable to load dashboard'}/>;
  const cards=platform?[['Companies',data.totalCompanies],['Active companies',data.activeCompanies],['Users',data.totalUsers],['Projects',data.totalProjects]]:[['Total projects',data.totalProjects],['Active projects',data.activeProjects],['Completed projects',data.completedProjects],['Team members',data.teamMembers]];
  return <><PageHeader title="Dashboard" subtitle="Your operational overview"/><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map(([label,value])=><div key={label} className="rounded-xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">{label}</p><p className="mt-3 text-3xl font-semibold">{value}</p></div>)}</div><div className="mt-6 grid gap-6 lg:grid-cols-2"><section className="rounded-xl border bg-white p-5"><h2 className="font-semibold">Recent activity</h2>{(data.activity||data.recentActivities||[]).length?<div className="mt-4 space-y-3">{(data.activity||data.recentActivities).slice(0,5).map(a=><div key={a._id} className="border-b pb-3 text-sm">{a.action}</div>)}</div>:<p className="mt-8 text-sm text-slate-500">No recent activity.</p>}</section><section className="rounded-xl border bg-white p-5"><h2 className="font-semibold">Project overview</h2><Empty text="Project overview will appear as projects are added."/></section></div></>;
}

function Projects(){
  const {data,isLoading,error}=useQuery({queryKey:['projects'],queryFn:async()=> (await api.get('/projects')).data.data});
  const [create,setCreate]=useState(false);
  const [form,setForm]=useState({name:'',code:'',projectType:'Residential',description:'',status:'Planning'});
  const mutation=useMutation({mutationFn:async()=> (await api.post('/projects',form)).data,onSuccess:()=>queryClient.invalidateQueries({queryKey:['projects']})});
  const submit=async(e)=>{e.preventDefault();await mutation.mutateAsync();setCreate(false)};
  if(isLoading)return <div className="h-40 animate-pulse rounded-xl bg-slate-200"/>;
  return <><PageHeader title="Projects" subtitle="Search and manage your projects" action={<button onClick={()=>setCreate(!create)} className="flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm text-white"><Plus size={17}/>New project</button>}/>{create&&<form onSubmit={submit} className="mb-6 grid gap-4 rounded-xl border bg-white p-5 md:grid-cols-4"><input required placeholder="Project name" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} className="rounded-lg border px-3 py-2"/><input required placeholder="Project code" value={form.code} onChange={e=>setForm({...form,code:e.target.value})} className="rounded-lg border px-3 py-2"/><select value={form.projectType} onChange={e=>setForm({...form,projectType:e.target.value})} className="rounded-lg border px-3 py-2">{['Residential','Commercial','Industrial','Infrastructure','Mixed Use','Other'].map(v=><option key={v}>{v}</option>)}</select><button className="rounded-lg bg-teal-700 px-4 py-2 text-white">Create</button></form>}{error?<Empty text="Unable to load projects."/>:data.items.length?<div className="overflow-hidden rounded-xl border bg-white"><table className="w-full text-left text-sm"><thead className="border-b bg-slate-50 text-slate-500"><tr><th className="p-4">Name</th><th>Code</th><th>Type</th><th>Status</th></tr></thead><tbody>{data.items.map(p=><tr key={p._id} className="border-b last:border-0"><td className="p-4 font-medium">{p.name}</td><td>{p.code}</td><td>{p.projectType}</td><td>{p.status}</td></tr>)}</tbody></table></div>:<Empty text="No projects yet. Create the first project."/>}</>;
}

function UsersPage(){
  const {data,isLoading,error}=useQuery({queryKey:['users'],queryFn:async()=> (await api.get('/users')).data.data});
  const rolesQuery=useQuery({queryKey:['roles'],queryFn:async()=> (await api.get('/roles')).data.data});
  const [showInvite,setShowInvite]=useState(false);
  const [inviteRows,setInviteRows]=useState([{name:'',email:'',password:'',roleId:''}]);
  const [inviteError,setInviteError]=useState('');
  const [inviteSuccess,setInviteSuccess]=useState('');
  const addRow=()=>setInviteRows([...inviteRows,{name:'',email:'',password:'',roleId:''}]);
  const updateRow=(index,key,value)=>setInviteRows(inviteRows.map((row,i)=>i===index?{...row,[key]:value}:row));
  const submitInvites=async(event)=>{event.preventDefault();setInviteError('');setInviteSuccess('');try{await Promise.all(inviteRows.map((row)=>api.post('/users/create',row)));setInviteSuccess(`${inviteRows.length} user${inviteRows.length>1?'s':''} created successfully.`);setInviteRows([{name:'',email:'',password:'',roleId:''}]);setShowInvite(false);queryClient.invalidateQueries({queryKey:['users']});}catch(inviteErrorResponse){setInviteError(inviteErrorResponse.response?.data?.error?.message||'Unable to create users.');}};
  if(isLoading)return <div className="h-40 animate-pulse rounded-xl bg-slate-200"/>;
  if(error)return <Empty text={error.response?.data?.error?.message||'Unable to load users.'}/>;
  const roleItems=rolesQuery.data?.items||[];
  return <><PageHeader title="Users" subtitle="Manage company users and memberships" action={<button onClick={()=>setShowInvite(!showInvite)} className="flex items-center gap-2 rounded-lg bg-[#0b1f3a] px-4 py-2.5 text-sm font-semibold text-white"><Plus size={17}/>Add users</button>}/><div className="mb-6 flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-4"><span className="mr-2 self-center text-sm font-semibold text-slate-500">View by role:</span>{roleItems.map(role=><Link key={role._id} to={`/users/role/${role._id}`} className="rounded-full bg-orange-50 px-4 py-2 text-sm font-semibold text-[#a96d00] transition hover:bg-[#ffc21a] hover:text-slate-950">{role.name}</Link>)}</div>{inviteSuccess&&<div className="mb-5 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{inviteSuccess}</div>}{showInvite&&<form onSubmit={submitInvites} className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-4 flex items-center justify-between"><div><h2 className="!m-0 !text-lg !font-bold">Add multiple users</h2><p className="mt-1 text-sm text-slate-500">Create secure login credentials and assign a role.</p></div><button type="button" onClick={addRow} className="rounded-lg border border-[#f5b400] px-3 py-2 text-sm font-semibold text-[#a96d00]">+ Add another</button></div><div className="space-y-3">{inviteRows.map((row,index)=><div key={index} className="grid gap-3 md:grid-cols-[1fr_1fr_1fr_1fr_auto]"><input required placeholder="Full name" value={row.name} onChange={e=>updateRow(index,'name',e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2.5"/><input required type="email" placeholder="Email address" value={row.email} onChange={e=>updateRow(index,'email',e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2.5"/><input required minLength={8} type="password" placeholder="Password (8+ chars)" value={row.password} onChange={e=>updateRow(index,'password',e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2.5"/><select required value={row.roleId} onChange={e=>updateRow(index,'roleId',e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2.5"><option value="">Select role</option>{roleItems.map(role=><option key={role._id} value={role._id}>{role.name}</option>)}</select>{inviteRows.length>1&&<button type="button" onClick={()=>setInviteRows(inviteRows.filter((_,i)=>i!==index))} className="rounded-lg px-3 text-red-600 hover:bg-red-50">Remove</button>}</div>)}</div>{inviteError&&<p className="mt-3 text-sm text-red-600">{inviteError}</p>}<button className="mt-5 rounded-lg bg-[#ff7a1a] px-5 py-2.5 text-sm font-semibold text-white">Create users</button></form>}{data.items.length?<div className="overflow-hidden rounded-xl border bg-white">{data.items.map(u=><div key={u.id} className="flex justify-between border-b p-4 text-sm last:border-0"><div><p className="font-medium">{u.name}</p><p className="text-slate-500">{u.email}</p></div><div className="text-right"><p>{u.role}</p><p className="text-slate-500">{u.status}</p></div></div>)}</div>:<Empty text="No users yet. Add your first user."/>}</>;
}

function UsersByRolePage(){const {roleId}=useParams();const usersQuery=useQuery({queryKey:['users','role',roleId],queryFn:async()=> (await api.get('/users')).data.data});const rolesQuery=useQuery({queryKey:['roles'],queryFn:async()=> (await api.get('/roles')).data.data});const [editing,setEditing]=useState(null);const [editForm,setEditForm]=useState({});const startEdit=(user)=>{setEditing(user.id);setEditForm({name:user.name,phone:user.phone||'',roleId:rolesQuery.data.items.find(r=>r.name===user.role)?._id||'',status:user.status==='Active'?'Active':'Inactive',membershipId:user.membershipId});};const saveEdit=async()=>{await api.patch(`/users/${editForm.membershipId}`,{name:editForm.name,phone:editForm.phone,roleId:editForm.roleId,status:editForm.status});setEditing(null);usersQuery.refetch();};if(usersQuery.isLoading||rolesQuery.isLoading)return <div className="h-40 animate-pulse rounded-xl bg-slate-200"/>;const role=rolesQuery.data.items.find(item=>item._id===roleId);const users=usersQuery.data.items.filter(user=>user.role===role?.name);return <><PageHeader title={role?.name||'Role users'} subtitle="Users assigned to this role" action={<Link to="/users" className="rounded-lg border bg-white px-4 py-2.5 text-sm font-medium">Back to users</Link>}/>{users.length?<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="overflow-x-auto"><table className="w-full min-w-[800px] text-left text-sm"><thead className="border-b bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="p-4">Name</th><th>Email</th><th>Mobile</th><th>Role</th><th>Status</th><th>Action</th></tr></thead><tbody>{users.map(user=><tr key={user.id} className="border-b last:border-0">{editing===user.id?<><td className="p-3"><input value={editForm.name} onChange={e=>setEditForm({...editForm,name:e.target.value})} className="w-full rounded border px-2 py-1.5"/></td><td>{user.email}</td><td><input value={editForm.phone} onChange={e=>setEditForm({...editForm,phone:e.target.value})} className="rounded border px-2 py-1.5"/></td><td><select value={editForm.roleId} onChange={e=>setEditForm({...editForm,roleId:e.target.value})} className="rounded border px-2 py-1.5">{rolesQuery.data.items.map(r=><option key={r._id} value={r._id}>{r.name}</option>)}</select></td><td><select value={editForm.status} onChange={e=>setEditForm({...editForm,status:e.target.value})} className="rounded border px-2 py-1.5"><option>Active</option><option>Inactive</option></select></td><td className="space-x-2"><button onClick={saveEdit} className="font-semibold text-emerald-700">Save</button><button onClick={()=>setEditing(null)} className="text-red-600">Cancel</button></td></>:<><td className="p-4 font-semibold text-slate-900">{user.name}</td><td>{user.email}</td><td>{user.phone||'—'}</td><td>{user.role}</td><td><span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">{user.status}</span></td><td><button onClick={()=>startEdit(user)} className="rounded-lg bg-[#0b1f3a] px-3 py-1.5 text-xs font-semibold text-white">Edit</button></td></>}</tr>)}</tbody></table></div></div>:<Empty text={`No users assigned to ${role?.name||'this role'} yet.`}/>}</>}
function RolesPage(){const {data,isLoading,error}=useQuery({queryKey:['roles'],queryFn:async()=> (await api.get('/roles')).data.data});return <><PageHeader title="Roles & Permissions" subtitle="Manage flexible company roles"/>{isLoading?<div className="h-32 animate-pulse rounded-xl bg-slate-200"/>:error?<Empty/>:<div className="grid gap-5 md:grid-cols-2">{data.items.map(r=><div key={r._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><div><h2 className="!m-0 !text-xl !font-bold text-slate-900">{r.name}</h2><p className="mt-1 text-xs text-slate-500">{r.permissions.length} permissions assigned</p></div><ShieldCheck className="text-[#f5b400]" size={24}/></div><div className="mt-4 max-h-40 overflow-y-auto border-t border-slate-100 pt-4"><div className="flex flex-wrap gap-2">{r.permissions.map(permission=><span key={permission} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">{permission}</span>)}</div></div></div>)}</div>}</>}
function CompanyPage(){const {data,isLoading,error}=useQuery({queryKey:['company'],queryFn:async()=> (await api.get('/companies')).data.data});if(isLoading)return <div className="h-40 animate-pulse rounded-xl bg-slate-200"/>;if(error)return <Empty text={error.response?.data?.error?.message||'Unable to load company.'}/>;const c=data.company;return <><PageHeader title="Company Profile" subtitle="Organization details"/><div className="rounded-xl border bg-white p-6"><h2 className="text-xl font-semibold">{c.name}</h2><div className="mt-6 grid gap-5 text-sm md:grid-cols-3"><div><p className="text-slate-500">Code</p><p>{c.code}</p></div><div><p className="text-slate-500">Business type</p><p>{c.businessType}</p></div><div><p className="text-slate-500">Status</p><p>{c.status}</p></div><div><p className="text-slate-500">Email</p><p>{c.email}</p></div><div><p className="text-slate-500">Location</p><p>{c.city}, {c.state}</p></div></div></div></>}
function Notifications(){const {data,isLoading}=useQuery({queryKey:['notifications'],queryFn:async()=> (await api.get('/notifications')).data.data});return <><PageHeader title="Notifications"/>{isLoading?<div className="h-32 animate-pulse rounded-xl bg-slate-200"/>:<div className="rounded-xl border bg-white">{data.items.length?data.items.map(n=><div key={n._id} className="border-b p-4 text-sm last:border-0"><p className="font-medium">{n.title}</p><p className="text-slate-500">{n.message}</p></div>):<Empty/>}</div>}</>}
function Profile(){const auth=useAuthStore(s=>s.data);return <><PageHeader title="Profile"/><div className="rounded-xl border bg-white p-6"><p className="font-semibold">{auth?.user?.name}</p><p className="mt-1 text-sm text-slate-500">{auth?.user?.email}</p></div></>}

function OperationsRouter({ division }) {
  const { module } = useParams();
  const pages = division === 'construction' ? constructionPages : division === 'finance' ? financePages : realEstatePages;
  const page = pages.find((item) => item.path === module);
  if (!page) return <Navigate to={division === 'construction' ? '/construction/sites' : division === 'finance' ? '/finance/accounts' : '/real-estate/leads'} />;
  return <GenericModulePage title={page.title} subtitle={page.subtitle} endpoint={page.endpoint} fields={page.fields} />;
}

function ResetPassword(){const [password,setPassword]=useState('');const [message,setMessage]=useState('');const token=window.location.pathname.split('/').pop();return <div className="flex min-h-screen items-center justify-center bg-slate-100"><form onSubmit={async(e)=>{e.preventDefault();try{await api.post('/auth/reset-password',{token,password});setMessage('Password reset successfully.')}catch(e){setMessage(e.response?.data?.error?.message||'Reset failed')}}} className="w-full max-w-md rounded-xl bg-white p-8"><h1 className="text-2xl font-semibold">Set new password</h1><input required minLength={8} type="password" value={password} onChange={e=>setPassword(e.target.value)} className="mt-5 w-full rounded-lg border px-4 py-3"/>{message&&<p className="mt-3 text-sm">{message}</p>}<button className="mt-4 w-full rounded-lg bg-teal-700 py-3 text-white">Reset password</button></form></div>}
function AcceptInvitation(){const [name,setName]=useState('');const [password,setPassword]=useState('');const [message,setMessage]=useState('');const token=window.location.pathname.split('/').pop();return <div className="flex min-h-screen items-center justify-center bg-slate-100"><form onSubmit={async(e)=>{e.preventDefault();try{await api.post('/auth/accept-invitation',{token,name,password});setMessage('Invitation accepted. You can now sign in.')}catch(e){setMessage(e.response?.data?.error?.message||'Invitation failed')}}} className="w-full max-w-md rounded-xl bg-white p-8"><h1 className="text-2xl font-semibold">Accept invitation</h1><input required value={name} onChange={e=>setName(e.target.value)} placeholder="Full name" className="mt-5 w-full rounded-lg border px-4 py-3"/><input required minLength={8} type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Password" className="mt-3 w-full rounded-lg border px-4 py-3"/>{message&&<p className="mt-3 text-sm">{message}</p>}<button className="mt-4 w-full rounded-lg bg-teal-700 py-3 text-white">Accept invitation</button></form></div>}

const landingModules = [
  ['Project Management', 'Plan projects, budgets, milestones and documents.', FolderKanban], ['Live Site Management', 'Daily reports, GPS, photos, labour and progress.', HardHat], ['Material Inventory', 'Track stock, transfers, consumption and alerts.', Boxes], ['Purchase & Vendors', 'Compare quotations, approve POs and manage GRNs.', Wallet], ['BOQ & Costing', 'Control estimates, variance and profitability.', BarChart3], ['CRM & Leads', 'Convert enquiries into site visits and bookings.', Users], ['Flat Inventory', 'Visual availability for flats, shops, offices and plots.', Building2], ['Accounts & Finance', 'Receipts, payments, GST, ledgers and reports.', FileCheck2], ['Labour & HRMS', 'Attendance, wages, payroll and safety training.', Users], ['Planning & Gantt', 'Dependencies, critical activities and delays.', CalendarDays], ['Quality & Safety', 'Inspections, incidents, snags and audits.', ShieldCheck], ['AI Assistant', 'Ask questions across your operational ERP data.', Smartphone],
];

function MarketingSite(){
  const [openFaq,setOpenFaq]=useState(null);
  const faqs=['Is my company data isolated from other tenants?','Can engineers submit reports from mobile?','Does KRAVI BUILD support GST and RERA workflows?','Can I manage multiple companies and projects?','Can you migrate data from Excel or Tally?','Are custom modules and reports available?'];
  return <div className="min-h-screen bg-[#f7f5f1] text-[#172033]">
    <nav className="sticky top-0 z-50 border-b border-white/20 bg-[#0b1f3a]/95 text-white backdrop-blur"><div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 lg:px-8"><a href="#top" className="flex items-center gap-2 text-xl font-bold"><Building2 className="text-[#ff7a1a]"/>KRAVI <span className="text-[#ff7a1a]">BUILD</span></a><div className="hidden items-center gap-6 text-sm text-slate-200 lg:flex"><a href="#features">Features</a><a href="#modules">Modules</a><a href="#who">Who it is for</a><a href="#pricing">Pricing</a><a href="#faq">FAQ</a></div><a href="#demo" className="rounded-full bg-[#ff7a1a] px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-orange-950/20">Book a Free Demo</a></div></nav>
    <main id="top">
      <section className="relative overflow-hidden bg-[#0b1f3a] text-white"><div className="absolute inset-0 opacity-20" style={{backgroundImage:`url(${loginBackground})`,backgroundSize:'cover',backgroundPosition:'center'}}/><div className="absolute inset-0 bg-gradient-to-r from-[#0b1f3a] via-[#0b1f3a]/95 to-[#0b1f3a]/55"/><div className="relative mx-auto grid max-w-7xl gap-12 px-5 py-24 lg:grid-cols-[1fr_.9fr] lg:items-center lg:px-8 lg:py-32"><div><p className="mb-5 inline-flex rounded-full border border-orange-400/30 bg-orange-400/10 px-4 py-2 text-sm font-medium text-orange-300">Construction & Real Estate Management ERP</p><h1 className="!mb-0 !mt-0 max-w-3xl !text-5xl !font-bold leading-[1.05] tracking-tight text-white sm:!text-7xl">One Platform.<br/><span className="text-[#ff7a1a]">Every Project.</span><br/>Complete Control.</h1><p className="mt-6 max-w-xl text-lg leading-8 text-slate-300">Build projects, control costs, manage live sites, sell inventory and collect payments from one powerful platform made for Indian construction businesses.</p><div className="mt-8 flex flex-wrap gap-4"><a href="#demo" className="flex items-center gap-2 rounded-full bg-[#ff7a1a] px-6 py-3.5 font-semibold text-white">Book a Free Demo <ArrowRight size={18}/></a><a href="#features" className="rounded-full border border-white/25 px-6 py-3.5 font-semibold text-white">Explore the platform</a></div><div className="mt-10 flex flex-wrap gap-6 text-sm text-slate-300"><span className="flex items-center gap-2"><Check className="text-[#ff7a1a]" size={18}/>18+ connected modules</span><span className="flex items-center gap-2"><Check className="text-[#ff7a1a]" size={18}/>GST & RERA ready</span></div></div><div className="relative"><div className="rounded-3xl border border-white/15 bg-white/10 p-3 shadow-2xl backdrop-blur"><div className="rounded-2xl bg-[#f7f5f1] p-5 text-[#172033]"><div className="flex items-center justify-between"><div><p className="text-xs text-slate-500">Owner Control Center</p><h3 className="mt-1 text-xl font-bold">Good morning, Owner</h3></div><span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-700">Live</span></div><div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-xl bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">Project value</p><p className="mt-2 text-2xl font-bold">₹24.8 Cr</p><p className="mt-1 text-xs text-emerald-600">+12.4% this quarter</p></div><div className="rounded-xl bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">Collections</p><p className="mt-2 text-2xl font-bold">₹8.6 Cr</p><p className="mt-1 text-xs text-orange-600">₹1.2 Cr pending</p></div></div><div className="mt-3 rounded-xl bg-white p-4 shadow-sm"><div className="flex justify-between text-sm font-semibold"><span>Portfolio progress</span><span className="text-orange-600">68%</span></div><div className="mt-3 h-3 rounded-full bg-slate-100"><div className="h-3 w-[68%] rounded-full bg-[#ff7a1a]"/></div><div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs"><span><b className="block text-lg text-slate-900">12</b>Projects</span><span><b className="block text-lg text-slate-900">248</b>Units</span><span><b className="block text-lg text-slate-900">436</b>Team</span></div></div></div></div><div className="absolute -bottom-5 -left-5 rounded-2xl bg-white p-4 text-[#172033] shadow-xl"><p className="text-xs text-slate-500">Today at sites</p><p className="mt-1 text-2xl font-bold">25 labour</p></div></div></div></section>
      <section className="border-b border-slate-200 bg-white"><div className="mx-auto grid max-w-7xl gap-6 px-5 py-8 sm:grid-cols-2 lg:grid-cols-4 lg:px-8"><div><p className="text-3xl font-bold text-[#0b1f3a]">18+</p><p className="text-sm text-slate-500">Connected modules</p></div><div><p className="text-3xl font-bold text-[#0b1f3a]">100%</p><p className="text-sm text-slate-500">Mobile-friendly workflows</p></div><div><p className="text-3xl font-bold text-[#0b1f3a]">GST</p><p className="text-sm text-slate-500">& RERA-ready processes</p></div><div><p className="text-3xl font-bold text-[#0b1f3a]">24/7</p><p className="text-sm text-slate-500">Owner visibility</p></div></div></section>
      <section id="features" className="mx-auto max-w-7xl px-5 py-24 lg:px-8"><div className="max-w-2xl"><p className="font-semibold text-[#ff7a1a]">WHY KRAVI BUILD</p><h2 className="mt-3 !text-4xl !font-bold text-[#0b1f3a]">Excel, WhatsApp and paper are costing you lakhs.</h2><p className="mt-4 text-lg text-slate-600">KRAVI BUILD connects the office, site, sales desk and finance team so decisions are based on live data—not yesterday's spreadsheet.</p></div><div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">{['Budget overruns','Material wastage','Delayed sites','Missed collections','Scattered documents','No owner visibility'].map((item,i)=><div key={item} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"><span className="text-3xl font-bold text-orange-200">0{i+1}</span><h3 className="mt-4 text-lg font-bold text-[#0b1f3a]">{item}</h3><p className="mt-2 text-sm text-slate-500">Replace fragmented work with one traceable, approval-ready workflow.</p></div>)}</div></section>
      <section className="bg-[#0b1f3a] py-20 text-white"><div className="mx-auto max-w-7xl px-5 lg:px-8"><p className="font-semibold text-[#ff7a1a]">ONE CONNECTED FLOW</p><h2 className="mt-3 !text-4xl !font-bold">From project planning to customer support.</h2><div className="mt-12 flex flex-wrap gap-3">{['Planning','Site Execution','Material','Purchase','Contractor','Costing','Sales','Booking','Collection','Accounting','Support'].map((item,i)=><div key={item} className="flex items-center gap-3 rounded-full border border-white/15 bg-white/10 px-4 py-3 text-sm"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#ff7a1a] text-xs font-bold">{i+1}</span>{item}</div>)}</div></div></section>
      <section id="modules" className="mx-auto max-w-7xl px-5 py-24 lg:px-8"><div className="flex flex-wrap items-end justify-between gap-5"><div><p className="font-semibold text-[#ff7a1a]">THE PLATFORM</p><h2 className="mt-3 !text-4xl !font-bold text-[#0b1f3a]">Everything your business needs to move faster.</h2></div><p className="max-w-md text-slate-500">Start with core ERP workflows and activate advanced capabilities as your business grows.</p></div><div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{landingModules.map(([title,desc,Icon])=><Link key={title} to={moduleCatalog.find(([, , moduleDescription])=>moduleDescription===desc)?.[1] || '/dashboard'} className="group rounded-2xl border border-slate-200 bg-white p-6 transition hover:-translate-y-1 hover:border-orange-300 hover:shadow-xl"><div className="flex items-start justify-between"><div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-50 text-[#ff7a1a]"><Icon size={22}/></div><ArrowRight className="mt-2 text-[#ff7a1a]" size={19}/></div><h3 className="mt-5 font-bold text-[#0b1f3a]">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-500">{desc}</p><span className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-[#ff7a1a]">Open module <ArrowRight size={15}/></span></Link>)}</div></section>
      <section id="pricing" className="bg-white py-24"><div className="mx-auto max-w-7xl px-5 lg:px-8"><div className="mx-auto max-w-2xl text-center"><p className="font-semibold text-[#ff7a1a]">SIMPLE SAAS PRICING</p><h2 className="mt-3 !text-4xl !font-bold text-[#0b1f3a]">Choose the operating system for your next stage.</h2><p className="mt-4 text-slate-500">Indicative pricing; final pricing depends on users, projects, storage and support.</p></div><div className="mt-12 grid gap-5 lg:grid-cols-4">{[['Starter','₹2,999','Small contractors'],['Professional','₹5,999','Growing construction companies'],['Business','₹9,999','Builders & developers'],['Enterprise','₹15,000+','Multi-project companies']].map(([name,price,forWho],i)=><div key={name} className={`rounded-2xl border p-7 ${i===1?'border-[#ff7a1a] shadow-xl ring-2 ring-orange-100':'border-slate-200'}`}><p className="font-bold text-[#0b1f3a]">{name}</p>{i===1&&<span className="mt-2 inline-block rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-700">Most Popular</span>}<p className="mt-6 text-4xl font-bold text-[#0b1f3a]">{price}<span className="text-sm font-normal text-slate-500"> / month</span></p><p className="mt-3 text-sm text-slate-500">{forWho}</p><ul className="mt-6 space-y-3 text-sm text-slate-600"><li className="flex gap-2"><Check size={17} className="text-emerald-600"/>Core ERP workflows</li><li className="flex gap-2"><Check size={17} className="text-emerald-600"/>Role-based access</li><li className="flex gap-2"><Check size={17} className="text-emerald-600"/>Reports and support</li></ul><a href="#demo" className={`mt-8 block rounded-full px-4 py-3 text-center text-sm font-bold ${i===1?'bg-[#ff7a1a] text-white':'border border-slate-300 text-[#0b1f3a]'}`}>{name==='Enterprise'?'Contact us':'Get started'}</a></div>)}</div></div></section>
      <section id="faq" className="mx-auto max-w-4xl px-5 py-24 lg:px-8"><div className="text-center"><p className="font-semibold text-[#ff7a1a]">FAQ</p><h2 className="mt-3 !text-4xl !font-bold text-[#0b1f3a]">Questions, answered clearly.</h2></div><div className="mt-10 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">{faqs.map((q,i)=><div key={q} className="p-5"><button onClick={()=>setOpenFaq(openFaq===i?null:i)} className="flex w-full items-center justify-between text-left font-semibold text-[#0b1f3a]"><span>{q}</span><ChevronDown className={`transition ${openFaq===i?'rotate-180':''}`} size={19}/></button>{openFaq===i&&<p className="mt-3 max-w-3xl text-sm leading-6 text-slate-500">Yes. KRAVI BUILD is designed around secure multi-tenant access, clear approvals, audit trails and practical workflows for Indian construction teams.</p>}</div>)}</div></section>
      <section id="demo" className="bg-[#0b1f3a] py-20 text-white"><div className="mx-auto grid max-w-7xl gap-10 px-5 lg:grid-cols-2 lg:items-center lg:px-8"><div><p className="font-semibold text-[#ff7a1a]">SEE KRAVI BUILD IN ACTION</p><h2 className="mt-3 !text-4xl !font-bold">Ready to control every project from one place?</h2><p className="mt-5 max-w-lg text-slate-300">Book a free product walkthrough. We will map your current projects, sites, costs and sales process to the right KRAVI BUILD setup.</p></div><form onSubmit={e=>{e.preventDefault();e.currentTarget.reset();alert('Thanks! Our team will contact you shortly.')}} className="grid gap-4 rounded-2xl bg-white p-6 text-[#172033] sm:grid-cols-2"><input required placeholder="Your name" className="rounded-lg border border-slate-300 px-4 py-3"/><input required placeholder="Company name" className="rounded-lg border border-slate-300 px-4 py-3"/><input required type="tel" placeholder="Phone number" className="rounded-lg border border-slate-300 px-4 py-3"/><input placeholder="City" className="rounded-lg border border-slate-300 px-4 py-3"/><select className="rounded-lg border border-slate-300 px-4 py-3 sm:col-span-2"><option>Company type</option><option>Builder / Developer</option><option>Contractor</option><option>Architect</option><option>Real Estate Agency</option></select><button className="rounded-full bg-[#ff7a1a] px-5 py-3 font-bold text-white sm:col-span-2">Book my free demo</button></form></div></section>
    </main><footer className="bg-[#07172b] py-10 text-slate-400"><div className="mx-auto flex max-w-7xl flex-col justify-between gap-5 px-5 sm:flex-row lg:px-8"><div><p className="text-lg font-bold text-white">KRAVI <span className="text-[#ff7a1a]">BUILD</span></p><p className="mt-2 text-sm">One Platform. Every Project. Complete Control.</p></div><p className="text-sm">© 2026 KRAVI BUILD. Construction & Real Estate ERP.</p></div></footer>
  </div>;
}

function Protected({children}){const data=useAuthStore(s=>s.data);return data?<>{children}</>:<Navigate to="/login"/>}
export default function App(){return <QueryClientProvider client={queryClient}><BrowserRouter><Routes><Route path="/" element={<MarketingSite/>}/><Route path="/login" element={<Login/>}/><Route path="/register" element={<Register/>}/><Route path="/forgot-password" element={<ForgotPassword/>}/><Route path="/reset-password/:token" element={<ResetPassword/>}/><Route path="/accept-invitation/:token" element={<AcceptInvitation/>}/><Route path="/*" element={<Protected><Shell/></Protected>}/></Routes></BrowserRouter></QueryClientProvider>}
