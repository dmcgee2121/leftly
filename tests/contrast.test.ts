import { describe, expect, it } from 'vitest'

// Contrast regression guard (LFT-086). The app is dark-only: text colors come from tailwind.config.js and the surfaces are
// the translucent gradients in src/index.css, composited here over the page color at their LIGHTEST point (worst case).
const configPath: string = '../tailwind.config.js'
const config = (await import(/* @vite-ignore */ configPath)).default as { theme: { extend: { colors: Record<string, Record<string, string>> } } }
const colors = config.theme.extend.colors

type Rgb = [number, number, number]
const hex = (value: string): Rgb => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16)) as Rgb
function over(top: Rgb, alpha: number, bottom: Rgb): Rgb {
  return top.map((channel, i) => Math.round(channel * alpha + bottom[i] * (1 - alpha))) as Rgb
}
function luminance([r, g, b]: Rgb) {
  const f = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
export function contrastRatio(a: Rgb, b: Rgb) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const page = hex('#061317')
const surfaces: Record<string, Rgb> = {
  page,
  glass: over([18, 48, 56], 0.78, page),
  shell: over([14, 33, 41], 0.94, page),
  shellSoft: over([14, 33, 41], 0.84, page),
  shellAccent: over(over([16, 70, 66], 0.52, [14, 33, 41]), 1, page),
  // Hero: its lightest stop plus the mint glow in the top right corner.
  hero: over([98, 233, 184], 0.22, over([14, 92, 78], 0.95, page)),
}
const slate = (shade: string) => hex(colors.slate[shade])
const cyan = (shade: string) => hex(colors.cyan[shade])

describe('text contrast meets WCAG AA', () => {
  it('measures the helper correctly', () => {
    expect(contrastRatio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 0)
    expect(contrastRatio([255, 255, 255], [255, 255, 255])).toBe(1)
  })

  // [label, text color, surfaces it sits on, minimum]. 4.5 for normal text; 3 only for large text (18px+ or 14px bold+).
  const rows: Array<[string, () => Rgb, string[], number]> = [
    ['body text slate-100', () => slate('100'), ['page', 'glass', 'shell', 'shellSoft', 'shellAccent'], 4.5],
    ['helper text slate-300', () => slate('300'), ['page', 'glass', 'shell', 'shellSoft', 'shellAccent'], 4.5],
    ['helper text slate-400', () => slate('400'), ['page', 'glass', 'shell', 'shellSoft', 'shellAccent'], 4.5],
    ['small label slate-500', () => slate('500'), ['page', 'glass', 'shell', 'shellSoft', 'shellAccent'], 4.5],
    ['accent text cyan-300', () => cyan('300'), ['page', 'glass', 'shell', 'shellSoft', 'shellAccent'], 4.5],
    ['accent text cyan-100', () => cyan('100'), ['page', 'glass', 'shell', 'shellSoft', 'shellAccent'], 4.5],
    ['hero white text', () => [255, 255, 255], ['hero'], 4.5],
    ['hero caption and detail cyan-100', () => cyan('100'), ['hero'], 4.5],
    ['hero detail cyan-50', () => cyan('50'), ['hero'], 4.5],
    ['input placeholder', () => hex('#8aa0a8'), ['page', 'glass', 'shell'], 4.5],
  ]
  for (const [label, color, onSurfaces, minimum] of rows) {
    for (const name of onSurfaces) {
      it(`${label} on ${name}`, () => {
        expect(contrastRatio(color(), surfaces[name])).toBeGreaterThanOrEqual(minimum)
      })
    }
  }
})
