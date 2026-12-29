// Mount: app.use("/scrive", scriveRoutes)  (express + urlencoded body parser needed for callback)
import { Router } from "express";
import CleaningBookingModel from "../models/cleaningBooking";
import { startScriveSigning, getScriveDocument, scriveConfigured } from "../services/scriveService";
import { generateContractPDF } from "../utils/generateContractPDF";
const r = Router();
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
  res.json({ signingStatus: b.signingStatus, signingUrl: s?.signingUrl ?? b.signingUrl ?? null });
});
// POST /scrive/callback  (Scrive: document_id, document_json, document_signed_and_sealed)
r.post("/callback", async (req, res) => {
  try {
    const doc = typeof req.body.document_json === "string" ? JSON.parse(req.body.document_json) : req.body.document_json;
    const id = String(req.body.document_id || doc?.id || "");
    const b: any = await CleaningBookingModel.findOne({ scriveDocumentId: id });
    if (b && doc?.status) {
      b.signingStatus = doc.status === "closed" ? "signed" : doc.status;
      if (doc.status === "closed") { b.status = "confirmed"; b.signedAt = new Date(); }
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
      if (doc.status === "closed") { b.signingStatus = "signed"; b.status = "confirmed"; b.signedAt = new Date(); await b.save(); }
      else if (doc.status) { b.signingStatus = doc.status; await b.save(); }
    } catch {}
  }
  res.json({ signingStatus: b.signingStatus ?? null, signingUrl: b.signingUrl ?? null, status: b.status });
});
export default r;
