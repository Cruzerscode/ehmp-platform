import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  FlaskConical,
  Pill,
  Receipt,
  ScanLine,
  Search,
  Users,
  X,
} from 'lucide-react';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import { formatCurrency } from '../../services/formatters';

interface SearchResultItem {
  id: string;
  title: string;
  subtitle: string;
  meta: string;
  onSelect: () => void;
}

export function HospitalGlobalSearch() {
  const {
    activeData,
    setActivePage,
    openPatientEhr,
  } = useHospitalOps();

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Ctrl+K / Cmd+K global shortcut & Escape close
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
        requestAnimationFrame(() => inputRef.current?.focus());
      } else if (e.key === 'Escape') {
        setOpen(false);
        inputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Outside click dismiss
  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, []);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!activeData || q.length < 1) return [];

    const closeAnd = (fn: () => void) => () => {
      setOpen(false);
      setQuery('');
      fn();
    };

    const patientMap = new Map(activeData.patients.map((p) => [p.id, p]));
    const patientLabel = (id: string) => {
      const p = patientMap.get(id);
      return p ? `${p.firstName} ${p.lastName}` : 'Patient';
    };

    const patients: SearchResultItem[] = activeData.patients
      .filter((p) =>
        `${p.firstName} ${p.lastName}`.toLowerCase().includes(q) ||
        p.mrn.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q)
      )
      .slice(0, 4)
      .map((p) => ({
        id: `pt-${p.id}`,
        title: `${p.firstName} ${p.lastName}`,
        subtitle: `${p.mrn} · ${p.phone}`,
        meta: p.insuranceProvider,
        onSelect: closeAnd(() => openPatientEhr(p.id)),
      }));

    const appointments: SearchResultItem[] = activeData.appointments
      .filter((a) =>
        a.queueNumber.toLowerCase().includes(q) ||
        a.department.toLowerCase().includes(q) ||
        a.reasonForVisit.toLowerCase().includes(q) ||
        patientLabel(a.patientId).toLowerCase().includes(q)
      )
      .slice(0, 4)
      .map((a) => ({
        id: `apt-${a.id}`,
        title: `${a.queueNumber} — ${patientLabel(a.patientId)}`,
        subtitle: `${a.visitType} · ${a.scheduledDate} ${a.scheduledTime}`,
        meta: a.status.replace(/_/g, ' '),
        onSelect: closeAnd(() => setActivePage('appointments')),
      }));

    const labOrders: SearchResultItem[] = activeData.labOrders
      .filter((l) =>
        l.orderNumber.toLowerCase().includes(q) ||
        l.testName.toLowerCase().includes(q) ||
        l.testCode.toLowerCase().includes(q) ||
        patientLabel(l.patientId).toLowerCase().includes(q)
      )
      .slice(0, 3)
      .map((l) => ({
        id: `lab-${l.id}`,
        title: `${l.orderNumber} — ${l.testName}`,
        subtitle: patientLabel(l.patientId),
        meta: l.status.replace(/_/g, ' '),
        onSelect: closeAnd(() => setActivePage('lab')),
      }));

    const radOrders: SearchResultItem[] = (activeData.radiologyOrders ?? [])
      .filter((r) =>
        r.studyNumber.toLowerCase().includes(q) ||
        r.studyName.toLowerCase().includes(q) ||
        r.modality.toLowerCase().includes(q) ||
        patientLabel(r.patientId).toLowerCase().includes(q)
      )
      .slice(0, 3)
      .map((r) => ({
        id: `rad-${r.id}`,
        title: `${r.studyNumber} — ${r.studyName}`,
        subtitle: `${r.modality} · ${patientLabel(r.patientId)}`,
        meta: r.status.replace(/_/g, ' '),
        onSelect: closeAnd(() => setActivePage('radiology')),
      }));

    const prescriptions: SearchResultItem[] = activeData.prescriptions
      .filter((rx) =>
        rx.rxNumber.toLowerCase().includes(q) ||
        rx.items.some((i) => i.medicationName.toLowerCase().includes(q)) ||
        patientLabel(rx.patientId).toLowerCase().includes(q)
      )
      .slice(0, 3)
      .map((rx) => ({
        id: `rx-${rx.id}`,
        title: `${rx.rxNumber} — ${patientLabel(rx.patientId)}`,
        subtitle: rx.items.map((i) => i.medicationName).join(', '),
        meta: rx.status,
        onSelect: closeAnd(() => setActivePage('pharmacy')),
      }));

    const invoices: SearchResultItem[] = activeData.invoices
      .filter((inv) =>
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.insuranceProvider.toLowerCase().includes(q) ||
        patientLabel(inv.patientId).toLowerCase().includes(q)
      )
      .slice(0, 3)
      .map((inv) => ({
        id: `inv-${inv.id}`,
        title: `${inv.invoiceNumber} — ${patientLabel(inv.patientId)}`,
        subtitle: `${inv.insuranceProvider} · Balance ${formatCurrency(inv.balanceDue, activeData.currency)}`,
        meta: inv.status.replace(/_/g, ' '),
        onSelect: closeAnd(() => setActivePage('billing')),
      }));

    return [
      { key: 'patients', label: 'Patients & EHR', Icon: Users, items: patients },
      { key: 'appointments', label: 'Appointments & Queue', Icon: CalendarClock, items: appointments },
      { key: 'labs', label: 'Laboratory Orders', Icon: FlaskConical, items: labOrders },
      { key: 'radiology', label: 'Radiology Studies', Icon: ScanLine, items: radOrders },
      { key: 'rx', label: 'Prescriptions', Icon: Pill, items: prescriptions },
      { key: 'invoices', label: 'Invoices & Billing', Icon: Receipt, items: invoices },
    ].filter((group) => group.items.length > 0);
  }, [activeData, openPatientEhr, query, setActivePage]);

  if (!activeData) return null;

  return (
    <div ref={containerRef} className="relative flex-1 max-w-md hidden sm:block">
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="Search patient, MRN, phone, invoice, Rx, or lab..."
          aria-label="Global hospital command search"
          className="w-full pl-9 pr-16 py-1.5 text-xs lg:text-[13px] bg-[#F8FAFC] border border-slate-200 rounded-lg text-[#14171D] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#E52421] transition-colors"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : (
          <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono text-slate-500 bg-white border border-slate-200 rounded absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none">
            Ctrl K
          </kbd>
        )}
      </div>

      {open && query.trim().length > 0 ? (
        <div
          role="listbox"
          className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-lg shadow-xl max-h-[420px] overflow-y-auto z-50 divide-y divide-slate-100"
        >
          {groups.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs text-slate-500">
              No matching records found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            groups.map(({ key, label, Icon, items }) => (
              <div key={key} className="py-1.5">
                <p className="px-3.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </p>
                {items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.onSelect}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#0F172A] truncate">{item.title}</p>
                      <p className="text-[11px] text-slate-500 truncate">{item.subtitle}</p>
                    </div>
                    <span className="text-[10.5px] font-mono text-slate-500 capitalize shrink-0">
                      {item.meta}
                    </span>
                  </button>
                ))}
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
