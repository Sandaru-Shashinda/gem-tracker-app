/**
 * The document a custom card report is drawn from.
 *
 * The standard small card in SmallReportPreview reads straight off the gem: which rows
 * it prints, what they are called and the order they come in are all fixed, because
 * every certificate issued from it has to look the same as the last one. A custom card
 * is the opposite job — a one-off where the lab decides what the card says — so it
 * cannot render from a gem at all. It renders from this: a plain document of labels and
 * strings that somebody has already had the chance to rewrite.
 *
 * {@link buildCustomSmallReport} is the bridge between the two. It lays the gem out into
 * that document exactly as the standard card would have printed it, so a custom card
 * opens on the real certificate rather than on an empty form, and every edit from there
 * is a deliberate departure from it.
 */
import type { Gem } from "./types"
import { SIGNATORY_ROLE } from "./report-signature"
import { clarityKey, isEmeraldStone } from "./clarity"
import { normalizeTreatments, treatmentStatement, type TreatmentValues } from "./treatments"

export interface CustomReportRow {
  /** Stable across edits and reorders, so React keeps the right editor with the right row. */
  id: string
  label: string
  value: string
  /** This row's own type size in px. Absent, the row prints at its block's size. */
  fontSize?: number
}

/**
 * Where a custom report departs from its template's geometry, rather than its words.
 *
 * Every custom document carries the same set, so one panel in each builder can drive it.
 * Each starts at the value that leaves the template exactly as it was — scale 1, offset
 * 0, no font size overridden — so a report nobody has adjusted is pixel for pixel the
 * standard one.
 */
export interface CustomLayout {
  /** The scanned signature: a multiple of its template size, and a nudge in px. */
  signatureScale: number
  signatureX: number
  signatureY: number
  /** The gem image's frame, as a multiple of its template size. */
  imageBoxScale: number
  /**
   * The photo inside the frame, as a multiple of the size it would otherwise print at.
   * At anything but 1 the stone is no longer drawn at its measured size.
   */
  imageScale: number
  /** The drop shadow under the gem: multiples of its template width and height. 0 removes it. */
  shadowWidthScale: number
  shadowHeightScale: number
  /** Type size in px per element, keyed by the card's font fields. Absent keys print as the template does. */
  fontSizes: Record<string, number>
}

/** A row with its own type size set, or cleared back to its block's with undefined. */
export function withRowSize(row: CustomReportRow, size: number | undefined): CustomReportRow {
  const next = { ...row }
  if (size === undefined) delete next.fontSize
  else next.fontSize = size
  return next
}

/** Just the layout of a document — what a reset of its wording leaves alone. */
export function pickLayout(d: CustomLayout): CustomLayout {
  return {
    signatureScale: d.signatureScale,
    signatureX: d.signatureX,
    signatureY: d.signatureY,
    imageBoxScale: d.imageBoxScale,
    imageScale: d.imageScale,
    shadowWidthScale: d.shadowWidthScale,
    shadowHeightScale: d.shadowHeightScale,
    fontSizes: { ...d.fontSizes },
  }
}

export function defaultLayout(): CustomLayout {
  return {
    signatureScale: 1,
    signatureX: 0,
    signatureY: 0,
    imageBoxScale: 1,
    imageScale: 1,
    shadowWidthScale: 1,
    shadowHeightScale: 1,
    fontSizes: {},
  }
}

/** One element whose type size the layout panel offers, at the size the template sets it. */
export interface FontField {
  key: string
  label: string
  size: number
}

/**
 * The card's text elements and their template sizes. "rows" is the size of every row's
 * value that sets none of its own; labels are never resized.
 */
export const SMALL_FONT_FIELDS: readonly FontField[] = [
  { key: "rows", label: "Row values", size: 14 },
  { key: "comments", label: "Comments", size: 12 },
  { key: "gemName", label: "Gem name", size: 18 },
  { key: "weightLine", label: "Weight", size: 16 },
  { key: "heatLine", label: "Heat line", size: 12 },
  { key: "imageCaption", label: "Image caption", size: 9 },
]

export const MEDIUM_FONT_FIELDS: readonly FontField[] = [
  { key: "title", label: "Title", size: 28 },
  { key: "rows", label: "Row values", size: 14 },
  { key: "resultsHeading", label: "Results heading", size: 15 },
  { key: "comments", label: "Comments", size: 14 },
  { key: "gemName", label: "Gem name", size: 30 },
  { key: "weightLine", label: "Weight", size: 18 },
  { key: "heatLine", label: "Heat line", size: 18 },
  { key: "imageCaption", label: "Image caption", size: 10 },
  { key: "termsLine", label: "Footer line", size: 10 },
]

export const PREMIUM_FONT_FIELDS: readonly FontField[] = [
  { key: "title", label: "Title", size: 18 },
  { key: "reportNumberLine", label: "Report number", size: 12 },
  { key: "dateLine", label: "Date", size: 12 },
  { key: "headings", label: "Section headings", size: 12 },
  { key: "rows", label: "Row values", size: 11.5 },
  { key: "treatments", label: "Treatment checklist", size: 10 },
  { key: "specialNote", label: "Special note", size: 11 },
  { key: "statement", label: "Statement", size: 10.5 },
  { key: "gemName", label: "Gem name", size: 22 },
  { key: "weightLine", label: "Weight", size: 14 },
  { key: "heatLine", label: "Heat line", size: 12 },
  { key: "imageCaption", label: "Image caption", size: 9 },
  { key: "termsLine", label: "Footer line", size: 8.5 },
]

/**
 * Reads a document's type sizes against a card's font fields: the override where there
 * is one, the template's size where there is not.
 */
export function fontSizer(
  fontSizes: Record<string, number> | undefined,
  fields: readonly FontField[],
): (key: string) => number {
  return (key) => {
    const own = fontSizes?.[key]
    if (typeof own === "number" && own > 0) return own
    return fields.find((f) => f.key === key)?.size ?? 12
  }
}

/** A row as the API stores it: no React key, and its size only when it has one. */
export interface StoredRow {
  label: string
  value: string
  fontSize?: number
}

function toStoredRow({ label, value, fontSize }: CustomReportRow): StoredRow {
  return typeof fontSize === "number" ? { label, value, fontSize } : { label, value }
}

function fromStoredRow(row: Partial<StoredRow> | undefined): CustomReportRow {
  return newCustomReportRow(
    row?.label ?? "",
    row?.value ?? "",
    typeof row?.fontSize === "number" ? row.fontSize : undefined,
  )
}

export interface CustomSmallReport extends CustomLayout {
  rows: CustomReportRow[]
  /** Comments keeps its own pair: it is the one field set as a block rather than a row. */
  commentsLabel: string
  comments: string
  /** The heat line above the gem name — "Heated" / "Un - Heated" on the standard card. */
  heatLine: string
  showHeatLine: boolean
  gemName: string
  weightLine: string
  imageCaption: string
  qrValue: string
  showLogo: boolean
  showWatermark: boolean
  showGemImage: boolean
  showSignature: boolean
  showQr: boolean
  /** Printed by the portrait design only; the classic card carries neither the fields nor the text. */
  reportNumberLine?: string
  dateLine?: string
  termsLine?: string
  websiteLine?: string
}

/** Labels offered when adding a row, so the common ones are not retyped by hand. */
export const CUSTOM_REPORT_FIELD_PRESETS = [
  "GRC Number",
  "Date",
  "Weight",
  "Color",
  "Shape & Cut",
  "Dimensions",
  "Species",
  "Variety",
  "Origin",
  "Transparency",
  "Clarity",
  "Cutting Style",
  "Treatment",
  "Refractive Index",
  "Hardness",
  "Conclusion",
] as const

/**
 * The card as the API stores it.
 *
 * Rows lose their ids on the way out and are given fresh ones on the way back in: an
 * id is a React key, meaningful only to the page currently drawing the card, and
 * persisting one would be persisting a rendering detail. A row's position in the list
 * is the whole of what identifies it.
 */
export type StoredCustomSmallReport = Omit<CustomSmallReport, "rows"> & {
  rows: StoredRow[]
}

export function toStoredCustomReport(data: CustomSmallReport): StoredCustomSmallReport {
  const { rows, ...rest } = data
  return { ...rest, rows: rows.map(toStoredRow) }
}

/**
 * A stored card, read back over the one this gem would produce today.
 *
 * The fallback is what makes a card saved before a field existed still open: anything
 * the stored document does not carry is taken from the gem's own card rather than left
 * undefined, which would print as a blank row on a certificate somebody had approved.
 */
export function fromStoredCustomReport(
  stored: Partial<StoredCustomSmallReport> | null | undefined,
  fallback: CustomSmallReport,
): CustomSmallReport {
  if (!stored) return fallback

  const { rows, ...rest } = stored
  const present = Object.fromEntries(
    Object.entries(rest).filter(([, value]) => value !== undefined && value !== null),
  )

  return {
    ...fallback,
    ...present,
    rows: Array.isArray(rows)
      ? rows.map(fromStoredRow)
      : fallback.rows,
  }
}

let rowSeq = 0
export function customReportRowId(): string {
  rowSeq += 1
  return `row-${rowSeq}-${Math.random().toString(36).slice(2, 8)}`
}

export function newCustomReportRow(
  label = "New field",
  value = "",
  fontSize?: number,
): CustomReportRow {
  const row: CustomReportRow = { id: customReportRowId(), label, value }
  if (typeof fontSize === "number") row.fontSize = fontSize
  return row
}

/** Weight as both the row and the headline under the gem name print it. */
function formatWeight(weight: number | undefined): string {
  return weight ? `${Number(weight).toFixed(2)} ct` : ""
}

/**
 * The gem, laid out exactly as the standard small card prints it.
 *
 * Kept deliberately in step with SmallReportPreview's own `rows`: a custom card that
 * opened on anything else would make every difference between the two look like an
 * edit somebody made on purpose.
 */
export function buildCustomSmallReport(gem: Gem, verificationUrl: string): CustomSmallReport {
  const finalData = gem.finalApproval || {}
  const obs = finalData.finalObservations || {}

  const shapeAndCut = obs.isMixCut
    ? `${obs.cuttingShape || ""} Mix Cut`.trim()
    : obs.cuttingShape || ""

  const dimension = obs.messurementX
    ? `${Number(obs.messurementX).toFixed(2)} x ${Number(obs.messurementY).toFixed(2)} x ${Number(obs.messurementZ).toFixed(2)} mm`
    : ""

  const rows: CustomReportRow[] = [
    ["GRC Number", gem.gemId],
    ["Date", new Date(gem.updatedAt).toLocaleDateString("en-GB")],
    ["Weight", formatWeight(gem.weight)],
    ["Color", gem.color],
    ["Shape & Cut", shapeAndCut],
    ["Dimensions", dimension],
    ["Species", obs.species],
    ["Variety", obs.variety],
  ].map(([label, value]) => newCustomReportRow(label as string, (value as string) ?? ""))

  return {
    ...defaultLayout(),
    rows,
    commentsLabel: "Comments",
    comments: obs.comments ?? "",
    heatLine: obs.isHeated ? "Heated" : "Un - Heated",
    showHeatLine: Boolean(obs.showHeatInReport),
    gemName: finalData.finalVariety || obs.variety || "",
    weightLine: formatWeight(gem.weight),
    imageCaption: "Image is approximate",
    qrValue: verificationUrl,
    showLogo: true,
    showWatermark: true,
    showGemImage: true,
    showSignature: true,
    showQr: true,
  }
}

/* ────────────────────────── SMALL, PORTRAIT DESIGN ────────────────────────── */

/**
 * Which design of the small card a report prints.
 *
 * Stamped on a report by the API when it is raised, and never changed afterwards. A
 * report without one was raised before the portrait design existed and stays classic, so
 * a certificate already in a customer's hand keeps matching the page its QR code opens.
 */
export type SmallCardDesign = "classic" | "portrait"

export function smallCardDesign(
  report: { smallCardDesign?: string | null } | null | undefined,
): SmallCardDesign {
  return report?.smallCardDesign === "portrait" ? "portrait" : "classic"
}

/**
 * The portrait card's text elements and their template sizes. Whole pixels on purpose: the
 * exporter rounds a fractional size down, which would print the text smaller than shown.
 */
export const PORTRAIT_FONT_FIELDS: readonly FontField[] = [
  { key: "reportNumberLine", label: "Report number", size: 22 },
  { key: "dateLine", label: "Date", size: 20 },
  { key: "gemName", label: "Gem name", size: 31 },
  { key: "weightLine", label: "Weight", size: 32 },
  { key: "heatLine", label: "Heat line", size: 15 },
  { key: "imageCaption", label: "Image caption", size: 14 },
  { key: "rows", label: "Row values", size: 19 },
  { key: "headings", label: "Comments heading", size: 18 },
  { key: "comments", label: "Comments", size: 18 },
  { key: "termsLine", label: "Terms line", size: 15 },
  { key: "websiteLine", label: "Website", size: 18 },
]

const JEWELLERY =
  /\b(rings?|bracelets?|necklaces?|pendants?|ear-?rings?|brooch(es)?|bangles?|anklets?|cuff-?links?|jewell?e?ry)\b/i

/** Whether the gem is a mounted piece: weighed in grams, and photographed whole. */
export function isJewelleryGem(gem: Gem): boolean {
  const finalData = gem.finalApproval || {}
  const obs = finalData.finalObservations || {}
  const description = finalData.itemDescription || obs.itemDescription || gem.itemDescription || ""
  return JEWELLERY.test(`${description} ${finalData.finalVariety || obs.variety || ""}`)
}

/**
 * The measurements a small card sizes its photo against.
 *
 * On a mounted piece they are the stone's while the photo is of the whole piece, so
 * drawing the photo to them would print a ring as wide as its stone. The portrait card
 * fits those to the frame instead.
 */
export function smallCardMeasurements(gem: Gem, design: SmallCardDesign) {
  if (design === "portrait" && isJewelleryGem(gem)) return {}
  return gem.finalApproval?.finalObservations || {}
}

/** The gem, laid out as the portrait card prints it. */
function buildPortraitSmallReport(gem: Gem, verificationUrl: string): CustomSmallReport {
  const classic = buildCustomSmallReport(gem, verificationUrl)
  const obs = gem.finalApproval?.finalObservations || {}

  const value = (label: string) => classic.rows.find((row) => row.label === label)?.value ?? ""
  const shapeAndCut = obs.isMixCut
    ? [obs.cuttingShape, "Mix Cut"].filter(Boolean).join(" & ")
    : obs.cuttingShape || ""
  const date = new Date(gem.updatedAt)
  const pad = (n: number) => String(n).padStart(2, "0")

  return {
    ...classic,
    // The logo beside it already says GRC.
    reportNumberLine: (gem.gemId ?? "").replace(/^GRC-/i, ""),
    dateLine: `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`,
    weightLine:
      gem.weight && isJewelleryGem(gem) ? `${Number(gem.weight).toFixed(3)} g` : classic.weightLine,
    rows: [
      newCustomReportRow("Color", value("Color")),
      newCustomReportRow("Shape & Cut", shapeAndCut),
      newCustomReportRow("Dimensions", value("Dimensions")),
      newCustomReportRow("Species", value("Species").toUpperCase()),
      newCustomReportRow("Variety", value("Variety").toUpperCase()),
    ],
    termsLine: "For complete terms and updates, visit",
    websiteLine: "www.grc.lk",
  }
}

/** The gem's own small card, in whichever design its report prints. */
export function buildSmallReport(
  gem: Gem,
  verificationUrl: string,
  design: SmallCardDesign,
): CustomSmallReport {
  return design === "portrait"
    ? buildPortraitSmallReport(gem, verificationUrl)
    : buildCustomSmallReport(gem, verificationUrl)
}

/* ────────────────────────────── MEDIUM (A5) ────────────────────────────── */

/**
 * The document a custom A5 report is drawn from.
 *
 * Same idea as the card above and a bigger sheet of paper: two blocks of rows rather
 * than one, a clarity scale, a pair of signature fields and a footer, all of which the
 * standard report reads off the gem and this one reads off whatever somebody typed.
 *
 * The clarity scale is the one thing here that is not free text. Its cells are the
 * lab's published grades, not this report's wording, so what a custom report chooses
 * about it is which grade is marked — {@link CustomMediumReport.clarityGrade} — and
 * whether the scale is printed at all.
 */
export interface CustomMediumReport extends CustomLayout {
  title: string
  /** The upper block: the stone's description, as the standard report lays it out. */
  rows: CustomReportRow[]
  resultsHeading: string
  /** The lower block, printed under the results heading. */
  resultRows: CustomReportRow[]
  commentsLabel: string
  comments: string
  /**
   * Key of the marked grade — EXC, LC1, LC2, EC1, EC2, VI1, VI2, HI1, HI2, or on the
   * emerald scale LC, EC, SI, MI, HI. "" marks none.
   */
  clarityGrade: string
  /** Prints the emerald clarity and clarity enhancement scales in place of the standard one. */
  emeraldClarity: boolean
  /** Key of the marked enhancement grade — NONE, E1, E2, E3. "" marks none. */
  clarityEnhancement: string
  showClarityTable: boolean
  qrValue: string
  showQr: boolean
  termsLine: string
  imageCaption: string
  showGemImage: boolean
  showWatermark: boolean
  heatLine: string
  showHeatLine: boolean
  gemName: string
  weightLine: string
  signatoryName: string
  signatoryRole: string
  signatoryCompany: string
  showTypedSignature: boolean
  showSignatureImage: boolean
}

/** Labels offered when adding a row to an A5 report. */
export const CUSTOM_MEDIUM_FIELD_PRESETS = [
  "GRC Number",
  "Date",
  "Description",
  "Weight",
  "Shape",
  "Cut",
  "Measurements",
  "Transparency",
  "Clarity",
  "Color",
  "Species",
  "Variety",
  "Origin",
  "Treatment",
  "Refractive Index",
  "Hardness",
  "Conclusion",
] as const

/**
 * The gem, laid out exactly as the standard A5 report prints it.
 *
 * Kept deliberately in step with MediumReportPreview's own rows and fallbacks, down to
 * the weight's gram-or-carat rule and the name it prints when a gem has none: a custom
 * report that opened on anything else would make every difference between the two look
 * like an edit somebody made on purpose.
 */
export function buildCustomMediumReport(
  gem: Gem,
  verificationUrl: string,
  signatoryName: string,
): CustomMediumReport {
  const finalData = gem.finalApproval || {}
  const obs = finalData.finalObservations || {}

  const formatDate = (value?: string | Date) =>
    new Date(value ?? Date.now()).toLocaleDateString("en-GB")

  // Jewellery is weighed in grams, loose stones in carats — the standard report decides
  // this from the description, and so does the document it hands over.
  const isJewelry =
    (finalData.itemDescription || obs.itemDescription || gem.itemDescription || "")
      .toLowerCase()
      .includes("bracelet") ||
    (finalData.finalVariety || obs.variety || "").toLowerCase().includes("bracelet")

  const displayWeight = gem.weight
    ? `${Number(gem.weight).toFixed(2)} ${isJewelry ? "g" : "ct"}`
    : ""

  const measurements = obs.messurementX
    ? `${Number(obs.messurementX).toFixed(2)} x ${Number(obs.messurementY).toFixed(2)} x ${Number(obs.messurementZ).toFixed(2)} mm`
    : ""

  const row = (label: string, value: unknown) =>
    newCustomReportRow(label, value === undefined || value === null ? "" : String(value))

  return {
    ...defaultLayout(),
    title: "GEMOLOGICAL REPORT OF CEYLON",
    rows: [
      row("GRC Number", gem.gemId),
      row("Date", formatDate(gem.updatedAt)),
      row("Description", finalData.itemDescription || obs.itemDescription || gem.itemDescription),
      row("Weight", displayWeight),
      row("Shape", obs.shape || obs.cuttingShape),
      row("Cut", obs.crownStyle || obs.cuttingStyle || obs.cut),
      row("Measurements", measurements),
      row("Transparency", obs.transparency),
      row("Clarity", obs.clarityGrade),
    ],
    resultsHeading: "Results",
    resultRows: [
      row("Color", gem.color),
      row("Species", obs.species),
      row("Variety", finalData.finalVariety || obs.variety),
    ],
    commentsLabel: "Comments",
    comments: obs.comments ?? "",
    clarityGrade: clarityKey(obs.clarityGrade),
    emeraldClarity: isEmeraldStone({ ...obs, variety: finalData.finalVariety || obs.variety }),
    clarityEnhancement: clarityKey(obs.clarityEnhancement),
    showClarityTable: true,
    qrValue: verificationUrl,
    showQr: true,
    termsLine: "For complete terms and updates, visit www.grc.lk",
    imageCaption: "Image is approximate",
    showGemImage: true,
    showWatermark: true,
    heatLine: obs.isHeated ? "Heated" : "Un - Heated",
    showHeatLine: Boolean(obs.showHeatInReport),
    // The standard report falls back to "BLUE SAPPHIRE" here, which was safe while it
    // only ever ran on an approved gem — one of those always has a variety, so the
    // fallback never showed. A custom gem is never approved and never has one, so that
    // same fallback would print a stone type onto every custom A5 that nobody entered
    // and somebody would have to notice and delete. Blank is the honest headline.
    gemName: finalData.finalVariety || obs.variety || "",
    weightLine: displayWeight,
    signatoryName,
    signatoryRole: SIGNATORY_ROLE,
    signatoryCompany: "Gemological Report Of Ceylon (Pvt) Ltd",
    showTypedSignature: true,
    showSignatureImage: true,
  }
}

/** The A5 report as the API stores it: same document, rows stripped of their React keys. */
export type StoredCustomMediumReport = Omit<CustomMediumReport, "rows" | "resultRows"> & {
  rows: StoredRow[]
  resultRows: StoredRow[]
}

export function toStoredCustomMediumReport(data: CustomMediumReport): StoredCustomMediumReport {
  const { rows, resultRows, ...rest } = data
  const plain = (list: CustomReportRow[]) => list.map(toStoredRow)
  return { ...rest, rows: plain(rows), resultRows: plain(resultRows) }
}

export function fromStoredCustomMediumReport(
  stored: Partial<StoredCustomMediumReport> | null | undefined,
  fallback: CustomMediumReport,
): CustomMediumReport {
  if (!stored) return fallback

  const { rows, resultRows, ...rest } = stored
  const present = Object.fromEntries(
    Object.entries(rest).filter(([, value]) => value !== undefined && value !== null),
  )
  const revive = (list: Array<{ label?: string; value?: string }> | undefined) =>
    Array.isArray(list) ? list.map(fromStoredRow) : null

  return {
    ...fallback,
    ...present,
    rows: revive(rows) ?? fallback.rows,
    resultRows: revive(resultRows) ?? fallback.resultRows,
  }
}

/* ───────────────────────────── PREMIUM (A4) ───────────────────────────── */

/**
 * The document a custom premium A4 report is drawn from.
 *
 * The premium A4 is the lab's full certificate, and it carries structure the two smaller sheets
 * do not: a colour breakdown with graded boxes, a treatment checklist, a clarity chart
 * and a statement panel alongside the rows. The rows are free text as on the others.
 * The structured parts are not — their scales and the treatment list are the lab's
 * published vocabulary, not this report's wording — so what a custom A4 chooses about
 * them is the answer each one records: which grade box is ticked, which treatments are
 * Yes or No, which clarity grade is marked.
 */
export interface CustomPremiumReport extends CustomLayout {
  // Header
  title: string
  reportNumberLine: string
  dateLine: string
  showLogo: boolean
  showQr: boolean
  qrValue: string

  // Details: the left column is two groups — the stone and its size, then its cut —
  // printed with a gap between them, and the right column is its colour.
  detailsHeading: string
  detailRows: CustomReportRow[]
  cutRows: CustomReportRow[]
  colourRows: CustomReportRow[]
  toneLabel: string
  /** "Low" | "Medium" | "High", or "" for ungraded — every box then prints empty. */
  tone: string
  saturationLabel: string
  saturation: string

  // Results and treatment
  resultsHeading: string
  resultRows: CustomReportRow[]
  treatmentHeading: string
  /** The checklist's answers. The treatments themselves are the lab's fixed list. */
  treatments: TreatmentValues
  specialNoteHeading: string
  specialNote: string
  /**
   * Whether the special note block prints. The standard report prints it only when the
   * lab wrote one; a custom report needs a way to add one to a stone that had none, so
   * the choice is its own switch rather than read off whether the text is empty.
   */
  showSpecialNote: boolean

  // Panels
  clarityHeading: string
  /**
   * Key of the marked grade — FL, LC1, LC2, EC1, EC2, VI1, VI2, HI1, HI2, or on the
   * emerald scale LC, EC, SI, MI, HI. "" marks none.
   */
  clarityGrade: string
  /** Prints the emerald clarity and clarity enhancement scales in place of the standard one. */
  emeraldClarity: boolean
  /** Key of the marked enhancement grade — NONE, E1, E2, E3. "" marks none. */
  clarityEnhancement: string
  showClarityChart: boolean
  statementHeading: string
  statement: string
  showStatement: boolean

  // Gem image, name and signatures
  showGemImage: boolean
  imageCaption: string
  heatLine: string
  showHeatLine: boolean
  gemName: string
  weightLine: string
  signatoryName: string
  signatoryRole: string
  signatoryCompany: string
  showTypedSignature: boolean
  showSignatureImage: boolean

  // Page
  termsLine: string
  showWatermark: boolean
}

/** The three steps tone and saturation are graded on. */
export const COLOUR_GRADE_STEPS = ["Low", "Medium", "High"] as const

/** Labels offered when adding a row to an A4 report. */
export const CUSTOM_PREMIUM_FIELD_PRESETS = [
  "Item Description",
  "Weight",
  "Measurements",
  "Shape",
  "Cutting Style: Crown",
  "Cutting Style: Pavilion",
  "Hue",
  "Color",
  "Clarity",
  "Transparency",
  "Species",
  "Variety",
  "Geographic Origin",
  "Refractive Index",
  "Hardness",
  "Conclusion",
] as const

/** The statement every standard A4 prints. */
export const PREMIUM_STATEMENT_TEXT =
  "The geographic origin and color description are an expert opinion based on a collection of observation and analytical data."

/**
 * The top clarity grade was recorded as "Exc" before the scale was renamed FL
 * (Flawless). Records still hold that value, and it has to keep marking the same cell.
 */
function normaliseA4Clarity(grade: string | undefined): string {
  const raw = clarityKey(grade)
  return raw === "EXC" ? "FL" : raw
}

/**
 * The gem, laid out exactly as the standard A4 prints it.
 *
 * Kept deliberately in step with PremiumReportPreview: its rows, its long-form US date,
 * the "One loose stone" it prints for a blank description, and the heat line it shows
 * only for an unheated stone. A custom report that opened on anything else would make
 * every difference between the two look like an edit somebody made on purpose.
 */
export function buildCustomPremiumReport(
  gem: Gem,
  verificationUrl: string,
  signatoryName: string,
): CustomPremiumReport {
  const finalData = gem.finalApproval || {}
  const obs = finalData.finalObservations || {}

  const date = new Date(gem.updatedAt ?? Date.now()).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  })

  const weight = gem.weight ? `${Number(gem.weight).toFixed(2)} ct` : ""
  const measurements = obs.messurementX
    ? `${Number(obs.messurementX).toFixed(2)} x ${Number(obs.messurementY).toFixed(2)} x ${Number(obs.messurementZ).toFixed(2)} mm`
    : ""

  const row = (label: string, value: unknown) =>
    newCustomReportRow(label, value === undefined || value === null ? "" : String(value))

  return {
    ...defaultLayout(),
    title: "Gemological Report of Ceylon",
    reportNumberLine: `GRC Report Number – ${gem.gemId || "—"}`,
    dateLine: date,
    showLogo: true,
    showQr: true,
    qrValue: verificationUrl,

    detailsHeading: "DETAILS",
    detailRows: [
      row("Item Description", finalData.itemDescription || obs.itemDescription || "One loose stone"),
      row("Weight", weight),
      row("Measurements", measurements),
    ],
    cutRows: [
      row("Shape", obs.shape || obs.cuttingShape),
      row("Cutting Style: Crown", obs.crownStyle),
      row("Cutting Style: Pavilion", obs.pavilionStyle),
    ],
    colourRows: [row("Hue", obs.hue)],
    toneLabel: "Tone",
    tone: obs.tone ?? "",
    saturationLabel: "Saturation",
    saturation: obs.saturation ?? "",

    resultsHeading: "RESULTS",
    resultRows: [
      row("Color", gem.color),
      row("Clarity", obs.clarityGrade),
      row("Transparency", obs.transparency),
      row("Species", obs.species),
      row("Variety", finalData.finalVariety || obs.variety),
      row("Geographic Origin", obs.origin),
    ],
    treatmentHeading: "TREATMENT",
    treatments: normalizeTreatments(obs.treatments),
    specialNoteHeading: "SPECIAL NOTE",
    specialNote: obs.specialNote ?? "",
    showSpecialNote: Boolean(obs.specialNote),

    clarityHeading: "CLARITY CHART",
    clarityGrade: normaliseA4Clarity(obs.clarityGrade),
    emeraldClarity: isEmeraldStone({ ...obs, variety: finalData.finalVariety || obs.variety }),
    clarityEnhancement: clarityKey(obs.clarityEnhancement),
    showClarityChart: true,
    statementHeading: "STATEMENT",
    statement: PREMIUM_STATEMENT_TEXT,
    showStatement: true,

    showGemImage: true,
    imageCaption: "Image is approximate",
    heatLine: "Un - Heated",
    // The standard A4 calls out an unheated stone and leaves a heated one unsaid.
    showHeatLine: Boolean(obs.showHeatInReport && !obs.isHeated),
    gemName: finalData.finalVariety || obs.variety || "",
    weightLine: weight,
    signatoryName,
    signatoryRole: SIGNATORY_ROLE,
    signatoryCompany: "Gemological Report Of Ceylon (Pvt) Ltd",
    showTypedSignature: true,
    showSignatureImage: true,

    termsLine: "For complete terms and updates, visit www.grc.lk",
    showWatermark: true,
  }
}

/** The four row lists an A4 carries. */
export type PremiumRowList = "detailRows" | "cutRows" | "colourRows" | "resultRows"
const PREMIUM_ROW_LISTS: PremiumRowList[] = ["detailRows", "cutRows", "colourRows", "resultRows"]

/** The A4 report as the API stores it: same document, rows stripped of their React keys. */
export type StoredCustomPremiumReport = Omit<CustomPremiumReport, PremiumRowList> &
  Record<PremiumRowList, StoredRow[]>

export function toStoredCustomPremiumReport(data: CustomPremiumReport): StoredCustomPremiumReport {
  const stored = { ...data } as unknown as StoredCustomPremiumReport
  for (const list of PREMIUM_ROW_LISTS) {
    stored[list] = data[list].map(toStoredRow)
  }
  return stored
}

export function fromStoredCustomPremiumReport(
  stored: Partial<StoredCustomPremiumReport> | null | undefined,
  fallback: CustomPremiumReport,
): CustomPremiumReport {
  if (!stored) return fallback

  const present = Object.fromEntries(
    Object.entries(stored).filter(
      ([key, value]) =>
        value !== undefined && value !== null && !PREMIUM_ROW_LISTS.includes(key as PremiumRowList),
    ),
  )
  const revive = (list: Array<{ label?: string; value?: string }> | undefined) =>
    Array.isArray(list) ? list.map(fromStoredRow) : null

  const result = { ...fallback, ...present } as CustomPremiumReport
  for (const list of PREMIUM_ROW_LISTS) {
    result[list] = revive(stored[list]) ?? fallback[list]
  }
  // A stored checklist from before a treatment was added is missing that key; the
  // normaliser fills it rather than letting it print as neither answer nor blank.
  result.treatments = normalizeTreatments(stored.treatments ?? fallback.treatments)
  return result
}

/* ────────────────────────────── LARGE (A4) ────────────────────────────── */

/**
 * The document a custom large report is drawn from.
 *
 * The large report is the premium A4 pared back: the same header, rows, clarity chart and
 * signatures, without the colour breakdown, and with the treatment finding written as a
 * sentence instead of answered on a checklist. So everything here is free text except the
 * clarity chart, which — as on the other sheets — stores only which grade is marked.
 */
export interface CustomLargeReport extends CustomLayout {
  // Header
  title: string
  reportNumberLine: string
  dateLine: string
  showLogo: boolean
  showQr: boolean
  qrValue: string

  // Details: the stone and its size on the left, its shape and cut on the right.
  detailsHeading: string
  detailRows: CustomReportRow[]
  cutRows: CustomReportRow[]

  // Results and treatment
  resultsHeading: string
  resultRows: CustomReportRow[]
  treatmentHeading: string
  /** The finding, as prose. One sentence to a line. */
  treatment: string
  specialNoteHeading: string
  specialNote: string
  /** A switch of its own, so a note can be added to a stone the lab wrote none for. */
  showSpecialNote: boolean

  // Clarity chart and statement
  clarityHeading: string
  /**
   * Key of the marked grade — FL, LC1, LC2, EC1, EC2, VI1, VI2, HI1, HI2, or on the
   * emerald scale LC, EC, SI, MI, HI. "" marks none.
   */
  clarityGrade: string
  /** Prints the emerald clarity and clarity enhancement scales in place of the standard one. */
  emeraldClarity: boolean
  /** Key of the marked enhancement grade — NONE, E1, E2, E3. "" marks none. */
  clarityEnhancement: string
  showClarityChart: boolean
  /** The whole paragraph, its "Statement:" lead-in included. */
  statement: string
  showStatement: boolean

  // Gem image, name and signatures
  showGemImage: boolean
  imageCaption: string
  heatLine: string
  showHeatLine: boolean
  gemName: string
  weightLine: string
  signatoryName: string
  signatoryRole: string
  signatoryCompany: string
  showTypedSignature: boolean
  showSignatureImage: boolean

  // Page
  termsLine: string
  showWatermark: boolean
}

/** The large report's text elements and their template sizes. */
export const LARGE_FONT_FIELDS: readonly FontField[] = [
  { key: "title", label: "Title", size: 18 },
  { key: "reportNumberLine", label: "Report number", size: 12 },
  { key: "dateLine", label: "Date", size: 12 },
  { key: "headings", label: "Section headings", size: 12 },
  { key: "rows", label: "Row values", size: 11.5 },
  { key: "treatments", label: "Treatment", size: 11.5 },
  { key: "specialNote", label: "Special note", size: 11.5 },
  { key: "statement", label: "Statement", size: 11.5 },
  { key: "gemName", label: "Gem name", size: 22 },
  { key: "weightLine", label: "Weight", size: 11 },
  { key: "heatLine", label: "Heat line", size: 12 },
  { key: "imageCaption", label: "Image caption", size: 9 },
  { key: "termsLine", label: "Footer line", size: 8.5 },
]

/** Labels offered when adding a row to a large report. */
export const CUSTOM_LARGE_FIELD_PRESETS = [
  "Item Description",
  "Weight",
  "Measurements",
  "Shape",
  "Cutting Style: Crown",
  "Cutting Style: Pavilion",
  "Color",
  "Clarity",
  "Transparency",
  "Species",
  "Variety",
  "Geographic Origin",
  "Refractive Index",
  "Hardness",
  "Conclusion",
] as const

/** The statement every standard large report prints, after its "Statement:" lead-in. */
export const LARGE_STATEMENT_TEXT =
  "The geographic origin and color description are an expert opinion based on a collection of observations and analytical data."

/**
 * The gem, laid out exactly as the standard large report prints it.
 *
 * Kept deliberately in step with LargeReportPreview — its rows, its long-form US date,
 * its treatment sentences and the heat line it shows only for an unheated stone — so a
 * custom report opens on the real certificate and every edit is a deliberate departure.
 */
export function buildCustomLargeReport(
  gem: Gem,
  verificationUrl: string,
  signatoryName: string,
): CustomLargeReport {
  const finalData = gem.finalApproval || {}
  const obs = finalData.finalObservations || {}

  const date = new Date(gem.updatedAt ?? Date.now()).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  })

  const weight = gem.weight ? `${Number(gem.weight).toFixed(2)} ct` : ""
  const measurements = obs.messurementX
    ? `${Number(obs.messurementX).toFixed(2)} x ${Number(obs.messurementY).toFixed(2)} x ${Number(obs.messurementZ).toFixed(2)} mm`
    : ""

  const row = (label: string, value: unknown) =>
    newCustomReportRow(label, value === undefined || value === null ? "" : String(value))

  return {
    ...defaultLayout(),
    title: "Gemological Report of Ceylon",
    reportNumberLine: `GRC Report Number – ${gem.gemId || "—"}`,
    dateLine: date,
    showLogo: true,
    showQr: true,
    qrValue: verificationUrl,

    detailsHeading: "DETAILS",
    detailRows: [
      row("Item Description", finalData.itemDescription || obs.itemDescription || "One loose stone"),
      row("Weight", weight),
      row("Measurements", measurements),
    ],
    cutRows: [
      row("Shape", obs.shape || obs.cuttingShape),
      row("Cutting Style: Crown", obs.crownStyle),
      row("Cutting Style: Pavilion", obs.pavilionStyle),
    ],

    resultsHeading: "RESULTS",
    resultRows: [
      row("Color", gem.color),
      row("Clarity", obs.clarityGrade),
      row("Transparency", obs.transparency),
      row("Species", obs.species),
      row("Variety", finalData.finalVariety || obs.variety),
      row("Geographic Origin", obs.origin),
    ],
    treatmentHeading: "TREATMENT",
    treatment: treatmentStatement(obs).join("\n"),
    specialNoteHeading: "SPECIAL NOTE",
    specialNote: obs.specialNote ?? "",
    showSpecialNote: Boolean(obs.specialNote),

    clarityHeading: "Clarity Chart",
    clarityGrade: normaliseA4Clarity(obs.clarityGrade),
    emeraldClarity: isEmeraldStone({ ...obs, variety: finalData.finalVariety || obs.variety }),
    clarityEnhancement: clarityKey(obs.clarityEnhancement),
    showClarityChart: true,
    statement: `Statement: ${LARGE_STATEMENT_TEXT}`,
    showStatement: true,

    showGemImage: true,
    imageCaption: "Image is approximate",
    heatLine: "Un - Heated",
    // The standard A4 calls out an unheated stone and leaves a heated one unsaid.
    showHeatLine: Boolean(obs.showHeatInReport && !obs.isHeated),
    gemName: finalData.finalVariety || obs.variety || "",
    weightLine: weight,
    signatoryName,
    signatoryRole: SIGNATORY_ROLE,
    signatoryCompany: "Gemological Report Of Ceylon (Pvt) Ltd",
    showTypedSignature: true,
    showSignatureImage: true,

    termsLine: "For complete terms and updates, visit www.grc.lk",
    showWatermark: true,
  }
}

/** The three row lists a large report carries. */
export type LargeRowList = "detailRows" | "cutRows" | "resultRows"
const LARGE_ROW_LISTS: LargeRowList[] = ["detailRows", "cutRows", "resultRows"]

/** The large report as the API stores it: same document, rows stripped of their React keys. */
export type StoredCustomLargeReport = Omit<CustomLargeReport, LargeRowList> &
  Record<LargeRowList, StoredRow[]>

export function toStoredCustomLargeReport(data: CustomLargeReport): StoredCustomLargeReport {
  const stored = { ...data } as unknown as StoredCustomLargeReport
  for (const list of LARGE_ROW_LISTS) {
    stored[list] = data[list].map(toStoredRow)
  }
  return stored
}

export function fromStoredCustomLargeReport(
  stored: Partial<StoredCustomLargeReport> | null | undefined,
  fallback: CustomLargeReport,
): CustomLargeReport {
  if (!stored) return fallback

  const present = Object.fromEntries(
    Object.entries(stored).filter(
      ([key, value]) =>
        value !== undefined && value !== null && !LARGE_ROW_LISTS.includes(key as LargeRowList),
    ),
  )
  const revive = (list: Array<{ label?: string; value?: string }> | undefined) =>
    Array.isArray(list) ? list.map(fromStoredRow) : null

  const result = { ...fallback, ...present } as CustomLargeReport
  for (const list of LARGE_ROW_LISTS) {
    result[list] = revive(stored[list]) ?? fallback[list]
  }
  return result
}
