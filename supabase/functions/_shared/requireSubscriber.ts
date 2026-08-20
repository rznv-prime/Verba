import { createClient } from 'npm:@supabase/supabase-js@2';

// Shared subscription gate for the live-LLM Edge Functions (grade-answer,
// get-hint) — DESIGN.md §6: these cost money per request, so they check
// profiles.subscription_tier before ever calling the LLM.
export async function requireSubscriber(req: Request) {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return { error: new Response('Missing Authorization header', { status: 401 }) };
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } },
  );

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return { error: new Response('Invalid session', { status: 401 }) };
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('subscription_tier')
    .eq('id', userData.user.id)
    .single();

  if (profile?.subscription_tier !== 'premium') {
    return { error: new Response('Subscription required', { status: 402 }) };
  }

  return { userId: userData.user.id as string, supabase };
}
