"use client"

import { useMemo } from "react"

// Standard Code 128 bar/space module widths for symbol values 0..106.
// Values 0..105 have 6 alternating bar/space widths summing to 11 modules;
// value 106 (Stop) has 7 alternating bar/space widths summing to 13 modules.
const CODE128_PATTERNS: readonly string[] = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
]

const START_CODE_B = 104
const STOP_CODE = 106

/**
 * Encodes a printable ASCII string into Code 128B bar segments.
 * Returns individual black bar rectangles `{ x, width }` in module units
 * and the total width in modules (including 10-module quiet zones).
 */
export function encodeCode128B(value: string): {
  bars: Array<{ x: number; width: number }>
  totalModules: number
} {
  // Code 128B supports ASCII 32..126; replace unsupported chars with '?'
  const sanitized = Array.from(value || " ")
    .map((ch) => {
      const code = ch.charCodeAt(0)
      return code >= 32 && code <= 126 ? code : 63
    })

  const symbols: number[] = [START_CODE_B]
  let checksum = START_CODE_B

  sanitized.forEach((ascii, index) => {
    const sym = ascii - 32
    symbols.push(sym)
    checksum += (index + 1) * sym
  })

  symbols.push(checksum % 103)
  symbols.push(STOP_CODE)

  const quietModules = 10
  let cursor = quietModules
  const bars: Array<{ x: number; width: number }> = []

  for (const sym of symbols) {
    const pattern = CODE128_PATTERNS[sym]
    for (let i = 0; i < pattern.length; i++) {
      const w = Number(pattern[i])
      // Even indices (0, 2, 4, 6) are bars; odd indices are spaces
      if (i % 2 === 0) {
        bars.push({ x: cursor, width: w })
      }
      cursor += w
    }
  }

  return {
    bars,
    totalModules: cursor + quietModules,
  }
}

interface BarcodeProps {
  value: string
  height?: number
  moduleWidth?: number
}

/** Renders a scannable Code 128B SVG barcode with human-readable label. */
export function Barcode({ value, height = 60, moduleWidth = 1.5 }: BarcodeProps) {
  const { bars, totalModules } = useMemo(() => encodeCode128B(value), [value])
  const width = totalModules * moduleWidth
  const barHeight = height - 20

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      role="img"
      aria-label={`Code 128 barcode for ${value}`}
      className="max-w-full h-auto"
      style={{ background: "#fff", border: "1px solid #eee" }}
    >
      <rect x={0} y={0} width={width} height={height} fill="#fff" />
      <g fill="#000">
        {bars.map((bar, i) => (
          <rect
            key={i}
            x={bar.x * moduleWidth}
            y={5}
            width={bar.width * moduleWidth}
            height={barHeight}
          />
        ))}
      </g>
      <text
        x={width / 2}
        y={height - 4}
        textAnchor="middle"
        fontFamily="monospace"
        fontSize="12"
        fill="#000"
      >
        {value}
      </text>
    </svg>
  )
}
