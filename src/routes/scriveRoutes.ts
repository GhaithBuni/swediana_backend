// Mount: app.use("/scrive", scriveRoutes)  (express + urlencoded body parser needed for callback)
import { Router } from "express";
import CleaningBookingModel from "../models/cleaningBooking";
import { startScriveSigning, getScriveDocument, scriveConfigured } from "../services/scriveService";
import { generateContractPDF } from "../utils/generateContractPDF";
const r = Router();
// Customer signed = a non-author party has sign_time. The document may stay
// open until Swediana (author) also signs, but the booking is confirmed as
// soon as the customer has signed with BankID.
function customerSignedAt(doc: any): Date | null {
  const party = (doc?.parties || []).find((x: any) => !x.is_author && x.sign_time);
  return party ? new Date(party.sign_time) : null;
}

export async function attachSigning(booking: any) {
  if (!scriveConfigured()) { booking.signingStatus = "pending_config"; await booking.save?.(); return null; }
  try {
    const pdf = await generateContractPDF(booking);
    const s = await startScriveSigning(booking, pdf);
    if (s) { booking.scriveDocumentId = s.documentId; booking.signingUrl = s.signingUrl; booking.signingStatus = "pending"; await booking.save?.(); }
    return s;
  } catch (e) { console.error("Scrive start failed", e); booking.signingStatus = "error"; await booking.save?.(); return null; }
}
// POST /scrive/start/:bookingId  (admin/manual retry)
r.post("/start/:bookingId", async (req, res) => {
  const b: any = await CleaningBookingModel.findById(req.params.bookingId);
  if (!b) return res.status(404).json({ message: "Bokningen hittades inte" });
  const s = await attachSigning(b);
  res.json({ signingStatus: b.signingStatus, signingUrl: s?.signingUrl ?? b.signingUrl ?? null, status: b.status });
});
// POST /scrive/callback  (Scrive: document_id, document_json, document_signed_and_sealed)
r.post("/callback", async (req, res) => {
  try {
    const doc = typeof req.body.document_json === "string" ? JSON.parse(req.body.document_json) : req.body.document_json;
    const id = String(req.body.document_id || doc?.id || "");
    const b: any = await CleaningBookingModel.findOne({ scriveDocumentId: id });
    if (b && doc?.status) {
      const signedAt = customerSignedAt(doc);
      if (doc.status === "closed" || signedAt) {
        b.signingStatus = "signed";
        if (b.status !== "cancelled") b.status = "confirmed";
        b.signedAt = signedAt || new Date();
      } else {
        b.signingStatus = doc.status;
      }
      await b.save();
    }
  } catch (e) { console.error("Scrive callback", e); }
  res.status(200).send("ok"); // always 2xx, else Scrive retries x10
});
// GET /scrive/status/:bookingId  (polling fallback)
r.get("/status/:bookingId", async (req, res) => {
  const b: any = await CleaningBookingModel.findById(req.params.bookingId);
  if (!b) return res.status(404).json({ message: "Bokningen hittades inte" });
  if (b.scriveDocumentId && b.signingStatus === "pending" && scriveConfigured()) {
    try { const doc = await getScriveDocument(b.scriveDocumentId);
      const signedAt = customerSignedAt(doc);
      if (doc.status === "closed" || signedAt) { b.signingStatus = "signed"; if (b.status !== "cancelled") b.status = "confirmed"; b.signedAt = signedAt || new Date(); await b.save(); }
      else if (doc.status) { b.signingStatus = doc.status; await b.save(); }
    } catch {}
  }
  res.json({ signingStatus: b.signingStatus ?? null, signingUrl: b.signingUrl ?? null, status: b.status });
});
export default r;
