import React, { useState, useEffect } from 'react';
import { registrationService } from '../../services/registrationService';
import { ParticipantAward, Registration, RegistrationStatus } from '../../types';
import { AdminNavbar } from '../../components/layout/AdminNavbar';
import { AdminSidebar } from '../../components/layout/AdminSidebar';
import {
  Search,
  Download,
  Trash2,
  Eye,
  X,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Award,
  Plus,
  Pencil,
} from 'lucide-react';

const OFFICIAL_CATEGORIES = [
  'Masterclass – Makeup Seminar',
  'Red Carpet – Award Show',
  'Runway – Makeup Comp.',
  'Privileged Pass – VIP Guest',
  'Special Guest',
  'Chief Guest',
];

function createAwardId(): string {
  return `AWD-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .substring(2, 6)
    .toUpperCase()}`;
}

export const AdminRegistrations: React.FC = () => {
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [awardFilter, setAwardFilter] = useState<string>('All');
  const [selectedRecord, setSelectedRecord] = useState<Registration | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Participant Award Manager Modal State
  const [awardModalTarget, setAwardModalTarget] = useState<Registration | null>(null);
  const [editingAwardId, setEditingAwardId] = useState<string | null>(null);
  const [awardNameInput, setAwardNameInput] = useState('');
  const [awardCategoryInput, setAwardCategoryInput] = useState('');
  const [awardDescriptionInput, setAwardDescriptionInput] = useState('');
  const [awardFormError, setAwardFormError] = useState<string | null>(null);
  const [savingAward, setSavingAward] = useState(false);

  const fetchRecords = async () => {
    setLoading(true);
    try {
      const data = await registrationService.getAll();
      setRegistrations(data);
      setSelectedRecord((prev) => (prev ? data.find((r) => r.id === prev.id) || null : null));
      setAwardModalTarget((prev) => (prev ? data.find((r) => r.id === prev.id) || null : null));
    } catch (err: any) {
      setNotification({
        type: 'error',
        message: err?.message || 'Failed to load registrations from Firestore.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, []);

  const handleStatusChange = async (id: string, status: RegistrationStatus) => {
    setNotification(null);
    try {
      await registrationService.updateStatus(id, status);
      if (selectedRecord && selectedRecord.id === id) {
        setSelectedRecord({ ...selectedRecord, status });
      }
      setNotification({
        type: 'success',
        message: `Registration ${id} status updated to "${status}".`,
      });
      await fetchRecords();
    } catch (err: any) {
      setNotification({
        type: 'error',
        message: err?.message || 'Failed to update registration status in Firestore.',
      });
    }
  };

  const handleDelete = async (id: string) => {
    setNotification(null);
    const targetRecord = registrations.find((r) => r.id === id);
    try {
      await registrationService.delete(id, targetRecord);
      setDeleteConfirmId(null);
      if (selectedRecord && selectedRecord.id === id) {
        setSelectedRecord(null);
      }
      if (awardModalTarget && awardModalTarget.id === id) {
        setAwardModalTarget(null);
      }
      setNotification({
        type: 'success',
        message: `Registration ${id} deleted from Firestore.`,
      });
      await fetchRecords();
    } catch (err: any) {
      setNotification({
        type: 'error',
        message: err?.message || 'Failed to delete registration from Firestore.',
      });
    }
  };

  const resetAwardForm = () => {
    setEditingAwardId(null);
    setAwardNameInput('');
    setAwardCategoryInput('');
    setAwardDescriptionInput('');
    setAwardFormError(null);
  };

  const openAwardModal = (registration: Registration) => {
    resetAwardForm();
    setAwardModalTarget(registration);
  };

  const startEditAward = (award: ParticipantAward) => {
    setEditingAwardId(award.id);
    setAwardNameInput(award.awardName);
    setAwardCategoryInput(award.category);
    setAwardDescriptionInput(award.description);
    setAwardFormError(null);
  };

  const syncAwardsToStateAndFirestore = async (
    target: Registration,
    nextAwards: ParticipantAward[],
    successMsg: string
  ) => {
    setSavingAward(true);
    setAwardFormError(null);
    setNotification(null);
    try {
      const savedAwards = await registrationService.updateAwards(target.id, nextAwards);
      setRegistrations((prev) =>
        prev.map((r) => (r.id === target.id ? { ...r, awards: savedAwards } : r))
      );
      setAwardModalTarget((prev) =>
        prev && prev.id === target.id ? { ...prev, awards: savedAwards } : prev
      );
      setSelectedRecord((prev) =>
        prev && prev.id === target.id ? { ...prev, awards: savedAwards } : prev
      );
      setNotification({ type: 'success', message: successMsg });
      resetAwardForm();
    } catch (err: any) {
      setAwardFormError(
        err?.message || 'Failed to save award details to Firestore. Please retry.'
      );
    } finally {
      setSavingAward(false);
    }
  };

  const handleSaveAward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!awardModalTarget) return;

    const cleanName = awardNameInput.trim();
    const cleanCategory = awardCategoryInput.trim();
    const cleanDescription = awardDescriptionInput.trim();

    if (!cleanName) {
      setAwardFormError('Please enter the Award Received title.');
      return;
    }

    const existingAwards = awardModalTarget.awards || [];
    const now = new Date().toISOString();

    let nextAwards: ParticipantAward[];
    let successMsg: string;

    if (editingAwardId) {
      nextAwards = existingAwards.map((a) =>
        a.id === editingAwardId
          ? {
              ...a,
              awardName: cleanName,
              category: cleanCategory,
              description: cleanDescription,
              updatedAt: now,
            }
          : a
      );
      successMsg = `Updated award "${cleanName}" for ${awardModalTarget.fullName}.`;
    } else {
      const newAward: ParticipantAward = {
        id: createAwardId(),
        awardName: cleanName,
        category: cleanCategory,
        description: cleanDescription,
        createdAt: now,
      };
      nextAwards = [...existingAwards, newAward];
      successMsg = `Added award "${cleanName}" for ${awardModalTarget.fullName}.`;
    }

    await syncAwardsToStateAndFirestore(awardModalTarget, nextAwards, successMsg);
  };

  const handleDeleteAward = async (award: ParticipantAward) => {
    if (!awardModalTarget) return;
    const existingAwards = awardModalTarget.awards || [];
    const nextAwards = existingAwards.filter((a) => a.id !== award.id);
    await syncAwardsToStateAndFirestore(
      awardModalTarget,
      nextAwards,
      `Removed award "${award.awardName}" from ${awardModalTarget.fullName}.`
    );
  };

  // Extract any legacy categories in the database
  const existingCategories = Array.from(
    new Set(registrations.map((r) => r.category).filter(Boolean))
  );
  const legacyCategories = existingCategories.filter((cat) => !OFFICIAL_CATEGORIES.includes(cat));

  // Extract distinct award names across all participants for Award-wise filter
  const distinctAwardNames = Array.from(
    new Set(
      registrations
        .flatMap((r) => (r.awards || []).map((a) => a.awardName.trim()))
        .filter(Boolean)
    )
  ).sort((a, b) => a.localeCompare(b));

  const filtered = registrations.filter((r) => {
    const query = search.trim().toLowerCase();
    const awardsList = r.awards || [];

    const matchQuery =
      !query ||
      r.id.toLowerCase().includes(query) ||
      r.fullName.toLowerCase().includes(query) ||
      r.email.toLowerCase().includes(query) ||
      r.phone.includes(query) ||
      r.city.toLowerCase().includes(query) ||
      awardsList.some(
        (a) =>
          a.awardName.toLowerCase().includes(query) ||
          a.category.toLowerCase().includes(query) ||
          a.description.toLowerCase().includes(query)
      );

    const matchCategory =
      categoryFilter === 'All' || r.category.toLowerCase() === categoryFilter.toLowerCase();
    const matchStatus = statusFilter === 'All' || r.status === statusFilter;

    let matchAward = true;
    if (awardFilter === 'with_award') {
      matchAward = awardsList.length > 0;
    } else if (awardFilter === 'no_award') {
      matchAward = awardsList.length === 0;
    } else if (awardFilter.startsWith('award:')) {
      const targetAwardName = awardFilter.slice('award:'.length).toLowerCase();
      matchAward = awardsList.some((a) => a.awardName.trim().toLowerCase() === targetAwardName);
    }

    return matchQuery && matchCategory && matchStatus && matchAward;
  });

  return (
    <div className="flex min-h-screen bg-surface">
      <AdminSidebar
        pendingRegistrations={registrations.filter((r) => r.status === 'pending').length}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <AdminNavbar title="Candidate Dossier & Registration Management" />

        <main className="p-space-lg lg:p-space-xl flex flex-col gap-space-lg max-w-7xl w-full">
          {notification && (
            <div
              role="alert"
              className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs sm:text-sm font-medium ${
                notification.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/40 text-rose-700 dark:text-rose-300'
              }`}
            >
              <div className="flex items-center gap-2">
                {notification.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{notification.message}</span>
              </div>
              <button type="button" onClick={() => setNotification(null)} className="p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Controls Bar */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-space-md bg-surface-container rounded-3xl p-space-md border border-outline-variant/30 shadow-lg">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-outline" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by Participant Name, Award Name, ID, Email, City..."
                className="w-full pl-10 pr-space-md py-2.5 bg-surface-container-high rounded-xl text-body-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-1 focus:ring-primary border border-outline-variant/30"
              />
            </div>

            {/* Filter Dropdowns & Export */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-space-md py-2.5 rounded-xl bg-surface-container-high text-on-surface font-label-sm text-xs focus:outline-none focus:ring-1 focus:ring-primary border border-outline-variant/30"
              >
                <option value="All">All Categories ({registrations.length})</option>
                <optgroup label="Official Categories">
                  {OFFICIAL_CATEGORIES.map((cat) => {
                    const count = registrations.filter((r) => r.category === cat).length;
                    return (
                      <option key={cat} value={cat}>
                        {cat} {count > 0 ? `(${count})` : ''}
                      </option>
                    );
                  })}
                </optgroup>
                {legacyCategories.length > 0 && (
                  <optgroup label="Historical Categories">
                    {legacyCategories.map((cat) => {
                      const count = registrations.filter((r) => r.category === cat).length;
                      return (
                        <option key={cat} value={cat}>
                          {cat} {count > 0 ? `(${count})` : ''}
                        </option>
                      );
                    })}
                  </optgroup>
                )}
              </select>

              <select
                aria-label="Filter by award"
                value={awardFilter}
                onChange={(e) => setAwardFilter(e.target.value)}
                className="px-space-md py-2.5 rounded-xl bg-surface-container-high text-on-surface font-label-sm text-xs focus:outline-none focus:ring-1 focus:ring-primary border border-outline-variant/30"
              >
                <option value="All">All Awards</option>
                <option value="with_award">
                  Has Award ({registrations.filter((r) => (r.awards || []).length > 0).length})
                </option>
                <option value="no_award">
                  No Award ({registrations.filter((r) => (r.awards || []).length === 0).length})
                </option>
                {distinctAwardNames.length > 0 && (
                  <optgroup label="Specific Award">
                    {distinctAwardNames.map((name) => (
                      <option key={name} value={`award:${name}`}>
                        {name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>

              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-space-md py-2.5 rounded-xl bg-surface-container-high text-on-surface font-label-sm text-xs uppercase focus:outline-none focus:ring-1 focus:ring-primary border border-outline-variant/30"
              >
                <option value="All">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>

              <button
                onClick={() => registrationService.exportToCSV(filtered)}
                className="px-space-md py-2.5 rounded-xl bg-primary-container text-on-primary-container font-label-sm text-xs uppercase font-bold hover:bg-primary shadow-sm flex items-center gap-1.5 transition-colors"
                title="Export filtered records to CSV"
              >
                <Download className="w-4 h-4" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {/* Table Container */}
          <div className="bg-surface-container rounded-3xl border border-outline-variant/30 shadow-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-body-sm">
                <thead>
                  <tr className="bg-surface-container-high border-b border-surface-variant/40 text-outline uppercase font-label-sm text-xs">
                    <th className="py-3 px-space-md whitespace-nowrap">Registration ID</th>
                    <th className="py-3 px-space-md whitespace-nowrap">Candidate Name</th>
                    <th className="py-3 px-space-md whitespace-nowrap">Category</th>
                    <th className="py-3 px-space-md whitespace-nowrap">Awards</th>
                    <th className="py-3 px-space-md whitespace-nowrap">Contact</th>
                    <th className="py-3 px-space-md whitespace-nowrap">Status</th>
                    <th className="py-3 px-space-md text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-variant/30">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-outline">
                        <div className="inline-flex items-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin text-primary" />
                          <span>Loading registrations from Firestore...</span>
                        </div>
                      </td>
                    </tr>
                  ) : filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-outline">
                        No registrations match the selected criteria.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((r) => {
                      const awards = r.awards || [];
                      return (
                        <tr key={r.id} className="hover:bg-surface-container-high/60 transition-colors">
                          <td className="py-3.5 px-space-md font-mono text-primary font-bold whitespace-nowrap">
                            {r.id}
                          </td>
                          <td className="py-3.5 px-space-md">
                            <div className="font-semibold text-on-surface">{r.fullName}</div>
                            <div className="text-xs text-outline">
                              {r.city}, {r.state}
                            </div>
                          </td>
                          <td className="py-3.5 px-space-md">
                            <span className="px-2.5 py-1 rounded-full bg-surface-container-high border border-primary/20 text-primary font-bold text-xs uppercase whitespace-nowrap">
                              {r.category}
                            </span>
                          </td>
                          <td className="py-3.5 px-space-md min-w-[190px]">
                            {awards.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {awards.map((award) => (
                                  <span
                                    key={award.id}
                                    title={[award.category, award.description].filter(Boolean).join(' • ') || award.awardName}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary/15 border border-primary/35 text-primary text-xs font-semibold"
                                  >
                                    <Award className="w-3 h-3 shrink-0" />
                                    <span className="max-w-[180px] truncate">{award.awardName}</span>
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-xs text-outline italic">No Award</span>
                            )}
                          </td>
                          <td className="py-3.5 px-space-md text-xs">
                            <div className="whitespace-nowrap">+91 {r.phone}</div>
                            <div className="text-outline truncate max-w-[130px]">{r.email}</div>
                          </td>
                          <td className="py-3.5 px-space-md">
                            <select
                              value={r.status}
                              onChange={(e) =>
                                handleStatusChange(r.id, e.target.value as RegistrationStatus)
                              }
                              className={`px-2 py-1 rounded-full text-xs font-bold uppercase cursor-pointer border ${
                                r.status === 'approved'
                                  ? 'bg-primary/20 text-primary border-primary/30'
                                  : r.status === 'pending'
                                  ? 'bg-secondary-container/60 text-secondary border-secondary/30'
                                  : 'bg-surface-variant text-outline border-outline/30'
                              }`}
                            >
                              <option value="pending">Pending</option>
                              <option value="approved">Approved</option>
                              <option value="rejected">Rejected</option>
                            </select>
                          </td>
                          <td className="py-3.5 px-space-md text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openAwardModal(r)}
                                className="p-1.5 rounded-lg bg-surface-container-high hover:bg-primary/20 text-primary transition-colors"
                                title="Add / Edit Awards"
                                aria-label={`Manage awards for ${r.fullName}`}
                              >
                                <Award className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedRecord(r)}
                                className="p-1.5 rounded-lg bg-surface-container-high hover:bg-surface-variant text-on-surface hover:text-primary transition-colors"
                                title="Inspect Full Dossier"
                                aria-label={`Inspect ${r.fullName}`}
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmId(r.id)}
                                className="p-1.5 rounded-lg bg-surface-container-high hover:bg-error-container text-outline hover:text-on-error-container transition-colors"
                                title="Delete Record"
                                aria-label={`Delete ${r.fullName}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>

      {/* MANAGE PARTICIPANT AWARDS MODAL */}
      {awardModalTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="relative max-w-2xl w-full bg-surface-container rounded-3xl border border-primary/40 shadow-2xl p-space-lg lg:p-space-xl flex flex-col gap-space-md max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => {
                setAwardModalTarget(null);
                resetAwardForm();
              }}
              aria-label="Close awards modal"
              className="absolute top-4 right-4 p-2 rounded-full bg-surface-container-high text-outline hover:text-on-surface"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 pb-3 border-b border-outline-variant/30 pr-10">
              <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/30 text-primary flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <span className="font-mono text-xs text-primary font-bold block">
                  {awardModalTarget.id}
                </span>
                <h3 className="font-headline-md text-headline-md text-on-surface font-bold truncate">
                  Awards — {awardModalTarget.fullName}
                </h3>
              </div>
            </div>

            {/* Existing Awards List */}
            <div className="flex flex-col gap-2.5">
              <span className="font-label-sm text-xs uppercase tracking-wider text-outline font-semibold">
                Assigned Awards ({(awardModalTarget.awards || []).length})
              </span>

              {!awardModalTarget.awards || awardModalTarget.awards.length === 0 ? (
                <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-xs text-outline text-center">
                  No Award assigned to this participant yet. Use the form below to add one.
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {awardModalTarget.awards.map((award) => (
                    <div
                      key={award.id}
                      className="p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex flex-col gap-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm text-on-surface">
                            {award.awardName}
                          </span>
                          {award.category && (
                            <span className="px-2 py-0.5 rounded-full bg-primary/15 text-primary text-[11px] font-semibold">
                              {award.category}
                            </span>
                          )}
                        </div>
                        {award.description && (
                          <p className="text-xs text-on-surface-variant">{award.description}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                        <button
                          type="button"
                          disabled={savingAward}
                          onClick={() => startEditAward(award)}
                          className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-surface-variant text-on-surface hover:text-primary text-xs font-semibold inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                          title="Edit Award"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          disabled={savingAward}
                          onClick={() => handleDeleteAward(award)}
                          className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-error-container text-outline hover:text-on-error-container text-xs font-semibold inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                          title="Delete Award"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Add / Edit Award Form */}
            <form
              onSubmit={handleSaveAward}
              className="p-4 rounded-2xl bg-surface-container-low border border-primary/25 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <span className="font-label-sm text-xs uppercase tracking-wider text-primary font-bold">
                  {editingAwardId ? 'Edit Award Details' : 'Add New Award'}
                </span>
                {editingAwardId && (
                  <button
                    type="button"
                    onClick={resetAwardForm}
                    className="text-xs text-outline hover:text-on-surface underline"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              {awardFormError && (
                <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{awardFormError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="participant-award-name"
                    className="text-[11px] uppercase text-outline font-semibold"
                  >
                    Award Received *
                  </label>
                  <input
                    id="participant-award-name"
                    type="text"
                    required
                    value={awardNameInput}
                    onChange={(e) => setAwardNameInput(e.target.value)}
                    placeholder="e.g. Best Makeup Artist"
                    className="p-2.5 rounded-xl bg-surface-container-high text-on-surface text-xs border border-outline-variant/40 focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="participant-award-category"
                    className="text-[11px] uppercase text-outline font-semibold"
                  >
                    Category
                  </label>
                  <input
                    id="participant-award-category"
                    type="text"
                    value={awardCategoryInput}
                    onChange={(e) => setAwardCategoryInput(e.target.value)}
                    placeholder="e.g. Professional Makeup"
                    className="p-2.5 rounded-xl bg-surface-container-high text-on-surface text-xs border border-outline-variant/40 focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="participant-award-description"
                  className="text-[11px] uppercase text-outline font-semibold"
                >
                  Achievement / Description
                </label>
                <input
                  id="participant-award-description"
                  type="text"
                  value={awardDescriptionInput}
                  onChange={(e) => setAwardDescriptionInput(e.target.value)}
                  placeholder="e.g. First Position"
                  className="p-2.5 rounded-xl bg-surface-container-high text-on-surface text-xs border border-outline-variant/40 focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={savingAward}
                  className="px-5 py-2.5 rounded-xl bg-primary-container text-on-primary-container text-xs uppercase font-bold tracking-wider hover:bg-primary shadow-sm inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  {savingAward ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : editingAwardId ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Update Award</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Award</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DETAIL MODAL */}
      {selectedRecord && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="relative max-w-2xl w-full bg-surface-container rounded-3xl border border-primary/40 shadow-2xl p-space-lg lg:p-space-xl flex flex-col gap-space-md max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setSelectedRecord(null)}
              className="absolute top-4 right-4 p-2 rounded-full bg-surface-container-high text-outline hover:text-on-surface"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-space-md pb-space-sm border-b border-surface-variant/40">
              {selectedRecord.photoUrl ? (
                <img
                  src={selectedRecord.photoUrl}
                  alt={selectedRecord.fullName}
                  className="w-16 h-16 rounded-full object-cover border-2 border-primary/40 shadow-md"
                />
              ) : (
                <div className="w-16 h-16 rounded-full bg-surface-container-high text-primary font-bold flex items-center justify-center text-xl">
                  {selectedRecord.fullName.charAt(0)}
                </div>
              )}
              <div>
                <span className="font-mono text-xs text-primary font-bold">{selectedRecord.id}</span>
                <h3 className="font-headline-md text-headline-md text-on-surface font-bold">
                  {selectedRecord.fullName}
                </h3>
                <span className="font-label-sm text-xs text-tertiary font-bold">
                  {selectedRecord.category} • {selectedRecord.experienceLevel}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-sm font-body-sm text-body-sm">
              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/20">
                <span className="text-xs text-outline uppercase block">Date of Birth</span>
                <span className="font-semibold text-on-surface">{selectedRecord.dob}</span>
              </div>
              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/20">
                <span className="text-xs text-outline uppercase block">Location</span>
                <span className="font-semibold text-on-surface">
                  {selectedRecord.city}, {selectedRecord.state}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/20">
                <span className="text-xs text-outline uppercase block">Email Address</span>
                <span className="font-semibold text-on-surface break-all">{selectedRecord.email}</span>
              </div>
              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/20">
                <span className="text-xs text-outline uppercase block">WhatsApp Mobile</span>
                <span className="font-semibold text-on-surface">+91 {selectedRecord.phone}</span>
              </div>
            </div>

            {/* Participant Awards Summary inside Dossier */}
            <div className="p-3.5 rounded-xl bg-surface-container-low border border-primary/25 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-primary uppercase font-bold tracking-wider flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5" />
                  <span>Participant Awards</span>
                </span>
                <button
                  type="button"
                  onClick={() => openAwardModal(selectedRecord)}
                  className="px-3 py-1 rounded-full bg-primary-container text-on-primary-container text-[11px] font-bold uppercase hover:bg-primary transition-colors"
                >
                  {(selectedRecord.awards || []).length > 0 ? 'Edit Awards' : 'Add Award'}
                </button>
              </div>

              {!selectedRecord.awards || selectedRecord.awards.length === 0 ? (
                <span className="text-xs text-outline italic">No Award</span>
              ) : (
                <div className="flex flex-col gap-2">
                  {selectedRecord.awards.map((award) => (
                    <div
                      key={award.id}
                      className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/25 flex flex-col gap-0.5"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-bold text-on-surface">{award.awardName}</span>
                        {award.category && (
                          <span className="text-[11px] text-primary font-semibold">
                            {award.category}
                          </span>
                        )}
                      </div>
                      {award.description && (
                        <span className="text-xs text-on-surface-variant">{award.description}</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/20">
              <span className="text-xs text-outline uppercase block">Interested Tracks</span>
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {selectedRecord.interestedIn.map((t) => (
                  <span
                    key={t}
                    className="px-2.5 py-0.5 rounded-full bg-surface-container-high text-primary font-label-sm text-xs font-semibold"
                  >
                    {t}
                  </span>
                ))}
              </div>
            </div>

            {selectedRecord.portfolioUrl && (
              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/20 flex items-center justify-between">
                <div className="min-w-0">
                  <span className="text-xs text-outline uppercase block">
                    Portfolio / Document URL
                  </span>
                  <span className="text-primary font-mono text-xs truncate block">
                    {selectedRecord.portfolioUrl}
                  </span>
                </div>
                <a
                  href={selectedRecord.portfolioUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-lg bg-surface-container hover:bg-surface-container-high text-primary shrink-0"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            )}

            {selectedRecord.idProofUrl && (
              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/20 flex items-center justify-between">
                <div className="min-w-0">
                  <span className="text-xs text-outline uppercase block">ID Proof URL</span>
                  <span className="text-primary font-mono text-xs truncate block">
                    {selectedRecord.idProofUrl}
                  </span>
                </div>
                <a
                  href={selectedRecord.idProofUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-lg bg-surface-container hover:bg-surface-container-high text-primary shrink-0"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            )}

            {selectedRecord.paymentUrl && (
              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/20 flex items-center justify-between">
                <div className="min-w-0">
                  <span className="text-xs text-outline uppercase block">Payment Receipt URL</span>
                  <span className="text-primary font-mono text-xs truncate block">
                    {selectedRecord.paymentUrl}
                  </span>
                </div>
                <a
                  href={selectedRecord.paymentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-lg bg-surface-container hover:bg-surface-container-high text-primary shrink-0"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            )}

            {selectedRecord.shortIntroduction && (
              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/20">
                <span className="text-xs text-outline uppercase block">Introduction</span>
                <p className="mt-1 text-on-surface leading-relaxed text-xs">
                  {selectedRecord.shortIntroduction}
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-space-sm border-t border-surface-variant/40">
              <span className="text-xs text-outline">
                Submitted on: {new Date(selectedRecord.createdAt).toLocaleString()}
              </span>

              <div className="flex gap-2">
                <button
                  onClick={() => handleStatusChange(selectedRecord.id, 'approved')}
                  className="px-space-md py-1.5 rounded-full bg-primary-container text-on-primary-container font-label-sm text-xs uppercase font-bold hover:bg-primary"
                >
                  Approve Entry
                </button>
                <button
                  onClick={() => handleStatusChange(selectedRecord.id, 'rejected')}
                  className="px-space-md py-1.5 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-xs uppercase font-bold"
                >
                  Reject
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-surface-container rounded-3xl border border-error/50 p-space-lg shadow-2xl flex flex-col gap-space-md text-center">
            <h3 className="font-headline-md text-headline-md text-error font-bold">
              Confirm Record Deletion
            </h3>
            <p className="font-body-sm text-body-sm text-on-surface-variant">
              Are you sure you want to permanently delete registration dossier{' '}
              <code className="text-primary font-mono">{deleteConfirmId}</code>? This action cannot
              be reversed.
            </p>
            <div className="flex justify-center gap-space-sm mt-2">
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="px-space-lg py-2 rounded-full bg-surface-container-high border border-outline-variant/30 text-on-surface font-label-sm text-xs uppercase font-bold"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(deleteConfirmId)}
                className="px-space-lg py-2 rounded-full bg-error-container text-on-error-container font-label-sm text-xs uppercase font-bold hover:brightness-110"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
