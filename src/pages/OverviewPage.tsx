import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Plus,
  Server,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useEHMP } from '../context/EHMPContext';
import { daysUntil, formatCurrency, formatDate, formatRelativeTime } from '../services/formatters';
import { Button } from '../components/ui/Button';
import { HospitalMark } from '../components/ui/HospitalMark';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { HospitalFormModal } from '../components/hospitals/HospitalFormModal';

const DEPLOY_COLORS = {
  cloud: '#0B1628',
  hybrid: '#1D4ED8',
  'on-premise': '#64748B',
};

export function OverviewPage() {
  const { state, navigate } = useEHMP();
  const [addOpen, setAddOpen] = useState(false);

  const metrics = useMemo(() => {
    const total = state.hospitals.length;
    const active = state.hospitals.filter((h) => h.status === 'active').length;
    const trial = state.hospitals.filter((h) => h.status === 'trial').length;
    const suspended = state.hospitals.filter((h) => h.status === 'suspended').length;
    const activeSubscriptions = state.hospitals.filter(
      (h) => h.subscriptionStatus === 'active' || h.subscriptionStatus === 'expiring_soon'
    ).length;
    const expiringSubscriptions = state.hospitals.filter((h) => {
      if (h.subscriptionStatus === 'expiring_soon') return true;
      const d = daysUntil(h.renewalDate);
      return d >= 0 && d <= 45;
    }).length;

    const mrr = state.hospitals.reduce((sum, h) => {
      if (h.status === 'suspended' || h.status === 'trial') return sum;
      const plan = state.plans.find((p) => p.id === h.planId);
      if (!plan) return sum;
      return sum + (h.billingCycle === 'annual' ? Math.round(plan.annualPrice / 12) : plan.monthlyPrice);
    }, 0);

    return {
      total,
      active,
      trial,
      suspended,
      activeSubscriptions,
      expiringSubscriptions,
      mrr,
      arr: mrr * 12,
    };
  }, [state.hospitals, state.plans]);

  const deploymentMix = useMemo(() => {
    const cloud = state.hospitals.filter((h) => h.deploymentType === 'cloud').length;
    const hybrid = state.hospitals.filter((h) => h.deploymentType === 'hybrid').length;
    const onPrem = state.hospitals.filter((h) => h.deploymentType === 'on-premise').length;
    return [
      { name: 'Cloud', key: 'cloud' as const, value: cloud, color: DEPLOY_COLORS.cloud },
      { name: 'Hybrid', key: 'hybrid' as const, value: hybrid, color: DEPLOY_COLORS.hybrid },
      { name: 'On-Premise', key: 'on-premise' as const, value: onPrem, color: DEPLOY_COLORS['on-premise'] },
    ];
  }, [state.hospitals]);

  const recentHospitals = useMemo(
    () =>
      [...state.hospitals]
        .sort((a, b) => new Date(b.registrationDate).getTime() - new Date(a.registrationDate).getTime())
        .slice(0, 5),
    [state.hospitals]
  );

  const recentActivities = useMemo(() => state.activityLogs.slice(0, 6), [state.activityLogs]);

  const subscriptionAlerts = useMemo(
    () =>
      state.hospitals
        .filter((h) => {
          if (h.status === 'suspended' || h.subscriptionStatus === 'past_due') return true;
          if (h.subscriptionStatus === 'expiring_soon') return true;
          return daysUntil(h.renewalDate) <= 35;
        })
        .sort((a, b) => new Date(a.renewalDate).getTime() - new Date(b.renewalDate).getTime())
        .slice(0, 4),
    [state.hospitals]
  );

  const trendData = useMemo(() => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const currentYear = new Date().getFullYear();
    return months.map((month, idx) => {
      const monthEnd = new Date(currentYear, idx + 1, 0, 23, 59, 59).getTime();
      const registeredByMonth = state.hospitals.filter(
        (h) => new Date(h.registrationDate).getTime() <= monthEnd
      );
      const mrr = registeredByMonth.reduce((sum, h) => {
        if (h.status === 'suspended' || h.status === 'trial') return sum;
        const plan = state.plans.find((p) => p.id === h.planId);
        if (!plan) return sum;
        return sum + (h.billingCycle === 'annual' ? Math.round(plan.annualPrice / 12) : plan.monthlyPrice);
      }, 0);
      return { month, mrr, totalHospitals: registeredByMonth.length };
    });
  }, [state.hospitals, state.plans]);

  const kpiCards = [
    { label: 'Total hospitals', value: String(metrics.total), detail: `${metrics.active} operational · ${metrics.trial} trial` },
    { label: 'Active hospitals', value: String(metrics.active), detail: 'Live tenant accounts' },
    { label: 'Trial hospitals', value: String(metrics.trial), detail: 'Evaluation window active' },
    { label: 'Suspended hospitals', value: String(metrics.suspended), detail: 'Action required on billing' },
    { label: 'Monthly recurring revenue', value: formatCurrency(metrics.mrr, 'NGN'), detail: 'Nigerian Naira (NGN)', mono: true },
    { label: 'Annual recurring revenue', value: formatCurrency(metrics.arr, 'NGN', true), detail: `${formatCurrency(metrics.arr, 'NGN')} annualized`, mono: true },
    { label: 'Active subscriptions', value: String(metrics.activeSubscriptions), detail: `${state.plans.length} commercial plans` },
    { label: 'Expiring subscriptions', value: String(metrics.expiringSubscriptions), detail: 'Due within 45 days' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Platform Overview · Live Control Plane"
        title="Control Centre Dashboard"
        description="Consolidated view of subscribed hospitals, recurring revenue estimates, deployment distribution, and recent administrative activity."
        actions={
          <>
            <Button variant="secondary" onClick={() => navigate('hospitals')}>
              View All Hospitals
            </Button>
            <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => setAddOpen(true)}>
              Add Hospital
            </Button>
          </>
        }
      />

      {state.hospitals.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-wider text-[#1D4ED8]">
              Production Workspace Ready
            </p>
            <h2 className="text-lg font-semibold font-display text-[#0F172A]">
              Register your first hospital tenant to go live
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Your global NGN subscription plans ({state.plans.length}) and module catalogue ({state.modules.length}) are ready. Onboard a hospital to generate its tenant workspace, licence key, deployment record, and clean operational database.
            </p>
          </div>
          <Button
            variant="primary"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => setAddOpen(true)}
            className="shrink-0"
          >
            Register Your First Hospital
          </Button>
        </section>
      ) : null}

      {/* 8 Key KPI Strip — single clean grid with subtle hairlines */}
      <section aria-label="Platform key metrics" className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4">
          {kpiCards.map((item, idx) => (
            <div
              key={item.label}
              className={`p-5 ${
                idx % 2 === 1 ? 'border-l border-slate-200' : idx % 4 !== 0 ? 'lg:border-l lg:border-slate-200' : ''
              } ${idx >= 2 ? 'border-t border-slate-200' : ''} ${idx === 2 || idx === 3 ? 'lg:border-t-0' : ''}`}
            >
              <p className="text-xs font-medium text-slate-500">{item.label}</p>
              <p className="mt-2 text-2xl font-semibold text-[#0F172A] font-display tabular-nums tracking-tight">
                {item.value}
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">{item.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Subscription Revenue Chart */}
        <section className="xl:col-span-8 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A] font-display">
                Subscription Revenue Trend (MRR)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live cumulative MRR curve derived from registered hospitals (NGN)
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-600">
              Current MRR: <strong className="text-[#0F172A]">{formatCurrency(metrics.mrr, 'NGN')}</strong>
            </span>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="mrrGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1D4ED8" stopOpacity={0.14} />
                    <stop offset="95%" stopColor="#1D4ED8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 12, fill: '#64748B' }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => formatCurrency(Number(v), 'NGN', true)}
                  width={68}
                />
                <Tooltip
                  formatter={(value: unknown) => [formatCurrency(Number(value), 'NGN'), 'MRR']}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #CBD5E1',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="mrr"
                  stroke="#0B1628"
                  strokeWidth={2}
                  fill="url(#mrrGradient)"
                  activeDot={{ r: 4, fill: '#1D4ED8', stroke: '#FFFFFF', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Deployment Distribution */}
        <section className="xl:col-span-4 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#0F172A] font-display">
              Deployment Distribution
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tenant topology across Cloud, Hybrid, and On-Premise
            </p>
          </div>
          <div className="h-[190px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={deploymentMix}
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={2}
                  dataKey="value"
                  stroke="#FFFFFF"
                  strokeWidth={2}
                >
                  {deploymentMix.map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [`${value} hospitals`, String(name)]}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #CBD5E1',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-auto pt-3 border-t border-slate-100 space-y-2.5">
            {deploymentMix.map((item) => {
              const pct = metrics.total > 0 ? Math.round((item.value / metrics.total) * 100) : 0;
              return (
                <div key={item.key} className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 text-slate-700">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.name}
                  </span>
                  <span className="font-mono tabular-nums text-xs text-slate-600">
                    {item.value} ({pct}%)
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Registration Trends + Subscription Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A] font-display">
                Hospital Registration Trends
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Cumulative hospital onboarding count by month ({new Date().getFullYear()})
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('hospitals')}
              className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0 inline-flex items-center gap-1"
            >
              Manage hospitals
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendData} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 12, fill: '#64748B' }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                  width={34}
                />
                <Tooltip
                  formatter={(value: unknown) => [String(value), 'Cumulative Hospitals']}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #CBD5E1',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="totalHospitals" fill="#1D4ED8" radius={[3, 3, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Subscription Alerts */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A] font-display">
                Subscription Alerts
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Renewals, trials, and past-due accounts</p>
            </div>
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          </div>
          <div className="divide-y divide-slate-100 flex-1">
            {subscriptionAlerts.length === 0 ? (
              <p className="px-5 py-8 text-sm text-slate-500 text-center">
                No urgent subscription alerts at this time.
              </p>
            ) : (
              subscriptionAlerts.map((hospital) => {
                const days = daysUntil(hospital.renewalDate);
                const plan = state.plans.find((p) => p.id === hospital.planId);
                return (
                  <button
                    key={hospital.id}
                    type="button"
                    onClick={() => navigate('hospitals', hospital.id)}
                    className="w-full text-left px-5 py-3.5 hover:bg-slate-50 transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0F172A] truncate">{hospital.name}</p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {plan?.name ?? 'Plan'} · {days < 0 ? `${Math.abs(days)}d overdue` : `Renews in ${days}d`}
                      </p>
                    </div>
                    <StatusIndicator status={hospital.subscriptionStatus} compact />
                  </button>
                );
              })
            )}
          </div>
          <div className="px-5 py-3 bg-slate-50 border-t border-slate-200">
            <button
              type="button"
              onClick={() => navigate('subscriptions')}
              className="text-xs font-medium text-[#1D4ED8] hover:underline inline-flex items-center gap-1"
            >
              Open subscription management
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      </div>

      {/* Bottom Tables Row: Recent Registrations & Recent Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A] font-display">
                Recent Hospital Registrations
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Latest tenants added to the platform directory</p>
            </div>
            <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                  <th className="py-2.5 px-5">Hospital</th>
                  <th className="py-2.5 px-3 hidden sm:table-cell">Deployment</th>
                  <th className="py-2.5 px-3">Registered</th>
                  <th className="py-2.5 px-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {recentHospitals.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 px-5 text-center">
                      <p className="text-sm font-medium text-[#0F172A]">No hospitals registered yet</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Add your first hospital tenant to begin provisioning workspaces and licences.
                      </p>
                      <div className="mt-4">
                        <Button
                          variant="primary"
                          size="sm"
                          icon={<Plus className="w-3.5 h-3.5" />}
                          onClick={() => setAddOpen(true)}
                        >
                          Register Your First Hospital
                        </Button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  recentHospitals.map((h) => (
                    <tr
                      key={h.id}
                      onClick={() => navigate('hospitals', h.id)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-3 min-w-0">
                          <HospitalMark
                            name={h.name}
                            logoDataUrl={h.branding.logoDataUrl}
                            primaryColor={h.branding.primaryColor}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-[#0F172A] truncate">{h.name}</p>
                            <p className="text-xs text-slate-500 truncate">
                              {h.city}, {h.country}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-600 capitalize hidden sm:table-cell whitespace-nowrap">
                        {h.deploymentType}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDate(h.registrationDate)}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <StatusIndicator status={h.status} compact />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A] font-display">
                Recent Platform Activity
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Administrative audit events</p>
            </div>
            <Server className="w-4 h-4 text-slate-400 shrink-0" />
          </div>
          <div className="divide-y divide-slate-100 flex-1">
            {recentActivities.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="text-sm font-medium text-[#0F172A]">No activity recorded yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Tenant onboarding, plan edits, and settings updates will appear here.
                </p>
              </div>
            ) : (
              recentActivities.map((entry) => (
                <div key={entry.id} className="px-5 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[13px] font-medium text-[#0F172A] leading-snug">
                      {entry.action}
                    </p>
                    <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap shrink-0">
                      {formatRelativeTime(entry.timestamp)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    {entry.targetName} · {entry.actorName}
                  </p>
                </div>
              ))
            )}
          </div>
          <div className="px-5 py-3 bg-slate-50 border-t border-slate-200">
            <button
              type="button"
              onClick={() => navigate('activity')}
              className="text-xs font-medium text-[#1D4ED8] hover:underline inline-flex items-center gap-1"
            >
              View full activity log
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      </div>

      <HospitalFormModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSaved={(created) => navigate('hospitals', created.id)}
      />
    </div>
  );
}
