import type { ComponentType } from "react"

import {
  PORTRAIT_FONT_FIELDS,
  SMALL_FONT_FIELDS,
  type FontField,
  type SmallCardDesign,
} from "@/lib/custom-report"
import { cardFontEmbedCss } from "@/lib/card-fonts"
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  CustomSmallReportCard,
  type CustomSmallReportCardProps,
} from "./CustomSmallReportCard"
import { PORTRAIT_HEIGHT, PORTRAIT_WIDTH, PortraitSmallReportCard } from "./PortraitSmallReportCard"

interface SmallCardTemplate {
  Card: ComponentType<CustomSmallReportCardProps>
  width: number
  height: number
  fontFields: readonly FontField[]
  /** Past this the rows crowd what sits under them; the card's height is fixed. */
  maxRows: number
  hasSignature: boolean
  /** Set when the card uses fonts the exporters have to be handed. */
  fontCss?: () => Promise<string>
}

/** What the builder and the read-only view need to know about each design of the card. */
export const SMALL_CARD_TEMPLATES: Record<SmallCardDesign, SmallCardTemplate> = {
  classic: {
    Card: CustomSmallReportCard,
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    fontFields: SMALL_FONT_FIELDS,
    maxRows: 10,
    hasSignature: true,
  },
  portrait: {
    Card: PortraitSmallReportCard,
    width: PORTRAIT_WIDTH,
    height: PORTRAIT_HEIGHT,
    fontFields: PORTRAIT_FONT_FIELDS,
    maxRows: 8,
    hasSignature: false,
    fontCss: cardFontEmbedCss,
  },
}
