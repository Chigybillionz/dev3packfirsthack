import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type RawBounty = Record<string, unknown>;

type Profile = {
  wallet_address: string;
  bio: string;
  skills: string[];
  portfolio_links: string[];
  expand_search?: boolean;
};

type BountyInsert = {
  source: string;
  external_id: string;
  title: string;
  description: string;
  reward_amount: number | null;
  reward_token: string;
  platform: string;
  url: string | null;
  status: string;
  skills: string[];
  tags: string[];
  due_at: string | null;
  raw: RawBounty;
};

type ScoredMatch = {
  score: number;
  vibe_check: string;
  reasoning: string;
  pitch: string;
};

type BountySource = {
  id: string;
  url: string;
  name: string;
  platform: string;
  kind: 'gitcoin-graphql' | 'bountycaster-farcaster' | 'superteam-earn' | 'layer3-graphql' | 'custom-json';
  apiKey: string;
};

function getEnv(name: string, fallback = '') {
  return Deno.env.get(name) || fallback;
}

function parseList(value: string) {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function getBountySources(): BountySource[] {
  const enabledSourceIds = parseList(getEnv('BOUNTY_SOURCES'));
  const builtInSources: BountySource[] = [
    {
      id: 'gitcoin',
      name: 'Gitcoin',
      platform: 'Gitcoin',
      kind: 'gitcoin-graphql',
      url: getEnv('GITCOIN_API_URL', 'https://grants-stack-indexer-v2.gitcoin.co/graphql'),
      apiKey: getEnv('GITCOIN_API_KEY'),
    },
    {
      id: 'bountycaster',
      name: 'Bountycaster',
      platform: 'Bountycaster',
      kind: 'bountycaster-farcaster',
      url: getEnv(
        'BOUNTYCASTER_API_URL',
        'https://api.neynar.com/v2/farcaster/cast/search/',
      ),
      apiKey: getEnv('NEYNAR_API_KEY') || getEnv('BOUNTYCASTER_API_KEY'),
    },
    {
      id: 'superteam',
      name: 'Superteam',
      platform: 'Superteam Earn',
      kind: 'superteam-earn',
      url: getEnv(
        'SUPERTEAM_API_URL',
        'https://superteam.fun/api/agents/listings/live?take=20&deadline=2026-12-31&type=bounty',
      ),
      apiKey: getEnv('SUPERTEAM_API_KEY'),
    },
    {
      id: 'layer3',
      name: 'Layer3',
      platform: 'Layer3',
      kind: 'layer3-graphql',
      url: getEnv('LAYER3_API_URL', 'https://graph.layer3.xyz/graphql'),
      apiKey: getEnv('LAYER3_API_KEY', ''),
    },
  ];

  if (enabledSourceIds.length > 0) {
    return builtInSources.filter((source) => enabledSourceIds.includes(source.id));
  }

  const urls = parseList(getEnv('BOUNTY_API_URLS') || getEnv('BOUNTY_API_URL'));
  const names = parseList(getEnv('SOURCE_NAMES') || getEnv('SOURCE_NAME', 'web3-bounties'));
  const keys = parseList(getEnv('BOUNTY_API_KEYS') || getEnv('BOUNTY_API_KEY'));

  const customSources = urls.map((url, index) => {
    const sourceName =
      names[index] || (urls.length === 1 ? names[0] || 'web3-bounties' : '');

    return {
      id: `custom-${index + 1}`,
      url,
      name: sourceName || `web3-source-${index + 1}`,
      platform: sourceName || `Web3 Source ${index + 1}`,
      kind: 'custom-json' as const,
      apiKey: keys[index] || keys[0] || '',
    };
  });

  return customSources.length ? customSources : builtInSources;
}

function toTextArray(value: unknown) {
  if (Array.isArray(value)) {
    return value.map(String).filter(Boolean);
  }

  if (typeof value === 'string' && value.trim()) {
    return value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return [];
}

function pickString(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) {
      return value;
    }
  }

  return '';
}

function pickRecord(...values: unknown[]) {
  for (const value of values) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }
  }

  return {};
}

function pickNumber(...values: unknown[]) {
  for (const value of values) {
    const numeric = Number(String(value ?? '').replace(/[^0-9.]/g, ''));

    if (Number.isFinite(numeric) && numeric > 0) {
      return numeric;
    }
  }

  return null;
}

function canonicalUrl(value: string | null) {
  if (!value) {
    return '';
  }

  try {
    const url = new URL(value);
    url.hash = '';
    url.search = '';
    return `${url.origin}${url.pathname}`.replace(/\/$/, '').toLowerCase();
  } catch {
    return value.trim().replace(/\/$/, '').toLowerCase();
  }
}

function dedupeKey(bounty: BountyInsert) {
  return (
    canonicalUrl(bounty.url) ||
    `${bounty.title.toLowerCase().replace(/\s+/g, ' ').trim()}::${bounty.reward_amount || 0}::${
      bounty.reward_token
    }`
  );
}

function dedupeBounties(bounties: BountyInsert[]) {
  const seen = new Map<string, BountyInsert>();

  for (const bounty of bounties) {
    const key = dedupeKey(bounty);
    const existing = seen.get(key);

    if (!existing) {
      seen.set(key, bounty);
      continue;
    }

    const tags = Array.from(new Set([...(existing.tags || []), ...(bounty.tags || [])]));
    const skills = Array.from(new Set([...(existing.skills || []), ...(bounty.skills || [])]));
    seen.set(key, {
      ...existing,
      reward_amount: Math.max(existing.reward_amount || 0, bounty.reward_amount || 0) || null,
      reward_token: existing.reward_token || bounty.reward_token,
      platform: existing.platform.includes(bounty.platform)
        ? existing.platform
        : `${existing.platform} + ${bounty.platform}`,
      tags,
      skills,
      raw: {
        ...existing.raw,
        duplicate_sources: [...toTextArray(existing.raw.duplicate_sources), bounty.source],
      },
    });
  }

  return Array.from(seen.values());
}

function extractBountyRows(payload: unknown): RawBounty[] {
  if (Array.isArray(payload)) {
    return payload as RawBounty[];
  }

  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    const rows = record.bounties || record.data || record.results || record.items;
    return Array.isArray(rows) ? (rows as RawBounty[]) : [];
  }

  return [];
}

function normalizeBounty(
  raw: RawBounty,
  index: number,
  sourceName: string,
  platform = sourceName,
): BountyInsert {
  const title = pickString(raw.title, raw.name, raw.headline, raw.project) ||
    `Untitled Bounty ${index + 1}`;
  const description = pickString(raw.description, raw.desc, raw.body, raw.summary, raw.content);
  const externalId = String(
    raw.id || raw.uuid || raw.slug || raw.url || raw.link || `${sourceName}-${index}`,
  );

  return {
    source: sourceName,
    external_id: externalId,
    title,
    description,
    reward_amount: pickNumber(
      raw.reward_amount,
      raw.rewardUsd,
      raw.reward,
      raw.amount,
      raw.value,
    ),
    reward_token: pickString(raw.reward_token, raw.currency, raw.token) || 'USD',
    platform: pickString(raw.platform, raw.source) || platform,
    url: pickString(raw.url, raw.link, raw.applyUrl) || null,
    status: (pickString(raw.status) || 'open').toLowerCase(),
    skills: toTextArray(raw.skills),
    tags: toTextArray(raw.tags || raw.categories),
    due_at: pickString(raw.due_at, raw.deadline, raw.endsAt) || null,
    raw,
  };
}

function normalizeGitcoinBounty(raw: RawBounty, index: number, source: BountySource): BountyInsert {
  const metadata = pickRecord(raw.metadata, raw.project, raw.roundMetadata, raw.applicationMetadata);
  const roundMetadata = pickRecord(raw.roundMetadata);
  const project = pickRecord(raw.project);
  const chainId = pickString(raw.chainId, raw.chain_id);
  const title =
    pickString(metadata.title, metadata.name, project.title, project.name, raw.title) ||
    `Gitcoin Grant ${index + 1}`;
  const description = pickString(
    metadata.description,
    metadata.tagline,
    project.description,
    roundMetadata.eligibility,
    raw.description,
  );
  const url =
    pickString(metadata.website, metadata.projectWebsite, project.website, raw.url) ||
    `https://explorer.gitcoin.co/#/round/${chainId || '1'}/${raw.roundId || raw.id || index}`;

  return normalizeBounty(
    {
      ...raw,
      id: raw.id || raw.applicationId || `${source.id}-${chainId}-${index}`,
      title,
      description,
      reward_token: pickString(raw.reward_token, raw.token) || 'USDC',
      platform: source.platform,
      source: source.platform,
      url,
      tags: ['Gitcoin', 'Grants', chainId ? `Chain ${chainId}` : 'EVM'],
      status: pickString(raw.status) || 'open',
    },
    index,
    source.id,
    source.platform,
  );
}

function normalizeBountycasterBounty(
  raw: RawBounty,
  index: number,
  source: BountySource,
): BountyInsert {
  const cast = raw.cast && typeof raw.cast === 'object' ? (raw.cast as RawBounty) : raw;
  const author = pickRecord(cast.author);
  const text = pickString(cast.text, raw.text, raw.description);
  const hash = pickString(cast.hash, raw.hash, raw.id) || `${source.id}-${index}`;
  const authorUsername = pickString(author.username);

  return normalizeBounty(
    {
      ...cast,
      id: hash,
      title: text.split('\n')[0]?.replace(/^New bounty posted( by [^:]+)?:?/i, '').trim() ||
        `Bountycaster opportunity ${index + 1}`,
      description: text,
      reward: text,
      reward_token: text.includes('$SOL') ? 'SOL' : text.includes('ETH') ? 'ETH' : 'USDC',
      platform: source.platform,
      source: source.platform,
      url: pickString(cast.url) ||
        `https://farcaster.xyz/${authorUsername || 'bountybot'}/${hash}`,
      tags: ['Bountycaster', 'Farcaster', 'Base'],
      status: 'open',
    },
    index,
    source.id,
    source.platform,
  );
}

function normalizeSuperteamBounty(raw: RawBounty, index: number, source: BountySource): BountyInsert {
  const slug = pickString(raw.slug, raw.seo_slug, raw.id);
  const reward = pickRecord(raw.reward, raw.compensation, raw.prize);
  const sponsor = pickRecord(raw.sponsor, raw.company);

  return normalizeBounty(
    {
      ...raw,
      id: pickString(raw.id, raw.listingId, slug) || `${source.id}-${index}`,
      title: pickString(raw.title, raw.name),
      description: pickString(raw.description, raw.requirements, raw.content),
      reward_amount: pickNumber(
        raw.reward_amount,
        raw.rewardAmount,
        raw.reward,
        reward.amount,
        reward.max,
        raw.prize,
      ),
      reward_token: pickString(raw.reward_token, raw.token, reward.token) || 'SOL',
      platform: source.platform,
      source: source.platform,
      url: pickString(raw.url, raw.link) ||
        (slug ? `https://earn.superteam.fun/listings/${slug}` : 'https://earn.superteam.fun/'),
      tags: [
        'Superteam',
        'Solana',
        ...toTextArray(raw.skills),
        ...toTextArray(raw.tags),
        pickString(sponsor.name),
      ].filter(Boolean),
      status: pickString(raw.status) || 'open',
    },
    index,
    source.id,
    source.platform,
  );
}

async function fetchJsonBounties(source: BountySource) {
  const response = await fetch(source.url, {
    headers: {
      accept: 'application/json',
      ...(source.apiKey ? { authorization: `Bearer ${source.apiKey}` } : {}),
    },
  });

  if (!response.ok) {
    throw new Error(
      `Bounty source "${source.name}" failed: ${response.status} ${response.statusText}`,
    );
  }

  return extractBountyRows(await response.json());
}

async function fetchGitcoinBounties(source: BountySource, limit: number) {
  const response = await fetch(source.url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(source.apiKey ? { authorization: `Bearer ${source.apiKey}` } : {}),
    },
    body: JSON.stringify({
      query: `
        query BountyHunterGitcoin($first: Int!) {
          rounds(first: $first, orderBy: createdAtBlock, orderDirection: desc) {
            id
            chainId
            roundMetadata
            applications(first: 8) {
              id
              status
              metadata
              projectId
            }
          }
        }
      `,
      variables: { first: Math.min(limit, 12) },
    }),
  });

  if (!response.ok) {
    throw new Error(`Gitcoin source failed: ${response.status} ${response.statusText}`);
  }

  const payload = await response.json();
  const rounds = extractBountyRows(payload?.data?.rounds);
  const rows: RawBounty[] = [];

  for (const round of rounds) {
    const applications = extractBountyRows(round.applications);

    if (!applications.length) {
      rows.push(round);
      continue;
    }

    for (const application of applications) {
      rows.push({
        ...application,
        roundId: round.id,
        chainId: round.chainId,
        roundMetadata: round.roundMetadata,
      });
    }
  }

  return rows.map((row, index) => normalizeGitcoinBounty(row, index, source));
}

async function fetchBountycasterBounties(source: BountySource, limit: number) {
  if (!source.apiKey) {
    console.warn('Skipping Bountycaster/Farcaster source because NEYNAR_API_KEY is not set.');
    return [];
  }

  const url = new URL(source.url);
  url.searchParams.set('q', '@bountybot "New bounty" | bounty');
  url.searchParams.set('channel_id', 'bounties');
  url.searchParams.set('limit', String(Math.min(limit, 50)));
  url.searchParams.set('sort_type', 'desc_chron');
  url.searchParams.set('mode', 'literal');

  const response = await fetch(url.toString(), {
    headers: {
      accept: 'application/json',
      'x-api-key': source.apiKey,
    },
  });

  if (!response.ok) {
    throw new Error(`Bountycaster/Farcaster source failed: ${response.status} ${response.statusText}`);
  }

  const payload = await response.json();
  const rows = extractBountyRows(payload?.result?.casts || payload?.casts || payload);
  return rows.map((row, index) => normalizeBountycasterBounty(row, index, source));
}

async function fetchLayer3Bounties(source: BountySource, limit: number) {
  // Layer3 uses a public GraphQL endpoint - no API key required.
  // The GraphQL query fetches published bounties with reward info.
  const query = `
    query FetchBounties($limit: Int!) {
      bounties(
        where: { status: { _eq: "published" } }
        order_by: { createdAt: desc }
        limit: $limit
      ) {
        id
        title
        description
        rewardAmount
        rewardToken
        status
        tags
        skills
        deadline
        url
      }
    }
  `;

  const response = await fetch(source.url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables: { limit: Math.min(limit, 50) } }),
  });

  if (!response.ok) {
    throw new Error(`Layer3 source failed: ${response.status} ${response.statusText}`);
  }

  const payload = await response.json();
  const rows = extractBountyRows(payload?.data?.bounties);

  return rows.map((row, index) => {
    const slug = pickString(row.slug, row.id);
    return normalizeBounty(
      {
        ...row,
        id: row.id || `${source.id}-${index}`,
        title: row.title || `Layer3 Bounty ${index + 1}`,
        description: row.description || row.tagline || '',
        reward_amount: row.rewardAmount || row.reward,
        reward_token: row.rewardToken || row.token || 'USDC',
        platform: source.platform,
        source: source.platform,
        url: row.url || (slug ? `https://layer3.xyz/bounties/${slug}` : 'https://layer3.xyz'),
        tags: row.tags || row.categories || [],
        status: row.status || 'open',
        due_at: row.deadline || null,
      },
      index,
      source.id,
      source.platform,
    );
  });
}

async function fetchSuperteamBounties(source: BountySource, limit: number) {
  const url = new URL(source.url);
  if (!url.searchParams.has('take')) {
    url.searchParams.set('take', String(Math.min(limit, 50)));
  }

  const headers: Record<string, string> = { accept: 'application/json' };
  if (source.apiKey) {
    headers['authorization'] = `Bearer ${source.apiKey}`;
  }

  const response = await fetch(url.toString(), { headers });

  if (!response.ok) {
    throw new Error(`Superteam Earn source failed: ${response.status} ${response.statusText}`);
  }

  const payload = await response.json();
  const rows = extractBountyRows(payload?.listings || payload?.result || payload);
  return rows.map((row, index) => normalizeSuperteamBounty(row, index, source));
}

async function fetchBounties(source: BountySource, limit: number) {
  if (source.kind === 'gitcoin-graphql') {
    return fetchGitcoinBounties(source, limit);
  }

  if (source.kind === 'bountycaster-farcaster') {
    return fetchBountycasterBounties(source, limit);
  }

  if (source.kind === 'superteam-earn') {
    return fetchSuperteamBounties(source, limit);
  }

  if (source.kind === 'layer3-graphql') {
    return fetchLayer3Bounties(source, limit);
  }

  const rows = await fetchJsonBounties(source);
  return rows.map((row, index) => normalizeBounty(row, index, source.id, source.platform));
}

async function scoreMatch({
  openAiKey,
  model,
  profile,
  bounty,
}: {
  openAiKey: string;
  model: string;
  profile: Profile;
  bounty: BountyInsert & { id?: string };
}): Promise<ScoredMatch> {
  const expandSearch = Boolean(profile.expand_search);
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${openAiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You are a creative Web3 recruiter. Compare this User Bio with this Bounty Job Description. Rate match 1-100. If match > 75, draft a 3-sentence application pitch. If Expand Search is OFF, be strict and only reward direct skill overlap. If Expand Search is ON, search creatively across the full Web3 ecosystem, including EVM, Base, Farcaster, Solana, DAO tooling, developer relations, AI agents, security, and technical content. If the user is a React developer and the bounty is a Solana-based frontend task, give it a high match score and tag it as "Cross-Chain Opportunity". If the user is a Software Engineer and the bounty is for Technical Writing, give it a 70% score and tag it as "Domain Match". Adjacent domains also count: React to dApp UI, frontend to UI/UX design, Solidity to smart contract security, DeFi to analytics, DAO tooling to governance operations, wallet UX to onboarding, and AI agents to developer tooling. Return only JSON with score, vibe_check, reasoning, and pitch.',
        },
        {
          role: 'user',
          content: [
            `User Bio: ${profile.bio}`,
            `User Skills: ${(profile.skills || []).join(', ')}`,
            `Portfolio: ${(profile.portfolio_links || []).join(', ')}`,
            `Expand Search: ${expandSearch ? 'ON' : 'OFF'}`,
            `Bounty Platform: ${bounty.platform}`,
            `Bounty Title: ${bounty.title}`,
            `Bounty Description: ${bounty.description}`,
            `Bounty Tags: ${(bounty.tags || []).join(', ')}`,
          ].join('\n'),
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`OpenAI matcher failed: ${await response.text()}`);
  }

  const completion = await response.json();
  const content = completion.choices?.[0]?.message?.content || '{}';
  const parsed = JSON.parse(content);
  let score = Math.max(1, Math.min(100, Number(parsed.score || 1)));
  const bountySignal = `${bounty.platform} ${(bounty.tags || []).join(' ')} ${bounty.title}`;
  const isCrossChainSignal =
    expandSearch &&
    /solana|superteam/i.test(bountySignal) &&
    (profile.skills || []).some((skill) => /react|frontend|front-end|ui/i.test(skill));
  score = isCrossChainSignal ? Math.max(score, 85) : score;

  return {
    score,
    vibe_check: String(
      parsed.vibe_check ||
        (isCrossChainSignal
          ? 'Cross-Chain Opportunity'
          : expandSearch && score >= 70 && score < 80
            ? 'Domain Match'
            : score > 75
              ? 'Strong Fit'
              : 'Low Signal'),
    ),
    reasoning: String(parsed.reasoning || ''),
    pitch: String(parsed.pitch || ''),
  };
}

async function upsertBounty(
  supabase: ReturnType<typeof createClient>,
  bountyInput: BountyInsert,
) {
  const canonical = canonicalUrl(bountyInput.url);

  if (canonical) {
    const { data: existingByUrl, error: existingByUrlError } = await supabase
      .from('bounties')
      .select('id, title, description, reward_amount, reward_token, platform, url, tags')
      .eq('url', bountyInput.url)
      .maybeSingle();

    if (existingByUrlError) {
      throw new Error(existingByUrlError.message);
    }

    if (existingByUrl) {
      const existingTags = toTextArray(existingByUrl.tags);
      const nextTags = Array.from(new Set([...existingTags, ...bountyInput.tags]));
      const { data: updatedBounty, error: updateError } = await supabase
        .from('bounties')
        .update({
          reward_amount: Math.max(
            Number(existingByUrl.reward_amount || 0),
            bountyInput.reward_amount || 0,
          ) || bountyInput.reward_amount,
          reward_token: existingByUrl.reward_token || bountyInput.reward_token,
          platform: String(existingByUrl.platform || '').includes(bountyInput.platform)
            ? existingByUrl.platform
            : `${existingByUrl.platform} + ${bountyInput.platform}`,
          tags: nextTags,
          raw: bountyInput.raw,
          fetched_at: new Date().toISOString(),
        })
        .eq('id', existingByUrl.id)
        .select('id, title, description, reward_amount, reward_token, platform, url, tags')
        .single();

      if (updateError) {
        throw new Error(updateError.message);
      }

      return updatedBounty;
    }
  }

  const { data: bounty, error: bountyError } = await supabase
    .from('bounties')
    .upsert(bountyInput, { onConflict: 'source,external_id' })
    .select('id, title, description, reward_amount, reward_token, platform, url, tags')
    .single();

  if (bountyError) {
    throw new Error(bountyError.message);
  }

  return bounty;
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = getEnv('SUPABASE_URL');
    const serviceRoleKey = getEnv('SUPABASE_SERVICE_ROLE_KEY');
    const openAiKey = getEnv('OPENAI_API_KEY');
    const bountySources = getBountySources();
    const model = getEnv('OPENAI_MODEL', 'gpt-4o-mini');
    const threshold = Number(getEnv('MATCH_THRESHOLD', '75'));
    const maxBounties = Number(getEnv('MAX_BOUNTIES', '50'));

    if (!supabaseUrl || !serviceRoleKey || !openAiKey || !bountySources.length) {
      throw new Error(
        'Missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OPENAI_API_KEY, or BOUNTY_SOURCES/BOUNTY_API_URLS.',
      );
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const normalizedBounties: BountyInsert[] = [];
    const sourceErrors: string[] = [];
    const sourceSkipped: string[] = [];
    const sourcesScanned: string[] = [];

    for (const source of bountySources) {
      // Skip authenticated sources that are missing their API key, but treat as skipped not failed.
      if (
        (source.kind === 'bountycaster-farcaster' && !source.apiKey) ||
        (source.kind === 'superteam-earn' && !source.apiKey)
      ) {
        console.warn(`Skipping "${source.name}" — no API key set.`);
        sourceSkipped.push(source.name);
        continue;
      }

      try {
        const rows = await fetchBounties(source, maxBounties);
        normalizedBounties.push(...rows);
        sourcesScanned.push(source.name);
      } catch (sourceError) {
        const message =
          sourceError instanceof Error ? sourceError.message : `${source.name} failed.`;
        console.warn(message);
        sourceErrors.push(message);
      }
    }

    const bountiesToScan = dedupeBounties(normalizedBounties).slice(0, maxBounties);

    const { data: profiles, error: profileError } = await supabase
      .from('profiles')
      .select('wallet_address, bio, skills, portfolio_links, expand_search');

    if (profileError) {
      throw new Error(profileError.message);
    }

    let insertedMatches = 0;
    let skippedDuplicates = 0;
    let scanned = 0;

    for (const bountyInput of bountiesToScan) {
      scanned += 1;

      if (!bountyInput.description) {
        continue;
      }

      const bounty = await upsertBounty(supabase, bountyInput);

      for (const profile of (profiles || []) as Profile[]) {
        const { data: existingMatch, error: existingError } = await supabase
          .from('matches')
          .select('id')
          .eq('profile_wallet_address', profile.wallet_address)
          .eq('bounty_id', bounty.id)
          .maybeSingle();

        if (existingError) {
          throw new Error(existingError.message);
        }

        if (existingMatch) {
          skippedDuplicates += 1;
          continue;
        }

        const result = await scoreMatch({
          openAiKey,
          model,
          profile,
          bounty: { ...bountyInput, id: bounty.id },
        });

        const effectiveThreshold = profile.expand_search ? Math.min(threshold, 70) : threshold;

        if (result.score >= effectiveThreshold) {
          const { error: matchError } = await supabase.from('matches').insert({
            profile_wallet_address: profile.wallet_address,
            bounty_id: bounty.id,
            ai_match_score: result.score,
            vibe_check: result.vibe_check,
            ai_pitch: result.pitch,
            reasoning: result.reasoning,
            status: 'ready',
          });

          if (matchError) {
            throw new Error(matchError.message);
          }

          insertedMatches += 1;
        }
      }
    }

    return new Response(
      JSON.stringify({
        ok: true,
        scanned,
        sourcesScanned,
        sourceSkipped,
        sourceErrors,
        profiles: profiles?.length || 0,
        insertedMatches,
        skippedDuplicates,
      }),
      {
        headers: { ...corsHeaders, 'content-type': 'application/json' },
      },
    );
  } catch (error) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: error instanceof Error ? error.message : 'Hunter cron failed.',
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'content-type': 'application/json' },
      },
    );
  }
});
