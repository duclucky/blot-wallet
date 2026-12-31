// Drain all work before responding. A late signature challenge must never leak
// into the next request if a parallel network request failed.
export async function together(work) {
  const settled = await Promise.allSettled(work);
  const failure = settled.find(r => r.status === "rejected");
  if (failure) throw failure.reason;
  return settled.map(r => r.value);
}
