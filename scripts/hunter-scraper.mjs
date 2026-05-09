import process from 'node:process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import OpenAI from 'openai';
import { createClient } from '@supabase/supabase-js';

function loadEnvFile(fileName = '.env') {
  const envPath = resolve(process.cwd(), fileName);

  if (!existsSync(envPath)) {
    return;
  }

  const envText = readFileSync(envPath, 'utf8');

  for (const line of envText.split(/\r?\n/)) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const separatorIndex = trimmed.indexOf('=');

    if (separatorIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed
      .slice(separatorIndex + 1)
      .trim()
      .replace(/^['"]|['"]$/g, '');

    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadEnvFile();

const requiredEnv = ['OPENAI_API_KEY', 'SUPABASE_URL'];
const missingEnv = requiredEnv.filter((key) => !process.env[key]);
const supabaseServiceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;

if (!supabaseServiceKey) {
  missingEnv.push('SUPABASE_SERVICE_ROLE_KEY');
}

if (missingEnv.length > 0) {
  throw new Error(`Missing required env: ${missingEnv.join(', ')}`);
}

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const supabase = createClient(process.env.SUPABASE_URL, supabaseServiceKey);

const MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';
const MATCH_THRESHOLD = Number(process.env.MATCH_THRESHOLD || 75);
const MAX_BOUNTIES = Number(process.env.MAX_BOUNTIES || 25);
const DEFAULT_SOURCE_NAME = process.env.SOURCE_NAME || 'web3-bounties';
const DRY_RUN = process.env.DRY_RUN === 'true';

const demoBounties = [
  {
    id: 'demo-web3-ai-agent',
    title: 'Build an AI agent for Web3 bounty routing',
    description:
      'Create a production-ready AI matching workflow for Web3 builders using React, Supabase, OpenAI, and on-chain application payloads.',
    reward: 4500,
    tags: ['ai', 'web3', 'react', 'supabase'],
    url: 'https://devfolio.co/',
  },
  {
    id: 'demo-cross-chain-wallet-ui',
    title: 'Cross-chain wallet onboarding dashboard',
    description:
      'Design and ship a dark mode dashboard for wallet-connected users with clean multichain onboarding and application flows.',
    reward: 3000,
    tags: ['wallet', 'wagmi', 'frontend', 'onchain'],
    url: 'https://ethglobal.com/',
  },
];

function normalizeWallet(wallet) {
  return wallet.toLowerCase();
}

function toTextArray(value) {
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

function parseList(value) {
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function getBountySources() {
  const enabledSourceIds = parseList(process.env.BOUNTY_SOURCES);
  const builtInSources = [
    {
      id: 'gitcoin',
      name: 'Gitcoin',
      platform: 'Gitcoin',
      kind: 'gitcoin-graphql',
      url: process.env.GITCOIN_API_URL || 'https://grants-stack-indexer-v2.gitcoin.co/graphql',
      apiKey: process.env.GITCOIN_API_KEY || '',
    },
    {
      id: 'bountycaster',
      name: 'Bountycaster',
      platform: 'Bountycaster',
      kind: 'bountycaster-farcaster',
      url:
        process.env.BOUNTYCASTER_API_URL ||
        'https://api.neynar.com/v2/farcaster/cast/search/',
      apiKey: process.env.NEYNAR_API_KEY || process.env.BOUNTYCASTER_API_KEY || '',
    },
    {
      id: 'superteam',
      name: 'Superteam',
      platform: 'Superteam Earn',
      kind: 'superteam-earn',
      url:
        process.env.SUPERTEAM_API_URL ||
        'https://superteam.fun/api/agents/listings/live?take=20&deadline=2026-12-31&type=bounty',
      apiKey: process.env.SUPERTEAM_API_KEY || '',
    },
    {
      id: 'layer3',
      name: 'Layer3',
      platform: 'Layer3',
      kind: 'layer3-graphql',
      url: process.env.LAYER3_API_URL || 'https://graph.layer3.xyz/graphql',
      apiKey: process.env.LAYER3_API_KEY || '',
    },
  ];

  if (enabledSourceIds.length > 0) {
    return builtInSources.filter((source) => enabledSourceIds.includes(source.id));
  }

  const urls = parseList(process.env.BOUNTY_API_URLS);
  const fallbackUrl = process.env.BOUNTY_API_URL || '';
  const sourceUrls = urls.length ? urls : fallbackUrl ? [fallbackUrl] : [];
  const names = parseList(process.env.SOURCE_NAMES);
  const keys = parseList(process.env.BOUNTY_API_KEYS);
  const fallbackKey = process.env.BOUNTY_API_KEY || '';

  const customSources = sourceUrls.map((url, index) => {
    const sourceName =
      names[index] || (sourceUrls.length === 1 ? names[0] || DEFAULT_SOURCE_NAME : '');

    return {
      id: `custom-${index + 1}`,
      url,
      name: sourceName || `web3-source-${index + 1}`,
      platform: sourceName || `Web3 Source ${index + 1}`,
      kind: 'custom-json',
      apiKey: keys[index] || keys[0] || fallbackKey,
    };
  });

  return customSources.length ? customSources : builtInSources;
}

function pickString(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) {
      return value;
    }
  }

  return '';
}

function pickRecord(...values) {
  for (const value of values) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return value;
    }
  }

  return {};
}

function pickNumber(...values) {
  for (const value of values) {
    const numeric = Number(String(value ?? '').replace(/[^0-9.]/g, ''));
    if (Number.isFinite(numeric) && numeric > 0) {
      return numeric;
    }
  }

  return null;
}

function canonicalUrl(value) {
  if (!value) {
    return '';
  }

  try {
    const url = new URL(value);
    url.hash = '';
    url.search = '';
    return `${url.origin}${url.pathname}`.replace(/\/$/, '').toLowerCase();
  } catch {
    return String(value).trim().replace(/\/$/, '').toLowerCase();
  }
}

function dedupeKey(bounty) {
  return (
    canonicalUrl(bounty.url) ||
    `${bounty.title.toLowerCase().replace(/\s+/g, ' ').trim()}::${bounty.reward_amount || 0}::${
      bounty.reward_token
    }`
  );
}

function dedupeBounties(bounties) {
  const seen = new Map();

  for (const bounty of bounties) {
    const key = dedupeKey(bounty);
    const existing = seen.get(key);

    if (!existing) {
      seen.set(key, bounty);
      continue;
    }

    seen.set(key, {
      ...existing,
      reward_amount: Math.max(existing.reward_amount || 0, bounty.reward_amount || 0) || null,
      reward_token: existing.reward_token || bounty.reward_token,
      platform: existing.platform.includes(bounty.platform)
        ? existing.platform
        : `${existing.platform} + ${bounty.platform}`,
      tags: Array.from(new Set([...(existing.tags || []), ...(bounty.tags || [])])),
      skills: Array.from(new Set([...(existing.skills || []), ...(bounty.skills || [])])),
      raw: {
        ...existing.raw,
        duplicate_sources: [...toTextArray(existing.raw.duplicate_sources), bounty.source],
      },
    });
  }

  return Array.from(seen.values());
}

function normalizeBounty(raw, index, sourceName = DEFAULT_SOURCE_NAME, platform = sourceName) {
  const title =
    raw.title ||
    raw.name ||
    raw.headline ||
    raw.project ||
    `Untitled Bounty ${index + 1}`;

  const description =
    raw.description ||
    raw.desc ||
    raw.body ||
    raw.summary ||
    raw.content ||
    '';

  const externalId =
    String(raw.id || raw.uuid || raw.slug || raw.url || raw.link || `${sourceName}-${index}`);

  return {
    source: sourceName,
    external_id: externalId,
    title: String(title),
    description: String(description),
    reward_amount: pickNumber(raw.reward_amount, raw.rewardUsd, raw.reward, raw.amount, raw.value),
    reward_token: String(raw.reward_token || raw.currency || raw.token || 'USD'),
    platform: String(raw.platform || raw.source || platform),
    url: raw.url || raw.link || raw.applyUrl || null,
    status: String(raw.status || 'open').toLowerCase(),
    skills: toTextArray(raw.skills),
    tags: toTextArray(raw.tags || raw.categories),
    due_at: raw.due_at || raw.deadline || raw.endsAt || null,
    raw,
  };
}

function extractBountyRows(payload) {
  if (Array.isArray(payload)) {
    return payload;
  }

  return payload.bounties || payload.data || payload.results || payload.items || [];
}

function normalizeGitcoinBounty(raw, index, source) {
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

function normalizeBountycasterBounty(raw, index, source) {
  const cast = raw.cast && typeof raw.cast === 'object' ? raw.cast : raw;
  const author = pickRecord(cast.author);
  const text = pickString(cast.text, raw.text, raw.description);
  const hash = pickString(cast.hash, raw.hash, raw.id) || `${source.id}-${index}`;
  const authorUsername = pickString(author.username);

  return normalizeBounty(
    {
      ...cast,
      id: hash,
      title:
        text.split('\n')[0]?.replace(/^New bounty posted( by [^:]+)?:?/i, '').trim() ||
        `Bountycaster opportunity ${index + 1}`,
      description: text,
      reward: text,
      reward_token: text.includes('$SOL') ? 'SOL' : text.includes('ETH') ? 'ETH' : 'USDC',
      platform: source.platform,
      source: source.platform,
      url:
        pickString(cast.url) ||
        `https://farcaster.xyz/${authorUsername || 'bountybot'}/${hash}`,
      tags: ['Bountycaster', 'Farcaster', 'Base'],
      status: 'open',
    },
    index,
    source.id,
    source.platform,
  );
}

function normalizeSuperteamBounty(raw, index, source) {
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
      url:
        pickString(raw.url, raw.link) ||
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

async function loadProfile() {
  const wallet = process.env.HUNTER_PROFILE_WALLET;

  let query = supabase
    .from('profiles')
    .select('wallet_address, display_name, bio, skills, portfolio_links, expand_search')
    .limit(1);

  if (wallet) {
    query = query.eq('wallet_address', normalizeWallet(wallet));
  } else {
    query = query.order('updated_at', { ascending: false });
  }

  const { data, error } = await query.maybeSingle();

  if (error) {
    throw new Error(`Could not load profile: ${error.message}`);
  }

  if (!data) {
    throw new Error(
      'No profile found. Insert a row into profiles or set HUNTER_PROFILE_WALLET.',
    );
  }

  return data;
}

async function fetchJsonBounties(source) {
  const response = await fetch(source.url, {
    headers: {
      accept: 'application/json',
      ...(source.apiKey ? { authorization: `Bearer ${source.apiKey}` } : {}),
    },
  });

  if (!response.ok) {
    throw new Error(
      `Bounty source "${source.name}" failed with ${response.status} ${response.statusText}`,
    );
  }

  const payload = await response.json();
  return extractBountyRows(payload).map((row, index) =>
    normalizeBounty(row, index, source.id, source.platform),
  );
}

async function fetchGitcoinBounties(source, limit) {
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
  const rows = [];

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

async function fetchBountycasterBounties(source, limit) {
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
    throw new Error(
      `Bountycaster/Farcaster source failed: ${response.status} ${response.statusText}`,
    );
  }

  const payload = await response.json();
  const rows = extractBountyRows(payload?.result?.casts || payload?.casts || payload);
  return rows.map((row, index) => normalizeBountycasterBounty(row, index, source));
}

async function fetchSuperteamBounties(source, limit) {
  const url = new URL(source.url);
  if (!url.searchParams.has('take')) {
    url.searchParams.set('take', String(Math.min(limit, 50)));
  }

  const headers = { accept: 'application/json' };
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

function normalizeLayer3Bounty(raw, index, source) {
  const slug = raw.slug || raw.id;
  return normalizeBounty(
    {
      ...raw,
      id: raw.id || `${source.id}-${index}`,
      title: raw.title || `Layer3 Bounty ${index + 1}`,
      description: raw.description || raw.tagline || '',
      reward_amount: raw.reward_amount || raw.rewardAmount || raw.reward,
      reward_token: raw.reward_token || raw.rewardToken || 'USDC',
      platform: source.platform,
      source: source.platform,
      url:
        raw.url || (slug ? `https://layer3.xyz/bounties/${slug}` : 'https://layer3.xyz'),
      tags: raw.tags || raw.categories || [],
      status: 'open',
      due_at: raw.deadline || null,
    },
    index,
    source.id,
    source.platform,
  );
}

async function fetchLayer3Bounties(source, limit) {
  // Layer3 uses a public GraphQL endpoint — no API key required.
  const response = await fetch(source.url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      query: `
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
      `,
      variables: { limit: Math.min(limit, 50) },
    }),
  });

  if (!response.ok) {
    throw new Error(`Layer3 source failed: ${response.status} ${response.statusText}`);
  }

  const payload = await response.json();
  const rows = extractBountyRows(payload?.data?.bounties);
  return rows.map((row, index) => normalizeLayer3Bounty(row, index, source));
}

async function fetchSourceBounties(source, limit) {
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

  return fetchJsonBounties(source);
}

async function fetchBounties() {
  const bountySources = getBountySources();

  if (!bountySources.length) {
    console.warn('BOUNTY_API_URL or BOUNTY_API_URLS is not set. Using two demo Web3 bounty rows.');
    return demoBounties.map((bounty, index) => normalizeBounty(bounty, index, 'demo-web3'));
  }

  const normalizedBounties = [];

  for (const source of bountySources) {
    try {
      normalizedBounties.push(...(await fetchSourceBounties(source, MAX_BOUNTIES)));
    } catch (error) {
      console.warn(error instanceof Error ? error.message : `${source.name} failed.`);
    }
  }

  if (!normalizedBounties.length) {
    console.warn('No live Web3 sources returned rows. Using two demo Web3 bounty rows.');
    return demoBounties.map((bounty, index) => normalizeBounty(bounty, index, 'demo-web3'));
  }

  return dedupeBounties(normalizedBounties);
}

async function upsertBounty(bounty) {
  if (bounty.url) {
    const { data: existingByUrl, error: existingByUrlError } = await supabase
      .from('bounties')
      .select('id, title, description, reward_amount, reward_token, platform, url, tags')
      .eq('url', bounty.url)
      .maybeSingle();

    if (existingByUrlError) {
      throw new Error(existingByUrlError.message);
    }

    if (existingByUrl) {
      const { data: updatedBounty, error: updateError } = await supabase
        .from('bounties')
        .update({
          reward_amount:
            Math.max(Number(existingByUrl.reward_amount || 0), bounty.reward_amount || 0) ||
            bounty.reward_amount,
          reward_token: existingByUrl.reward_token || bounty.reward_token,
          platform: String(existingByUrl.platform || '').includes(bounty.platform)
            ? existingByUrl.platform
            : `${existingByUrl.platform} + ${bounty.platform}`,
          tags: Array.from(new Set([...toTextArray(existingByUrl.tags), ...bounty.tags])),
          raw: bounty.raw,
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

  const { data, error } = await supabase
    .from('bounties')
    .upsert(bounty, { onConflict: 'source,external_id' })
    .select('id, title, description, reward_amount, reward_token, platform, url, tags')
    .single();

  if (error) {
    throw new Error(`Could not upsert bounty "${bounty.title}": ${error.message}`);
  }

  return data;
}

async function scoreMatch(profile, bounty) {
  const expandSearch =
    String(process.env.EXPAND_SEARCH || '').toLowerCase() === 'true' ||
    Boolean(profile.expand_search);
  const prompt = [
    `User Bio: ${profile.bio}`,
    `User Skills: ${(profile.skills || []).join(', ')}`,
    `Portfolio: ${(profile.portfolio_links || []).join(', ')}`,
    `Expand Search: ${expandSearch ? 'ON' : 'OFF'}`,
    `Bounty Platform: ${bounty.platform}`,
    `Bounty Title: ${bounty.title}`,
    `Bounty Description: ${bounty.description}`,
    `Bounty Tags: ${(bounty.tags || []).join(', ')}`,
  ].join('\n');

  const completion = await openai.chat.completions.create({
    model: MODEL,
    temperature: 0.2,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content:
          'You are a creative Web3 recruiter. Compare this User Bio with this Bounty Job Description. Rate match 1-100. If match > 75, draft a 3-sentence application pitch. If Expand Search is OFF, be strict and only reward direct skill overlap. If Expand Search is ON, search creatively across the full Web3 ecosystem, including EVM, Base, Farcaster, Solana, DAO tooling, developer relations, AI agents, security, and technical content. If the user is a React developer and the bounty is a Solana-based frontend task, give it a high match score and tag it as "Cross-Chain Opportunity". If the user is a Software Engineer and the bounty is for Technical Writing, give it a 70% score and tag it as "Domain Match". Adjacent domains also count: React to dApp UI, frontend to UI/UX design, Solidity to smart contract security, DeFi to analytics, DAO tooling to governance operations, wallet UX to onboarding, and AI agents to developer tooling. Return only JSON with score, vibe_check, reasoning, and pitch.',
      },
      { role: 'user', content: prompt },
    ],
  });

  const content = completion.choices[0]?.message?.content || '{}';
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
            : score >= 80
              ? 'Prime Fit'
              : 'Low Signal'),
    ),
    reasoning: String(parsed.reasoning || ''),
    pitch: String(parsed.pitch || ''),
  };
}

async function saveMatch(profile, bounty, result) {
  const payload = {
    profile_wallet_address: profile.wallet_address,
    bounty_id: bounty.id,
    ai_match_score: result.score,
    vibe_check: result.vibe_check,
    ai_pitch: result.pitch,
    reasoning: result.reasoning,
    status: 'ready',
  };

  if (DRY_RUN) {
    console.log('[dry-run] match payload', payload);
    return;
  }

  const { error } = await supabase
    .from('matches')
    .upsert(payload, { onConflict: 'profile_wallet_address,bounty_id' });

  if (error) {
    throw new Error(`Could not save match for "${bounty.title}": ${error.message}`);
  }
}

async function main() {
  const profile = await loadProfile();
  const bounties = (await fetchBounties()).slice(0, MAX_BOUNTIES);

  console.log(`Hunter profile: ${profile.wallet_address}`);
  console.log(`Scanning ${bounties.length} bounties with ${MODEL}`);

  for (const bountyInput of bounties) {
    if (!bountyInput.description) {
      console.warn(`Skipping "${bountyInput.title}" because it has no description.`);
      continue;
    }

    const bounty = await upsertBounty(bountyInput);
    const result = await scoreMatch(profile, bounty);

    console.log(`${result.score}/100 - ${bounty.title}`);

    const effectiveThreshold = profile.expand_search
      ? Math.min(MATCH_THRESHOLD, 70)
      : MATCH_THRESHOLD;

    if (result.score >= effectiveThreshold) {
      await saveMatch(profile, bounty, result);
      console.log(`Saved match: ${bounty.title}`);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
