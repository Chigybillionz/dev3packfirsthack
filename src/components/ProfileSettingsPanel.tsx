import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, Save, UserRoundCog, X } from 'lucide-react';
import type { BuilderProfile } from '../types/bounty';

type ProfileSettingsPanelProps = {
  isOpen: boolean;
  profile: BuilderProfile;
  isSaving: boolean;
  onChange: (profile: BuilderProfile) => void;
  onClose: () => void;
};

function parseSkills(value: string) {
  return value
    .split(',')
    .map((skill) => skill.trim())
    .filter(Boolean);
}

export function ProfileSettingsPanel({
  isOpen,
  profile,
  isSaving,
  onChange,
  onClose,
}: ProfileSettingsPanelProps) {
  return (
    <AnimatePresence>
      {isOpen ? (
        <div className="fixed inset-0 z-40 overflow-hidden">
          <motion.button
            type="button"
            aria-label="Close profile settings"
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />

          <motion.aside
            className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l border-white/10 bg-zinc-950/90 shadow-2xl shadow-[#0052FF]/20 backdrop-blur-xl"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 280, damping: 32 }}
          >
            <header className="flex items-start justify-between border-b border-white/10 px-6 py-5">
              <div>
                <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#01DD8E]">
                  <UserRoundCog size={16} />
                  Profile Sync
                </div>
                <h2 className="text-2xl font-semibold text-white">Builder Profile</h2>
              </div>
              <button
                type="button"
                title="Close profile settings"
                onClick={onClose}
                className="grid h-10 w-10 place-items-center rounded-md border border-white/10 bg-white/5 text-zinc-300 transition hover:border-[#F666F0]/60 hover:text-white"
              >
                <X size={18} />
              </button>
            </header>

            <div className="grid flex-1 content-start gap-5 overflow-y-auto px-6 py-6 text-left">
              <label className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.16em] text-zinc-500">
                  Wallet
                </span>
                <input
                  value={profile.wallet_address}
                  onChange={(event) =>
                    onChange({ ...profile, wallet_address: event.target.value.toLowerCase() })
                  }
                  className="rounded-md border border-white/10 bg-black/40 px-4 py-3 text-sm text-white outline-none transition placeholder:text-zinc-600 focus:border-[#0052FF]"
                  placeholder="0x..."
                />
              </label>

              <label className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.16em] text-zinc-500">
                  Display Name
                </span>
                <input
                  value={profile.display_name}
                  onChange={(event) =>
                    onChange({ ...profile, display_name: event.target.value })
                  }
                  className="rounded-md border border-white/10 bg-black/40 px-4 py-3 text-sm text-white outline-none transition placeholder:text-zinc-600 focus:border-[#0052FF]"
                  placeholder="Web3 builder"
                />
              </label>

              <label className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.16em] text-zinc-500">
                  Skills
                </span>
                <input
                  value={profile.skills.join(', ')}
                  onChange={(event) =>
                    onChange({ ...profile, skills: parseSkills(event.target.value) })
                  }
                  className="rounded-md border border-white/10 bg-black/40 px-4 py-3 text-sm text-white outline-none transition placeholder:text-zinc-600 focus:border-[#0052FF]"
                  placeholder="React, Supabase, OpenAI, Solidity"
                />
              </label>

              <label className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.16em] text-zinc-500">
                  Bio
                </span>
                <textarea
                  value={profile.bio}
                  onChange={(event) => onChange({ ...profile, bio: event.target.value })}
                  rows={8}
                  className="resize-none rounded-md border border-white/10 bg-black/40 px-4 py-3 text-sm leading-6 text-white outline-none transition placeholder:text-zinc-600 focus:border-[#0052FF]"
                  placeholder="Describe your strengths, shipped projects, and Web3 focus."
                />
              </label>

              <div className="flex items-center justify-between gap-4 rounded-lg border border-[#F666F0]/20 bg-[#F666F0]/10 p-4">
                <div>
                  <p className="text-sm font-semibold text-[#F666F0]">Expand Search</p>
                  <p className="mt-1 text-sm leading-5 text-zinc-400">
                    Include adjacent Web3 domains like dApp design, DeFi analytics, smart contract
                    security, wallet UX, and fullstack tooling.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={profile.expand_search}
                  onClick={() =>
                    onChange({ ...profile, expand_search: !profile.expand_search })
                  }
                  className={`relative h-7 w-12 shrink-0 rounded-full border transition ${
                    profile.expand_search
                      ? 'border-[#F666F0]/60 bg-[#F666F0]/30'
                      : 'border-white/10 bg-white/10'
                  }`}
                >
                  <span
                    className={`absolute top-1 h-5 w-5 rounded-full bg-white transition ${
                      profile.expand_search ? 'left-6' : 'left-1'
                    }`}
                  />
                </button>
              </div>

              <div className="rounded-lg border border-[#01DD8E]/20 bg-[#01DD8E]/10 p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#01DD8E]">
                  {isSaving ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
                  {isSaving ? 'Saving profile...' : 'Live sync ready'}
                </div>
                <p className="mt-2 text-sm leading-6 text-zinc-400">
                  Edits trigger a simulated radar scan immediately and sync to Supabase when
                  credentials are configured.
                </p>
              </div>
            </div>
          </motion.aside>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
