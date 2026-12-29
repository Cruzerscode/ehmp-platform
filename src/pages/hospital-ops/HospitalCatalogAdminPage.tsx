import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  Eye,
  EyeOff,
  Lock,
  Pencil,
  Pill,
  Plus,
  Search,
  ShieldCheck,
  Tags,
  Trash2,
  Upload,
} from 'lucide-react';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import {
  NIGERIAN_CONSUMABLES_PRESETS,
  ROLE_LABELS,
} from '../../services/hospitalOpsStorage';
import { downloadCsv, formatCurrency, formatDate } from '../../services/formatters';
import {
  HospitalServiceCategory,
  HospitalServiceItem,
  HospitalServiceTargetDepartment,
  HospitalStaffRole,
  PharmacyMedication,
} from '../../types/hospitalOps';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { FormField, inputClassName } from '../../components/ui/FormField';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { Tabs } from '../../components/ui/Tabs';

const SERVICE_CATEGORIES: HospitalServiceCategory[] = [
  'Consultation',
  'Nursing & Procedures',
  'Laboratory',
  'Radiology',
  'Emergency',
  'Antenatal & Surgery',
];

const TARGET_DEPARTMENTS: Array<{ value: HospitalServiceTargetDepartment; label: string }> = [
  { value: 'doctor', label: 'Doctor' },
  { value: 'nurse', label: 'Nurse' },
  { value: 'laboratory', label: 'Laboratory' },
  { value: 'radiology', label: 'Radiology' },
  { value: 'pharmacy', label: 'Pharmacy' },
];

const DOSAGE_FORMS: PharmacyMedication['dosageForm'][] = [
  'Tablet',
  'Capsule',
  'Syrup',
  'Injection',
  'Inhaler',
  'IV Fluid',
  'Consumable',
];

const CONFIGURABLE_ROLES: Array<{ role: HospitalStaffRole; note: string }> = [
  { role: 'receptionist_cashier', note: 'Live search during Walk-In Drug Sale / POS & billing.' },
  { role: 'doctor', note: 'View live stock & NGN prices while prescribing.' },
  { role: 'nurse', note: 'Check ward consumables, IV fluids & injection availability.' },
  { role: 'lab_scientist', note: 'Inspect dispensary queue & reagent/consumable prices.' },
  { role: 'pharmacist', note: 'Manage pharmacy stock, batches, expiry & dispensing prices.' },
];

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let current = '';
  let inQuotes = false;
  let row: string[] = [];

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (ch === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      row.push(current.trim());
      current = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && next === '\n') i++;
      row.push(current.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      current = '';
    } else {
      current += ch;
    }
  }
  row.push(current.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

export function HospitalCatalogAdminPage() {
  const {
    activeData,
    activeRole,
    addServiceItem,
    updateServiceItem,
    deleteServiceItem,
    bulkImportServices,
    addMedication,
    updateMedication,
    bulkImportMedications,
    setInventoryVisibleRoles,
  } = useHospitalOps();

  const [tab, setTab] = useState<'services' | 'inventory' | 'visibility'>('services');
  const [svcSearch, setSvcSearch] = useState('');
  const [svcCategoryFilter, setSvcCategoryFilter] = useState<'All' | HospitalServiceCategory>('All');
  const [medSearch, setMedSearch] = useState('');
  const [importFeedback, setImportFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const svcFileRef = useRef<HTMLInputElement>(null);
  const medFileRef = useRef<HTMLInputElement>(null);

  // Service Modal State
  const [svcModalOpen, setSvcModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<HospitalServiceItem | null>(null);
  const [svcCode, setSvcCode] = useState('');
  const [svcName, setSvcName] = useState('');
  const [svcCat, setSvcCat] = useState<HospitalServiceCategory>('Consultation');
  const [svcPrice, setSvcPrice] = useState('5000');
  const [svcDept, setSvcDept] = useState<HospitalServiceTargetDepartment>('doctor');
  const [svcActive, setSvcActive] = useState(true);

  // Medication / Consumable Modal State
  const [medModalOpen, setMedModalOpen] = useState(false);
  const [editingMed, setEditingMed] = useState<PharmacyMedication | null>(null);
  const [medSku, setMedSku] = useState('');
  const [medName, setMedName] = useState('');
  const [medGeneric, setMedGeneric] = useState('');
  const [medCat, setMedCat] = useState('Medical Consumable');
  const [medForm, setMedForm] = useState<PharmacyMedication['dosageForm']>('Consumable');
  const [medStrength, setMedStrength] = useState('');
  const [medPrice, setMedPrice] = useState('500');
  const [medStock, setMedStock] = useState('100');
  const [medReorder, setMedReorder] = useState('25');
  const [medBatch, setMedBatch] = useState('BCH-2026A');
  const [medExpiry, setMedExpiry] = useState('2028-12-31');
  const [medSupplier, setMedSupplier] = useState('Standard Hospital Supplies');

  const services = activeData?.services ?? [];
  const medications = activeData?.medications ?? [];
  const visibleRoles = activeData?.inventoryVisibleRoles ?? ['hospital_admin'];

  const filteredServices = useMemo(() => {
    const q = svcSearch.trim().toLowerCase();
    return services.filter((s) => {
      const catOk = svcCategoryFilter === 'All' || s.category === svcCategoryFilter;
      if (!catOk) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.targetDepartment.toLowerCase().includes(q)
      );
    });
  }, [services, svcSearch, svcCategoryFilter]);

  const filteredMeds = useMemo(() => {
    const q = medSearch.trim().toLowerCase();
    if (!q) return medications;
    return medications.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.genericName.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        m.dosageForm.toLowerCase().includes(q)
    );
  }, [medications, medSearch]);

  if (!activeData) return null;

  if (activeRole !== 'hospital_admin') {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-3">
        <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
          <Lock className="w-5 h-5" />
        </div>
        <h2 className="text-base font-semibold font-display text-[#0F172A]">
          Hospital Administrator Access Required
        </h2>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          Only the Hospital Administrator can manage master service pricing, bulk-import CSV catalogs, or modify inventory visibility permissions across staff roles.
        </p>
      </div>
    );
  }

  const openNewService = () => {
    setEditingService(null);
    setSvcCode('');
    setSvcName('');
    setSvcCat('Consultation');
    setSvcPrice('5000');
    setSvcDept('doctor');
    setSvcActive(true);
    setSvcModalOpen(true);
  };

  const openEditService = (svc: HospitalServiceItem) => {
    setEditingService(svc);
    setSvcCode(svc.code);
    setSvcName(svc.name);
    setSvcCat(svc.category);
    setSvcPrice(String(svc.priceNgn));
    setSvcDept(svc.targetDepartment);
    setSvcActive(svc.active);
    setSvcModalOpen(true);
  };

  const handleSaveService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!svcName.trim()) return;
    const priceNum = Math.max(0, Math.round(Number(svcPrice) || 0));
    const code =
      svcCode.trim().toUpperCase() ||
      `SVC-${svcName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase()}-${Math.floor(10 + Math.random() * 89)}`;

    if (editingService) {
      updateServiceItem(editingService.id, {
        code,
        name: svcName.trim(),
        category: svcCat,
        priceNgn: priceNum,
        targetDepartment: svcDept,
        active: svcActive,
      });
    } else {
      addServiceItem({
        code,
        name: svcName.trim(),
        category: svcCat,
        priceNgn: priceNum,
        targetDepartment: svcDept,
        active: svcActive,
      });
    }
    setSvcModalOpen(false);
  };

  const openNewMed = () => {
    setEditingMed(null);
    setMedSku('');
    setMedName('');
    setMedGeneric('');
    setMedCat('Medical Consumable');
    setMedForm('Consumable');
    setMedStrength('');
    setMedPrice('500');
    setMedStock('100');
    setMedReorder('25');
    setMedBatch('BCH-2026A');
    setMedExpiry('2028-12-31');
    setMedSupplier('Standard Hospital Supplies');
    setMedModalOpen(true);
  };

  const openEditMed = (med: PharmacyMedication) => {
    setEditingMed(med);
    setMedSku(med.sku);
    setMedName(med.name);
    setMedGeneric(med.genericName);
    setMedCat(med.category);
    setMedForm(med.dosageForm);
    setMedStrength(med.strength);
    setMedPrice(String(med.unitPrice));
    setMedStock(String(med.stockQuantity));
    setMedReorder(String(med.reorderLevel));
    setMedBatch(med.batchNumber);
    setMedExpiry(med.expiryDate);
    setMedSupplier(med.supplier);
    setMedModalOpen(true);
  };

  const handleSaveMed = (e: React.FormEvent) => {
    e.preventDefault();
    if (!medName.trim()) return;
    const payload: Omit<PharmacyMedication, 'id'> = {
      sku:
        medSku.trim().toUpperCase() ||
        `PHM-${medName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase()}-${Math.floor(10 + Math.random() * 89)}`,
      name: medName.trim(),
      genericName: medGeneric.trim() || medName.trim(),
      category: medCat.trim() || 'General',
      dosageForm: medForm,
      strength: medStrength.trim() || 'Standard',
      unitPrice: Math.max(0, Number(medPrice) || 0),
      stockQuantity: Math.max(0, Math.round(Number(medStock) || 0)),
      reorderLevel: Math.max(1, Math.round(Number(medReorder) || 10)),
      batchNumber: medBatch.trim() || 'BCH-NEW',
      expiryDate: medExpiry || '2028-12-31',
      supplier: medSupplier.trim() || 'Approved Supplier',
    };

    if (editingMed) {
      updateMedication(editingMed.id, payload);
    } else {
      addMedication(payload);
    }
    setMedModalOpen(false);
  };

  const handleLoadConsumablePresets = () => {
    const count = bulkImportMedications(NIGERIAN_CONSUMABLES_PRESETS);
    setImportFeedback({
      kind: 'success',
      text: `Loaded ${count} common Nigerian hospital consumables (Syringe 5ml, IV Cannula, Normal Saline 500ml, Surgical Gloves, Adrenaline Injection).`,
    });
  };

  const handleDownloadServicesTemplate = () => {
    downloadCsv(
      `${activeData.tenantCode}-service-catalog.csv`,
      ['code', 'name', 'category', 'priceNgn', 'targetDepartment', 'active'],
      services.map((s) => [s.code, s.name, s.category, s.priceNgn, s.targetDepartment, s.active ? 'true' : 'false'])
    );
  };

  const handleDownloadInventoryTemplate = () => {
    const rows =
      medications.length > 0
        ? medications.map((m) => [
            m.sku,
            m.name,
            m.genericName,
            m.category,
            m.dosageForm,
            m.strength,
            m.unitPrice,
            m.stockQuantity,
            m.reorderLevel,
            m.batchNumber,
            m.expiryDate,
            m.supplier,
          ])
        : NIGERIAN_CONSUMABLES_PRESETS.map((m) => [
            m.sku,
            m.name,
            m.genericName,
            m.category,
            m.dosageForm,
            m.strength,
            m.unitPrice,
            m.stockQuantity,
            m.reorderLevel,
            m.batchNumber,
            m.expiryDate,
            m.supplier,
          ]);
    downloadCsv(
      `${activeData.tenantCode}-inventory-catalog.csv`,
      [
        'sku',
        'name',
        'genericName',
        'category',
        'dosageForm',
        'strength',
        'unitPrice',
        'stockQuantity',
        'reorderLevel',
        'batchNumber',
        'expiryDate',
        'supplier',
      ],
      rows
    );
  };

  const handleImportServicesCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportFeedback(null);
    try {
      const text = await file.text();
      const rows = parseCsvRows(text);
      if (rows.length < 2) {
        setImportFeedback({ kind: 'error', text: 'CSV must include a header row and at least one service row.' });
        return;
      }
      const header = rows[0].map((h) => h.toLowerCase().trim());
      const idx = (key: string) => header.indexOf(key.toLowerCase());
      const parsed: Array<Omit<HospitalServiceItem, 'id' | 'hospitalId'>> = [];
      for (const r of rows.slice(1)) {
        const name = r[idx('name')] ?? r[1] ?? '';
        if (!name.trim()) continue;
        const rawCat = r[idx('category')] ?? r[2] ?? 'Consultation';
        const category = SERVICE_CATEGORIES.includes(rawCat as HospitalServiceCategory)
          ? (rawCat as HospitalServiceCategory)
          : 'Consultation';
        const rawDept = (r[idx('targetDepartment')] ?? r[4] ?? 'doctor').toLowerCase();
        const targetDepartment = TARGET_DEPARTMENTS.some((d) => d.value === rawDept)
          ? (rawDept as HospitalServiceTargetDepartment)
          : 'doctor';
        const priceNgn = Math.max(0, Number(String(r[idx('priceNgn')] ?? r[3] ?? '0').replace(/[^0-9.]/g, '')) || 0);
        const code = (r[idx('code')] ?? r[0] ?? `SVC-${parsed.length + 1}`).trim().toUpperCase();
        const activeRaw = (r[idx('active')] ?? r[5] ?? 'true').toLowerCase();
        parsed.push({
          code,
          name: name.trim(),
          category,
          priceNgn,
          targetDepartment,
          active: activeRaw !== 'false' && activeRaw !== '0' && activeRaw !== 'no',
        });
      }
      if (parsed.length === 0) {
        setImportFeedback({ kind: 'error', text: 'No valid service rows found in the uploaded CSV.' });
        return;
      }
      const count = bulkImportServices(parsed);
      setImportFeedback({ kind: 'success', text: `Imported/updated ${count} hospital service(s) from CSV.` });
    } catch {
      setImportFeedback({ kind: 'error', text: 'Failed to read CSV file. Please check formatting.' });
    }
  };

  const handleImportInventoryCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportFeedback(null);
    try {
      const text = await file.text();
      const rows = parseCsvRows(text);
      if (rows.length < 2) {
        setImportFeedback({ kind: 'error', text: 'CSV must include a header row and at least one inventory row.' });
        return;
      }
      const header = rows[0].map((h) => h.toLowerCase().trim());
      const idx = (key: string) => header.indexOf(key.toLowerCase());
      const parsed: Array<Omit<PharmacyMedication, 'id'>> = [];
      for (const r of rows.slice(1)) {
        const name = r[idx('name')] ?? r[1] ?? '';
        if (!name.trim()) continue;
        const rawForm = r[idx('dosageForm')] ?? r[4] ?? 'Tablet';
        const dosageForm = DOSAGE_FORMS.includes(rawForm as PharmacyMedication['dosageForm'])
          ? (rawForm as PharmacyMedication['dosageForm'])
          : 'Consumable';
        const sku = (r[idx('sku')] ?? r[0] ?? `PHM-${parsed.length + 1}`).trim().toUpperCase();
        const unitPrice = Math.max(0, Number(String(r[idx('unitPrice')] ?? r[6] ?? '0').replace(/[^0-9.]/g, '')) || 0);
        const stockQuantity = Math.max(0, Math.round(Number(r[idx('stockQuantity')] ?? r[7] ?? '0') || 0));
        const reorderLevel = Math.max(1, Math.round(Number(r[idx('reorderLevel')] ?? r[8] ?? '10') || 10));
        parsed.push({
          sku,
          name: name.trim(),
          genericName: (r[idx('genericName')] ?? r[2] ?? name).trim(),
          category: (r[idx('category')] ?? r[3] ?? 'General').trim(),
          dosageForm,
          strength: (r[idx('strength')] ?? r[5] ?? 'Standard').trim(),
          unitPrice,
          stockQuantity,
          reorderLevel,
          batchNumber: (r[idx('batchNumber')] ?? r[9] ?? 'CSV-2026').trim(),
          expiryDate: (r[idx('expiryDate')] ?? r[10] ?? '2028-12-31').trim(),
          supplier: (r[idx('supplier')] ?? r[11] ?? 'Imported Supplier').trim(),
        });
      }
      if (parsed.length === 0) {
        setImportFeedback({ kind: 'error', text: 'No valid drug or consumable rows found in the uploaded CSV.' });
        return;
      }
      const count = bulkImportMedications(parsed);
      setImportFeedback({ kind: 'success', text: `Imported/updated ${count} pharmacy/consumable item(s) from CSV.` });
    } catch {
      setImportFeedback({ kind: 'error', text: 'Failed to read CSV file. Please check formatting.' });
    }
  };

  const toggleRoleVisibility = (role: HospitalStaffRole) => {
    const isCurrentlyVisible = visibleRoles.includes(role);
    const next = isCurrentlyVisible
      ? visibleRoles.filter((r) => r !== role)
      : [...visibleRoles, role];
    setInventoryVisibleRoles(next);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`Master Price Catalog · ${services.length} services · ${medications.length} inventory SKUs`}
        title="Catalog, Prices & Visibility"
        description="Configure Nigerian Naira (₦) service fees, manage drugs and medical consumables with CSV bulk import, and control which staff roles can view inventory and prices."
        actions={
          tab === 'services' ? (
            <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={openNewService}>
              Add Service
            </Button>
          ) : tab === 'inventory' ? (
            <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={openNewMed}>
              Add Drug / Consumable
            </Button>
          ) : undefined
        }
      />

      {importFeedback ? (
        <div
          className={`px-4 py-3 rounded-md border text-xs flex items-center justify-between gap-3 ${
            importFeedback.kind === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span>{importFeedback.text}</span>
          <button type="button" onClick={() => setImportFeedback(null)} className="font-semibold underline">
            Dismiss
          </button>
        </div>
      ) : null}

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 pt-2 flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200">
          <Tabs
            activeId={tab}
            onChange={(id) => {
              setTab(id);
              setImportFeedback(null);
            }}
            items={[
              { id: 'services', label: 'Hospital Services', count: services.length },
              { id: 'inventory', label: 'Drugs & Consumables', count: medications.length },
              { id: 'visibility', label: 'Visibility Controls', count: visibleRoles.length },
            ]}
          />
        </div>

        {/* SERVICES TAB */}
        {tab === 'services' ? (
          <div className="space-y-0">
            <div className="px-5 py-3.5 bg-slate-50/60 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={svcSearch}
                    onChange={(e) => setSvcSearch(e.target.value)}
                    placeholder="Search service or code..."
                    className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
                  />
                </div>
                <select
                  value={svcCategoryFilter}
                  onChange={(e) => setSvcCategoryFilter(e.target.value as 'All' | HospitalServiceCategory)}
                  className="py-1.5 px-2.5 text-sm border border-slate-300 rounded-md bg-white text-slate-700"
                >
                  <option value="All">All Categories</option>
                  {SERVICE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={svcFileRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={handleImportServicesCsv}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Download className="w-3.5 h-3.5" />}
                  onClick={handleDownloadServicesTemplate}
                >
                  Export / Template CSV
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Upload className="w-3.5 h-3.5" />}
                  onClick={() => svcFileRef.current?.click()}
                >
                  Import CSV
                </Button>
              </div>
            </div>

            {filteredServices.length === 0 ? (
              <EmptyState
                icon={<Tags className="w-5 h-5" />}
                title="No matching services"
                description="Add a new hospital service price or adjust your category filter."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                      <th className="py-3 px-5">Code</th>
                      <th className="py-3 px-3">Service Name</th>
                      <th className="py-3 px-3">Category</th>
                      <th className="py-3 px-3 hidden md:table-cell">Department</th>
                      <th className="py-3 px-3 text-right">Price (₦)</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[13.5px]">
                    {filteredServices.map((svc) => (
                      <tr key={svc.id} className={`hover:bg-slate-50/70 ${!svc.active ? 'opacity-65' : ''}`}>
                        <td className="py-3 px-5 font-mono text-xs font-semibold text-slate-700">
                          {svc.code}
                        </td>
                        <td className="py-3 px-3 font-medium text-[#0F172A]">{svc.name}</td>
                        <td className="py-3 px-3 text-xs text-slate-600">{svc.category}</td>
                        <td className="py-3 px-3 text-xs text-slate-600 capitalize hidden md:table-cell">
                          {svc.targetDepartment}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#0F172A]">
                          {formatCurrency(svc.priceNgn, 'NGN')}
                        </td>
                        <td className="py-3 px-3">
                          <button
                            type="button"
                            onClick={() => updateServiceItem(svc.id, { active: !svc.active })}
                            className="inline-flex items-center"
                            title="Toggle active status"
                          >
                            <StatusIndicator
                              status={svc.active ? 'active' : 'suspended'}
                              customLabel={svc.active ? 'Active' : 'Inactive'}
                              compact
                            />
                          </button>
                        </td>
                        <td className="py-3 px-5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={<Pencil className="w-3.5 h-3.5" />}
                              onClick={() => openEditService(svc)}
                            >
                              Edit
                            </Button>
                            <button
                              type="button"
                              onClick={() => deleteServiceItem(svc.id)}
                              className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                              aria-label={`Delete ${svc.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}

        {/* INVENTORY & CONSUMABLES TAB */}
        {tab === 'inventory' ? (
          <div className="space-y-0">
            <div className="px-5 py-3.5 bg-slate-50/60 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={medSearch}
                  onChange={(e) => setMedSearch(e.target.value)}
                  placeholder="Search drug, consumable, SKU..."
                  className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Plus className="w-3.5 h-3.5" />}
                  onClick={handleLoadConsumablePresets}
                >
                  Load Standard Consumables (5)
                </Button>
                <input
                  ref={medFileRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={handleImportInventoryCsv}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Download className="w-3.5 h-3.5" />}
                  onClick={handleDownloadInventoryTemplate}
                >
                  Export / Template CSV
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Upload className="w-3.5 h-3.5" />}
                  onClick={() => medFileRef.current?.click()}
                >
                  Import CSV
                </Button>
              </div>
            </div>

            {filteredMeds.length === 0 ? (
              <EmptyState
                icon={<Pill className="w-5 h-5" />}
                title={medications.length === 0 ? 'No inventory items added yet' : 'No matching items'}
                description={
                  medications.length === 0
                    ? 'Add medications or click "Load Standard Consumables" to quickly seed Syringe 5ml (₦300), IV Cannula (₦1,200), Normal Saline 500ml (₦1,800), Surgical Gloves (₦800), and Adrenaline Injection (₦2,500).'
                    : 'Adjust your search query to find an item.'
                }
                action={
                  medications.length === 0 ? (
                    <Button variant="primary" onClick={handleLoadConsumablePresets}>
                      Load Standard Consumables
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                      <th className="py-3 px-5">SKU / Item</th>
                      <th className="py-3 px-3">Form / Category</th>
                      <th className="py-3 px-3 hidden md:table-cell">Batch / Expiry</th>
                      <th className="py-3 px-3 text-right">Unit Price (₦)</th>
                      <th className="py-3 px-3 text-right">Stock</th>
                      <th className="py-3 px-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[13.5px]">
                    {filteredMeds.map((med) => (
                      <tr key={med.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5">
                          <p className="font-medium text-[#0F172A]">
                            {med.name} <span className="font-normal text-slate-500">{med.strength}</span>
                          </p>
                          <p className="text-xs text-slate-500">
                            <span className="font-mono">{med.sku}</span> · {med.genericName}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600">
                          <span className="font-medium text-slate-800">{med.dosageForm}</span>
                          <p className="text-slate-500">{med.category}</p>
                        </td>
                        <td className="py-3 px-3 font-mono text-xs text-slate-600 hidden md:table-cell">
                          <p>{med.batchNumber}</p>
                          <p className="text-slate-400">Exp {formatDate(med.expiryDate)}</p>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#0F172A]">
                          {formatCurrency(med.unitPrice, activeData.currency)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          <span className={med.stockQuantity <= med.reorderLevel ? 'text-amber-700 font-semibold' : 'text-[#0F172A]'}>
                            {med.stockQuantity}
                          </span>
                        </td>
                        <td className="py-3 px-5 text-right">
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={<Pencil className="w-3.5 h-3.5" />}
                            onClick={() => openEditMed(med)}
                          >
                            Edit Price / Stock
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}

        {/* VISIBILITY MATRIX TAB */}
        {tab === 'visibility' ? (
          <div className="p-6 space-y-5">
            <div className="flex items-start gap-3 p-4 rounded-md bg-slate-50 border border-slate-200">
              <ShieldCheck className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Inventory &amp; Price List Visibility Matrix
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Unchecking a role immediately hides live pharmacy/consumable stock lists and NGN unit prices from that staff portal and displays: <em>&ldquo;Inventory visibility restricted by Hospital Administrator&rdquo;</em>. Changes take effect immediately.
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
              {/* Locked Admin Row */}
              <div className="px-5 py-4 bg-slate-50/70 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[#0F172A]">Hospital Admin</p>
                  <p className="text-xs text-slate-500">Full administrative ownership (always enabled).</p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
                  <Check className="w-3.5 h-3.5" />
                  Always Visible
                </span>
              </div>

              {CONFIGURABLE_ROLES.map(({ role, note }) => {
                const allowed = visibleRoles.includes(role);
                return (
                  <label
                    key={role}
                    className="px-5 py-4 flex items-center justify-between gap-4 cursor-pointer hover:bg-slate-50/60 transition-colors"
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={allowed}
                        onChange={() => toggleRoleVisibility(role)}
                        className="mt-1 h-4 w-4 rounded border-slate-300 text-[#0B1628] focus:ring-[#1D4ED8]"
                      />
                      <div>
                        <p className="text-sm font-medium text-[#0F172A]">{ROLE_LABELS[role]}</p>
                        <p className="text-xs text-slate-500">{note}</p>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border ${
                        allowed
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-red-50 border-red-200 text-red-800'
                      }`}
                    >
                      {allowed ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      {allowed ? 'Can View Prices' : 'Restricted'}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      {/* Add / Edit Service Modal */}
      <Modal
        open={svcModalOpen}
        onClose={() => setSvcModalOpen(false)}
        size="md"
        title={editingService ? 'Edit Hospital Service' : 'Add Hospital Service'}
        description="Set the exact Naira (₦) charge and target clinical department."
        footer={
          <>
            <Button variant="secondary" onClick={() => setSvcModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSaveService}>
              {editingService ? 'Save Changes' : 'Add Service'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSaveService} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Service Code" htmlFor="svc-code">
              <input
                id="svc-code"
                type="text"
                value={svcCode}
                onChange={(e) => setSvcCode(e.target.value)}
                placeholder="CON-GEN"
                className={`${inputClassName} font-mono uppercase`}
              />
            </FormField>
            <FormField label="Price (₦ NGN)" htmlFor="svc-price" required>
              <input
                id="svc-price"
                type="number"
                min={0}
                step="50"
                value={svcPrice}
                onChange={(e) => setSvcPrice(e.target.value)}
                className={`${inputClassName} font-mono tabular-nums`}
              />
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="Service Name" htmlFor="svc-name" required>
                <input
                  id="svc-name"
                  type="text"
                  value={svcName}
                  onChange={(e) => setSvcName(e.target.value)}
                  placeholder="General Outpatient Consultation"
                  className={inputClassName}
                />
              </FormField>
            </div>
            <FormField label="Category" htmlFor="svc-cat">
              <select
                id="svc-cat"
                value={svcCat}
                onChange={(e) => setSvcCat(e.target.value as HospitalServiceCategory)}
                className={inputClassName}
              >
                {SERVICE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Target Department" htmlFor="svc-dept">
              <select
                id="svc-dept"
                value={svcDept}
                onChange={(e) => setSvcDept(e.target.value as HospitalServiceTargetDepartment)}
                className={inputClassName}
              >
                {TARGET_DEPARTMENTS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </FormField>
            <label className="sm:col-span-2 flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={svcActive}
                onChange={(e) => setSvcActive(e.target.checked)}
                className="rounded border-slate-300"
              />
              Service is active and selectable for billing
            </label>
          </div>
        </form>
      </Modal>

      {/* Add / Edit Medication or Consumable Modal */}
      <Modal
        open={medModalOpen}
        onClose={() => setMedModalOpen(false)}
        size="md"
        title={editingMed ? 'Edit Drug / Consumable' : 'Add Drug / Medical Consumable'}
        description="Manage unit pricing (₦), stock quantity, and batch tracking."
        footer={
          <>
            <Button variant="secondary" onClick={() => setMedModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSaveMed}>
              {editingMed ? 'Save Changes' : 'Add Item'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSaveMed} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Item / Drug Name" htmlFor="cat-med-name" required>
              <input
                id="cat-med-name"
                type="text"
                value={medName}
                onChange={(e) => setMedName(e.target.value)}
                placeholder="Syringe 5ml"
                className={inputClassName}
              />
            </FormField>
            <FormField label="SKU" htmlFor="cat-med-sku">
              <input
                id="cat-med-sku"
                type="text"
                value={medSku}
                onChange={(e) => setMedSku(e.target.value)}
                placeholder="CON-SYR5"
                className={`${inputClassName} font-mono uppercase`}
              />
            </FormField>
            <FormField label="Generic / Description" htmlFor="cat-med-gen">
              <input
                id="cat-med-gen"
                type="text"
                value={medGeneric}
                onChange={(e) => setMedGeneric(e.target.value)}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Category" htmlFor="cat-med-cat">
              <input
                id="cat-med-cat"
                type="text"
                value={medCat}
                onChange={(e) => setMedCat(e.target.value)}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Form" htmlFor="cat-med-form">
              <select
                id="cat-med-form"
                value={medForm}
                onChange={(e) => setMedForm(e.target.value as PharmacyMedication['dosageForm'])}
                className={inputClassName}
              >
                {DOSAGE_FORMS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Strength / Size" htmlFor="cat-med-str">
              <input
                id="cat-med-str"
                type="text"
                value={medStrength}
                onChange={(e) => setMedStrength(e.target.value)}
                placeholder="5 ml / 500 mg"
                className={inputClassName}
              />
            </FormField>
            <FormField label={`Unit Price (${activeData.currency})`} htmlFor="cat-med-price" required>
              <input
                id="cat-med-price"
                type="number"
                min={0}
                step="50"
                value={medPrice}
                onChange={(e) => setMedPrice(e.target.value)}
                className={`${inputClassName} font-mono tabular-nums`}
              />
            </FormField>
            <FormField label="Stock Quantity" htmlFor="cat-med-stk">
              <input
                id="cat-med-stk"
                type="number"
                min={0}
                value={medStock}
                onChange={(e) => setMedStock(e.target.value)}
                className={`${inputClassName} font-mono tabular-nums`}
              />
            </FormField>
            <FormField label="Reorder Level" htmlFor="cat-med-reo">
              <input
                id="cat-med-reo"
                type="number"
                min={1}
                value={medReorder}
                onChange={(e) => setMedReorder(e.target.value)}
                className={`${inputClassName} font-mono tabular-nums`}
              />
            </FormField>
            <FormField label="Batch Number" htmlFor="cat-med-bch">
              <input
                id="cat-med-bch"
                type="text"
                value={medBatch}
                onChange={(e) => setMedBatch(e.target.value)}
                className={`${inputClassName} font-mono`}
              />
            </FormField>
            <FormField label="Expiry Date" htmlFor="cat-med-exp">
              <input
                id="cat-med-exp"
                type="date"
                value={medExpiry}
                onChange={(e) => setMedExpiry(e.target.value)}
                className={`${inputClassName} font-mono`}
              />
            </FormField>
            <FormField label="Supplier" htmlFor="cat-med-sup">
              <input
                id="cat-med-sup"
                type="text"
                value={medSupplier}
                onChange={(e) => setMedSupplier(e.target.value)}
                className={inputClassName}
              />
            </FormField>
          </div>
        </form>
      </Modal>
    </div>
  );
}
