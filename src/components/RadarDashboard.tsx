import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Bot,
  ChevronDown,
  CheckCircle2,
  DollarSign,
  ExternalLink,
  Loader2,
  LogOut,
  Radar,
  RotateCcw,
  Settings,
  Sparkles,
  Target,
  WalletCards,
  Volume2,
  Square,
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import type {
  BountyRecord,
  BuilderProfile,
  MatchedBounty,
} from "../types/bounty";
import { ProfileSettingsPanel } from "./ProfileSettingsPanel";
import { ProposalConsole } from "./ProposalConsole";
import { speakText, cancelSpeech } from "../lib/speech";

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

type ToastNotice = {
  id: string;
  title: string;
  description: string;
  tone: "blue" | "green";
};

type WalletState = {
  address: string | null;
  chainId: string | null;
  isConnecting: boolean;
};

const BASE_CHAIN_ID = (
  (import.meta.env.VITE_BASE_CHAIN_ID as string | undefined) || "0x2105"
).toLowerCase();
const HIGH_MATCH_THRESHOLD = 85;

const previewProfile: BuilderProfile = {
  wallet_address: "0x0000000000000000000000000000000000000000",
  display_name: "Web3 Builder",
  bio: "Full-stack Web3 builder focused on polished React dashboards, Supabase data flows, OpenAI agents, wallet UX, and production-grade product demos.",
  skills: ["React", "Supabase", "OpenAI", "Wagmi", "Solidity"],
  portfolio_links: [],
  expand_search: false,
};

function isZeroAddress(address: string) {
  return /^0x0{40}$/i.test(address);
}

function shortWallet(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

const wait = (duration: number) =>
  new Promise((resolve) => {
    window.setTimeout(resolve, duration);
  });

function getVibeBadgeClass(vibe: string, isApplied: boolean) {
  if (isApplied) {
    return "border-[#01DD8E]/30 bg-[#01DD8E]/10 text-[#01DD8E]";
  }

  if (vibe === "Domain Match" || vibe === "Related Niche") {
    return "border-[#F666F0]/30 bg-[#F666F0]/10 text-[#F666F0]";
  }

  if (vibe === "Cross-Chain Opportunity" || vibe === "Cross-Chain Match") {
    return "border-[#0052FF]/35 bg-[#0052FF]/10 text-[#8fb1ff]";
  }

  if (
    vibe === "Prime Fit" ||
    vibe === "Strong Fit" ||
    vibe === "Partner-Grade Fit"
  ) {
    return "border-[#01DD8E]/30 bg-[#01DD8E]/10 text-[#01DD8E]";
  }

  return "border-white/10 bg-black/30 text-zinc-400";
}

function getPlatformBadgeClass(platform: string | null) {
  if (/gitcoin/i.test(platform || "")) {
    return "border-[#F666F0]/25 bg-[#F666F0]/10 text-[#F666F0]";
  }

  if (/superteam|solana/i.test(platform || "")) {
    return "border-[#0052FF]/30 bg-[#0052FF]/10 text-[#8fb1ff]";
  }

  if (/base|bountycaster|farcaster/i.test(platform || "")) {
    return "border-[#01DD8E]/25 bg-[#01DD8E]/10 text-[#01DD8E]";
  }

  return "border-white/10 bg-black/30 text-zinc-400";
}

const previewMatches: MatchedBounty[] = [
  {
    id: "preview-1",
    profile_wallet_address: previewProfile.wallet_address,
    ai_match_score: 94,
    vibe_check: "Prime Fit",
    ai_pitch:
      "I can ship the bounty routing engine with a clean Supabase schema, OpenAI scoring flow, and a polished on-chain dashboard. My experience across React, AI workflows, and Web3 app structure maps directly to the project scope. I would focus on a reliable first demo, then harden the scraper and proposal console for production.",
    reasoning:
      "Strong overlap across React, Supabase, OpenAI, and Web3-oriented product delivery.",
    status: "ready",
    created_at: new Date().toISOString(),
    bounty: {
      id: "bounty-1",
      title: "Build an AI bounty routing engine for Web3",
      description:
        "Create a system that ranks Web3 bounties against a builder profile.",
      reward_amount: 4500,
      reward_token: "USD",
      platform: "Web3 Grants Feed",
      url: "https://devfolio.co/",
      status: "open",
      tags: ["AI", "Web3", "React"],
    },
  },
  {
    id: "preview-2",
    profile_wallet_address: previewProfile.wallet_address,
    ai_match_score: 87,
    vibe_check: "Fast Ship",
    ai_pitch:
      "I can deliver the wallet-connected dashboard with a high-performance dark UI and a clean proposal flow. The implementation will keep the Web3 account experience front and center while preserving modular React components. I will prioritize visual polish, reliable data fetching, and a crisp demo path.",
    reasoning:
      "The bounty asks for wallet UX, dashboard structure, and production styling.",
    status: "ready",
    created_at: new Date(Date.now() - 1000 * 60 * 60).toISOString(),
    bounty: {
      id: "bounty-2",
      title: "Smart wallet proposal console",
      description: "Design a proposal editor and wallet application flow.",
      reward_amount: 3000,
      reward_token: "USD",
      platform: "Web3 Wallet Grants",
      url: "https://ethglobal.com/",
      status: "open",
      tags: ["Wagmi", "AppKit", "Frontend"],
    },
  },
];

const demoMatches: MatchedBounty[] = [
  {
    id: "demo-base-prime-fit",
    profile_wallet_address: previewProfile.wallet_address,
    ai_match_score: 99,
    vibe_check: "Prime Fit",
    ai_pitch:
      "I can deliver the Base smart wallet growth dashboard with a polished React interface, wallet-ready payloads, and a crisp Supabase automation layer. My background in React, OpenAI workflows, and on-chain product demos maps directly to this bounty. I would ship a judge-ready demo first, then harden the data flow and application loop for production.",
    reasoning:
      "Prime overlap across React, wallet UX, Base, OpenAI matching, and dashboard polish.",
    status: "ready",
    created_at: new Date().toISOString(),
    bounty: {
      id: "demo-base-bounty",
      title: "Base Smart Wallet Growth Dashboard",
      description:
        "Build a premium Base dashboard that helps builders track opportunities, prepare transaction payloads, and move faster on-chain.",
      reward_amount: 50000,
      reward_token: "USDC",
      platform: "Base",
      url: "https://base.org/",
      status: "open",
      tags: ["Base", "React", "Wallet UX", "USDC"],
    },
  },
  {
    id: "demo-gitcoin-domain-match",
    profile_wallet_address: previewProfile.wallet_address,
    ai_match_score: 74,
    vibe_check: "Domain Match",
    ai_pitch:
      "I can translate the protocol requirements into a clear technical grants narrative because my engineering background gives me the product and implementation context judges need. I would frame the work around measurable public-goods impact, concise architecture notes, and credible delivery milestones. This is an adjacent match, but the same Web3 systems thinking applies.",
    reasoning:
      "Technical writing is adjacent to software engineering, so Expand Search marks it as a related Web3 opportunity.",
    status: "ready",
    created_at: new Date(Date.now() - 1000 * 60 * 8).toISOString(),
    bounty: {
      id: "demo-gitcoin-bounty",
      title: "Gitcoin Public Goods Technical Grant Narrative",
      description:
        "Write a technical grant application explaining an open-source Web3 project, its architecture, milestones, and ecosystem impact.",
      reward_amount: 12000,
      reward_token: "USDC",
      platform: "Gitcoin",
      url: "https://grants.gitcoin.co/",
      status: "open",
      tags: ["Gitcoin", "Technical Writing", "Grants", "Public Goods"],
    },
  },
  {
    id: "demo-superteam-cross-chain",
    profile_wallet_address: previewProfile.wallet_address,
    ai_match_score: 91,
    vibe_check: "Cross-Chain Match",
    ai_pitch:
      "I can ship the Solana frontend bounty because the core work is still high-quality React product engineering: state, UX, wallet surfaces, and clear user flows. I would adapt the wallet integration layer to Solana while preserving the same production dashboard discipline. This is a strong cross-chain opportunity rather than a cold start.",
    reasoning:
      "React frontend skill transfers strongly to a Solana/Superteam UI bounty, so Expand Search labels it cross-chain.",
    status: "ready",
    created_at: new Date(Date.now() - 1000 * 60 * 16).toISOString(),
    bounty: {
      id: "demo-superteam-bounty",
      title: "Superteam Solana Frontend Mission Control",
      description:
        "Build a Solana-facing frontend for contributors to discover missions, connect wallets, and submit polished proof-of-work.",
      reward_amount: 8500,
      reward_token: "SOL",
      platform: "Superteam Earn",
      url: "https://earn.superteam.fun/",
      status: "open",
      tags: ["Superteam", "Solana", "React", "Frontend"],
    },
  },
];

function formatReward(bounty: BountyRecord) {
  if (!bounty.reward_amount) {
    return "Open reward";
  }

  return `$${bounty.reward_amount.toLocaleString()}`;
}

function normalizeMatch(row: MatchQueryRow): MatchedBounty | null {
  const bounty = Array.isArray(row.bounties) ? row.bounties[0] : row.bounties;

  if (!bounty) {
    return null;
  }

  return {
    id: row.id,
    profile_wallet_address: row.profile_wallet_address,
    ai_match_score: row.ai_match_score,
    vibe_check: row.vibe_check || "AI Fit",
    ai_pitch: row.ai_pitch || "Pitch generation pending.",
    reasoning: row.reasoning,
    status: row.status || "ready",
    created_at: row.created_at,
    bounty,
  };
}

function normalizeProfile(
  profile: Partial<BuilderProfile> | null,
): BuilderProfile {
  return {
    wallet_address: profile?.wallet_address || previewProfile.wallet_address,
    display_name: profile?.display_name || previewProfile.display_name,
    bio: profile?.bio || previewProfile.bio,
    skills: profile?.skills?.length ? profile.skills : previewProfile.skills,
    portfolio_links: profile?.portfolio_links || [],
    expand_search: Boolean(profile?.expand_search),
  };
}

function rematchScore(score: number, profile: BuilderProfile, index: number) {
  const signal =
    profile.bio.length + profile.skills.join("").length + index * 11;
  const shift = (signal % 9) - 4;
  return Math.max(72, Math.min(99, score + shift));
}

function StatTile({
  label,
  value,
  tone,
  caption,
}: {
  label: string;
  value: string;
  tone: "blue" | "green" | "pink";
  caption?: string;
}) {
  const colorByTone = {
    blue: "text-[#0052FF]",
    green: "text-[#01DD8E]",
    pink: "text-[#F666F0]",
  };

  return (
    <div className="rounded-lg border border-white/10 bg-white/5 p-4 text-left backdrop-blur-xl">
      <p className="text-xs font-medium uppercase tracking-[0.16em] text-zinc-500">
        {label}
      </p>
      <p className={`mt-3 text-2xl font-semibold ${colorByTone[tone]}`}>
        {value}
      </p>
      {caption ? <p className="mt-2 text-xs text-zinc-500">{caption}</p> : null}
    </div>
  );
}

export function RadarDashboard() {
  const [matches, setMatches] = useState<MatchedBounty[]>(
    isSupabaseConfigured ? [] : previewMatches,
  );
  const [profile, setProfile] = useState<BuilderProfile>(previewProfile);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(isSupabaseConfigured);
  const [isScanning, setIsScanning] = useState(false);
  const [isAnalyzingSignal, setIsAnalyzingSignal] = useState(false);
  const [isProfileSaving, setIsProfileSaving] = useState(false);
  const [withdrawingMatchId, setWithdrawingMatchId] = useState<string | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [isWalletMenuOpen, setIsWalletMenuOpen] = useState(false);
  const [wallet, setWallet] = useState<WalletState>({
    address: null,
    chainId: null,
    isConnecting: false,
  });
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingMatchId, setSpeakingMatchId] = useState<string | null>(null);
  const [speechError, setSpeechError] = useState<string | null>(null);

  const scanTimerRef = useRef<NodeJS.Timeout | null>(null);
  const saveTimerRef = useRef<NodeJS.Timeout | null>(null);

  const loadData = async (walletAddress: string) => {
    setIsLoading(true);
    setError(null);

    if (!supabase || !isSupabaseConfigured || isZeroAddress(walletAddress)) {
      setMatches(previewMatches);
      setProfile(previewProfile);
      setIsLoading(false);
      return;
    }

    const [matchesResult, profileResult] = await Promise.all([
      supabase
        .from("matches")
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
        .eq("profile_wallet_address", walletAddress)
        .in("status", ["ready", "applied", "pending"])
        .order("ai_match_score", { ascending: false }),
      supabase
        .from("profiles")
        .select(
          "wallet_address, display_name, bio, skills, portfolio_links, expand_search",
        )
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (!isMounted) {
      return;
    }

    if (matchesResult.error) {
      setError(matchesResult.error.message);
      setMatches([]);
    } else {
      const normalized = (matchesResult.data || [])
        .map((row) => normalizeMatch(row as MatchQueryRow))
        .filter((match): match is MatchedBounty => Boolean(match));
      setMatches(normalized);
    }

    if (profileResult.error) {
      setError(profileResult.error.message);
    } else if (profileResult.data) {
      setProfile(normalizeProfile(profileResult.data as BuilderProfile));
    }

    setIsLoading(false);
  };

  const pushToast = (
    title: string,
    description: string,
    tone: "blue" | "green" = "blue",
  ) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((currentToasts) => [
      ...currentToasts,
      { id, title, description, tone },
    ]);
    setTimeout(() => {
      setToasts((currentToasts) =>
        currentToasts.filter((toast) => toast.id !== id),
      );
    }, 3000);
  };

  const handleSpeak = async (match: MatchedBounty) => {
    if (isSpeaking && speakingMatchId === match.id) {
      cancelSpeech();
      setIsSpeaking(false);
      setSpeakingMatchId(null);
      return;
    }

    setIsSpeaking(true);
    setSpeakingMatchId(match.id);
    setSpeechError(null);

    const textToSpeak = `
      Bounty: ${match.bounty.title}.
      Match Score: ${match.ai_match_score}%.
      Vibe: ${match.vibe_check}.
      Reward: ${match.bounty.reward_amount} ${match.bounty.reward_token}.
      Pitch: ${match.ai_pitch}
    `;

    try {
      await speakText(textToSpeak.trim());
    } catch (error) {
      console.error("Speech synthesis failed:", error);
      const errorMessage =
        error instanceof Error ? error.message : "An unknown error occurred.";
      setSpeechError(`Speech synthesis failed: ${errorMessage}`);
    } finally {
      setIsSpeaking(false);
      setSpeakingMatchId(null);
    }
  };

  useEffect(() => {
    let isMounted = true;
    loadData(profile.wallet_address);
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const ethereum = window.ethereum;

    if (!ethereum) {
      return;
    }

    const provider = ethereum;
    let isMounted = true;

    async function syncWalletState() {
      try {
        const [accountsResult, chainIdResult] = await Promise.all([
          provider.request({ method: "eth_accounts" }),
          provider.request({ method: "eth_chainId" }),
        ]);

        if (!isMounted) {
          return;
        }

        const accounts = Array.isArray(accountsResult)
          ? accountsResult.map(String)
          : [];
        const chainId =
          typeof chainIdResult === "string"
            ? chainIdResult.toLowerCase()
            : null;

        setWallet({
          address: accounts[0]?.toLowerCase() || null,
          chainId,
          isConnecting: false,
        });
      } catch {
        setWallet((currentWallet) => ({
          ...currentWallet,
          isConnecting: false,
        }));
      }
    }

    const handleAccountsChanged = (...args: unknown[]) => {
      const accounts = Array.isArray(args[0]) ? args[0].map(String) : [];
      setWallet((currentWallet) => ({
        ...currentWallet,
        address: accounts[0]?.toLowerCase() || null,
      }));
    };

    const handleChainChanged = (...args: unknown[]) => {
      const chainId =
        typeof args[0] === "string" ? args[0].toLowerCase() : null;
      setWallet((currentWallet) => ({ ...currentWallet, chainId }));
    };

    syncWalletState();
    provider.on?.("accountsChanged", handleAccountsChanged);
    provider.on?.("chainChanged", handleChainChanged);

    return () => {
      isMounted = false;
      provider.removeListener?.("accountsChanged", handleAccountsChanged);
      provider.removeListener?.("chainChanged", handleChainChanged);
    };
  }, []);

  useEffect(() => {
    const client = supabase;

    if (!client) {
      return;
    }

    const activeWallet = profile.wallet_address.toLowerCase();
    const channel = client
      .channel("bounty-hunter-match-feed")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "matches" },
        async (payload) => {
          const inserted = payload.new as {
            id?: string;
            profile_wallet_address?: string;
          };

          if (!inserted.id) {
            return;
          }

          setIsAnalyzingSignal(true);

          if (
            inserted.profile_wallet_address &&
            !isZeroAddress(activeWallet) &&
            inserted.profile_wallet_address.toLowerCase() !== activeWallet
          ) {
            setIsAnalyzingSignal(false);
            return;
          }

          const newMatch = await fetchMatchById(inserted.id);

          if (!newMatch) {
            setIsAnalyzingSignal(false);
            return;
          }

          setMatches((currentMatches) => {
            if (currentMatches.some((match) => match.id === newMatch.id)) {
              return currentMatches;
            }

            return [newMatch, ...currentMatches].sort(
              (left, right) => right.ai_match_score - left.ai_match_score,
            );
          });

          pushToast("New Bounty Detected", newMatch.bounty.title, "green");
          window.setTimeout(() => setIsAnalyzingSignal(false), 900);
        },
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [profile.wallet_address]);

  useEffect(() => {
    return () => {
      if (scanTimerRef.current) {
        window.clearTimeout(scanTimerRef.current);
      }

      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const selectedMatch = useMemo(
    () => matches.find((match) => match.id === selectedMatchId) || null,
    [matches, selectedMatchId],
  );

  const stats = useMemo(() => {
    const highMatches = matches.filter(
      (match) => match.ai_match_score >= HIGH_MATCH_THRESHOLD,
    );
    const bestMatch = highMatches.reduce(
      (best, match) => Math.max(best, match.ai_match_score),
      0,
    );
    const totalReward = highMatches.reduce(
      (total, match) => total + (match.bounty.reward_amount || 0),
      0,
    );

    return {
      count: String(matches.length),
      best: bestMatch ? `${bestMatch}%` : "0%",
      highCount: highMatches.length,
      reward: totalReward ? `$${totalReward.toLocaleString()} USDC` : "$0 USDC",
    };
  }, [matches]);

  function persistProfile(nextProfile: BuilderProfile) {
    const client = supabase;

    if (!client) {
      return;
    }

    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }

    setIsProfileSaving(true);
    saveTimerRef.current = window.setTimeout(async () => {
      const { error: saveError } = await client.from("profiles").upsert(
        {
          wallet_address: nextProfile.wallet_address.toLowerCase(),
          display_name: nextProfile.display_name,
          bio: nextProfile.bio,
          skills: nextProfile.skills,
          portfolio_links: nextProfile.portfolio_links,
          expand_search: nextProfile.expand_search,
        },
        { onConflict: "wallet_address" },
      );

      if (saveError) {
        setError(saveError.message);
      }

      setIsProfileSaving(false);
    }, 650);
  }

  function handleProfileChange(nextProfile: BuilderProfile) {
    setProfile(nextProfile);
    setIsScanning(true);
    persistProfile(nextProfile);

    if (scanTimerRef.current) {
      window.clearTimeout(scanTimerRef.current);
    }

    scanTimerRef.current = window.setTimeout(() => {
      setMatches((currentMatches) =>
        currentMatches.map((match, index) => {
          if (match.status === "applied") {
            return match;
          }

          const nextScore = rematchScore(
            match.ai_match_score,
            nextProfile,
            index,
          );
          const bountySignal = `${match.bounty.platform || ""} ${(
            match.bounty.tags || []
          ).join(" ")} ${match.bounty.title}`;
          const isCrossChainMatch =
            nextProfile.expand_search &&
            /solana|superteam/i.test(bountySignal) &&
            nextProfile.skills.some((skill) =>
              /react|frontend|front-end|ui/i.test(skill),
            );
          const isDomainMatch = nextProfile.expand_search && nextScore < 84;

          return {
            ...match,
            ai_match_score: isCrossChainMatch
              ? Math.max(nextScore, 88)
              : nextScore,
            vibe_check: isCrossChainMatch
              ? "Cross-Chain Match"
              : isDomainMatch
              ? "Domain Match"
              : nextScore >= 92
              ? "Prime Fit"
              : nextScore >= 84
              ? "Strong Fit"
              : "Needs Review",
          };
        }),
      );
      setIsScanning(false);
    }, 1100);
  }

  function handlePitchUpdated(matchId: string, pitch: string) {
    setMatches((currentMatches) =>
      currentMatches.map((match) =>
        match.id === matchId ? { ...match, ai_pitch: pitch } : match,
      ),
    );
  }

  function handleApplied(appliedMatch: MatchedBounty) {
    setMatches((currentMatches) =>
      currentMatches.map((match) =>
        match.id === appliedMatch.id ? appliedMatch : match,
      ),
    );
  }

  async function handleWithdraw(matchToWithdraw: MatchedBounty) {
    setWithdrawingMatchId(matchToWithdraw.id);
    setError(null);

    try {
      await wait(1100);

      if (supabase) {
        const [{ error: matchError }, { error: bountyError }] =
          await Promise.all([
            supabase
              .from("matches")
              .update({ status: "pending" })
              .eq("id", matchToWithdraw.id),
            supabase
              .from("bounties")
              .update({ status: "open" })
              .eq("id", matchToWithdraw.bounty.id),
          ]);

        if (matchError || bountyError) {
          throw new Error(
            matchError?.message || bountyError?.message || "Withdraw failed.",
          );
        }
      }

      setMatches((currentMatches) =>
        currentMatches.map((match) =>
          match.id === matchToWithdraw.id
            ? {
                ...match,
                status: "pending",
                bounty: { ...match.bounty, status: "open" },
              }
            : match,
        ),
      );
      pushToast(
        "Application Withdrawn",
        `${matchToWithdraw.bounty.title} is pending again.`,
        "blue",
      );
    } catch (withdrawError) {
      setError(
        withdrawError instanceof Error
          ? withdrawError.message
          : "Could not withdraw application.",
      );
    } finally {
      setWithdrawingMatchId(null);
    }
  }

  async function handleDisconnectWallet() {
    setIsWalletMenuOpen(false);

    try {
      await window.ethereum?.request({
        method: "wallet_revokePermissions",
        params: [{ eth_accounts: {} }],
      });
    } catch {
      // Some wallets do not support permission revocation; local state still resets below.
    }

    setWallet({ address: null, chainId: null, isConnecting: false });
    setProfile((currentProfile) => ({
      ...currentProfile,
      wallet_address: previewProfile.wallet_address,
    }));
    pushToast(
      "Wallet Disconnected",
      "Wallet session reset. Reconnect will request a fresh account.",
      "blue",
    );
  }

  function injectDemoBounty() {
    setIsAnalyzingSignal(true);

    window.setTimeout(() => {
      setMatches((currentMatches) => {
        const newDemoMatches = demoMatches.filter(
          (demoMatch) =>
            !currentMatches.some((match) => match.id === demoMatch.id),
        );

        if (!newDemoMatches.length) {
          return currentMatches;
        }

        return [...newDemoMatches, ...currentMatches].sort(
          (left, right) => right.ai_match_score - left.ai_match_score,
        );
      });

      pushToast(
        "Demo Mode Injected",
        "Base, Gitcoin, and Superteam bounties staged.",
        "blue",
      );
      setIsAnalyzingSignal(false);
    }, 950);
  }

  async function switchToBase(ethereum: EthereumProvider) {
    try {
      await ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: BASE_CHAIN_ID }],
      });
    } catch (error) {
      const switchError = error as { code?: number };

      if (switchError.code !== 4902) {
        throw error;
      }

      await ethereum.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: BASE_CHAIN_ID,
            chainName: "Base",
            nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
            rpcUrls: ["https://mainnet.base.org"],
            blockExplorerUrls: ["https://basescan.org"],
          },
        ],
      });
    }

    setWallet((currentWallet) => ({
      ...currentWallet,
      chainId: BASE_CHAIN_ID,
    }));
  }

  async function handleBaseAction() {
    const ethereum = window.ethereum;

    if (!ethereum) {
      pushToast(
        "Wallet Not Found",
        "Install a browser wallet to connect to Base.",
        "blue",
      );
      return;
    }

    setWallet((currentWallet) => ({ ...currentWallet, isConnecting: true }));
    setError(null);

    try {
      let address = wallet.address;
      let chainId = wallet.chainId;

      if (!address) {
        const accountsResult = await ethereum.request({
          method: "eth_requestAccounts",
        });
        const accounts = Array.isArray(accountsResult)
          ? accountsResult.map(String)
          : [];
        address = accounts[0]?.toLowerCase() || null;
      }

      const chainIdResult = await ethereum.request({ method: "eth_chainId" });
      chainId =
        typeof chainIdResult === "string" ? chainIdResult.toLowerCase() : null;

      if (chainId !== BASE_CHAIN_ID) {
        await switchToBase(ethereum);
        chainId = BASE_CHAIN_ID;
      }

      setWallet({ address, chainId, isConnecting: false });

      if (address && profile.wallet_address.toLowerCase() !== address) {
        handleProfileChange({ ...profile, wallet_address: address });
      }

      pushToast(
        "Base Wallet Ready",
        address
          ? `${shortWallet(address)} is connected on Base.`
          : "Wallet connected.",
        "green",
      );
    } catch (walletError) {
      setWallet((currentWallet) => ({ ...currentWallet, isConnecting: false }));
      setError(
        walletError instanceof Error
          ? walletError.message
          : "Could not connect wallet.",
      );
    }
  }

  const isBaseNetwork = wallet.chainId?.toLowerCase() === BASE_CHAIN_ID;
  const walletLabel = wallet.isConnecting
    ? "Connecting..."
    : !wallet.address
    ? "Connect to Base"
    : !isBaseNetwork
    ? "Switch to Base"
    : "Base Ready";
  const walletButtonClass = !wallet.address
    ? "border-red-400/40 bg-red-500/10 text-red-200 hover:bg-red-500/15"
    : !isBaseNetwork
    ? "border-[#F666F0]/40 bg-[#F666F0]/10 text-[#F666F0] hover:bg-[#F666F0]/15"
    : "border-[#0052FF]/40 bg-[#0052FF]/10 text-[#8fb1ff] hover:bg-[#0052FF]/15";

  function handleWalletButtonClick() {
    if (wallet.address && isBaseNetwork) {
      setIsWalletMenuOpen((isOpen) => !isOpen);
      return;
    }

    void handleBaseAction();
  }

  const scanningLabel = profile.expand_search
    ? "Scanning Web3 Ecosystems..."
    : "Scanning...";

  return (
    <main className="min-h-screen bg-black text-white">
      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-5 border-b border-white/10 pb-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="text-left">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.18em] text-[#01DD8E]">
              <Radar size={18} />
              Bounty Hunter AI
            </div>
            <h1 className="max-w-3xl text-4xl font-semibold tracking-normal text-white sm:text-5xl">
              AI bounty radar for Web3 builders
            </h1>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setIsProfileOpen(true)}
              className="inline-flex items-center gap-2 rounded-md border border-[#01DD8E]/30 bg-[#01DD8E]/10 px-4 py-3 text-sm font-semibold text-[#01DD8E] transition hover:bg-[#01DD8E]/15"
            >
              <Settings size={16} />
              Profile Settings
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={handleWalletButtonClick}
                disabled={wallet.isConnecting}
                className={`inline-flex items-center gap-2 rounded-md border px-4 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-70 ${walletButtonClass}`}
              >
                <WalletCards size={16} />
                {walletLabel}
                {wallet.address && isBaseNetwork ? (
                  <ChevronDown size={15} />
                ) : null}
              </button>

              <AnimatePresence>
                {wallet.address && isBaseNetwork && isWalletMenuOpen ? (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 8, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.98 }}
                    transition={{ duration: 0.16 }}
                    className="absolute right-0 top-full z-40 w-72 rounded-lg border border-white/10 bg-zinc-950/90 p-4 text-left shadow-2xl shadow-[#0052FF]/15 backdrop-blur-xl"
                  >
                    <div className="grid gap-3 text-sm">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-zinc-500">
                          Wallet Address
                        </p>
                        <p className="mt-1 font-semibold text-white">
                          {shortWallet(wallet.address)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-zinc-500">
                          Network
                        </p>
                        <p className="mt-1 font-semibold text-[#01DD8E]">
                          Base Mainnet
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDisconnectWallet()}
                        className="mt-1 inline-flex items-center gap-2 rounded-md border border-red-400/20 bg-red-500/10 px-3 py-2 text-sm font-semibold text-red-300 transition hover:bg-red-500/15"
                      >
                        <LogOut size={15} />
                        Disconnect
                      </button>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
            <span className="inline-flex items-center gap-2 rounded-md border border-[#F666F0]/40 bg-[#F666F0]/10 px-4 py-3 text-sm font-semibold text-[#F666F0]">
              <Sparkles size={16} />
              GPT Match Engine
            </span>
          </div>
        </header>

        <section className="grid gap-4 py-6 md:grid-cols-3">
          <StatTile
            label="Matched bounties"
            value={stats.count}
            tone="blue"
            caption={`${stats.highCount} high-match targets`}
          />
          <StatTile
            label="Strongest signal"
            value={stats.best}
            tone="green"
            caption={`Score floor: ${HIGH_MATCH_THRESHOLD}%`}
          />
          <StatTile
            label="Reward radar"
            value={stats.reward}
            tone="pink"
            caption="High-match USDC value"
          />
        </section>

        <section className="grid min-h-0 flex-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-h-0 rounded-lg border border-white/10 bg-white/5 backdrop-blur-xl">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-md bg-[#0052FF] text-white shadow-lg shadow-[#0052FF]/25">
                  <Target size={18} />
                </span>
                <div className="text-left">
                  <h2 className="text-lg font-semibold text-white">
                    Matched Bounties
                  </h2>
                  <p className="text-sm text-zinc-500">
                    Ranked by AI match strength
                  </p>
                </div>
              </div>
              {isLoading || isScanning ? (
                <span className="inline-flex items-center gap-2 rounded-md border border-[#01DD8E]/20 bg-[#01DD8E]/10 px-3 py-2 text-xs font-semibold text-[#01DD8E]">
                  <Loader2 className="animate-spin" size={16} />
                  {isScanning ? scanningLabel : "Loading"}
                </span>
              ) : null}
            </div>

            {error ? (
              <div className="m-5 flex items-start gap-3 rounded-lg border border-red-400/30 bg-red-500/10 p-4 text-left text-sm text-red-100">
                <AlertTriangle
                  className="mt-0.5 shrink-0 text-red-300"
                  size={18}
                />
                <span>{error}</span>
              </div>
            ) : null}

            <div className="max-h-[calc(100vh-330px)] min-h-[420px] space-y-4 overflow-y-auto p-5">
              <AnimatePresence>
                {isAnalyzingSignal ? (
                  <motion.div
                    key="agent-thinking"
                    initial={{ opacity: 0, y: -12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    className="relative overflow-hidden rounded-lg border border-[#F666F0]/30 bg-[#F666F0]/10 p-5 text-left shadow-2xl shadow-[#F666F0]/10 backdrop-blur-xl"
                  >
                    <motion.div
                      className="absolute inset-0 bg-[linear-gradient(90deg,transparent,rgba(246,102,240,0.18),transparent)]"
                      animate={{ x: ["-100%", "100%"] }}
                      transition={{
                        duration: 1.4,
                        repeat: Infinity,
                        ease: "linear",
                      }}
                    />
                    <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-3">
                        <span className="grid h-11 w-11 place-items-center rounded-md border border-[#F666F0]/40 bg-black/40 text-[#F666F0]">
                          <Sparkles size={18} />
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-[#F666F0]">
                            {profile.expand_search
                              ? "Scanning Web3 Ecosystems..."
                              : "Analyzing New Signals..."}
                          </p>
                          <p className="mt-1 text-sm text-zinc-400">
                            Agent is checking bounty fit, reward weight, and
                            pitch quality.
                          </p>
                        </div>
                      </div>
                      <div className="grid min-w-40 gap-2">
                        <div className="h-2 rounded-full bg-white/10">
                          <motion.div
                            className="h-full rounded-full bg-[#F666F0]"
                            animate={{ width: ["25%", "85%", "45%"] }}
                            transition={{ duration: 1.2, repeat: Infinity }}
                          />
                        </div>
                        <div className="h-2 w-3/4 rounded-full bg-white/10" />
                      </div>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>

              {!isLoading && matches.length === 0 ? (
                <div className="grid min-h-[320px] place-items-center rounded-lg border border-white/10 bg-black/30 p-8 text-center">
                  <div>
                    <Bot className="mx-auto mb-4 text-zinc-500" size={36} />
                    <p className="text-lg font-semibold text-white">
                      No matches detected
                    </p>
                    <p className="mt-2 max-w-md text-sm leading-6 text-zinc-500">
                      Run the Hunter scraper after adding a profile and bounty
                      source.
                    </p>
                  </div>
                </div>
              ) : null}

              <AnimatePresence initial={false}>
                {matches.map((match, index) => {
                  const isSelected = match.id === selectedMatchId;
                  const isApplied = match.status === "applied";
                  const isWithdrawing = withdrawingMatchId === match.id;
                  const isSpeakingThis =
                    isSpeaking && speakingMatchId === match.id;

                  return (
                    <li
                      key={match.id}
                      className={`p-5 transition ${
                        isSelected ? "bg-white/5" : "hover:bg-white/[0.02]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 space-y-3">
                          <div className="flex items-center gap-3">
                            <div
                              className={`grid h-10 w-10 flex-shrink-0 place-items-center rounded-md font-bold text-white shadow-lg ${
                                match.ai_match_score >= HIGH_MATCH_THRESHOLD
                                  ? "bg-gradient-to-br from-[#01DD8E] to-green-500 shadow-green-500/20"
                                  : "bg-gradient-to-br from-zinc-600 to-zinc-700 shadow-zinc-500/20"
                              }`}
                            >
                              {match.ai_match_score}
                            </div>
                            <div className="flex-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedMatchId(
                                    isSelected ? null : match.id,
                                  )
                                }
                                className="text-left text-lg font-semibold leading-tight hover:text-blue-400"
                              >
                                {match.bounty.title}
                              </button>
                              <div className="mt-1 flex flex-wrap items-center gap-2">
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium ${getVibeBadgeClass(
                                    match.vibe_check,
                                    isApplied,
                                  )}`}
                                >
                                  {isApplied ? (
                                    <CheckCircle2 size={12} />
                                  ) : (
                                    <Sparkles size={12} />
                                  )}
                                  {isApplied ? "Applied" : match.vibe_check}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium ${getPlatformBadgeClass(
                                    match.bounty.platform,
                                  )}`}
                                >
                                  <DollarSign size={12} />
                                  {formatReward(match.bounty)}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium ${getPlatformBadgeClass(
                                    match.bounty.platform,
                                  )}`}
                                >
                                  {match.bounty.platform}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-2">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleSpeak(match)}
                              disabled={isSpeaking && !isSpeakingThis}
                              className="grid h-9 w-9 place-items-center rounded-md border border-white/10 bg-white/5 text-zinc-400 transition hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                              title={
                                isSpeakingThis
                                  ? "Stop Speaking"
                                  : "Read Bounty Details"
                              }
                            >
                              {isSpeakingThis ? (
                                <Square size={16} className="text-red-400" />
                              ) : (
                                <Volume2 size={16} />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedMatchId(match.id)}
                              className="grid h-9 w-9 place-items-center rounded-md border border-blue-400/30 bg-blue-500/10 text-blue-300 transition hover:bg-blue-500/20"
                              title="Open Proposal Console"
                            >
                              <Bot size={16} />
                            </button>
                          </div>
                        </div>
                      </div>

                      <AnimatePresence>
                        {isSelected ? (
                          <motion.div
                            initial={{ opacity: 0, height: 0, marginTop: 0 }}
                            animate={{
                              opacity: 1,
                              height: "auto",
                              marginTop: "1.25rem",
                            }}
                            exit={{ opacity: 0, height: 0, marginTop: 0 }}
                            className="overflow-hidden"
                          >
                            <div className="prose prose-sm prose-invert max-w-none rounded-lg border border-white/10 bg-black/30 p-4">
                              <p className="font-semibold text-blue-300">
                                AI-Generated Pitch:
                              </p>
                              <p>{match.ai_pitch}</p>
                              {match.reasoning ? (
                                <>
                                  <p className="font-semibold text-blue-300">
                                    Reasoning:
                                  </p>
                                  <p>{match.reasoning}</p>
                                </>
                              ) : null}
                            </div>
                          </motion.div>
                        ) : null}
                      </AnimatePresence>
                    </li>
                  );
                })}
              </AnimatePresence>
            </div>
          </div>

          <aside className="rounded-lg border border-white/10 bg-white/5 p-5 text-left backdrop-blur-xl">
            <div className="mb-5 flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-md border border-[#F666F0]/30 bg-[#F666F0]/10 text-[#F666F0]">
                <Bot size={18} />
              </span>
              <div>
                <h2 className="text-lg font-semibold text-white">
                  Hunter Loop
                </h2>
                <p className="text-sm text-zinc-500">
                  Scrape, score, draft, save
                </p>
              </div>
            </div>

            <div className="mb-5 rounded-lg border border-white/10 bg-black/30 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-zinc-500">
                Active Profile
              </p>
              <p className="mt-2 text-base font-semibold text-white">
                {profile.display_name}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {profile.skills.slice(0, 5).map((skill) => (
                  <span
                    key={skill}
                    className="rounded-md border border-[#01DD8E]/20 bg-[#01DD8E]/10 px-2.5 py-1 text-xs text-[#01DD8E]"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>

            <div className="mb-5 flex items-center justify-between gap-4 rounded-lg border border-[#F666F0]/20 bg-[#F666F0]/10 p-4">
              <div>
                <p className="text-sm font-semibold text-[#F666F0]">
                  Expand Search
                </p>
                <p className="mt-1 text-xs leading-5 text-zinc-400">
                  Search adjacent Web3 domains across chains and ecosystems.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={profile.expand_search}
                onClick={() =>
                  handleProfileChange({
                    ...profile,
                    expand_search: !profile.expand_search,
                  })
                }
                className={`relative h-7 w-12 shrink-0 rounded-full border transition ${
                  profile.expand_search
                    ? "border-[#F666F0]/60 bg-[#F666F0]/30"
                    : "border-white/10 bg-white/10"
                }`}
              >
                <span
                  className={`absolute top-1 h-5 w-5 rounded-full bg-white transition ${
                    profile.expand_search ? "left-6" : "left-1"
                  }`}
                />
              </button>
            </div>

            <button
              type="button"
              onClick={injectDemoBounty}
              className="mb-5 flex w-full items-center justify-between rounded-lg border border-[#F666F0]/30 bg-[#F666F0]/10 px-4 py-3 text-left text-sm font-semibold text-[#F666F0] transition hover:bg-[#F666F0]/15"
            >
              <span className="inline-flex items-center gap-2">
                <Sparkles size={16} />
                Demo Mode
              </span>
              <span className="text-xs text-zinc-400">3 feeds</span>
            </button>

            <div className="space-y-3">
              {[
                "Fetch JSON bounties",
                "Compare skills to bounty desc",
                "Score 1-100",
                "Draft 3-sentence pitch",
              ].map((step, index) => (
                <div
                  key={step}
                  className="flex items-center gap-3 rounded-md border border-white/10 bg-black/30 px-3 py-3"
                >
                  <span className="grid h-7 w-7 place-items-center rounded-md bg-[#01DD8E]/10 text-xs font-bold text-[#01DD8E]">
                    {index + 1}
                  </span>
                  <span className="text-sm text-zinc-300">{step}</span>
                </div>
              ))}
            </div>
          </aside>
        </section>
      </div>

      <div className="fixed right-4 top-4 z-[70] grid w-[min(360px,calc(100vw-2rem))] gap-3">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, x: 24, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.96 }}
              className={`rounded-lg border bg-zinc-950/85 p-4 text-left shadow-2xl backdrop-blur-xl ${
                toast.tone === "green"
                  ? "border-[#01DD8E]/30 shadow-[#01DD8E]/10"
                  : "border-[#0052FF]/30 shadow-[#0052FF]/10"
              }`}
            >
              <div
                className={`text-xs font-semibold uppercase tracking-[0.18em] ${
                  toast.tone === "green" ? "text-[#01DD8E]" : "text-[#8fb1ff]"
                }`}
              >
                {toast.title}
              </div>
              <p className="mt-2 text-sm leading-6 text-zinc-200">
                {toast.description}
              </p>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <ProfileSettingsPanel
        isOpen={isProfileOpen}
        profile={profile}
        isSaving={isProfileSaving}
        onChange={handleProfileChange}
        onClose={() => setIsProfileOpen(false)}
      />

      <AnimatePresence>
        {selectedMatch ? (
          <ProposalConsole
            key={selectedMatch.id}
            matchId={selectedMatch.id}
            fallbackMatch={selectedMatch}
            profile={profile}
            walletAddress={wallet.address || profile.wallet_address}
            onClose={() => setSelectedMatchId(null)}
            onApplied={handleApplied}
            onPitchUpdated={handlePitchUpdated}
          />
        ) : null}
      </AnimatePresence>
    </main>
  );
}
