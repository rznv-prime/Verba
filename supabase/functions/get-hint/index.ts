import { corsHeaders } from '../_shared/cors.ts';
import { requireSubscriber } from '../_shared/requireSubscriber.ts';

// Cheap, low-latency model for per-request hints (DESIGN.md §6).
const MODEL = 'claude-haiku-4-5-20251001';

type GetHintRequest = { wordId: string };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const gate = await requireSubscriber(req);
  if ('error' in gate) return gate.error;
  const { userId, supabase } = gate;

  const { wordId } = (await req.json()) as GetHintRequest;

  // "Stuck" detection itself is plain SQL over progress history, not ML
  // (DESIGN.md §7) — only the hint text generation is a live LLM call.
  const [{ data: word }, { data: progress }] = await Promise.all([
    supabase.from('words').select('foreign_lang, translation').eq('id', wordId).single(),
    supabase
      .from('progress')
      .select('wrong_count, correct_count')
      .eq('student_id', userId)
      .eq('word_id', wordId)
      .single(),
  ]);

  if (!word) {
    return new Response('Word not found', { status: 404, headers: corsHeaders });
  }

  const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': Deno.env.get('ANTHROPIC_API_KEY')!,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 150,
      system:
        'You give a short, personalized memory hint for a language learner stuck on one word. ' +
        'Never reveal the translation outright — nudge towards it. ' +
        'Respond with strict JSON only: {"hint": string}.',
      messages: [
        {
          role: 'user',
          content: `Word: ${word.foreign_lang} (${word.translation}). Missed ${progress?.wrong_count ?? 0} times, correct ${progress?.correct_count ?? 0} times.`,
        },
      ],
    }),
  });

  if (!anthropicRes.ok) {
    return new Response('Hint generation failed', { status: 502, headers: corsHeaders });
  }

  const anthropicJson = await anthropicRes.json();
  const hint = JSON.parse(anthropicJson.content[0].text);

  return new Response(JSON.stringify(hint), {
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
});
