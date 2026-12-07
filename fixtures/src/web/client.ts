// client-side code: fetch-no-signal hits here are filtered out by radar.py (nothing must be reported)
export async function load(url: string) {
  return fetch(url);
}
