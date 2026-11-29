import React, { useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Phone, MapPin, X } from 'lucide-react';
import {
  formatDuration,
  formatRupees,
  type Farm,
  type Farmer,
  type MotorSession,
} from '../types';

interface FarmersTabProps {
  farmers: Farmer[];
  farms: Farm[];
  sessions: MotorSession[];
  onAddFarmer: (name: string, mobile: string, initialFarmName?: string) => Promise<void>;
  onUpdateFarmer: (farmerId: string, name: string, mobile: string) => Promise<void>;
  onDeleteFarmer: (farmer: Farmer, farmsForFarmer: Farm[]) => void;
  onAddFarm: (farmerId: string, name: string) => Promise<void>;
  onUpdateFarm: (farmId: string, name: string) => Promise<void>;
  onDeleteFarm: (farm: Farm) => void;
}

export const FarmersTab: React.FC<FarmersTabProps> = ({
  farmers,
  farms,
  sessions,
  onAddFarmer,
  onUpdateFarmer,
  onDeleteFarmer,
  onAddFarm,
  onUpdateFarm,
  onDeleteFarm,
}) => {
  const [search, setSearch] = useState('');
  const [farmerModalOpen, setFarmerModalOpen] = useState(false);
  const [editingFarmer, setEditingFarmer] = useState<Farmer | null>(null);
  const [farmerName, setFarmerName] = useState('');
  const [farmerMobile, setFarmerMobile] = useState('');
  const [initialFarmName, setInitialFarmName] = useState('');

  const [farmModalFarmer, setFarmModalFarmer] = useState<Farmer | null>(null);
  const [editingFarm, setEditingFarm] = useState<Farm | null>(null);
  const [farmName, setFarmName] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const statsByFarmer = useMemo(() => {
    const map = new Map<string, { count: number; minutes: number; charge: number }>();
    for (const s of sessions) {
      const prev = map.get(s.farmerId) || { count: 0, minutes: 0, charge: 0 };
      map.set(s.farmerId, {
        count: prev.count + 1,
        minutes: prev.minutes + s.billableMinutes,
        charge: prev.charge + s.chargeAmount,
      });
    }
    return map;
  }, [sessions]);

  const filteredFarmers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return farmers;
    return farmers.filter(
      (f) => f.name.toLowerCase().includes(q) || f.mobile.toLowerCase().includes(q)
    );
  }, [farmers, search]);

  const openNewFarmerModal = () => {
    setEditingFarmer(null);
    setFarmerName('');
    setFarmerMobile('');
    setInitialFarmName('Main Farm');
    setError(null);
    setFarmerModalOpen(true);
  };

  const openEditFarmerModal = (farmer: Farmer) => {
    setEditingFarmer(farmer);
    setFarmerName(farmer.name);
    setFarmerMobile(farmer.mobile);
    setInitialFarmName('');
    setError(null);
    setFarmerModalOpen(true);
  };

  const openAddFarmModal = (farmer: Farmer) => {
    setFarmModalFarmer(farmer);
    setEditingFarm(null);
    setFarmName('');
    setError(null);
  };

  const openEditFarmModal = (farmer: Farmer, farm: Farm) => {
    setFarmModalFarmer(farmer);
    setEditingFarm(farm);
    setFarmName(farm.name);
    setError(null);
  };

  const handleSaveFarmer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      if (editingFarmer) {
        await onUpdateFarmer(editingFarmer.id, farmerName, farmerMobile);
      } else {
        await onAddFarmer(farmerName, farmerMobile, initialFarmName.trim() || undefined);
      }
      setFarmerModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save farmer.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveFarm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!farmModalFarmer) return;
    setError(null);
    setSaving(true);
    try {
      if (editingFarm) {
        await onUpdateFarm(editingFarm.id, farmName);
      } else {
        await onAddFarm(farmModalFarmer.id, farmName);
      }
      setFarmModalFarmer(null);
      setEditingFarm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save farm.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Farmers &amp; Farms</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {farmers.length} {farmers.length === 1 ? 'farmer' : 'farmers'} · {farms.length}{' '}
            {farms.length === 1 ? 'farm plot' : 'farm plots'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or mobile..."
            className="h-11 flex-1 sm:w-56 rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
          />
          <button
            type="button"
            onClick={openNewFarmerModal}
            className="h-11 px-4 rounded-xl bg-[#0F4C81] hover:bg-[#0c3d68] text-white text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Farmer</span>
          </button>
        </div>
      </div>

      {filteredFarmers.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center">
          <p className="text-sm font-semibold text-slate-800">
            {farmers.length === 0 ? 'No farmers registered yet' : 'No matching farmers'}
          </p>
          <p className="text-xs text-slate-500 mt-1 mb-4">
            Add farmers with their mobile number and one or more farm plots.
          </p>
          {farmers.length === 0 && (
            <button
              type="button"
              onClick={openNewFarmerModal}
              className="h-11 px-5 rounded-xl bg-[#0F4C81] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add First Farmer
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredFarmers.map((farmer) => {
            const farmerFarms = farms.filter((fm) => fm.farmerId === farmer.id);
            const stat = statsByFarmer.get(farmer.id) || { count: 0, minutes: 0, charge: 0 };

            return (
              <div
                key={farmer.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-slate-900 truncate">
                        {farmer.name}
                      </h2>
                      <p className="text-xs text-slate-600 font-mono-tabular inline-flex items-center gap-1.5 mt-0.5">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        <span>{farmer.mobile}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditFarmerModal(farmer)}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                        aria-label={`Edit ${farmer.name}`}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteFarmer(farmer, farmerFarms)}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        aria-label={`Delete ${farmer.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* All-time totals line */}
                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 font-mono-tabular">
                    <span>
                      {stat.count} {stat.count === 1 ? 'run' : 'runs'} · {formatDuration(stat.minutes)}
                    </span>
                    <span className="font-bold text-slate-900">{formatRupees(stat.charge)}</span>
                  </div>

                  {/* Farms list */}
                  <div className="mt-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-slate-700">
                        Farms ({farmerFarms.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => openAddFarmModal(farmer)}
                        className="text-xs font-semibold text-[#0F4C81] hover:underline inline-flex items-center gap-1 py-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Farm
                      </button>
                    </div>

                    {farmerFarms.length === 0 ? (
                      <p className="text-xs text-slate-400 italic py-2">
                        No farm plots added yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 border-t border-slate-100">
                        {farmerFarms.map((farm) => (
                          <div
                            key={farm.id}
                            className="py-2 flex items-center justify-between gap-2"
                          >
                            <span className="inline-flex items-center gap-2 text-sm text-slate-800 min-w-0">
                              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{farm.name}</span>
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditFarmModal(farmer, farm)}
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                                aria-label={`Edit farm ${farm.name}`}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteFarm(farm)}
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                aria-label={`Delete farm ${farm.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Farmer Modal */}
      {farmerModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 p-6 shadow-xl">
            <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                {editingFarmer ? 'Edit Farmer' : 'Add Farmer'}
              </h2>
              <button
                type="button"
                onClick={() => setFarmerModalOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveFarmer} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Farmer Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={farmerName}
                  onChange={(e) => setFarmerName(e.target.value)}
                  placeholder="e.g., Ramesh Patel"
                  className="w-full h-12 rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Mobile Number
                </label>
                <input
                  type="tel"
                  required
                  maxLength={20}
                  value={farmerMobile}
                  onChange={(e) => setFarmerMobile(e.target.value)}
                  placeholder="e.g., 9876543210"
                  className="w-full h-12 rounded-xl border border-slate-300 px-3.5 text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                />
              </div>

              {!editingFarmer && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    First Farm Name
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={initialFarmName}
                    onChange={(e) => setInitialFarmName(e.target.value)}
                    placeholder="e.g., North Borewell"
                    className="w-full h-12 rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    You can add more farms for this farmer right after saving.
                  </p>
                </div>
              )}

              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {error}
                </div>
              )}

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setFarmerModalOpen(false)}
                  className="flex-1 h-12 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold text-sm cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 h-12 rounded-xl bg-[#0F4C81] hover:bg-[#0c3d68] text-white font-semibold text-sm disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Farmer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Farm Modal */}
      {farmModalFarmer && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 p-6 shadow-xl">
            <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingFarm ? 'Edit Farm' : 'Add Farm'}
                </h2>
                <p className="text-xs text-slate-500">For {farmModalFarmer.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setFarmModalFarmer(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveFarm} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Farm / Plot Label
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={farmName}
                  onChange={(e) => setFarmName(e.target.value)}
                  placeholder="e.g., Canal Plot, Well #2"
                  className="w-full h-12 rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                />
              </div>

              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {error}
                </div>
              )}

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setFarmModalFarmer(null)}
                  className="flex-1 h-12 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold text-sm cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 h-12 rounded-xl bg-[#0F4C81] hover:bg-[#0c3d68] text-white font-semibold text-sm disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Farm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
