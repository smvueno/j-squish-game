// Every tool that opens the game calls this first, so no run of ours can add rows to the real
// statistics or feedback tables. The game also refuses to send from an automated browser
// (src/stats/queue.ts); this is the second lock.
/** Answers the database host locally. `onTry` hears of any request that got this far. */
export async function blockStats(page, onTry = () => {}) {
  await page.route(/\.supabase\.co\//, (route) => {
    onTry(route.request().url());
    return route.fulfill({ status: 201, body: '' });
  });
}
