import type { CSSProperties } from "react"
import QRCode from "react-qr-code"
import { ImageIcon, X } from "lucide-react"

import { useRealSizeGemImage } from "../../gems/RealSizeGemImage"
import { layoutGemName } from "@/lib/gem-name"
import { textWidth, wrapText } from "@/lib/text-layout"
import { CARD_SANS, CARD_SERIF, useCardFonts } from "@/lib/card-fonts"
import { fontSizer, PORTRAIT_FONT_FIELDS } from "@/lib/custom-report"
import turtlesLogo from "@/assets/Turtles.png"
import grcMemoLogo from "@/assets/grc_memo_logo_trimmed.png"
import type { CustomSmallReportCardProps } from "./CustomSmallReportCard"
import { EditableOverlay, EditableText, EditableWrapText } from "./EditableField"
import { WRAPPING_VALUE_STYLE } from "./fieldStyles"

/**
 * The portrait small card: the same bank-card paper as the classic one, stood on end.
 *
 * One component draws it everywhere. The standard card is this with a document built from
 * the gem, a custom card is this with the document somebody edited, so the two cannot
 * drift apart. As on every sheet it is rendered twice, and only the screen copy edits.
 *
 * Unlike the classic card it has no frame around the photo for a stone to crowd, so both
 * copies draw the photo at its print size and the screen shows exactly what will print.
 *
 * The page is a column of fixed blocks with {@link Gap}s between them. A longer value or
 * an extra row takes its room from the gaps, down to each one's minimum, before anything
 * is pushed off the foot of the card.
 */

export const PORTRAIT_WIDTH = 403.5
export const PORTRAIT_HEIGHT = 640

const PAD_T = 17
const PAD_R = 17
const PAD_B = 32.5
const PAD_L = 22.5
const INNER_W = PORTRAIT_WIDTH - PAD_L - PAD_R
/** How far text may run past the gold rules' right end; the measuring keeps ~2% in reserve. */
const TEXT_OVERHANG = 6.5
const TEXT_W = INNER_W + TEXT_OVERHANG

const NAVY = "#000035"
const INK = "#05050c"
const RED = "#c00000"
const GOLD = "#c89010"
const GOLD_LINE = "#c8963c"

/** The photo's frame at 100%, and the widest it may grow before the name has no room. */
const IMAGE_W = 151
const IMAGE_H = 100
const IMAGE_MAX_W = 215
/** Room left in the frame for the shadow under the photo. */
const IMAGE_SHADOW_ROOM = 7
/** Either side of the gold rule between the photo and the name. */
const HERO_GAP_L = 6
const HERO_GAP_R = 11.5

/** The rows' columns. The labels keep one size, so they stay an even column. */
const LABEL_SIZE = 18
const LABEL_W = 103
const COLON_W = 20
const VALUE_W = INNER_W - LABEL_W - COLON_W

const COMMENT_LINE_HEIGHT = 1.137
/** Height the comments may take: four lines at the template's size. */
const COMMENT_MAX_H = 18 * COMMENT_LINE_HEIGHT * 4
/** How far the comments may step down to fit whole before they are cut. */
const COMMENT_MIN_SCALE = 0.75
const NAME_LINE_HEIGHT = 1.062

const QR_SIZE = 68.5

const font = (weight: number, size: number, family = CARD_SERIF) => `${weight} ${size}px ${family}`

/** The two findings the certificate turns on are printed in red. */
const isFinding = (label: string) => /^(species|variety)$/i.test(label.trim())

/** The name on two lines, or on three when two cannot hold it at a readable size. */
function layoutTitle(name: string, maxWidth: number, fontSize: number) {
  const layout = layoutGemName(name, { maxWidth, fontSize, fontFamily: CARD_SERIF, fontWeight: 700 })
  const face = font(700, layout.fontSize)
  if (layout.lines.every((line) => textWidth(line, face) <= maxWidth)) return layout
  return { ...layout, lines: wrapText(name, { width: maxWidth, maxLines: 3, font: face }) }
}

/** The comments, set smaller when that is what it takes to print them whole. */
function layoutComments(text: string, fontSize: number) {
  const maxLinesAt = (size: number) =>
    Math.max(1, Math.floor(COMMENT_MAX_H / (size * COMMENT_LINE_HEIGHT) + 0.01))
  const floor = fontSize * COMMENT_MIN_SCALE
  let size = fontSize
  for (; size - 1 >= floor; size -= 1) {
    const lines = wrapText(text, { width: TEXT_W, maxLines: 100, font: font(400, size) })
    if (lines.length <= maxLinesAt(size)) return { lines, size }
  }
  return {
    lines: wrapText(text, { width: TEXT_W, maxLines: maxLinesAt(size), font: font(400, size) }),
    size,
  }
}

/** White space that gives way, down to `min`, when the blocks around it need the room. */
function Gap({ size, min }: { size: number; min: number }) {
  return <div style={{ flex: `0 1 ${size}px`, minHeight: `${min}px` }} />
}

const BLOCK: CSSProperties = { flexShrink: 0, position: "relative" }

export function PortraitSmallReportCard({
  data,
  onChange,
  onRemoveRow,
  imageId,
  obs,
  target,
  editable = false,
  innerRef,
}: CustomSmallReportCardProps) {
  useCardFonts()

  const size = fontSizer(data.fontSizes, PORTRAIT_FONT_FIELDS)
  const rowSize = size("rows")

  const imageW = data.showGemImage ? Math.min(IMAGE_W * data.imageBoxScale, IMAGE_MAX_W) : 0
  const imageH = IMAGE_H * data.imageBoxScale
  const gem = useRealSizeGemImage({
    imageId,
    obs,
    reportSize: "small",
    box: { w: imageW, h: Math.max(0, imageH - IMAGE_SHADOW_ROOM) },
    target: "print",
    shadowScale: { w: data.shadowWidthScale, h: data.shadowHeightScale },
  })

  const nameW = data.showGemImage ? TEXT_W - imageW - HERO_GAP_L - HERO_GAP_R - 1.2 : TEXT_W
  const title = layoutTitle(data.gemName, nameW, size("gemName"))
  const comments = layoutComments(data.comments, size("comments"))

  const patchRow = (rowId: string, patch: Partial<{ label: string; value: string }>) =>
    onChange({ rows: data.rows.map((row) => (row.id === rowId ? { ...row, ...patch } : row)) })

  return (
    <div
      ref={innerRef}
      // The configuration page's "Print Ready JPG" finds the card to capture by this id.
      id={target === "print" ? "small-report-back-view" : undefined}
      style={{
        width: `${PORTRAIT_WIDTH}px`,
        height: `${PORTRAIT_HEIGHT}px`,
        backgroundColor: "#ffffff",
        overflow: "hidden",
        position: "relative",
        boxSizing: "border-box",
        fontFamily: CARD_SERIF,
        color: INK,
        // The face has no medium weight; a hairline of its own colour gives the text one.
        WebkitTextStroke: "0.2px",
        // The print copy is cut to the paper's edge, so it carries no edge of its own.
        boxShadow:
          target === "screen"
            ? "0 0 0 1px #e2e8f0, 0 10px 30px -5px rgba(0,0,0,0.15)"
            : undefined,
      }}
    >
      {/* Watermark. The turtle sits in the middle of a mostly empty A4 image. */}
      {data.showWatermark && (
        <img
          src={turtlesLogo}
          alt=''
          style={{
            position: "absolute",
            left: "28px",
            top: "83px",
            width: "347px",
            height: "491px",
            maxWidth: "none",
            pointerEvents: "none",
          }}
        />
      )}

      <div
        data-fit-column
        style={{
          position: "relative",
          height: "100%",
          boxSizing: "border-box",
          padding: `${PAD_T}px ${PAD_R}px ${PAD_B}px ${PAD_L}px`,
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* ── LOGO, NUMBER & DATE ── */}
        <div
          style={{ ...BLOCK, display: "flex", justifyContent: "space-between", minHeight: "50px" }}
        >
          <img
            src={grcMemoLogo}
            alt='GRC Logo'
            style={{
              width: "108.7px",
              height: "45px",
              maxWidth: "none",
              marginLeft: "7px",
              marginTop: "5px",
              flexShrink: 0,
              // Hidden rather than removed, so the number keeps its place.
              visibility: data.showLogo ? "visible" : "hidden",
            }}
          />
          <div style={{ textAlign: "right", paddingTop: "7px", paddingRight: "3.5px" }}>
            <div
              style={{
                fontWeight: 700,
                fontSize: `${size("reportNumberLine")}px`,
                lineHeight: 1.2,
                color: NAVY,
                whiteSpace: "nowrap",
              }}
            >
              <EditableText
                value={data.reportNumberLine ?? ""}
                onChange={(reportNumberLine) => onChange({ reportNumberLine })}
                editable={editable}
                hint='Report number'
                font={font(700, size("reportNumberLine"))}
                maxWidth={230}
                title='Click to edit the report number'
              />
            </div>
            <div
              style={{
                fontWeight: 400,
                fontSize: `${size("dateLine")}px`,
                lineHeight: 1.15,
                marginTop: "-4px",
                whiteSpace: "nowrap",
              }}
            >
              <EditableText
                value={data.dateLine ?? ""}
                onChange={(dateLine) => onChange({ dateLine })}
                editable={editable}
                hint='Date'
                font={font(400, size("dateLine"))}
                maxWidth={230}
                title='Click to edit the date'
              />
            </div>
          </div>
        </div>

        <Gap size={36.5} min={12} />

        {/* ── PHOTO, NAME & WEIGHT ── */}
        <div style={{ ...BLOCK, display: "flex", alignItems: "stretch", minHeight: "113px" }}>
          {data.showGemImage && (
            <>
              <div style={{ width: `${imageW}px`, flexShrink: 0 }}>
                <div
                  // Measured where it lands once it is resized; see usePageOverflow.
                  data-fit-box
                  style={{
                    width: `${imageW}px`,
                    height: `${imageH}px`,
                    paddingBottom: `${IMAGE_SHADOW_ROOM}px`,
                    boxSizing: "border-box",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    overflow: "hidden",
                  }}
                >
                  {imageId ? (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        transform: data.imageScale === 1 ? undefined : `scale(${data.imageScale})`,
                      }}
                    >
                      {gem.node}
                    </div>
                  ) : (
                    <ImageIcon style={{ width: "48px", height: "48px", color: "#d1d5db" }} />
                  )}
                </div>
                <div
                  style={{
                    fontStyle: "italic",
                    // Up into the frame's shadow room, which is empty above the caption.
                    marginTop: "-1px",
                    position: "relative",
                    fontSize: `${size("imageCaption")}px`,
                    lineHeight: 1.2,
                    color: NAVY,
                    textAlign: "center",
                  }}
                >
                  <EditableText
                    value={data.imageCaption}
                    onChange={(imageCaption) => onChange({ imageCaption })}
                    editable={editable}
                    hint='Caption'
                    font={`italic ${font(400, size("imageCaption"))}`}
                    maxWidth={imageW}
                    title='Click to edit the caption'
                  />
                </div>
              </div>
              <div
                style={{
                  width: "1.2px",
                  flexShrink: 0,
                  marginLeft: `${HERO_GAP_L}px`,
                  marginRight: `${HERO_GAP_R}px`,
                  marginTop: "2px",
                  marginBottom: "4px",
                  backgroundColor: "#e8a828",
                }}
              />
            </>
          )}

          <div
            style={{
              width: `${nameW}px`,
              flexShrink: 0,
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
            }}
          >
            <EditableOverlay
              value={data.gemName}
              onChange={(gemName) => onChange({ gemName })}
              editable={editable}
              title='Click to edit the name'
              editorStyle={{
                fontWeight: 700,
                fontSize: `${Math.min(title.fontSize, 18)}px`,
                fontFamily: CARD_SERIF,
                color: NAVY,
                height: "100%",
              }}
            >
              <div
                style={{
                  fontWeight: 700,
                  fontSize: `${title.fontSize}px`,
                  lineHeight: NAME_LINE_HEIGHT,
                  color: NAVY,
                  whiteSpace: "nowrap",
                }}
              >
                {title.lines.length
                  ? title.lines.map((line, i) => <div key={i}>{line}</div>)
                  : "—"}
              </div>
            </EditableOverlay>
            <div
              style={{
                fontWeight: 700,
                fontSize: `${size("weightLine")}px`,
                lineHeight: 1.24,
                color: GOLD,
                whiteSpace: "nowrap",
              }}
            >
              <EditableText
                value={data.weightLine}
                onChange={(weightLine) => onChange({ weightLine })}
                editable={editable}
                hint='Weight'
                font={font(700, size("weightLine"))}
                maxWidth={nameW}
                title='Click to edit the weight'
              />
            </div>
            {data.showHeatLine && (
              <div
                style={{
                  fontWeight: 700,
                  fontSize: `${size("heatLine")}px`,
                  lineHeight: 1.2,
                  color: NAVY,
                }}
              >
                <EditableText
                  value={data.heatLine}
                  onChange={(heatLine) => onChange({ heatLine })}
                  editable={editable}
                  hint='Heat'
                  font={font(700, size("heatLine"))}
                  maxWidth={nameW}
                  title='Click to edit the heat treatment line'
                />
              </div>
            )}
          </div>
        </div>

        <Gap size={17} min={8} />
        <div
          style={{
            ...BLOCK,
            height: "1px",
            marginLeft: "-6.3px",
            backgroundColor: GOLD_LINE,
          }}
        />
        <Gap size={19} min={6} />

        {/* ── ROWS ── */}
        <div style={BLOCK}>
          {data.rows.map((row) => {
            const own = row.fontSize ?? rowSize
            const finding = isFinding(row.label)
            const weight = finding ? 700 : 400
            return (
              <div
                key={row.id}
                className='crc-row'
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  position: "relative",
                  padding: "3px 0",
                  lineHeight: "20px",
                  fontWeight: 400,
                }}
              >
                {editable && (
                  <button
                    type='button'
                    className='crc-row-delete'
                    title='Remove this field'
                    onClick={() => onRemoveRow(row.id)}
                    style={{
                      position: "absolute",
                      left: "-19px",
                      top: "6px",
                      width: "15px",
                      height: "15px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: "9999px",
                      border: "none",
                      backgroundColor: "#fee2e2",
                      color: "#b91c1c",
                      cursor: "pointer",
                      padding: 0,
                    }}
                  >
                    <X style={{ width: "10px", height: "10px" }} />
                  </button>
                )}
                <span
                  style={{
                    width: `${LABEL_W}px`,
                    flexShrink: 0,
                    paddingRight: "4px",
                    boxSizing: "border-box",
                    fontSize: `${LABEL_SIZE}px`,
                    overflowWrap: "anywhere",
                  }}
                >
                  <EditableText
                    value={row.label}
                    onChange={(label) => patchRow(row.id, { label })}
                    editable={editable}
                    hint='Label'
                    font={font(400, LABEL_SIZE)}
                    maxWidth={LABEL_W - 4}
                    title='Click to rename this field'
                  />
                </span>
                <span style={{ width: `${COLON_W}px`, flexShrink: 0, fontSize: `${LABEL_SIZE}px` }}>
                  :
                </span>
                <EditableWrapText
                  value={row.value}
                  onChange={(value) => patchRow(row.id, { value })}
                  editable={editable}
                  placeholder='-'
                  title='Click to edit this value'
                  font={font(weight, own)}
                  maxTextWidth={VALUE_W}
                  style={{
                    ...WRAPPING_VALUE_STYLE,
                    textAlign: "left",
                    fontSize: `${own}px`,
                    lineHeight: `${Math.max(20, own * 1.13)}px`,
                    fontWeight: weight,
                    color: finding ? RED : undefined,
                  }}
                />
              </div>
            )
          })}
        </div>

        <Gap size={25.4} min={4} />

        {/* ── COMMENTS ── */}
        <div style={{ ...BLOCK, display: "flex", alignItems: "baseline" }}>
          <span
            style={{
              fontWeight: 700,
              fontSize: `${size("headings")}px`,
              lineHeight: 1.25,
              color: NAVY,
              whiteSpace: "nowrap",
            }}
          >
            <EditableText
              value={data.commentsLabel}
              onChange={(commentsLabel) => onChange({ commentsLabel })}
              editable={editable}
              hint='Label'
              font={font(700, size("headings"))}
              title='Click to rename this heading'
            />
          </span>
          {/* Empty, so it stands on the heading's baseline. */}
          <span
            style={{ flex: 1, marginLeft: "8px", height: "1px", backgroundColor: GOLD_LINE }}
          />
        </div>
        <Gap size={8.6} min={4} />
        <EditableOverlay
          value={data.comments}
          onChange={(text) => onChange({ comments: text })}
          editable={editable}
          multiline
          title='Click to edit the comments'
          style={{ flexShrink: 0 }}
          editorStyle={{
            fontSize: `${comments.size}px`,
            fontFamily: CARD_SERIF,
            lineHeight: COMMENT_LINE_HEIGHT,
            // Room for three lines however short the printed comment is.
            minHeight: `${comments.size * COMMENT_LINE_HEIGHT * 3}px`,
            zIndex: 2,
          }}
        >
          <div
            style={{
              fontSize: `${comments.size}px`,
              lineHeight: COMMENT_LINE_HEIGHT,
              whiteSpace: "pre",
            }}
          >
            {/* A blank line the lab typed still has to take a line's height. */}
            {(comments.lines.length ? comments.lines : ["-"]).map((line, i) => (
              <div key={i}>{line || " "}</div>
            ))}
          </div>
        </EditableOverlay>

        <Gap size={8} min={8} />

        {/* ── QR CODE & TERMS ── */}
        <div style={{ ...BLOCK, marginTop: "auto", display: "flex", alignItems: "center" }}>
          {data.showQr && (
            <>
              <div style={{ marginLeft: "1.3px", flexShrink: 0, lineHeight: 0 }}>
                {/* Never blank: an empty string is not something the encoder accepts. */}
                <QRCode value={data.qrValue || " "} size={QR_SIZE} />
              </div>
              <div
                style={{
                  width: "1px",
                  height: "50.5px",
                  flexShrink: 0,
                  margin: "0 13px 0 22.5px",
                  backgroundColor: GOLD_LINE,
                }}
              />
            </>
          )}
          <div style={{ minWidth: 0, color: NAVY, paddingBottom: "10px" }}>
            <div
              style={{
                fontWeight: 400,
                fontSize: `${size("termsLine")}px`,
                lineHeight: 1.2,
              }}
            >
              <EditableText
                value={data.termsLine ?? ""}
                onChange={(termsLine) => onChange({ termsLine })}
                editable={editable}
                hint='Terms line'
                font={font(400, size("termsLine"))}
                title='Click to edit the terms line'
              />
            </div>
            <div
              style={{
                fontFamily: CARD_SANS,
                fontWeight: 700,
                fontSize: `${size("websiteLine")}px`,
                lineHeight: 1.2,
                color: "#00006c",
              }}
            >
              <EditableText
                value={data.websiteLine ?? ""}
                onChange={(websiteLine) => onChange({ websiteLine })}
                editable={editable}
                hint='Website'
                font={font(700, size("websiteLine"), CARD_SANS)}
                title='Click to edit the website'
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
