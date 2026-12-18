import { BrowserRouter, Navigate, Route, Routes, Link, useLocation, useParams } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useMutation, useQuery } from '@tanstack/react-query';
import { LayoutDashboard, Building2, FolderKanban, Users, Bell, LogOut, Menu, Plus, Search, ShieldCheck, HardHat } from 'lucide-react';
import { useState } from 'react';
import api, { setActiveCompany } from './api';
import { useAuthStore } from './store';
import { constructionPages, realEstatePages, financePages, GenericModulePage } from './Operations';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });

function AuthLayout({ children }) {
  return <div className="min-h-screen grid lg:grid-cols-[1.05fr_.95fr] bg-slate-950">{children}</div>;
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
    <div className="hidden lg:flex flex-col justify-between p-12 bg-[linear-gradient(145deg,#172033,#0f766e)] text-white">
      <div className="flex items-center gap-3 text-xl font-semibold"><Building2 /> KRAVI BUILD</div>
      <div><p className="text-4xl font-semibold leading-tight">Build smarter.<br/>Manage better.<br/><span className="text-teal-300">Grow faster.</span></p></div>
      <p className="text-sm text-slate-300">Construction & Real Estate Management ERP</p>
    </div>
    <div className="bg-white flex items-center justify-center p-8">
      <form onSubmit={submit} className="w-full max-w-md space-y-5">
        <div><p className="text-sm font-medium text-teal-700">Welcome back</p><h1 className="mt-1 text-3xl font-semibold">Sign in to KRAVI BUILD</h1></div>
        {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        <label className="block text-sm font-medium">Email<input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-teal-600" /></label>
        <label className="block text-sm font-medium">Password<input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-teal-600" /></label>
        <div className="flex justify-between text-sm"><Link className="text-teal-700" to="/forgot-password">Forgot password?</Link><Link className="text-teal-700" to="/register">Register company</Link></div>
        <button className="w-full rounded-lg bg-teal-700 px-4 py-3 font-medium text-white hover:bg-teal-800">Sign in</button>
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
    ['/company','Company',Building2],
    ['/roles','Roles & Permissions',ShieldCheck],
  ];
  return <div className="min-h-screen bg-[#f4f6f8]">
    <aside className={`fixed inset-y-0 left-0 z-30 w-64 bg-slate-900 text-slate-200 transition-transform ${mobile?'translate-x-0':'-translate-x-full'} lg:translate-x-0`}>
      <div className="flex h-16 items-center gap-3 px-6 text-lg font-semibold text-white"><Building2 className="text-teal-400"/>KRAVI BUILD</div>
      <nav className="mt-4 space-y-1 px-3">{nav.map(([to,label,Icon])=><Link key={to} to={to} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${location.pathname.startsWith(to)?'bg-teal-700 text-white':'hover:bg-slate-800'}`}><Icon size={18}/>{label}</Link>)}</nav>
    </aside>
    <div className="lg:pl-64"><header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b bg-white px-5 lg:px-8"><button onClick={()=>setMobile(!mobile)} className="lg:hidden"><Menu/></button><div className="hidden items-center gap-2 rounded-lg border px-3 py-2 text-sm text-slate-500 md:flex"><Search size={16}/>Search</div><div className="flex items-center gap-4"><Link to="/notifications"><Bell size={19}/></Link><div className="text-right text-sm"><p className="font-medium">{auth?.user?.name||'User'}</p><p className="text-xs text-slate-500">{auth?.activeCompanyId?'Active company':'No company'}</p></div><button title="Logout" onClick={()=>{logout();window.location.href='/login'}}><LogOut size={19}/></button></div></header><main className="p-5 lg:p-8"><Routes><Route path="/dashboard" element={<Dashboard/>}/><Route path="/projects/*" element={<Projects/>}/><Route path="/construction/:module" element={<OperationsRouter division="construction"/>}/>    <Route path="/real-estate/:module" element={<OperationsRouter division="realEstate"/>}/><Route path="/finance/:module" element={<OperationsRouter division="finance"/>}/><Route path="/users" element={<UsersPage/>}/><Route path="/roles" element={<RolesPage/>}/><Route path="/company" element={<CompanyPage/>}/><Route path="/notifications" element={<Notifications/>}/><Route path="/profile" element={<Profile/>}/><Route path="*" element={<Navigate to="/dashboard"/>}/></Routes></main></div>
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
  if(isLoading)return <div className="h-40 animate-pulse rounded-xl bg-slate-200"/>;
  if(error)return <Empty text={error.response?.data?.error?.message||'Unable to load users.'}/>;
  return <><PageHeader title="Users" subtitle="Manage company users and memberships" action={<button onClick={()=>window.location.href='/users'} className="rounded-lg border bg-white px-4 py-2.5 text-sm"><Plus size={17}/></button>}/>{data.items.length?<div className="overflow-hidden rounded-xl border bg-white">{data.items.map(u=><div key={u.id} className="flex justify-between border-b p-4 text-sm last:border-0"><div><p className="font-medium">{u.name}</p><p className="text-slate-500">{u.email}</p></div><div className="text-right"><p>{u.role}</p><p className="text-slate-500">{u.status}</p></div></div>)}</div>:<Empty/>}</>;
}
function RolesPage(){const {data,isLoading,error}=useQuery({queryKey:['roles'],queryFn:async()=> (await api.get('/roles')).data.data});return <><PageHeader title="Roles & Permissions" subtitle="Manage flexible company roles"/>{isLoading?<div className="h-32 animate-pulse rounded-xl bg-slate-200"/>:error?<Empty/>:<div className="grid gap-4 md:grid-cols-2">{data.items.map(r=><div key={r._id} className="rounded-xl border bg-white p-5"><h2 className="font-semibold">{r.name}</h2><p className="mt-3 text-sm text-slate-500">{r.permissions.join(', ')}</p></div>)}</div>}</>}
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

function Protected({children}){const data=useAuthStore(s=>s.data);return data?<>{children}</>:<Navigate to="/login"/>}
export default function App(){return <QueryClientProvider client={queryClient}><BrowserRouter><Routes><Route path="/login" element={<Login/>}/><Route path="/register" element={<Register/>}/><Route path="/forgot-password" element={<ForgotPassword/>}/><Route path="/reset-password/:token" element={<ResetPassword/>}/><Route path="/accept-invitation/:token" element={<AcceptInvitation/>}/><Route path="/*" element={<Protected><Shell/></Protected>}/></Routes></BrowserRouter></QueryClientProvider>}
