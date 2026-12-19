/* oxlint-disable react/only-export-components */
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Plus, Search, HardHat, Building, Users, Package, ShoppingCart, ShieldCheck, Wrench, ClipboardCheck, MapPin } from 'lucide-react';
import api from './api';

const queryClientKey = ['operations'];

export function PageHeader({ title, subtitle, action }) {
  return <div className="mb-6 flex items-end justify-between gap-4"><div><h1 className="!mb-0 !mt-0 !text-2xl !font-semibold text-slate-900">{title}</h1>{subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}</div>{action}</div>;
}

export function GenericModulePage({ title, subtitle, endpoint, fields = [] }) {
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(() => Object.fromEntries(fields.map((field) => [field.name, field.default || ''])));
  const query = useQuery({
    queryKey: [...queryClientKey, endpoint, search],
    queryFn: async () => (await api.get(endpoint, { params: { search, limit: 100 } })).data.data,
  });
  const mutation = useMutation({
    mutationFn: async () => {
      const payload = { ...form };
      for (const key of Object.keys(payload)) {
        if (key.endsWith('Json')) {
          const target = key === 'linesJson' ? 'lines' : key === 'categoriesJson' ? 'categories' : key === 'stepsJson' ? 'steps' : key;
          payload[target] = JSON.parse(payload[key] || '[]');
          delete payload[key];
        }
      }
      return (await api.post(endpoint, payload)).data;
    },
    onSuccess: () => query.refetch(),
  });

  const submit = async (event) => {
    event.preventDefault();
    await mutation.mutateAsync();
    setShowForm(false);
  };

  return <>
    <PageHeader title={title} subtitle={subtitle} action={<button type="button" onClick={() => setShowForm(!showForm)} className="flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white"><Plus size={17}/>Create</button>} />
    <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 md:max-w-md"><Search size={17} className="text-slate-400"/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`Search ${title.toLowerCase()}`} className="w-full border-0 bg-transparent text-sm outline-none"/></div>
    {showForm && <form onSubmit={submit} className="mb-6 grid gap-4 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-3">
      {fields.map((field) => <label key={field.name} className="text-sm font-medium text-slate-700">{field.label}
        {field.type === 'select' ? <select required={field.required} value={form[field.name]} onChange={(event) => setForm({ ...form, [field.name]: event.target.value })} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5">{field.options.map((option) => <option key={option} value={option}>{option}</option>)}</select>
          : <input required={field.required} type={field.type || 'text'} value={form[field.name]} onChange={(event) => setForm({ ...form, [field.name]: event.target.value })} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5"/>}
      </label>)}
      <div className="md:col-span-3"><button className="rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white">Save {title}</button>{mutation.isError && <p className="mt-2 text-sm text-red-600">{mutation.error?.response?.data?.error?.message || 'Unable to save record'}</p>}</div>
    </form>}
    {query.isLoading ? <div className="h-40 animate-pulse rounded-xl bg-slate-200"/> : query.isError ? <div className="rounded-xl border border-dashed bg-white py-16 text-center text-sm text-red-600">{query.error?.response?.data?.error?.message || 'Unable to load records'}</div>
      : <div className="overflow-hidden rounded-xl border border-slate-200 bg-white"><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b bg-slate-50 text-slate-500"><tr><th className="p-4">Name / Reference</th><th>Project / Code</th><th>Status</th><th>Updated</th></tr></thead><tbody>{(query.data?.items || []).map((item) => <tr key={item._id} className="border-b last:border-0"><td className="p-4 font-medium">{item.name || item.unitNumber || item.bookingNumber || item.billNumber || item.poNumber || item.employeeCode || item.agreementNumber || item.receiptNumber || item._id}</td><td>{item.code || item.projectId || item.propertyType || '-'}</td><td>{item.status || item.availabilityStatus || '-'}</td><td>{item.updatedAt ? new Date(item.updatedAt).toLocaleDateString() : '-'}</td></tr>)}</tbody></table></div>{!query.data?.items?.length && <div className="py-14 text-center text-sm text-slate-500">No records yet. Create the first {title.toLowerCase()} record.</div>}</div>}
  </>;
}

export const constructionPages = [
  { path: 'sites', title: 'Sites', subtitle: 'Projects, locations and site teams', endpoint: '/construction/sites', permissionHint: 'sites', icon: MapPin, fields: [{name:'name',label:'Site name',required:true},{name:'code',label:'Site code',required:true},{name:'projectId',label:'Project ID',required:true},{name:'address',label:'Address'}] },
  { path: 'daily-reports', title: 'Daily Site Reports', subtitle: 'Weather, work, labour and safety records', endpoint: '/construction/dsr', icon: ClipboardCheck, fields: [{name:'projectId',label:'Project ID',required:true},{name:'siteId',label:'Site ID',required:true},{name:'reportingDate',label:'Reporting date',type:'date',required:true},{name:'weather',label:'Weather'}] },
  { path: 'tasks', title: 'Tasks & Timeline', subtitle: 'Assignments, dependencies and milestones', endpoint: '/construction/tasks', icon: HardHat, fields: [{name:'name',label:'Task name',required:true},{name:'projectId',label:'Project ID',required:true},{name:'startDate',label:'Start date',type:'date'},{name:'dueDate',label:'Due date',type:'date'},{name:'status',label:'Status',type:'select',default:'Not Started',options:['Not Started','In Progress','Under Review','Completed','Delayed','On Hold','Cancelled']}] },
  { path: 'boq', title: 'BOQ & Estimation', subtitle: 'Versions, quantities and approval', endpoint: '/construction/boq', icon: ClipboardCheck, fields: [{name:'name',label:'BOQ name',required:true},{name:'code',label:'BOQ code',required:true},{name:'projectId',label:'Project ID',required:true},{name:'totalAmount',label:'Total amount',type:'number'}] },
  { path: 'inventory', title: 'Inventory', subtitle: 'Materials, warehouses and stock movements', endpoint: '/construction/materials', icon: Package, fields: [{name:'name',label:'Material name',required:true},{name:'code',label:'Material code',required:true},{name:'category',label:'Category'},{name:'unit',label:'Unit',required:true},{name:'reorderLevel',label:'Reorder level',type:'number'}] },
  { path: 'vendors', title: 'Vendors', subtitle: 'Vendor profiles and restricted finance details', endpoint: '/construction/vendors', icon: Users, fields: [{name:'name',label:'Vendor name',required:true},{name:'code',label:'Vendor code',required:true},{name:'mobile',label:'Mobile'},{name:'gstin',label:'GSTIN'}] },
  { path: 'purchase-orders', title: 'Purchase Orders', subtitle: 'Requisitions, approvals and goods receipt', endpoint: '/construction/purchase-orders', icon: ShoppingCart, fields: [{name:'poNumber',label:'PO number',required:true},{name:'projectId',label:'Project ID',required:true},{name:'vendorId',label:'Vendor ID',required:true},{name:'paymentTerms',label:'Payment terms'}] },
  { path: 'contractors', title: 'Contractors', subtitle: 'Work orders, bills and contractor records', endpoint: '/construction/contractors', icon: Wrench, fields: [{name:'name',label:'Contractor name',required:true},{name:'code',label:'Contractor code',required:true},{name:'mobile',label:'Mobile'},{name:'gstin',label:'GSTIN'}] },
  { path: 'labour', title: 'Labour', subtitle: 'Labour registration and attendance', endpoint: '/construction/labour', icon: Users, fields: [{name:'name',label:'Labour name',required:true},{name:'employeeCode',label:'Employee code',required:true},{name:'category',label:'Category'},{name:'wageType',label:'Wage type',type:'select',default:'Daily',options:['Daily','Monthly']},{name:'wageAmount',label:'Wage amount',type:'number'}] },
  { path: 'equipment', title: 'Machinery & Equipment', subtitle: 'Availability, usage and maintenance', endpoint: '/construction/equipment', icon: Wrench, fields: [{name:'name',label:'Equipment name',required:true},{name:'code',label:'Equipment code',required:true},{name:'category',label:'Category'},{name:'ownership',label:'Ownership',type:'select',default:'Owned',options:['Owned','Rented']}] },
  { path: 'quality', title: 'Quality', subtitle: 'Inspection checklists and defects', endpoint: '/construction/quality-inspections', icon: ShieldCheck, fields: [{name:'inspectionType',label:'Inspection type',required:true},{name:'projectId',label:'Project ID',required:true},{name:'inspectorId',label:'Inspector ID',required:true},{name:'inspectionDate',label:'Inspection date',type:'date',required:true},{name:'result',label:'Result',type:'select',default:'Pass',options:['Pass','Fail','Reinspection']}] },
  { path: 'safety', title: 'Safety', subtitle: 'PPE, incidents and corrective actions', endpoint: '/construction/safety-incidents', icon: ShieldCheck, fields: [{name:'projectId',label:'Project ID',required:true},{name:'incidentType',label:'Incident type'},{name:'severity',label:'Severity',type:'select',default:'Low',options:['Low','Medium','High','Critical']},{name:'observations',label:'Observations'}] },
];

export const realEstatePages = [
  { path: 'leads', title: 'CRM Leads', subtitle: 'Lead sourcing, follow-ups and qualification', endpoint: '/real-estate/leads', icon: Users, fields: [{name:'name',label:'Lead name',required:true},{name:'mobile',label:'Mobile',required:true},{name:'email',label:'Email',type:'email'},{name:'source',label:'Source',type:'select',default:'Website',options:['Website','WhatsApp','Social Media','Walk-in','Referral','Channel Partner','Advertisement','Other']},{name:'budget',label:'Budget',type:'number'}] },
  { path: 'channel-partners', title: 'Channel Partners', subtitle: 'Partner access and commission terms', endpoint: '/real-estate/channel-partners', icon: Users, fields: [{name:'name',label:'Partner name',required:true},{name:'code',label:'Partner code',required:true},{name:'mobile',label:'Mobile'},{name:'email',label:'Email',type:'email'}] },
  { path: 'buildings', title: 'Buildings', subtitle: 'Project buildings and wing structure', endpoint: '/real-estate/buildings', icon: Building, fields: [{name:'name',label:'Building name',required:true},{name:'code',label:'Building code',required:true},{name:'projectId',label:'Project ID',required:true}] },
  { path: 'units', title: 'Property Dealing', subtitle: 'Flats, shops, offices, plots and customer deals', endpoint: '/real-estate/units', icon: Building, fields: [{name:'unitNumber',label:'Unit number',required:true},{name:'projectId',label:'Project ID',required:true},{name:'buildingId',label:'Building ID',required:true},{name:'wingId',label:'Wing ID',required:true},{name:'floorId',label:'Floor ID',required:true},{name:'propertyType',label:'Property type',type:'select',default:'Flat',options:['Flat','Shop','Office','Plot','Villa','Other']},{name:'currentPrice',label:'Current price',type:'number'}] },
  { path: 'customers', title: 'Customers', subtitle: 'Profiles, communications and KYC references', endpoint: '/real-estate/customers', icon: Users, fields: [{name:'name',label:'Customer name',required:true},{name:'mobile',label:'Mobile',required:true},{name:'email',label:'Email',type:'email'},{name:'customerType',label:'Customer type',type:'select',default:'Individual',options:['Individual','Company','NRI']},{name:'address',label:'Address'}] },
  { path: 'bookings', title: 'Bookings', subtitle: 'Reservation, approval and confirmation', endpoint: '/real-estate/bookings', icon: ClipboardCheck, fields: [{name:'bookingNumber',label:'Booking number'},{name:'projectId',label:'Project ID',required:true},{name:'unitId',label:'Unit ID',required:true},{name:'customerId',label:'Customer ID',required:true},{name:'basePrice',label:'Base price',type:'number'},{name:'discount',label:'Discount',type:'number'},{name:'finalPrice',label:'Final price',type:'number'}] },
  { path: 'agreements', title: 'Agreements', subtitle: 'Agreement records and registration status', endpoint: '/real-estate/agreements', icon: ClipboardCheck, fields: [{name:'agreementNumber',label:'Agreement number',required:true},{name:'projectId',label:'Project ID',required:true},{name:'bookingId',label:'Booking ID',required:true},{name:'customerId',label:'Customer ID',required:true},{name:'unitId',label:'Unit ID',required:true}] },
  { path: 'payment-schedules', title: 'Payment Schedules', subtitle: 'Milestones, instalments and outstanding amounts', endpoint: '/real-estate/payment-schedules', icon: ShoppingCart, fields: [{name:'name',label:'Schedule name',required:true},{name:'projectId',label:'Project ID',required:true},{name:'bookingId',label:'Booking ID',required:true},{name:'percentage',label:'Percentage',type:'number'},{name:'amount',label:'Amount',type:'number'},{name:'dueDate',label:'Due date',type:'date',required:true}] },
  { path: 'collections', title: 'Collections', subtitle: 'Authorized receipts and partial payments', endpoint: '/real-estate/collections', icon: ShoppingCart, fields: [{name:'projectId',label:'Project ID',required:true},{name:'bookingId',label:'Booking ID',required:true},{name:'customerId',label:'Customer ID',required:true},{name:'amount',label:'Amount',type:'number',required:true},{name:'paymentReference',label:'Payment reference',required:true}] },
];

export const financePages = [
  { path: 'accounts', title: 'Chart of Accounts', subtitle: 'Account codes, groups and opening balances', endpoint: '/finance/accounts', icon: ClipboardCheck, fields: [{name:'code',label:'Account code',required:true},{name:'name',label:'Account name',required:true},{name:'category',label:'Category',type:'select',required:true,options:['Assets','Liabilities','Equity','Income','Expenses']},{name:'accountGroup',label:'Account group'},{name:'openingBalance',label:'Opening balance',type:'number'}] },
  { path: 'journals', title: 'Journal Entries', subtitle: 'Balanced debit and credit entries', endpoint: '/finance/journals', icon: ClipboardCheck, fields: [{name:'entryNumber',label:'Entry number',required:true},{name:'entryDate',label:'Entry date',type:'date',required:true},{name:'narration',label:'Narration'},{name:'linesJson',label:'Lines JSON',required:true}] },
  { path: 'invoices', title: 'Customer Invoices', subtitle: 'GST-ready receivable invoices', endpoint: '/finance/invoices', icon: ShoppingCart, fields: [{name:'invoiceNumber',label:'Invoice number',required:true},{name:'customerId',label:'Customer ID',required:true},{name:'invoiceDate',label:'Invoice date',type:'date',required:true},{name:'dueDate',label:'Due date',type:'date',required:true},{name:'discount',label:'Discount',type:'number'}] },
  { path: 'vendor-bills', title: 'Vendor Bills', subtitle: 'Purchase invoices and vendor payables', endpoint: '/finance/vendor-bills', icon: ShoppingCart, fields: [{name:'billNumber',label:'Bill number',required:true},{name:'vendorId',label:'Vendor ID',required:true},{name:'billDate',label:'Bill date',type:'date',required:true},{name:'dueDate',label:'Due date',type:'date'}] },
  { path: 'payments', title: 'Payments', subtitle: 'Incoming, outgoing and allocated payments', endpoint: '/finance/payments', icon: ShoppingCart, fields: [{name:'direction',label:'Direction',type:'select',required:true,options:['Incoming','Outgoing']},{name:'partyType',label:'Party type',type:'select',required:true,options:['Customer','Vendor','Contractor','Other']},{name:'partyId',label:'Party ID',required:true},{name:'amount',label:'Amount',type:'number',required:true},{name:'method',label:'Method',type:'select',required:true,options:['Cash','Bank Transfer','UPI','Cheque','Other']},{name:'reference',label:'Payment reference',required:true},{name:'paymentDate',label:'Payment date',type:'date',required:true}] },
  { path: 'expenses', title: 'Expenses', subtitle: 'Expense claims and approval workflow', endpoint: '/finance/expenses', icon: ShoppingCart, fields: [{name:'category',label:'Category',required:true},{name:'expenseDate',label:'Expense date',type:'date',required:true},{name:'amount',label:'Amount',type:'number',required:true},{name:'paymentMethod',label:'Payment method',type:'select',required:true,options:['Cash','Bank Transfer','UPI','Cheque','Other']},{name:'description',label:'Description'}] },
  { path: 'budgets', title: 'Project Budgets', subtitle: 'Budget categories and approval versions', endpoint: '/finance/budgets', icon: ClipboardCheck, fields: [{name:'name',label:'Budget name',required:true},{name:'projectId',label:'Project ID',required:true},{name:'categoriesJson',label:'Categories JSON',required:true}] },
  { path: 'approvals', title: 'Approvals', subtitle: 'Sequential and role-based workflow', endpoint: '/finance/approvals', icon: ShieldCheck, fields: [{name:'entityType',label:'Entity type',required:true},{name:'entityId',label:'Entity ID',required:true},{name:'documentNumber',label:'Document number'},{name:'stepsJson',label:'Steps JSON',required:true}] },
];
