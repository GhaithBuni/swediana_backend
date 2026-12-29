// Contract PDF via existing puppeteer dependency (same as generateCleaningPDF)
import puppeteer from "puppeteer";
const esc = (s: any) => String(s ?? "—").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
export async function generateContractPDF(b: any): Promise<Buffer> {
  const total = b.priceDetails?.totals?.grandTotal ?? b.price ?? b.totalPrice;
  const html = `<!doctype html><html lang="sv"><meta charset="utf-8">
<style>body{font-family:Arial,sans-serif;color:#0b2239;line-height:1.55;font-size:11.5pt}h1{color:#0f766e}table{border-collapse:collapse}td{padding:5px 18px 5px 0}.note{color:#4b5563;font-size:10.5pt}</style>
<h1>Avtal – Flyttstädning</h1><p>Swediana AB, org.nr 559518-0620, Emil Sjögrens väg 16A, 741 43 Knivsta · 010-808 56 25 · info@swediana.se</p>
<table>
<tr><td><b>Bokningsnummer</b></td><td>#${esc(b.bookingNumber)}</td></tr>
<tr><td><b>Kund</b></td><td>${esc(b.name)}</td></tr>
<tr><td><b>Personnummer</b></td><td>${esc(b.personalNumber)}</td></tr>
<tr><td><b>E-post / Telefon</b></td><td>${esc(b.email)} / ${esc(b.phone)}</td></tr>
<tr><td><b>Adress</b></td><td>${esc(b.addressStreet)}</td></tr>
<tr><td><b>Datum</b></td><td>${esc(b.date ? new Date(b.date).toLocaleDateString("sv-SE") : "")} ${esc(b.time || "")}</td></tr>
${total ? `<tr><td><b>Pris efter RUT-avdrag</b></td><td>${esc(total)} kr</td></tr>` : ""}
</table>
<h2>Villkor</h2><ul>
<li>Allt ingår: fönsterputs, persienner, extra badrum/toalett, inglasad dusch, balkong, förråd och garage samt städmaterial. Extra avgift endast vid kraftig nedsmutsning, alltid godkänd av kunden i förväg.</li>
<li>Besiktningsgaranti 14 dagar från städdagen; eventuella synpunkter åtgärdas kostnadsfritt.</li>
<li>Avbokning senast 24 timmar före bokad tid utan kostnad.</li>
<li>Priset är beräknat efter RUT-avdrag. Saknas RUT-utrymme betalas priset före avdrag. Faktura skickas via e-post efter utförd städning, betalning inom 10 dagar.</li>
</ul>
<p>Genom att signera med BankID godkänner kunden bokningen och villkoren ovan.</p>
<p class="note">Swediana AB · ISO 9001 · ISO 14001 · F-skatt · Ansvarsförsäkring</p></html>`;
  const browser = await puppeteer.launch({ args: ["--no-sandbox", "--disable-setuid-sandbox"] });
  try { const page = await browser.newPage(); await page.setContent(html, { waitUntil: "networkidle0" });
    return Buffer.from(await page.pdf({ format: "A4", printBackground: true, margin: { top: "14mm", bottom: "14mm", left: "16mm", right: "16mm" } }));
  } finally { await browser.close(); }
}
