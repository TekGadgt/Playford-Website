# Playford brand guide

Playford is an open-source music notation project named after John Playford (1623-1686), the English music publisher behind *The English Dancing Master* (1651).

## The logo

A half note with its stem down, which is also the letter P, with a forte sign (f) below it. Together they read "Pf".

The logo gets simpler as it gets smaller. Pick the version by its rendered height:

| Version | Height | Files | Typical use |
|---|---|---|---|
| Full (P, f and staff) | 64px and up | `logo/playford-full-*.svg` | Site header, README, large app icons |
| Compact (P and f) | 24 to 63px | `logo/playford-compact-*.svg` | Toolbars, avatars, small app icons |
| Small (P only) | Under 24px | `logo/playford-small-*.svg` | Favicon, menu bar |

`-light` files go on light backgrounds and `-dark` files go on dark ones. All have transparent backgrounds.

Use the `-mono-` files only where brand color is unavailable. The full mono version uses gray staff lines; for strict one-color printing, use compact or small.

### Rules

- Clear space on every side: at least a quarter of the logo's height.
- Do not recolor, rotate, stretch or outline it, or add effects.
- Do not put it on a photo or a busy background.
- Do not use the f on its own.

## Color

Madder red and iron gall ink. Madder is a traditional red dye, and Playford's home city of Norwich was known for its dyed cloth.

| Role | Light theme | Dark theme | Use |
|---|---|---|---|
| Background | Ivory `#F3EEE2` | Ink `#292332` | Page background, flat, no texture |
| Text | Ink `#292332` | Ivory `#F3EEE2` | Text and the logo's P and f |
| Accent | Madder `#A12820` | Light madder `#F0917F` | The logo's staff lines, links, buttons, focus |
| Secondary | Brown `#7A5A3A` | Ochre `#CCA778` | Section rules, captions, small details |
| Score | White `#FFFFFF` | White `#FFFFFF` | Behind music notation only |

Contrast against the theme background:

| | Light | Dark |
|---|---|---|
| Text | 13.1:1 | 13.1:1 |
| Accent | 6.4:1 | 6.6:1 |
| Secondary | 5.4:1 | 6.8:1 |

All pass WCAG AA for body text, but only in the theme they are listed for. Madder on ink is 2.1:1 and ochre on ivory is 1.9:1, so never swap them.

- Always underline links in text. Color alone does not mark them clearly enough.
- Button text is ivory on madder (light) or ink on light madder (dark).
- Madder is a brand color, not an error color. Errors need an icon and words.
- **Music notation is always black on white, in both themes.** Brand colors never go on the score. White is close to ivory, so give the score a visible border in the secondary color.

```css
:root {
  color-scheme: light dark;
  --bg: #F3EEE2;
  --text: #292332;
  --accent: #A12820;
  --on-accent: #F3EEE2;
  --secondary: #7A5A3A;
  --score-bg: #FFFFFF;
  --score-ink: #000000;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #292332;
    --text: #F3EEE2;
    --accent: #F0917F;
    --on-accent: #292332;
    --secondary: #CCA778;
  }
}
```

## Type

- **Headings:** IM Fell English, a revival of 17th-century type. 32px and up only, since it gets rough when small.
- **Everything else:** Atkinson Hyperlegible, designed for low-vision readers. 18px body, 1.6 line height.
- **Code and PTF:** Atkinson Hyperlegible Mono.

Self-host all three. The name is always "Playford" in text, with a capital P. The package and command are `playford`.

## Layout

Staff lines are the visual signature: thin horizontal rules in the secondary color, with a visible gap wherever something sits on them, as in the logo. Use them to divide sections, not as wallpaper.

Avoid parchment textures, distressed effects, blackletter, stock treble clefs, gradients and drop shadows.

## Voice

Plain, specific and a little dry. Say what works today and what does not. Lead with writing music, then accessibility, then AI as an optional helper that uses your own key.

## Alt text

- Logo as branding: `alt="Playford"`
- Logo inside a link home: `alt="Playford home"`
- Logo next to the word "Playford": `alt=""`
- Logo shown as an example in this guide: `A half note with its stem down, forming a letter P, on three staff lines, with a forte sign below.`
