import { createClient } from 'npm:@supabase/supabase-js@2';

// Batch bootstrap-content generation (DESIGN.md §6) — internal only, never
// exposed to end users. Run manually or from a scheduled job, authenticated
// with a shared secret rather than a user session, using the service role
// (bypasses RLS) since it writes shared content tables directly.
const MODEL = 'claude-sonnet-5'; // one-time cost, quality matters — see DESIGN.md §6

Deno.serve(async (req) => {
  if (req.headers.get('x-internal-secret') !== Deno.env.get('GENERATE_CONTENT_SECRET')) {
    return new Response('Forbidden', { status: 403 });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  const { data: words } = await supabase
    .from('words')
    .select('id, foreign_lang, translation, word_content(word_id)')
    .limit(50);

  const missing = (words ?? []).filter(
    (w) => !w.word_content || (w.word_content as unknown[]).length === 0,
  );

  let generated = 0;
  for (const word of missing) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': Deno.env.get('ANTHROPIC_API_KEY')!,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 300,
        system:
          'You write a short mnemonic and 1-3 register tags (e.g. "slang", "formal", "archaic") ' +
          'for a foreign-language vocabulary word. Respond with strict JSON only: ' +
          '{"mnemonic": string, "tags": string[]}.',
        messages: [{ role: 'user', content: `${word.foreign_lang} — ${word.translation}` }],
      }),
    });

    if (!res.ok) continue;
    const json = await res.json();
    const { mnemonic, tags } = JSON.parse(json.content[0].text);

    await supabase.from('word_content').upsert({ word_id: word.id, mnemonics: mnemonic, tags });
    generated += 1;
  }

  return new Response(JSON.stringify({ candidates: missing.length, generated }), {
    headers: { 'content-type': 'application/json' },
  });
});
