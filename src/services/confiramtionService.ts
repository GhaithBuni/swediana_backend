import ByggBookingModel from "../models/byggBooking";
import CleaningBookingModel from "../models/cleaningBooking";
import { Resend } from "resend";
import { generateCleaningPDF } from "../utils/generateCleaningPDF";
import { generateContractPDF } from "../utils/generateContractPDF";

const resend = new Resend(process.env.RESEND_API_KEY);
interface ConfirmationEmailData { id: string; }
const SEK = (n: number) => new Intl.NumberFormat("sv-SE",{style:"currency",currency:"SEK",maximumFractionDigits:0}).format(n);
const formatDateSE = (d: string|Date) => new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Stockholm",weekday:"long",year:"numeric",month:"long",day:"numeric"}).format(new Date(d));
const esc = (v:any)=>String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");

export function desiredTime(booking:any): string {
  if (booking.time) return String(booking.time);
  const m = String(booking.message||"").match(/Önskad tid:\s*([^|]+)/i);
  return m ? m[1].trim() : "Flexibel – vi bekräftar tiden";
}

function buildEmailHtml(booking:any, hasPdf:boolean, serviceLabel="Flyttstäd") {
  const totals = booking.priceDetails?.totals ?? {base:0,extras:0,grandTotal:0};
  const total = totals.grandTotal || totals.base || 0;
  const withRut = /Pris med RUT/i.test(String(booking.message||"")) || serviceLabel==="Flyttstäd";
  const timeLabel = desiredTime(booking);
  const row=(l:string,v:any)=>`<tr><td style="padding:7px 0;font-size:14px;color:#6b7280;">${l}</td><td style="padding:7px 0;font-size:14px;color:#0b2239;text-align:right;font-weight:600;">${esc(v||"—")}</td></tr>`;
  const priceRows = withRut && total ? `
    <tr><td style="padding:7px 0;font-size:14px;">Pris före RUT-avdrag</td><td style="padding:7px 0;font-size:14px;text-align:right;">${SEK(total*2)}</td></tr>
    <tr><td style="padding:7px 0;font-size:14px;color:#0f766e;">RUT-avdrag (50&nbsp;%)</td><td style="padding:7px 0;font-size:14px;text-align:right;color:#0f766e;">−${SEK(total)}</td></tr>
    <tr><td style="padding:7px 0;font-size:14px;">Tillval (allt ingår)</td><td style="padding:7px 0;font-size:14px;text-align:right;">${SEK(totals.extras||0)}</td></tr>`
  : `<tr><td style="padding:7px 0;font-size:14px;">Tillval (allt ingår)</td><td style="padding:7px 0;font-size:14px;text-align:right;">${SEK(totals.extras||0)}</td></tr>`;
  return `<!doctype html><html lang="sv"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Bokningsbekräftelse #${esc(booking.bookingNumber)}</title></head>
<body style="margin:0;background:#f3f6f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f6f6;padding:20px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 2px 10px rgba(11,34,57,.08);">
<tr><td style="background:#0f766e;padding:26px 28px;color:#fff;">
<div style="font-size:26px;font-weight:800;letter-spacing:.2px;">Swediana</div>
<div style="font-size:13px;opacity:.92;margin-top:2px;">Din pålitliga städfirma · Uppsala · Stockholm · Knivsta</div>
<h1 style="margin:18px 0 4px;font-size:23px;">Bokningsbekräftelse</h1>
<p style="margin:0;font-size:14px;opacity:.95;">Bokningsnummer <strong>#${esc(booking.bookingNumber)}</strong></p></td></tr>
<tr><td style="padding:24px 28px 8px;">
<p style="margin:0 0 18px;font-size:15px;color:#0b2239;line-height:1.55;">Hej ${esc(booking.name?.trim()||"kund")},<br/>Tack för din bokning! Här är din sammanfattning.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="vertical-align:top;padding:0 0 14px;"><h3 style="margin:0 0 6px;font-size:14px;color:#0f766e;">Uppgifter</h3>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${row("Namn",booking.name)}${row("E-post",booking.email)}${row("Telefon",booking.phone)}${row("Adress",booking.addressStreet)}</table></td></tr>
<tr><td style="vertical-align:top;padding:0 0 14px;"><h3 style="margin:0 0 6px;font-size:14px;color:#0f766e;">Bokning</h3>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${row("Tjänst",serviceLabel)}${row("Datum",formatDateSE(booking.date))}${row("Tid",timeLabel)}${row("Objektsstorlek",booking.size?booking.size+" m²":"—")}</table></td></tr></table>
${hasPdf?`<div style="margin:6px 0 16px;padding:13px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:10px;text-align:center;font-size:13px;color:#065f46;">📎 <strong>${serviceLabel==="Flyttstäd"?"Avtalsvillkor för flyttstädning finns bifogade som PDF":"Bokningsbekräftelse finns bifogad som PDF"}</strong></div>`:""}
</td></tr>
<tr><td style="padding:18px 28px;background:#0b2239;color:#fff;">
<h3 style="margin:0 0 8px;font-size:16px;">Prisdetaljer</h3>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="color:#fff;">${priceRows}
<tr><td colspan="2" style="border-top:1px solid #33506e;height:8px;"></td></tr>
<tr><td style="padding:8px 0;font-size:17px;font-weight:800;">Att betala${withRut?" (efter RUT)":""}</td><td style="padding:8px 0;font-size:17px;font-weight:800;text-align:right;">${SEK(total)}</td></tr></table></td></tr>
<tr><td style="padding:20px 28px 24px;font-size:13px;color:#4b5563;line-height:1.65;">
<p style="margin:0 0 10px;"><strong style="color:#0b2239;">Allt ingår:</strong> fönsterputs, städmaterial, persienner, extra badrum/toalett, inglasad duschhörna samt balkong, förråd och garage – inga tillval. Eventuella tillägg godkänns alltid av dig i förväg.</p>
<p style="margin:0 0 10px;"><strong style="color:#0b2239;">14 dagars besiktningsgaranti.</strong> Av- och ombokning utan kostnad senast 24 timmar före bokad tid (se bifogade avtalsvillkor).</p>
<p style="margin:0 0 10px;">Frågor eller ändring? Ring <a href="tel:+46108085625" style="color:#0f766e;font-weight:700;">010-808 56 25</a> eller svara på detta mejl.</p>
<p style="margin:0;font-size:12px;color:#9ca3af;">Priset efter RUT förutsätter RUT-utrymme och Skatteverkets villkor. Bokad: ${new Intl.DateTimeFormat("sv-SE",{dateStyle:"medium",timeStyle:"short",timeZone:"Europe/Stockholm"}).format(new Date(booking.createdAt))}</p>
</td></tr></table>
<p style="font-size:12px;color:#9ca3af;margin:14px 0 0;">© ${new Date().getFullYear()} Swediana AB · Emil Sjögrens väg 16A, 741 43 Knivsta</p>
</td></tr></table></body></html>`;
}

async function send(booking:any, serviceLabel:string) {
  if (!process.env.RESEND_API_KEY) return {success:false,message:"Email configuration missing",statusCode:500,status:booking.status??null};
  let pdfBuffer: Buffer|null = null;
  try { pdfBuffer = serviceLabel==="Flyttstäd" ? await generateContractPDF(booking) : await generateCleaningPDF(booking); } catch(e){ console.warn("Confirmation PDF generation failed, sending without attachment:",e); }
  const html = buildEmailHtml(booking, Boolean(pdfBuffer), serviceLabel);
  const subject = `Bokningsbekräftelse #${booking.bookingNumber} – ${serviceLabel} ${formatDateSE(booking.date)}, ${desiredTime(booking)}`;
  const fromEmail = process.env.FROM_EMAIL || "onboarding@resend.dev";
  const {data,error} = await resend.emails.send({from:`Swediana <${fromEmail}>`,to:booking.email,subject,html,
    ...(pdfBuffer?{attachments:[{filename: serviceLabel==="Flyttstäd" ? "Avtalsvillkor-flyttstädning.pdf" : "Bokningsbekräftelse-byggstadning.pdf",content:pdfBuffer}]}:{})});
  if (error) return {success:false,message:`Failed to send confirmation email: ${error.message||error.name||"Resend error"}`,statusCode:500,status:booking.status??null};
  console.log(`✅ Confirmation email sent to ${booking.email} (${data?.id}) pdf=${Boolean(pdfBuffer)}`);
  // Confirmation sent -> booking is confirmed (never override a cancellation)
  if (!booking.status || booking.status === "pending") {
    booking.status = "confirmed";
    try { await booking.save(); } catch (e) { console.error("Could not save confirmed status", e); }
  }
  return {success:true,message:"Email sent successfully",statusCode:200,status:booking.status};
}

export const sendConfirmationEmailCleaning = async ({id}:ConfirmationEmailData) => {
  try { const b=await CleaningBookingModel.findById(id); if(!b) return {success:false,message:"Booking not found",statusCode:404,status:null}; return await send(b,"Flyttstäd"); }
  catch(err){ console.error(err); return {success:false,message:`Failed to send confirmation email: ${err instanceof Error?err.message:String(err)}`,statusCode:500,status:null}; }
};
export const sendConfirmationEmailBygg = async ({id}:ConfirmationEmailData) => {
  try { const b=await ByggBookingModel.findById(id); if(!b) return {success:false,message:"Booking not found",statusCode:404,status:null}; return await send(b,"Byggstäd"); }
  catch(err){ console.error(err); return {success:false,message:`Failed to send confirmation email: ${err instanceof Error?err.message:String(err)}`,statusCode:500,status:null}; }
};
