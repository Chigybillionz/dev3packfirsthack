export type BountyRecord = {
  id: string;
  title: string;
  description: string;
  reward_amount: number | null;
  reward_token: string | null;
  platform: string | null;
  url: string | null;
  status?: string | null;
  tags: string[] | null;
};

export type MatchedBounty = {
  id: string;
  profile_wallet_address?: string;
  ai_match_score: number;
  vibe_check: string;
  ai_pitch: string;
  reasoning: string | null;
  status: string;
  created_at: string;
  bounty: BountyRecord;
};

export type BuilderProfile = {
  wallet_address: string;
  display_name: string;
  bio: string;
  skills: string[];
  portfolio_links: string[];
  expand_search: boolean;
};
