// Contract PDF (Swediana Scrive flyttstadning terms, adapted) - pure Node.js — no Chrome/Puppeteer required.
// Render does not provide a Puppeteer Chrome binary, so this builds a small,
// valid PDF 1.4 document by hand using the built-in Helvetica fonts and
// WinAnsiEncoding (which covers Swedish å/ä/ö and common punctuation).

type PdfLine = {
  text: string;
  x: number;
  size: number;
  bold?: boolean;
  color?: [number, number, number];
  spaceBefore?: number;
};

const PAGE_WIDTH = 595.28; // A4, points
const PAGE_HEIGHT = 841.89;
const MARGIN_X = 50;
const TOP_Y = PAGE_HEIGHT - 56;
const BOTTOM_Y = 52;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

const NAVY: [number, number, number] = [0.043, 0.133, 0.224]; // #0b2239
const TEAL: [number, number, number] = [0.059, 0.463, 0.431]; // #0f766e
const GRAY: [number, number, number] = [0.294, 0.333, 0.388]; // #4b5563

const value = (v: any): string => {
  if (v === undefined || v === null || v === "") return "—";
  return String(v);
};

// Characters outside Latin-1 that exist in WinAnsiEncoding (CP1252).
const WIN_ANSI_EXTRA: Record<string, number> = {
  "€": 0x80,
  "‚": 0x82,
  "„": 0x84,
  "…": 0x85,
  "†": 0x86,
  "‡": 0x87,
  "‰": 0x89,
  "‹": 0x8b,
  "‘": 0x91,
  "’": 0x92,
  "“": 0x93,
  "”": 0x94,
  "•": 0x95,
  "–": 0x96,
  "—": 0x97,
  "™": 0x99,
  "›": 0x9b,
};

/** Encode a JS string as an escaped PDF literal string in WinAnsi. */
function pdfString(text: string): string {
  let out = "(";
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0x3f;
    let byte: number;
    if (code >= 0x20 && code <= 0x7e) byte = code;
    else if (code >= 0xa0 && code <= 0xff) byte = code; // å ä ö Å Ä Ö é ü … in WinAnsi
    else if (WIN_ANSI_EXTRA[ch] !== undefined) byte = WIN_ANSI_EXTRA[ch];
    else byte = 0x3f; // "?" for anything WinAnsi cannot represent

    if (byte === 0x28 || byte === 0x29 || byte === 0x5c) {
      out += "\\" + String.fromCharCode(byte); // escape ( ) \
    } else if (byte < 0x20 || byte > 0x7e) {
      out += "\\" + byte.toString(8).padStart(3, "0"); // octal escape
    } else {
      out += String.fromCharCode(byte);
    }
  }
  return out + ")";
}

/** Rough Helvetica text width estimate, good enough for line wrapping. */
function textWidth(text: string, size: number, bold = false): number {
  let width = 0;
  for (const ch of text) {
    if (ch === " ") width += 0.278;
    else if ("iljtf.,:;|'!".includes(ch)) width += 0.28;
    else if ("mwMW".includes(ch)) width += 0.889;
    else if (ch >= "A" && ch <= "Z") width += 0.667;
    else if (ch >= "0" && ch <= "9") width += 0.556;
    else width += 0.5;
  }
  return width * size * (bold ? 1.03 : 1);
}

function wrap(text: string, size: number, maxWidth: number, bold = false): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && textWidth(candidate, size, bold) > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function buildLines(b: any): PdfLine[] {
  // Structure and terms follow Swediana's own Scrive "flyttstädning"
  // contract, adapted to current policy: allt ingår (no paid tillval),
  // 14 dagars besiktningsgaranti, and the booking's current price fields.
  const totals = b.priceDetails?.totals ?? {};
  const total = totals.grandTotal ?? b.price ?? b.totalPrice;
  const msg = String(b.message || "");
  const withRut = /Pris med RUT/i.test(msg);
  const timeMatch = msg.match(/Önskad tid:\s*([^|]+)/i);
  const timeText = b.time || (timeMatch ? timeMatch[1].trim() : "");
  const postcode = b.address?.postcode || (msg.match(/Postnummer\/ort:\s*([^|]+)/i)?.[1]?.trim() ?? "");
  const sek = (n: any) =>
    `${Number(n || 0).toLocaleString("sv-SE", { maximumFractionDigits: 0 })} kr`;
  let dateText = "";
  if (b.date) {
    const d = new Date(b.date);
    dateText = Number.isNaN(d.getTime())
      ? String(b.date)
      : d.toLocaleDateString("sv-SE", {
          weekday: "long",
          year: "numeric",
          month: "long",
          day: "numeric",
        });
  }

  const lines: PdfLine[] = [];
  const addWrapped = (
    text: string,
    opts: Omit<PdfLine, "text"> & { maxWidth?: number }
  ) => {
    const { maxWidth = CONTENT_WIDTH - (opts.x - MARGIN_X), ...lineOpts } = opts;
    wrap(text, opts.size, maxWidth, opts.bold).forEach((part, i) =>
      lines.push({ ...lineOpts, text: part, spaceBefore: i === 0 ? opts.spaceBefore : 0 })
    );
  };
  const heading = (t: string) =>
    addWrapped(t, { x: MARGIN_X, size: 14, bold: true, color: NAVY, spaceBefore: 18 });
  const subheading = (t: string) =>
    addWrapped(t, { x: MARGIN_X, size: 12, bold: true, color: TEAL, spaceBefore: 12 });
  const para = (t: string) =>
    addWrapped(t, { x: MARGIN_X, size: 10.5, color: NAVY, spaceBefore: 6 });
  const bullet = (t: string) => {
    wrap(t, 10.5, CONTENT_WIDTH - 16).forEach((part, i) =>
      lines.push({
        text: i === 0 ? `•  ${part}` : part,
        x: i === 0 ? MARGIN_X : MARGIN_X + 16,
        size: 10.5,
        color: NAVY,
        spaceBefore: i === 0 ? 4 : 0,
      })
    );
  };
  const bullets = (items: string[]) => items.forEach(bullet);

  addWrapped("Avtalsvillkor för Flyttstädning", {
    x: MARGIN_X,
    size: 20,
    bold: true,
    color: TEAL,
  });
  addWrapped(
    "Swediana AB, org.nr 559518-0620, Emil Sjögrens väg 16A, 741 43 Knivsta · 010-808 56 25 · info@swediana.se",
    { x: MARGIN_X, size: 10, color: NAVY, spaceBefore: 8 }
  );

  const rows: Array<[string, string]> = [
    ["Bokningsnummer", `#${value(b.bookingNumber)}`],
    ["Kund", value(b.name)],
    ["Personnummer", value(b.personalNumber)],
    ["E-post / Telefon", `${value(b.email)} / ${value(b.phone)}`],
    ["Adress", [b.addressStreet, postcode].filter(Boolean).join(", ") || "—"],
    ["Datum", dateText || "—"],
    ["Tid", timeText || "—"],
    ["Objektsstorlek", b.size ? `${b.size} m²` : "—"],
  ];
  const valueX = MARGIN_X + 165;
  rows.forEach(([label, val], rowIndex) => {
    wrap(val, 11, PAGE_WIDTH - MARGIN_X - valueX).forEach((part, i) => {
      if (i === 0) {
        lines.push({
          text: label,
          x: MARGIN_X,
          size: 11,
          bold: true,
          color: NAVY,
          spaceBefore: rowIndex === 0 ? 18 : 7,
        });
        lines.push({ text: part, x: valueX, size: 11, color: NAVY, spaceBefore: -(11 * 1.35) });
      } else {
        lines.push({ text: part, x: valueX, size: 11, color: NAVY });
      }
    });
  });

  heading("Prisdetaljer");
  if (total) {
    if (withRut) {
      bullet(`Flyttstädning före RUT-avdrag: ${sek(Number(total) * 2)}`);
      bullet(`RUT-avdrag (50 %): -${sek(total)}`);
    }
    bullet(`Grundpris: ${sek(totals.base ?? total)}`);
    bullet("Tillval (allt ingår): 0 kr");
    if (totals.discount) bullet(`Rabatt: -${sek(totals.discount)}`);
    bullet(`Att betala${withRut ? " efter RUT-avdrag" : ""}: ${sek(total)}`);
  } else {
    para("Pris enligt bokningsbekräftelsen.");
  }
  para(
    "Allt ingår – inga betalda tillval. Persienner, extra badrum/toalett, inglasad duschhörna, insidan av vitvaror samt balkong, förråd och garage ingår i priset. Extra avgift endast om bostaden är mycket smutsig och kräver mer än vanlig flyttstädning, alltid godkänd av kunden i förväg."
  );

  heading("Ingår i Flyttstädning");
  subheading("Alla rum");
  bullets([
    "Alla fria ytor ska dammsugas och torkas rent.",
    "Damning av väggar och tak.",
    "Golv och golvlister.",
    "Dörrar och trösklar.",
    "Fönsterkarmar.",
    "Fönsterputsning, inklusive persienner.",
    "Utrymmen mellan elementen.",
    "Garderober rengörs på utsidan och insidan.",
    "Strömbrytare, fasta lampor och andra fasta prylar.",
    "Balkong, förråd och garage rengörs.",
    "Städmaterial ingår.",
  ]);

  subheading("Köket");
  bullets([
    "Spisen rengörs ut- och invändigt.",
    "Köksfläkt rengörs in- och utvändigt.",
    "Golv- och väggytor bakom spisen rengörs.",
    "Skåp över kyl och frys rengörs ut- och invändigt.",
    "Utrymmen under kyl och frys rengörs.",
    "Kyl, sval och frys rengörs in- och utvändigt.",
    "Målade väggar avfläckas.",
    "Kaklade ytor rengörs.",
    "Utrymmen mellan vägg och element rengörs.",
    "Snickerier våttorkas.",
    "Bänkskivor.",
    "Skärbrädor på över- och undersida.",
    "Skafferi våttorkas på ut- och insida.",
    "Alla köksskåp våttorkas på ut- och insida.",
    "Ytan ovanpå väggskåpen i köket våttorkas.",
    "Lampskärmar och kåpor till armaturer rengörs.",
    "Diskhoar och avloppsventiler i diskho rengörs.",
    "Insidan av vitvaror rengörs.",
  ]);

  subheading("Badrum/Toalett");
  bullets([
    "Kakel, fogar och klinkers putsas.",
    "Badrumsskåp rengörs in- och utvändigt.",
    "Alla speglar putsas.",
    "Toalettstol och lock rengörs på in- och utsida.",
    "Handfat rengörs på in- och utsida.",
    "Badkar/duschväggar rengörs och avkalkas, inklusive glas i duschhörna.",
    "Golvet under badkar.",
    "Kaklade ytor rengörs.",
    "Målade väggar våttorkas eller dammtorkas.",
    "Tvättmaskin, torktumlare och torkskåp rengörs in- och utvändigt.",
    "Rensning av golvbrunn.",
    "Luftventiler och galler rengörs.",
    "Extra badrum och extra toalett ingår.",
  ]);

  heading("Förberedelser inför städningen");
  bullets([
    "Bostaden bör vara fri från möbler så att vi får tillgång till alla ytor.",
    "Frosta och stäng av frys/kyl.",
    "Om du önskar städning bakom frys/kyl, vänligen dra dem från väggen.",
    "Rensa ugnsplåtarna och vattenlåsen under handfat och diskho.",
  ]);

  heading("Av- och ombokning");
  para(
    "Du kan av- eller omboka din tid utan att bli debiterad senast 24 timmar innan städningen."
  );

  heading("Nycklar");
  para(
    "Om ni inte har möjlighet att vara hemma vid städningen, ring oss några dagar innan den bokade tiden så kommer vi förbi och hämtar en nyckel. Efter städning lämnar vi nycklarna i din brevlåda. Önskar du att vi lämnar nycklarna till din hyresvärd, kan du kontakta oss så löser vi det mot en kostnad på 200 kr efter RUT-avdrag."
  );

  heading("Ingår ej i flyttstädning och kan ej beställas");
  bullets([
    "Rengöring av ugnsplåtar.",
    "Fläckar på väggarna.",
    "Fläckar på badrumsgolv på grund av ej avkalkning under längre tid och som behöver speciell sanering.",
  ]);

  heading("Rätt att avbryta arbetet");
  para(
    "Vi förbehåller oss rätten att avbryta arbetet om kunden inte har flyttat helt eller delvis. I sådana fall debiteras kunden för hela beloppet för flyttstädningen."
  );
  para(
    "Om bostaden är misskött och kräver mer än vanlig flyttstädning, kontaktar vi kunden direkt innan vi påbörjar arbetet för att ge ett förslag på extra tid och kostnad. Kunden behöver vara tillgänglig på telefon under dagen."
  );

  heading("Betalning");
  para(
    "Efter avslutad städning är det dags för betalning. Våra priser är beräknade med RUT-avdraget och moms. Ni kommer att erhålla en faktura via e-post, och vi ansöker om RUT-avdraget hos Skatteverket. Ni har 10 dagar på er att betala fakturan. Saknas RUT-utrymme eller uppfylls inte Skatteverkets villkor betalas priset före avdrag."
  );

  heading("Kvalitetsgaranti");
  para(
    "Vi är stolta över vårt arbete och erbjuder kvalitetsgaranti på vår flyttstädning. Vi lämnar en checklista på diskbänken med information om vår garanti till kommande hyresgäst. Om det skulle uppstå några klagomål angående städningen, kan de kontakta oss direkt."
  );

  subheading("Villkor för städgaranti");
  bullets([
    "Du har upp till 14 dagars besiktningsgaranti från dagen vi städar.",
    "Lägenheten ska inte användas efter städning.",
    "Från dagen kommande hyresgäst flyttar in, har de 3 dagar på sig att komma med klagomål, inom garantitiden.",
    "Bor du utanför Uppsala är det ditt ansvar att kontrollera vår städning innan vi lämnar bostaden. Om ni har anmärkningar på städningen efteråt tillkommer en bilavgift på 500 kr för återstädning.",
  ]);
  para(
    "Det är ditt ansvar som kund att informera hyresvärden om vår garanti på städning och att vi återstädar om det behövs."
  );
  para("Det är ditt ansvar att kontakta oss i god tid ifall hyresvärden inte godkänner städningen.");
  para(
    "Om du har bokat flyttstädning några dagar innan ditt kontrakt upphör och din hyresvärd inte hinner besikta städningen, är det ditt ansvar att se till att hyresvärden godkänner att den kommande hyresgästen kontaktar oss för omstädning (de flesta hyresvärdar godkänner det, men inte alla). Om hyresvärden inte godkänner detta, är det ditt ansvar att besikta vår städning och framföra eventuella klagomål innan ditt hyreskontrakt upphör."
  );
  para(
    "Om vi inte får klagomål från din hyresvärd eller från dig, och hyresvärden väljer att anlita en städfirma de har avtal med och debiterar dig för kostnaden, står vi inte för den kostnaden. Med andra ord, vi behöver bli kontaktade för att åtgärda anmärkningar."
  );

  addWrapped(
    "Genom att signera med BankID godkänner kunden bokningen och avtalsvillkoren ovan.",
    { x: MARGIN_X, size: 11, bold: true, color: NAVY, spaceBefore: 18 }
  );
  addWrapped("Swediana AB · ISO 9001 · ISO 14001 · F-skatt · Ansvarsförsäkring · ID06", {
    x: MARGIN_X,
    size: 10,
    color: GRAY,
    spaceBefore: 12,
  });

  return lines;
}


/** Split lines into pages and render each page's content stream. */
function renderPages(lines: PdfLine[]): string[] {
  const pages: string[] = [];
  let ops: string[] = [];
  let y = TOP_Y;

  const flush = () => {
    pages.push(ops.join("\n"));
    ops = [];
    y = TOP_Y;
  };

  for (const line of lines) {
    const lineHeight = line.size * 1.35;
    const advance = lineHeight + (line.spaceBefore ?? 0);
    if (y - advance < BOTTOM_Y && ops.length > 0) flush();
    y -= advance;
    const [r, g, bl] = line.color ?? NAVY;
    ops.push(
      `BT /${line.bold ? "F2" : "F1"} ${line.size} Tf ${r} ${g} ${bl} rg ` +
        `${line.x.toFixed(2)} ${y.toFixed(2)} Td ${pdfString(line.text)} Tj ET`
    );
  }
  flush();
  return pages;
}

export async function generateContractPDF(b: any): Promise<Buffer> {
  const pageStreams = renderPages(buildLines(b ?? {}));

  // Object layout:
  // 1 = Catalog, 2 = Pages, 3 = Helvetica, 4 = Helvetica-Bold,
  // then per page: Page object + Contents object.
  const objects: Buffer[] = [];
  const pageObjectIds = pageStreams.map((_, i) => 5 + i * 2);

  objects[1] = Buffer.from("<< /Type /Catalog /Pages 2 0 R >>", "ascii");
  objects[2] = Buffer.from(
    `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(" ")}] ` +
      `/Count ${pageObjectIds.length} >>`,
    "ascii"
  );
  objects[3] = Buffer.from(
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "ascii"
  );
  objects[4] = Buffer.from(
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    "ascii"
  );

  pageStreams.forEach((stream, i) => {
    const pageId = pageObjectIds[i];
    const contentId = pageId + 1;
    const streamBytes = Buffer.from(stream, "ascii");
    objects[pageId] = Buffer.from(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
        `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`,
      "ascii"
    );
    objects[contentId] = Buffer.concat([
      Buffer.from(`<< /Length ${streamBytes.length} >>\nstream\n`, "ascii"),
      streamBytes,
      Buffer.from("\nendstream", "ascii"),
    ]);
  });

  const chunks: Buffer[] = [Buffer.from("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n", "latin1")];
  const offsets: number[] = [0];
  let length = chunks[0].length;

  for (let id = 1; id < objects.length; id++) {
    offsets[id] = length;
    const chunk = Buffer.concat([
      Buffer.from(`${id} 0 obj\n`, "ascii"),
      objects[id],
      Buffer.from("\nendobj\n", "ascii"),
    ]);
    chunks.push(chunk);
    length += chunk.length;
  }

  const xrefStart = length;
  let xref = `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) {
    xref += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  }
  xref +=
    `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\n` +
    `startxref\n${xrefStart}\n%%EOF\n`;
  chunks.push(Buffer.from(xref, "ascii"));

  return Buffer.concat(chunks);
}
