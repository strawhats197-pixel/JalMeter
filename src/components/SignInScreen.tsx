import React from 'react';
import { Droplets, ShieldCheck, Smartphone, Clock } from 'lucide-react';

interface SignInScreenProps {
  onSignIn: () => void;
  loading: boolean;
  error: string | null;
}

export const SignInScreen: React.FC<SignInScreenProps> = ({ onSignIn, loading, error }) => {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center px-4 py-10">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-3xl p-7 shadow-sm">
        <div className="w-14 h-14 rounded-2xl bg-[#0F4C81] text-white flex items-center justify-center mb-6">
          <Droplets className="w-7 h-7" />
        </div>

        <h1 className="text-2xl font-bold text-slate-900 tracking-tight mb-2 text-balance">
          JalMeter Pump Logbook
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed mb-6">
          Log water pump running hours, exclude power-cut outages, and calculate exact farmer bills synced across up to 4 phones.
        </p>

        <div className="space-y-3.5 border-t border-b border-slate-100 py-5 mb-6">
          <div className="flex items-start gap-3">
            <Smartphone className="w-5 h-5 text-[#0F4C81] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-slate-900">Multi-Phone Live Lock</p>
              <p className="text-xs text-slate-500">
                Only one active motor run at a time across all connected operator phones.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Clock className="w-5 h-5 text-[#0F4C81] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-slate-900">Power-Cut Exclusion</p>
              <p className="text-xs text-slate-500">
                Pause during electricity outages so farmers are billed only for active minutes.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#0F4C81] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-slate-900">Cloud Backup</p>
              <p className="text-xs text-slate-500">
                Sign in with Google so records survive phone changes, resets, or reinstalls.
              </p>
            </div>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={onSignIn}
          disabled={loading}
          className="w-full h-13 min-h-[48px] rounded-xl bg-[#0F4C81] hover:bg-[#0c3d68] active:scale-[0.99] text-white font-semibold text-sm flex items-center justify-center gap-3 transition-all disabled:opacity-60 cursor-pointer"
        >
          <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#FFFFFF"
              d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
            />
          </svg>
          {loading ? 'Signing in...' : 'Sign in with Google'}
        </button>
      </div>
    </div>
  );
};
