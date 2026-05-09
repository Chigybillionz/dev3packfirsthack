const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type RegeneratePitchBody = {
  currentDraft?: string;
  userBio?: string;
  userSkills?: string[];
  bountyTitle?: string;
  bountyDescription?: string;
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const openAiKey = Deno.env.get('OPENAI_API_KEY');

    if (!openAiKey) {
      throw new Error('OPENAI_API_KEY is not configured for the Edge Function.');
    }

    const body = (await request.json()) as RegeneratePitchBody;
    const model = Deno.env.get('OPENAI_MODEL') || 'gpt-4o-mini';

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${openAiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: 0.35,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'You refine bounty application pitches. Return only JSON with a "pitch" string. The pitch must be concise, premium, specific to the user bio, and exactly 3 sentences.',
          },
          {
            role: 'user',
            content: [
              `User Bio: ${body.userBio || 'Not provided'}`,
              `User Skills: ${(body.userSkills || []).join(', ') || 'Not provided'}`,
              `Bounty Title: ${body.bountyTitle || 'Not provided'}`,
              `Bounty Description: ${body.bountyDescription || 'Not provided'}`,
              `Current Draft: ${body.currentDraft || 'No draft yet'}`,
            ].join('\n'),
          },
        ],
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OpenAI request failed: ${errorText}`);
    }

    const completion = await response.json();
    const content = completion.choices?.[0]?.message?.content || '{}';
    const parsed = JSON.parse(content);
    const pitch = String(parsed.pitch || '').trim();

    if (!pitch) {
      throw new Error('OpenAI returned an empty pitch.');
    }

    return new Response(JSON.stringify({ pitch }), {
      headers: { ...corsHeaders, 'content-type': 'application/json' },
    });
  } catch (error) {
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : 'Could not regenerate pitch.',
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'content-type': 'application/json' },
      },
    );
  }
});
