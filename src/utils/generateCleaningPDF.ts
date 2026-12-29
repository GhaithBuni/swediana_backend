// Contract PDF generated with pure Node.js — no Chrome/Puppeteer required.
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
  const total = b.priceDetails?.totals?.grandTotal ?? b.price ?? b.totalPrice;
  const msg = String(b.message || "");
  const timeMatch = msg.match(/Önskad tid:\s*([^|]+)/i);
  const timeText = b.time || (timeMatch ? timeMatch[1].trim() : "");
  let dateText = "";
  if (b.date) { const d=new Date(b.date); dateText=Number.isNaN(d.getTime())?String(b.date):d.toLocaleDateString("sv-SE",{weekday:"long",year:"numeric",month:"long",day:"numeric"}); }
  const lines: PdfLine[] = [];
  const addWrapped=(text:string,opts:Omit<PdfLine,"text">&{maxWidth?:number})=>{const{maxWidth=CONTENT_WIDTH-(opts.x-MARGIN_X),...o}=opts;wrap(text,opts.size,maxWidth,opts.bold).forEach((p,i)=>lines.push({...o,text:p,spaceBefore:i===0?opts.spaceBefore:0}));};
  const heading=(t:string)=>addWrapped(t,{x:MARGIN_X,size:14,bold:true,color:NAVY,spaceBefore:18});
  const bullet=(t:string)=>{wrap(t,11,CONTENT_WIDTH-16).forEach((p,i)=>lines.push({text:i===0?`•  ${p}`:p,x:i===0?MARGIN_X:MARGIN_X+16,size:11,color:NAVY,spaceBefore:i===0?5:0}));};
  addWrapped("Bokningsbekräftelse – Flyttstädning",{x:MARGIN_X,size:20,bold:true,color:TEAL});
  addWrapped("Swediana AB, org.nr 559518-0620, Emil Sjögrens väg 16A, 741 43 Knivsta · 010-808 56 25 · info@swediana.se",{x:MARGIN_X,size:10,color:NAVY,spaceBefore:8});
  const rows:Array<[string,string]>=[["Bokningsnummer",`#${value(b.bookingNumber)}`],["Kund",value(b.name)],["E-post / Telefon",`${value(b.email)} / ${value(b.phone)}`],["Adress",value(b.addressStreet)],["Datum",dateText||"—"],["Tid",timeText||"—"],["Objektsstorlek",b.size?`${b.size} m²`:"—"]];
  if(total){const rut=/Pris med RUT/i.test(msg); if(rut){rows.push(["Pris före RUT-avdrag",`${total*2} kr`],["RUT-avdrag (50 %)",`-${total} kr`]);} rows.push(["Att betala",`${total} kr`]);}
  const valueX=MARGIN_X+165;
  rows.forEach(([label,val],ri)=>{wrap(val,11,PAGE_WIDTH-MARGIN_X-valueX).forEach((p,i)=>{if(i===0){lines.push({text:label,x:MARGIN_X,size:11,bold:true,color:NAVY,spaceBefore:ri===0?18:7});lines.push({text:p,x:valueX,size:11,color:NAVY,spaceBefore:-(11*1.35)});}else lines.push({text:p,x:valueX,size:11,color:NAVY});});});
  heading("Allt ingår – inga tillval");
  ["Fönsterputs och städmaterial ingår.","Persienner, extra badrum/toalett och inglasad duschhörna ingår.","Balkong, förråd och garage ingår.","Tvättmaskin, torktumlare och badrumsglas städas.","Extra avgift endast vid kraftig nedsmutsning, alltid godkänd av dig i förväg."].forEach(bullet);
  heading("Checklista – flyttstädning");
  ["Alla rum: dammsugning, våttorkning av golv och lister, damning av väggar/tak, dörrar, element, garderober in- och utvändigt, strömbrytare och fasta lampor.","Kök: spis, ugn och fläkt in- och utvändigt, kyl/frys in- och utvändigt, skåp och lådor in- och utvändigt, bänkskivor, diskho och kaklade ytor.","Badrum/toalett: kakel, fogar och klinkers, speglar, toalett, handfat, badkar/dusch avkalkas, golvbrunn rensas, ventiler rengörs.","Fönster putsas in- och utvändigt där det är åtkomligt."].forEach(bullet);
  heading("Garanti, avbokning och betalning");
  ["Besiktningsgaranti 14 dagar från städdagen – synpunkter åtgärdas kostnadsfritt.","Avbokning senast 24 timmar före bokad tid utan kostnad: ring 010-808 56 25 eller svara på bekräftelsemejlet.","Faktura skickas via e-post efter utförd städning, betalning inom 10 dagar. Vi ansöker om RUT-avdraget hos Skatteverket.","Förberedelse: bostaden bör vara tömd på möbler och personliga föremål; kyl/frys tömda och avfrostade."].forEach(bullet);
  addWrapped("Swediana AB · ISO 9001 · ISO 14001 · F-skatt · Ansvarsförsäkring · ID06",{x:MARGIN_X,size:10,color:GRAY,spaceBefore:16});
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

export async function generateCleaningPDF(b: any = {}): Promise<Buffer> {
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
