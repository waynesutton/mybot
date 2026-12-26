---
version: alpha
name: Avatar
description: Portrait inspector · Light controls for choosing a look, performing and sharing an avatar.
colors:
  paper: "#FFFFFF"
  ink: "#18191D"
  copy: "#60626B"
  fill: "#F2F3F6"
  fill-hover: "#E7E9ED"
  selection: "#E8EBEF"
  hairline: "rgb(16 21 31 / 0.09)"
  primary: "{colors.ink}"
  action: "{colors.primary}"
  inverse: "{colors.paper}"
  accent: "{colors.ink}"
typography:
  label:
    fontFamily: Figtree
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.36
  row:
    fontFamily: Figtree
    fontSize: 15px
    fontWeight: 400
    lineHeight: 1.36
    letterSpacing: -0.01em
  input:
    fontFamily: Figtree
    fontSize: 16px
    fontWeight: 400
  section:
    fontFamily: Figtree
    fontSize: 17px
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: -0.02em
  title:
    fontFamily: Figtree
    fontSize: 22px
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: -0.035em
  article:
    fontFamily: Figtree
    fontSize: 17px
    fontWeight: 400
    lineHeight: 1.58
  article-phone:
    fontFamily: Figtree
    fontSize: 17px
    fontWeight: 400
    lineHeight: 1.5
rounded:
  round: 20px
  rh: 10px
spacing:
  pad: 20px
  pad-phone: 16px
  pad-compact: 12px
  touch: 44px
motion:
  slide:
    duration: 240ms
    timingFunction: "cubic-bezier(0.23, 1, 0.32, 1)"
components:
  panel:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    width: 392px
    rounded: "{rounded.round}"
    padding: "{spacing.pad}"
  sheet:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.round}"
    padding: "{spacing.pad-phone}"
  landscape-panel:
    width: 310px
    padding: "{spacing.pad-compact}"
  tabs:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.copy}"
    rounded: 14px
  tab-selected:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.rh}"
  control-hover:
    backgroundColor: "{colors.fill-hover}"
    textColor: "{colors.ink}"
  divider:
    backgroundColor: "{colors.hairline}"
    height: 1px
  portrait:
    backgroundColor: "{colors.fill}"
    rounded: "{rounded.rh}"
    typography: "{typography.label}"
  personedit:
    backgroundColor: "{colors.action}"
    textColor: "{colors.inverse}"
    height: "{spacing.touch}"
    rounded: "{rounded.rh}"
  mood-selected:
    backgroundColor: "{colors.selection}"
    textColor: "{colors.ink}"
    rounded: "{rounded.rh}"
    height: 64px
  mood-phone:
    height: 52px
  action-row:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink}"
    typography: "{typography.row}"
    height: 48px
    rounded: "{rounded.rh}"
  dock:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.round}"
    padding: 6px
  dock-phone:
    rounded: 18px
    padding: 4px
  dock-button:
    textColor: "{colors.copy}"
    typography: "{typography.label}"
    height: 52px
    rounded: 14px
  dock-active:
    backgroundColor: "{colors.action}"
    textColor: "{colors.inverse}"
  about:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    width: 940px
    height: 740px
    typography: "{typography.article}"
    rounded: "{rounded.round}"
  about-nav:
    width: 228px
    typography: "{typography.row}"
  about-phone:
    typography: "{typography.article-phone}"
    rounded: 0px
---

## Overview

Avatar lets people choose a face, try an expression and speak through it. In the Portrait inspector, the face stays visible while a person works. Names under portraits help people find a familiar face. A small grid of labeled expressions makes it easy to try a mood without losing sight of the result.

## Colors

Use paper for the panel, trays, dock and About. Use ink for headings, icons and the primary action. Use copy for secondary labels and values. Keep portrait images, style previews, swatches and stage backgrounds in their own colors.

Give each selection a cue beyond color. Lift the current tab onto white. Outline a chosen portrait and bold its name. Pair a selected mood with a neutral fill and heavier label. Invert the active dock tool, camera view or playing action. Reserve the hairline for edges that otherwise disappear.

## Typography

Use the self-hosted Figtree family throughout. Set instructions and inactive labels in regular weight. Bold section headings, current values and active labels. Keep control names in sentence case and pair each dock icon with its visible label. Let long choices wrap instead of clipping them.

Use the title style for the desktop header and the section style for the phone header. Keep About in a single reading column with the article style. Tighten paragraph leading on phones while preserving type size. Use the input style for editable fields and reserve monospace for code.

## Layout

**Dock.** Talk starts a voice conversation. Its separate 44 px arrow opens Talk and Call. Mirror follows the camera and appears under both the Talk arrow and More on phones. Keep the outline on the Look and Act tab bar. Use neutral fills without borders for Change and All with a 44 px tap target. Customize stays solid. Keep the dock at 82% opacity over a 22 px blur with fully opaque labels. Use white in light mode and #202020 in dark mode. Use a solid background for reduced transparency or increased contrast.

**Desktop.** Float the inspector on the right. Center the avatar, status and dock in the remaining stage. Keep the Avatar mark, book, close button and Look, Act, State, Interact and Settings tabs in place as the body scrolls. Give the dock room to contract before it reaches the inspector.

**Phone.** Start the sheet at its middle height. Keep the face above the handle and the dock above the safe area. Let people tap, drag or use the arrow keys on the handle to move between peek, middle and expanded. At peek, keep hidden controls out of the tab order. Leave enough room at the end of the scroller for the last row to clear the dock.

**Short landscape.** Move the sheet into a narrower right panel and keep the compact dock on the left. Recalculate framing on resize, drag and rotation. Preserve the current tool, selection and portrait edits.

## Elevation & Depth

Use a soft shadow and fine edge where a surface floats over the stage. Give the selected tab a smaller shadow inside its recessed track. Separate controls within a section by space. Dim the stage behind About and leave it visible at full brightness while editing.

## Shapes

Give floating surfaces the larger corner radius and controls the smaller radius. Square off the bottom of a docked sheet and all corners of full-screen About. Keep portrait previews square. Use the oval face mark by the title and rounded line icons for tools and moods.

## Components

For signed-in admin screens, follow the [admin design patterns](.interface-design/system.md). They cover the shared date selector, chart rows, limit meters, account balances and responsive layouts.

### Look and Edit People

Start with the active style in a disclosure. Expand to a labeled preview grid. Respect shared links and saved styles, with Feelings as the fresh start. Show portrait controls only for People. Other styles keep their own options for color, material, light and movement.

Show five named portraits in one row and eight labeled moods in two rows of four. Use the current library size for each **All** link and **Show less** to fold the list. Keep an out-of-row selection visible when folded. After an edit, distinguish a custom look from the original preset.

Put **Edit People** below the portraits on desktop and beside Style on phones. Follow Mood with camera framing, studio light and material layers where supported. Keep Expression lines after Skin detail in Edit People → Skin. Keep Full, Face, Eyes and Mouth consistent between Look and the editor.

Open the editor in the panel. Keep Done, Shuffle, Undo, Reset and Share together. Preserve the reset confirmation and saved looks. Group Skin, Face, Eyes, Brows, Mouth, Hair, Glasses, Hat, Age and Body by name. Pair sliders with values and swatches with accessible names. In Eyes, keep color and shape first, then the eye, then the lashes.

### Act, State and Settings

Use two columns for actions and assistant states. Group Sleep with Head bob, Sway and Bounce under Stays on until stopped or replaced. Mark a running loop with a stop square. Tapping it again stops it, and choosing another move switches directly. Keep the dock tray in sync.

A second tap clears a manual mood or returns a manual state to Idle. A cleared mood stays clear during automatic blinking. Keep a required choice such as Style selected. Show the current caption under the state choices.

Keep Mouth in Look, between Mood and Background. Hide it on styles whose mouth is fixed. Lead Settings with Stage tools. Explain other locked controls beside them. Reveal the background picker when enabled. Keep Reset, Demo, About, Record, Clean view and Picture in picture together. Fold camera, voice and background seed controls under their respective headings.

### Homepage ring

Show one bot per card with only its name below. Use the pale stage `#eef0f2`, a flat card color per bot and corners at 8.5% of the card width. Let heads rise about a tenth of the card height above the top edge. Keep both neighbors in view on phones. Keep the dock and Close in reach, and show the focus outline on the name only for keyboard use. With reduced motion, skip the opening and jump between cards.

### Dock and trays

Keep Pick, Move, Moods, Act, Talk, Call, Copy face, Edit and Hide in that order on desktop. On phones keep Pick, Moods, Act, Talk, Call, More and Hide. Put Edit, Move, Tilt, Copy face, Demo, Reset and About in More where supported. Keep Show controls and Fit view reachable when needed.

Keep all ten avatar names visible in Pick. Put Cards first, on a dark tile, and Edit look or Edit People last. Use one row on desktop and rows of six at 710 px and below. Frame the selected portrait and bold its name. When the keyboard focus ring surrounds that button, omit the inner frame.

Open all moods in one tray. Sort mood labels alphabetically and keep every button the same size, even in a partial row. Keep the portrait visible and let the list scroll on short screens. Keep Angry in Moods and the temporary Scowl in Act. Give the chosen mood a neutral outline and use a dark fill for a playing action. Keep Stop within reach in both trays.

Match each tray to its trigger and clear the trigger when the tray closes. Keep Talk transparent at rest and after cancellation. Highlight it only while held, latched or live. Pair activity with the mic label or waveform. Preserve hold, cancel and hands-free behavior when the layout changes.

### About

Use the book button in the header, About in Settings and More, and the desktop info button to open the same dialog. Keep the close button visible. On desktop place the section list beside the article. On phones use a full-screen sheet with one selector showing the current section. Update it as the article scrolls.

Keep Share or embed and Costs deep links working. Expand a linked disclosure before positioning it. Keep guide text and credits in one place each. Trap focus and shortcuts in the dialog, then restore focus and the previous panel position on close.

### Interaction

On hover, give an idle tool a pale fill or deepen the fill of a row. Leave persistent selections visible. Give keyboard focus a contrasting outline distinct from selection. Expose pressed, checked, expanded and current states to assistive technology. Keep unavailable controls inert and their explanations readable.

Use the shared slide timing for changes in panel position. Track a drag directly. With reduced motion, settle immediately and jump to the requested article section without smooth scrolling.

## Do's and Don'ts

- While editing, keep the face, current choice and way back visible together. Do not change the avatar artwork to fit the controls.
- Use the same neutral selection language in the panel, dock, trays and guide. Do not bring back sage highlights or a permanently highlighted Talk button.
