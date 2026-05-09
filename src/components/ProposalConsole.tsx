import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, ExternalLink, Loader2, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { BuilderProfile, BountyRecord, MatchedBounty } from '../types/bounty';

type MatchQueryRow = {
  id: string;
  profile_wallet_address?: string;
  ai_match_score: number;
  vibe_check: string | null;
  ai_pitch: string | null;
  reasoning: string | null;
  status: string | null;
  created_at: string;
  bounties: BountyRecord | BountyRecord[] | null;
};

type ProposalConsoleProps = {
  matchId: string;
  fallbackMatch: MatchedBounty;
  profile: BuilderProfile;
  walletAddress: string;
  onClose: () => void;
  onApplied: (match: MatchedBounty) => void;
  onPitchUpdated: (matchId: string, pitch: string) => void;
};

const BASE_CHAIN_ID =
  ((import.meta.env.VITE_BASE_CHAIN_ID as string | undefined) || '0x2105').toLowerCase();

const wait = (duration: number) =>
  new Promise((resolve) => {
    window.setTimeout(resolve, duration);
  });

function normalizeMatch(row: MatchQueryRow): MatchedBounty | null {
  const bounty = Array.isArray(row.bounties) ? row.bounties[0] : row.bounties;

  if (!bounty) {
    return null;
  }

  return {
    id: row.id,
    profile_wallet_address: row.profile_wallet_address,
    ai_match_score: row.ai_match_score,
    vibe_check: row.vibe_check || 'AI Fit',
    ai_pitch: row.ai_pitch || 'Pitch generation pending.',
    reasoning: row.reasoning,
    status: row.status || 'ready',
    created_at: row.created_at,
    bounty,
  };
}

function fallbackRegeneration(match: MatchedBounty, profile: BuilderProfile) {
  const topSkills = profile.skills.slice(0, 3).join(', ') || 'AI and Web3 delivery';

  return `I am a strong fit for "${match.bounty.title}" because my background in ${topSkills} maps directly to the bounty requirements. ${profile.bio || 'I focus on shipping reliable, polished product experiences with clean technical execution.'} I can turn this into a focused on-chain implementation quickly while keeping the proposal, data flow, and user experience production-grade.`;
}

export function ProposalConsole({
  matchId,
  fallbackMatch,
  profile,
  walletAddress,
  onClose,
  onApplied,
  onPitchUpdated,
}: ProposalConsoleProps) {
  const [match, setMatch] = useState(fallbackMatch);
  const [draft, setDraft] = useState(fallbackMatch.ai_pitch);
  const [isLoadingDraft, setIsLoadingDraft] = useState(Boolean(supabase));
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isTransacting, setIsTransacting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadDraft() {
      if (!supabase) {
        setIsLoadingDraft(false);
        return;
      }

      setIsLoadingDraft(true);
      setError(null);

      const { data, error: queryError } = await supabase
        .from('matches')
        .select(
          `
          id,
          profile_wallet_address,
          ai_match_score,
          vibe_check,
          ai_pitch,
          reasoning,
          status,
          created_at,
          bounties:bounty_id (
            id,
            title,
            description,
            reward_amount,
            reward_token,
            platform,
            url,
            status,
            tags
          )
        `,
        )
        .eq('id', matchId)
        .single();

      if (!isMounted) {
        return;
      }

      if (queryError) {
        setError(queryError.message);
      } else {
        const nextMatch = normalizeMatch(data as unknown as MatchQueryRow);

        if (nextMatch) {
          setMatch(nextMatch);
          setDraft(nextMatch.ai_pitch);
        }
      }

      setIsLoadingDraft(false);
    }

    loadDraft();

    return () => {
      isMounted = false;
    };
  }, [matchId]);

  const reward = match.bounty.reward_amount
    ? `$${match.bounty.reward_amount.toLocaleString()}`
    : 'Open reward';

  async function persistPitch(nextPitch: string) {
    onPitchUpdated(match.id, nextPitch);

    if (!supabase) {
      return;
    }

    const { error: updateError } = await supabase
      .from('matches')
      .update({ ai_pitch: nextPitch })
      .eq('id', match.id);

    if (updateError) {
      throw new Error(updateError.message);
    }
  }

  async function handleRegenerate() {
    setIsRegenerating(true);
    setError(null);

    try {
      let nextPitch = '';

      if (supabase) {
        const { data, error: functionError } = await supabase.functions.invoke<{
          pitch: string;
        }>('regenerate-pitch', {
          body: {
            matchId: match.id,
            currentDraft: draft,
            userBio: profile.bio,
            userSkills: profile.skills,
            bountyTitle: match.bounty.title,
            bountyDescription: match.bounty.description,
          },
        });

        if (functionError) {
          throw new Error(functionError.message);
        }

        nextPitch = data?.pitch || '';
      }

      if (!nextPitch) {
        await wait(850);
        nextPitch = fallbackRegeneration(match, profile);
      }

      setDraft(nextPitch);
      setMatch((current) => ({ ...current, ai_pitch: nextPitch }));
      await persistPitch(nextPitch);
    } catch (regenerationError) {
      setError(
        regenerationError instanceof Error
          ? regenerationError.message
          : 'Could not regenerate the pitch.',
      );
    } finally {
      setIsRegenerating(false);
    }
  }

  async function handleApply() {
    setIsTransacting(true);
    setError(null);

    try {
      await persistPitch(draft);

      const applicationPayload = {
        type: 'bounty_hunter_ai.signed_application',
        network: 'base',
        chainId: BASE_CHAIN_ID,
        walletAddress,
        profileWalletAddress: profile.wallet_address,
        matchId: match.id,
        bountyId: match.bounty.id,
        bountyTitle: match.bounty.title,
        finalizedPitch: draft,
        preparedAt: new Date().toISOString(),
        signatureMode: 'simulated',
      };

      console.log('Signed Application Payload', applicationPayload);

      await wait(1300);

      const appliedMatch: MatchedBounty = {
        ...match,
        ai_pitch: draft,
        status: 'applied',
        bounty: { ...match.bounty, status: 'Applied' },
      };

      if (supabase) {
        const [{ error: matchError }, { error: bountyError }] = await Promise.all([
          supabase.from('matches').update({ status: 'applied', ai_pitch: draft }).eq('id', match.id),
          supabase.from('bounties').update({ status: 'Applied' }).eq('id', match.bounty.id),
        ]);

        if (matchError || bountyError) {
          throw new Error(matchError?.message || bountyError?.message || 'Apply failed.');
        }
      }

      setMatch(appliedMatch);
      onApplied(appliedMatch);
    } catch (applyError) {
      setError(applyError instanceof Error ? applyError.message : 'Could not apply.');
    } finally {
      setIsTransacting(false);
    }
  }

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-50 grid place-items-center bg-black/75 px-4 py-8 backdrop-blur-md"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        <motion.section
          className="max-h-[88vh] w-full max-w-3xl overflow-hidden rounded-lg border border-white/10 bg-zinc-950/90 shadow-2xl shadow-[#0052FF]/20 backdrop-blur-xl"
          initial={{ opacity: 0, y: 26, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.98 }}
          transition={{ type: 'spring', stiffness: 260, damping: 26 }}
        >
          <header className="flex items-start justify-between border-b border-white/10 px-6 py-5">
            <div>
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#01DD8E]">
                <ShieldCheck size={16} />
                Proposal Console
              </div>
              <h2 className="max-w-2xl text-left text-2xl font-semibold text-white">
                {match.bounty.title}
              </h2>
            </div>
            <button
              type="button"
              title="Close proposal console"
              onClick={onClose}
              className="grid h-10 w-10 place-items-center rounded-md border border-white/10 bg-white/5 text-zinc-300 transition hover:border-[#F666F0]/60 hover:text-white"
            >
              <X size={18} />
            </button>
          </header>

          <div className="grid max-h-[calc(88vh-96px)] gap-5 overflow-y-auto px-6 py-6 text-left">
            <div className="flex flex-wrap gap-3 text-sm">
              <span className="rounded-md border border-[#01DD8E]/30 bg-[#01DD8E]/10 px-3 py-2 font-semibold text-[#01DD8E]">
                {match.ai_match_score}% AI Match
              </span>
              <span className="rounded-md border border-white/10 bg-white/5 px-3 py-2 text-zinc-300">
                {reward}
              </span>
              <span className="rounded-md border border-[#F666F0]/30 bg-[#F666F0]/10 px-3 py-2 text-[#F666F0]">
                {match.status === 'applied' ? 'Applied' : match.vibe_check}
              </span>
            </div>

            {error ? (
              <div className="rounded-lg border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-100">
                {error}
              </div>
            ) : null}

            <div className="rounded-lg border border-white/10 bg-white/5 p-5 backdrop-blur-xl">
              <div className="mb-3 flex items-center justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-zinc-500">
                  AI pitch editor
                </p>
                {isLoadingDraft ? (
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#01DD8E]">
                    <Loader2 className="animate-spin" size={14} />
                    Fetching draft
                  </span>
                ) : null}
              </div>
              <textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                rows={9}
                disabled={isLoadingDraft || isTransacting}
                className="w-full resize-none rounded-md border border-white/10 bg-black/40 px-4 py-3 text-base leading-7 text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-[#0052FF]"
                placeholder="AI-generated pitch will appear here."
              />
            </div>

            {match.reasoning ? (
              <div className="rounded-lg border border-white/10 bg-black/30 p-5">
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-zinc-500">
                  Match reasoning
                </p>
                <p className="text-sm leading-6 text-zinc-300">{match.reasoning}</p>
              </div>
            ) : null}

            <div className="flex flex-wrap justify-end gap-3">
              {match.bounty.url ? (
                <a
                  href={match.bounty.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-md border border-white/10 bg-white/5 px-4 py-3 text-sm font-semibold text-white transition hover:border-[#0052FF] hover:bg-[#0052FF]/20"
                >
                  <ExternalLink size={16} />
                  Open bounty
                </a>
              ) : null}
              <button
                type="button"
                onClick={handleRegenerate}
                disabled={isRegenerating || isTransacting}
                className="inline-flex items-center gap-2 rounded-md border border-[#01DD8E]/30 bg-[#01DD8E]/10 px-4 py-3 text-sm font-semibold text-[#01DD8E] transition hover:bg-[#01DD8E]/15 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isRegenerating ? (
                  <Loader2 className="animate-spin" size={16} />
                ) : (
                  <RefreshCw size={16} />
                )}
                {isRegenerating ? 'Regenerating...' : 'Regenerate with AI'}
              </button>
              <button
                type="button"
                onClick={handleApply}
                disabled={isTransacting || isLoadingDraft}
                className="inline-flex items-center gap-2 rounded-md bg-[#0052FF] px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-[#0052FF]/25 transition hover:bg-[#1f67ff] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isTransacting ? (
                  <Loader2 className="animate-spin" size={16} />
                ) : (
                  <Bot size={16} />
                )}
                {isTransacting ? 'Transacting on Base...' : 'Sign & Apply'}
              </button>
            </div>
          </div>
        </motion.section>
      </motion.div>
    </AnimatePresence>
  );
}
