// CI guard: the key built into the app must be the PUBLIC one. Fails the build for a secret / service_role key.
// Accepted: an empty key (a local-only build with no cloud), a new-style "sb_publishable_..." key, or an old-style
// JWT whose role is "anon". Anything else (sb_secret_..., a service_role JWT, garbage) stops the build.
const key = (process.env.VITE_SUPABASE_ANON_KEY ?? '').trim();
const fail = (why) => {
  console.error(`::error::VITE_SUPABASE_ANON_KEY ${why}. Put the PUBLISHABLE (anon) key in the BIKEMOKO_SUPABASE_ANON_KEY variable, never the secret one.`);
  process.exit(1);
};
if (!key) {
  console.log('No Supabase key: this is a local-only build (no cloud sync).');
  process.exit(0);
}
if (key.startsWith('sb_publishable_')) {
  console.log('Supabase key is a publishable key. OK.');
  process.exit(0);
}
if (key.startsWith('sb_secret_')) fail('is a SECRET key');
const parts = key.split('.');
if (parts.length !== 3) fail('is not a publishable key or a JWT');
let role;
try {
  role = JSON.parse(Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')).role;
} catch {
  fail('is a JWT that cannot be read');
}
if (role !== 'anon') fail(`is a JWT with role "${role}" (must be "anon")`);
console.log('Supabase key is an anon JWT. OK.');
