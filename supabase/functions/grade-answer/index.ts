import { corsHeaders } from '../_shared/cors.ts';
import { requireSubscriber } from '../_shared/requireSubscriber.ts';

// Cheap, low-latency model for per-request grading (DESIGN.md §6).
const MODEL = 'claude-haiku-4-5-20251001';

type GradeAnswerRequest = {
  wordId: string;
  userAnswer: string;
  expectedAnswer: string;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const gate = await requireSubscriber(req);
  if ('error' in gate) return gate.error;

  const { userAnswer, expectedAnswer } = (await req.json()) as GradeAnswerRequest;

  const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': Deno.env.get('ANTHROPIC_API_KEY')!,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 200,
      system:
        "You grade a language learner's open-ended answer against the expected answer. " +
        'Accept reasonable paraphrases and synonyms, not only exact matches. ' +
        'Respond with strict JSON only: {"correct": boolean, "feedback": string}.',
      messages: [
        { role: 'user', content: `Expected answer: ${expectedAnswer}\nStudent answer: ${userAnswer}` },
      ],
    }),
  });

  if (!anthropicRes.ok) {
    return new Response('Grading failed', { status: 502, headers: corsHeaders });
  }

  const anthropicJson = await anthropicRes.json();
  const graded = JSON.parse(anthropicJson.content[0].text);

  return new Response(JSON.stringify(graded), {
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
});
