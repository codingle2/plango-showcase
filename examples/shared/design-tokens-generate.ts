/**
 * tokens.json 하나로 Web·Admin 의 CSS 변수, TypeScript 상수, Flutter 의 Dart 상수를 만든다.
 *
 *   node scripts/generate.ts          파일을 새로 만든다
 *   node scripts/generate.ts --check  만들어 둔 파일이 최신인지, 대비와 분기점이 규칙에 맞는지 검사한다
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { contrast, mix } from './color.ts'

const packageDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const repoDir = join(packageDir, '..', '..')
const tokens = JSON.parse(readFileSync(join(packageDir, 'tokens.json'), 'utf8'))

interface Theme {
  label: string
  pro: boolean
  scheme: 'light' | 'dark'
  accentMix: { with: string; keep: number }
  roles: Record<string, string>
}
interface ShadowLayer {
  y: number
  blur: number
  color: string
  alpha: number
}
const themes = Object.entries(tokens.color.themes as Record<string, Theme>)
const numbers = (group: Record<string, number>) => Object.entries(group)
const NOTICE = '이 파일은 packages/design-tokens/tokens.json 에서 자동으로 만들어진다. 직접 고치지 않는다.'
const COMMAND = '값을 바꾸려면 tokens.json 을 고치고 저장소 루트에서 npm run tokens 를 실행한다.'

/* ───────── CSS ───────── */
const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
const channels = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)).join(' ')
const cssShadow = (layers: ShadowLayer[]) =>
  layers.map((s) => `0 ${s.y}px ${s.blur}px rgb(${channels(s.color)} / ${s.alpha})`).join(', ')
const cssFamily = (names: string[]) =>
  names.map((name) => (/[^a-z-]/i.test(name) ? `'${name}'` : name)).join(', ')
const percent = (ratio: number) => `${Math.round(ratio * 100)}%`

function themeCss({ scheme, accentMix, roles }: Theme): string[] {
  const dark = scheme === 'dark'
  const { alpha } = tokens.color
  const hover = dark ? ['#ffffff', alpha.hoverDark] : ['#0e0f10', alpha.hoverLight]
  return [
    `color-scheme: ${scheme};`,
    ...Object.entries(roles).map(([name, value]) => `--color-${kebab(name)}: ${value};`),
    `--color-hover: rgb(${channels(hover[0])} / ${hover[1]});`,
    `--color-accent: color-mix(in srgb, var(--accent) ${percent(accentMix.keep)}, ${accentMix.with});`,
    ...Object.entries(tokens.shadow as Record<string, Record<string, ShadowLayer[]>>).map(
      ([name, value]) => `--shadow-${name}: ${cssShadow(value[scheme])};`,
    ),
  ]
}

function buildCss(): string {
  const { font, motion, color } = tokens
  const shared = [
    '/* 사용자가 고른 강조색. 앱이 style 속성으로 덮어쓴다 */',
    `--accent: ${color.accents[0]};`,
    '/* 목표·메모·분류처럼 테마와 상관없이 늘 밝은 색 위에 놓이는 글자 */',
    `--color-on-content: ${color.onContent};`,
    `--color-accent-soft: color-mix(in srgb, var(--color-accent) ${percent(color.alpha.accentSoft)}, transparent);`,
    `--color-accent-ring: color-mix(in srgb, var(--color-accent) ${percent(color.alpha.accentRing)}, transparent);`,
    ...Object.entries(font.family as Record<string, string[]>).map(
      ([n, v]) => `--font-${n}: ${cssFamily(v)};`,
    ),
    ...numbers(font.size).map(([n, v]) => `--font-size-${n}: ${v}px;`),
    ...numbers(font.weight).map(([n, v]) => `--font-weight-${n}: ${v};`),
    ...numbers(font.lineHeight).map(([n, v]) => `--line-height-${n}: ${v};`),
    ...numbers(font.letterSpacing).map(([n, v]) => `--letter-spacing-${n}: ${v}em;`),
    ...numbers(tokens.space).map(([n, v]) => `--space-${n}: ${v}px;`),
    ...numbers(tokens.radius).map(([n, v]) => `--radius-${n}: ${v}px;`),
    ...numbers(motion.duration).map(([n, v]) => `--duration-${n}: ${v}ms;`),
    ...Object.entries(motion.easing as Record<string, number[]>).map(
      ([n, v]) => `--ease-${n}: cubic-bezier(${v.join(', ')});`,
    ),
    ...numbers(tokens.zIndex).map(([n, v]) => `--z-${n}: ${v};`),
  ]
  const block = (selector: string, lines: string[]) =>
    `${selector} {\n${lines.map((line) => `  ${line}`).join('\n')}\n}\n`
  const [[, base], ...rest] = themes
  return [
    `/* ${NOTICE}\n   ${COMMAND} */`,
    block(':root,\n[data-theme]', [...themeCss(base), ...shared]),
    ...rest.map(([id, theme]) => block(`[data-theme='${id}']`, themeCss(theme))),
  ].join('\n')
}

/* ───────── TypeScript ───────── */
function buildTs(): string {
  const list = (values: string[]) => `[${values.map((value) => `'${value}'`).join(', ')}] as const`
  const themeLines = themes.map(
    ([id, t]) =>
      `  { id: '${id}', label: '${t.label}', isPro: ${t.pro}, background: '${t.roles.background}', surface: '${t.roles.surface}', text: '${t.roles.text}' },`,
  )
  return `// ${NOTICE}
// ${COMMAND}

export const THEME_TOKENS = [
${themeLines.join('\n')}
] as const

export const ACCENT_COLORS = ${list(tokens.color.accents)}
export const GOAL_COLORS = ${list(tokens.color.goals)}
export const NOTE_COLORS = ${list(tokens.color.notes)}
export const BREAKPOINTS = { ${numbers(tokens.breakpoint)
    .map(([n, v]) => `'${n}': ${v}`)
    .join(', ')} } as const
`
}

/* ───────── Dart ───────── */
const DIGITS: Record<string, string> = { '2': 'two', '3': 'three', '4': 'four' }
/** 'page-dialog' → 'pageDialog', '2xl' → 'twoXl' (Dart 이름은 숫자로 시작할 수 없다) */
const dartName = (name: string) =>
  name
    .replace(/^(\d)(\w)/, (_, digit, next) => DIGITS[digit] + next.toUpperCase())
    .replace(/-(\w)/g, (_, letter) => letter.toUpperCase())
const dartColor = (hex: string, alpha = 1) =>
  `Color(0x${Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0')}${hex.slice(1).toLowerCase()})`
const double = (value: number) => `${value}`

function buildDart(): string {
  const { font, motion, color } = tokens
  const group = (name: string, comment: string, lines: string[]) =>
    `/// ${comment}\nabstract final class ${name} {\n${lines.map((line) => `  ${line}`).join('\n')}\n}\n`
  const sizes = (values: Record<string, number>, type = 'double') =>
    numbers(values).map(([n, v]) => `static const ${type} ${dartName(n)} = ${double(v)};`)
  const colorList = (name: string, values: string[]) => [
    `static const List<Color> ${name} = [`,
    ...values.map((value) => `  ${dartColor(value)},`),
    '];',
  ]
  const shadow = (name: string, scheme: string, layers: ShadowLayer[]) => [
    `static const List<BoxShadow> ${name}${scheme[0].toUpperCase()}${scheme.slice(1)} = [`,
    ...layers.map(
      (s) =>
        `  BoxShadow(offset: Offset(0, ${s.y}), blurRadius: ${s.blur}, color: ${dartColor(s.color, s.alpha)}),`,
    ),
    '];',
  ]
  const roles = Object.keys(themes[0][1].roles)
  const palette = `/// 테마 하나의 색 역할. 화면은 색상값이 아니라 역할을 부른다.
class PlanGoPalette {
  const PlanGoPalette({
    required this.label,
    required this.isPro,
    required this.isDark,
    required this.accentMixWith,
    required this.accentKeep,
${roles.map((role) => `    required this.${role},`).join('\n')}
  });

  final String label;
  final bool isPro;
  final bool isDark;

  /// 사용자가 고른 강조색을 이 색과 섞어 테마에 맞는 대비를 만든다.
  final Color accentMixWith;

  /// 섞을 때 사용자의 강조색이 차지하는 비율.
  final double accentKeep;
${roles.map((role) => `  final Color ${role};`).join('\n')}

  Color accentFrom(Color accent) =>
      Color.lerp(accentMixWith, accent, accentKeep)!;
}
`
  const themeEnum = `/// 고를 수 있는 테마와 색.
enum PlanGoThemeId {
${themes
  .map(([id, t]) =>
    [
      `  ${id}(`,
      '    PlanGoPalette(',
      `      label: '${t.label}',`,
      `      isPro: ${t.pro},`,
      `      isDark: ${t.scheme === 'dark'},`,
      `      accentMixWith: ${dartColor(t.accentMix.with)},`,
      `      accentKeep: ${t.accentMix.keep},`,
      ...roles.map((role) => `      ${role}: ${dartColor(t.roles[role])},`),
      '    ),',
      '  )',
    ].join('\n'),
  )
  .join(',\n')};

  const PlanGoThemeId(this.palette);

  final PlanGoPalette palette;
}
`
  const parts = [
    `// ${NOTICE}\n// ${COMMAND}\n\nimport 'package:flutter/animation.dart';\nimport 'package:flutter/painting.dart';\n`,
    palette,
    themeEnum,
    group('PlanGoColors', '테마와 상관없이 쓰는 콘텐츠 색과 투명도.', [
      ...colorList('accents', color.accents),
      ...colorList('goals', color.goals),
      ...colorList('notes', color.notes),
      `static const Color onContent = ${dartColor(color.onContent)};`,
      ...sizes(color.alpha),
    ]),
    group('PlanGoFonts', '글꼴 이름.', [
      `static const String sans = '${font.family.sans[1]}';`,
      `static const String note = '${font.family.note[0]}';`,
    ]),
    group('PlanGoFontSize', '글자 크기.', sizes(font.size)),
    group(
      'PlanGoFontWeight',
      '글자 굵기.',
      numbers(font.weight).map(([n, v]) => `static const FontWeight ${dartName(n)} = FontWeight.w${v};`),
    ),
    group('PlanGoLineHeight', '글자 크기에 대한 줄 높이의 배수.', sizes(font.lineHeight)),
    group('PlanGoLetterSpacing', '글자 크기에 대한 자간의 비율(em).', sizes(font.letterSpacing)),
    group('PlanGoSpace', '간격.', sizes(tokens.space)),
    group('PlanGoRadius', '모서리 둥글기.', sizes(tokens.radius)),
    group(
      'PlanGoShadow',
      '그림자.',
      Object.entries(tokens.shadow as Record<string, Record<string, ShadowLayer[]>>).flatMap(
        ([name, value]) => Object.entries(value).flatMap(([scheme, layers]) => shadow(name, scheme, layers)),
      ),
    ),
    group('PlanGoMotion', '움직임의 길이와 속도 곡선.', [
      ...numbers(motion.duration).map(
        ([n, v]) => `static const Duration ${dartName(n)} = Duration(milliseconds: ${v});`,
      ),
      ...Object.entries(motion.easing as Record<string, number[]>).map(
        ([n, v]) => `static const Cubic ${dartName(n)} = Cubic(${v.join(', ')});`,
      ),
    ]),
    group('PlanGoBreakpoint', '화면 폭 분기점.', sizes(tokens.breakpoint)),
  ]
  return parts.join('\n')
}

/* ───────── 검사 ───────── */
/** 일반 글자의 최소 대비 (WCAG AA) */
const MIN_CONTRAST = 4.5

function contrastProblems(): string[] {
  const problems: string[] = []
  const expect = (label: string, front: string, back: string) => {
    const ratio = contrast(front, back)
    if (ratio < MIN_CONTRAST) problems.push(`대비 부족 ${ratio.toFixed(2)}:1 - ${label}`)
  }
  for (const [id, { roles, accentMix }] of themes) {
    for (const back of ['background', 'surface', 'surfaceSubtle'])
      for (const front of ['text', 'textSecondary', 'textMuted', 'danger', 'holiday', 'success', 'warning'])
        expect(`${id}: ${back} 위의 ${front}`, roles[front], roles[back])
    expect(`${id}: danger 위의 onDanger`, roles.onDanger, roles.danger)
    for (const accent of tokens.color.accents as string[]) {
      const shown = mix(accent, accentMix.with, accentMix.keep)
      expect(`${id}: 강조색 ${accent} 위의 onAccent`, roles.onAccent, shown)
      expect(`${id}: surface 위의 강조색 ${accent}`, shown, roles.surface)
    }
  }
  for (const note of tokens.color.notes as string[])
    expect(`메모색 ${note} 위의 onContent`, tokens.color.onContent, note)
  return problems
}

/** CSS 의 @media 는 변수를 못 쓴다. 숫자를 직접 적는 대신 분기점 토큰과 같은지 검사한다 */
function breakpointProblems(): string[] {
  const allowed = new Set(
    Object.values(tokens.breakpoint as Record<string, number>).flatMap((v) => [v, v + 1]),
  )
  const cssFiles = (dir: string) =>
    readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => /\.(css|vue)$/.test(entry.name))
      .map((entry) => join(entry.parentPath, entry.name))
  return ['web', 'admin'].flatMap((app) =>
    cssFiles(join(repoDir, 'apps', app, 'src')).flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/\((?:min|max)-width:\s*(\d+)px\)/g)]
        .filter(([, width]) => !allowed.has(Number(width)))
        .map(([, width]) => `분기점 토큰에 없는 폭 ${width}px - ${relative(repoDir, file)}`),
    ),
  )
}

const outputs: [string, string][] = [
  [join(packageDir, 'generated', 'tokens.css'), buildCss()],
  [join(packageDir, 'generated', 'tokens.ts'), buildTs()],
  [join(repoDir, 'apps', 'mobile', 'lib', 'core', 'theme', 'plango_tokens.g.dart'), buildDart()],
]

if (process.argv.includes('--check')) {
  const read = (file: string) => (existsSync(file) ? readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : null)
  const problems = [
    ...outputs
      .filter(([file, content]) => read(file) !== content)
      .map(([file]) => `오래된 파일 - ${relative(repoDir, file)} (npm run tokens 로 다시 만든다)`),
    ...contrastProblems(),
    ...breakpointProblems(),
  ]
  if (problems.length) {
    console.error(problems.join('\n'))
    process.exit(1)
  }
  console.log('디자인 토큰 검사 통과: 생성 파일, 글자 대비, 분기점')
} else {
  for (const [file, content] of outputs) {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, content)
    console.log(`만듦: ${relative(repoDir, file)}`)
  }
}
