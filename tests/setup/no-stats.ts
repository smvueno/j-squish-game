// Unit and timing tests may never reach the real statistics or feedback tables (CI has a network).
const real = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  return /\.supabase\.co\b/.test(url)
    ? Promise.reject(new Error(`A test tried to reach the database: ${url}`))
    : real(input, init);
};
