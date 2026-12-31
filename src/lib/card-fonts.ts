import { useEffect, useState } from "react"
import serif400 from "@fontsource/gentium-book-plus/files/gentium-book-plus-latin-400-normal.woff2?url"
import serif400Italic from "@fontsource/gentium-book-plus/files/gentium-book-plus-latin-400-italic.woff2?url"
import serif700 from "@fontsource/gentium-book-plus/files/gentium-book-plus-latin-700-normal.woff2?url"
import sans700 from "@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff2?url"

/**
 * The portrait memo card's typefaces, shipped with the app so the card reads the same on
 * the lab's machines and on the phone of whoever scans it.
 *
 * Registered from script rather than with @font-face rules on purpose. The exporters
 * (html-to-image) collect every @font-face in the page's stylesheets on every export, so
 * a rule here would change how all the other certificates export too — and that lookup
 * throws in Firefox. The portrait card hands the exporters its own CSS instead, from
 * {@link cardFontEmbedCss}.
 */

const SERIF = "GRC Card Serif"
const SANS = "GRC Card Sans"

export const CARD_SERIF = `"${SERIF}", Georgia, "Times New Roman", serif`
export const CARD_SANS = `"${SANS}", "Segoe UI", Arial, sans-serif`

const FACES = [
  { family: SERIF, weight: "400", style: "normal", url: serif400 },
  { family: SERIF, weight: "400", style: "italic", url: serif400Italic },
  { family: SERIF, weight: "700", style: "normal", url: serif700 },
  { family: SANS, weight: "700", style: "normal", url: sans700 },
]

function toDataUrl(buffer: ArrayBuffer): string {
  let binary = ""
  for (const byte of new Uint8Array(buffer)) binary += String.fromCharCode(byte)
  return `data:font/woff2;base64,${btoa(binary)}`
}

let loading: Promise<string> | null = null

/** Loads and registers the faces once; resolves to the CSS an export has to carry. */
function loadCardFonts(): Promise<string> {
  loading ??= Promise.all(
    FACES.map(async ({ family, weight, style, url }) => {
      const response = await fetch(url)
      if (!response.ok) throw new Error(`Could not load ${family} ${weight}`)
      const buffer = await response.arrayBuffer()
      const css = `@font-face{font-family:"${family}";font-weight:${weight};font-style:${style};src:url(${toDataUrl(buffer)}) format("woff2")}`
      document.fonts.add(await new FontFace(family, buffer, { weight, style }).load())
      return css
    }),
  )
    .then((rules) => rules.join("\n"))
    .catch((err) => {
      // Forgotten rather than kept, so the next card or export tries again.
      loading = null
      throw err
    })
  return loading
}

/** The CSS for an export. Empty if the fonts are out of reach: the fallbacks then print. */
export async function cardFontEmbedCss(): Promise<string> {
  try {
    return await loadCardFonts()
  } catch (err) {
    console.error("Card fonts unavailable", err)
    return ""
  }
}

/**
 * Re-renders its caller once the faces are in. The card measures its text to decide where
 * lines break, and a measurement taken in the fallback face breaks them somewhere else.
 */
export function useCardFonts(): void {
  const [, setReady] = useState(false)
  useEffect(() => {
    let live = true
    cardFontEmbedCss().then(() => live && setReady(true))
    return () => {
      live = false
    }
  }, [])
}
