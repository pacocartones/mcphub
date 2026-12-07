// security-adjacent path: hits here are counted as withheld, never listed (nothing must be reported)
export async function refresh(url: string) {
  return fetch(url);
}
