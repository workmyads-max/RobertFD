// Shared certificate creation — used by phaseProgressionEngine (admin approval)
// and scheduledMTSync (auto pass detection). Idempotent: never creates a
// duplicate for the same account_id + type. Fetches the user's full_name for
// trader_name, falling back to the email if unavailable.
//
// WHY SHARED: scheduledMTSync auto-detects phase passes and must generate the
// certificate immediately (not wait for admin approval). phaseProgressionEngine
// also generates certificates on admin approval. Both paths must use the SAME
// idempotent logic so a certificate is never duplicated and never missed.

export async function ensureCertificate(sr, opts: {
  user_email: string;
  type: string;
  title: string;
  account_id: string;
  challenge_type?: string;
  account_size?: number;
}) {
  const { user_email, type, title, account_id, challenge_type, account_size } = opts;
  try {
    const existing = await sr.entities.Certificate.filter({ account_id, type });
    if (existing.length > 0) return null; // already created — idempotent

    let trader_name = user_email;
    try {
      const users = await sr.entities.User.filter({ email: user_email });
      const u = users[0];
      // Pick the field that holds a REAL name (contains a space = first + last).
      // full_name is sometimes incorrectly set to the email prefix at registration;
      // display_name is the custom field that reliably holds the real name.
      const fn = (u?.full_name || '').trim();
      const dn = (u?.display_name || '').trim();
      if (dn.includes(' ')) trader_name = dn;
      else if (fn.includes(' ')) trader_name = fn;
      else if (dn) trader_name = dn;
      else if (fn) trader_name = fn;
    } catch { /* keep email fallback */ }

    return await sr.entities.Certificate.create({
      certificate_id: `XFT-CERT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      user_email,
      trader_name,
      type,
      title,
      account_id,
      account_size: account_size || 0,
      challenge_type: challenge_type || '',
      issue_date: new Date().toISOString().split('T')[0],
      is_verified: true,
    });
  } catch (e) {
    console.error(`[ensureCertificate] ${type} for ${account_id} failed (non-blocking):`, e.message);
    return null;
  }
}