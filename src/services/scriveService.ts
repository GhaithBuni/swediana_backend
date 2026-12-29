// Scrive Document API v2 — personal access credentials (OAuth1 PLAINTEXT)
// Docs: https://apidocs.scrive.com/  Env (Render): SCRIVE_API_TOKEN,
// SCRIVE_API_SECRET, SCRIVE_ACCESS_TOKEN, SCRIVE_ACCESS_SECRET,
// SCRIVE_BASE_URL (default https://scrive.com; testbed https://api-testbed.scrive.com),
// SCRIVE_CALLBACK_URL, SCRIVE_SIGN_SUCCESS_URL, SCRIVE_SIGN_REJECT_URL
export const scriveConfigured = () =>
  Boolean(process.env.SCRIVE_API_TOKEN && process.env.SCRIVE_API_SECRET &&
    process.env.SCRIVE_ACCESS_TOKEN && process.env.SCRIVE_ACCESS_SECRET);
const base = () => (process.env.SCRIVE_BASE_URL || "https://scrive.com").replace(/\/$/, "");
function authHeader() {
  return `oauth_signature_method="PLAINTEXT",oauth_consumer_key="${process.env.SCRIVE_API_TOKEN}",oauth_token="${process.env.SCRIVE_ACCESS_TOKEN}",oauth_signature="${process.env.SCRIVE_API_SECRET}&${process.env.SCRIVE_ACCESS_SECRET}"`;
}
async function scrive(path: string, init: RequestInit = {}) {
  const res = await fetch(`${base()}${path}`, { ...init, headers: { Authorization: authHeader(), ...(init.headers || {}) } });
  const text = await res.text();
  let json: any = null; try { json = JSON.parse(text); } catch {}
  if (!res.ok) throw new Error(`Scrive ${res.status}: ${text.slice(0, 300)}`);
  return json;
}
export interface BookingLike { bookingNumber?: any; name?: string; email?: string; phone?: string; personalNumber?: string; }
/** Create+start signing document. Returns {documentId, signingUrl} or null if unconfigured. */
export async function startScriveSigning(booking: BookingLike, pdf: Buffer) {
  if (!scriveConfigured()) return null;
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), `Avtal-flyttstadning-${booking.bookingNumber ?? ""}.pdf`);
  const doc = await scrive("/api/v2/documents/new", { method: "POST", body: form });
  const [first, ...rest] = (booking.name || "").trim().split(/\s+/);
  // Author (Swediana) must NOT sign: /documents/new returns the author as a
  // signing_party by default, and passing it back unchanged left started
  // documents open ("Levererat") waiting for Swediana after the customer had
  // signed. Per Scrive Document API, a non-signing party is
  // signatory_role "viewer" with is_signatory false (is_author is read-only).
  // Only the customer signs, so the document closes/seals on their signature.
  const author = {
    ...(doc.parties?.[0] ?? {}),
    signatory_role: "viewer",
    is_signatory: false,
  };
  const parties = [author, {
    signatory_role: "signing_party",
    is_signatory: true,
    delivery_method: "api", // Link delivery -> api_delivery_url after start
    authentication_method_to_sign: "se_bankid",
    authentication_method_to_view: "standard",
    sign_success_redirect_url: process.env.SCRIVE_SIGN_SUCCESS_URL || "https://swediana.se/bokning-tack?signerad=1",
    reject_redirect_url: process.env.SCRIVE_SIGN_REJECT_URL || "https://swediana.se/bokning-tack?signerad=0",
    fields: [
      { type: "name", order: 1, value: first || "", is_obligatory: true, should_be_filled_by_sender: true, placements: [] },
      { type: "name", order: 2, value: rest.join(" ") || "", is_obligatory: true, should_be_filled_by_sender: true, placements: [] },
      { type: "email", value: booking.email || "", is_obligatory: false, should_be_filled_by_sender: true, placements: [] },
      { type: "mobile", value: booking.phone || "", is_obligatory: false, should_be_filled_by_sender: true, placements: [] },
      ...(booking.personalNumber ? [{ type: "personal_number", value: booking.personalNumber.replace(/\D/g, ""), is_obligatory: false, should_be_filled_by_sender: true, placements: [] }] : []),
    ],
  }];
  const updated = await scrive(`/api/v2/documents/${doc.id}/update`, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ document: JSON.stringify({
      title: `Avtal flyttstädning #${booking.bookingNumber ?? ""} – Swediana AB`,
      lang: "sv", days_to_sign: 14,
      api_callback_url: process.env.SCRIVE_CALLBACK_URL || null, parties }) }),
  });
  const started = await scrive(`/api/v2/documents/${doc.id}/start`, { method: "POST" });
  const party = (started.parties || updated.parties || []).find((p: any) => !p.is_author && p.signatory_role === "signing_party");
  const rel = party?.api_delivery_url;
  return { documentId: String(doc.id), signingUrl: rel ? (rel.startsWith("http") ? rel : `${base()}${rel}`) : null, status: started.status };
}
export const getScriveDocument = (id: string) => scrive(`/api/v2/documents/${id}/get`);
