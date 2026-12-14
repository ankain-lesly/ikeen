# Cross-Platform `Library` Design Decisions (Design Grill Record)

This document records the platform-by-platform UI/UX design review conducted for iKeen's **Library** (Cloud Media & Assets Vault) across **Mobile**, **Web**, and **Desktop**. The goal was to eliminate generic generated templates, bordered filter pills, filler subtitles, square-cropped bordered thumbnails, flashy badges/sparkles, and redundant chrome in favor of platform-native, high-signal minimalism.

---

## 1. Mobile (`apps/mobile/src/app/library.tsx`)

### Design Audit Findings
- Stacked header `+ Upload` pill button + full-width bordered search input + 4 bordered filter pills pushed content down the screen.
- Every image was wrapped in `p-1` + `rounded-xl` + `border`, feeling like a generic web grid instead of a native mobile gallery.
- The Lightbox bottom bar rendered 4 pill chips, including a bright primary `Ask iKeen` pill with a `Sparkles` icon.
- Native `@expo/ui` primitives (`SingleChoiceSegmentedButtonRow`, `DropdownMenu`, `BottomSheet`, `TextInput`) were under-utilized.

### Question 1 — Main Library Screen Layout, Filters & Grid
**Options Evaluated:**
1. **(Recommended) Native Photos-style**: Clean minimal header (Back, Title, collapsible Search icon, Upload icon), native `@expo/ui` `SingleChoiceSegmentedButtonRow` for `All / Images / Audio / Files`, and edge-to-edge tight photo grid (hairline gaps, no borders) grouped by date.
2. **Minimalist Header + Bottom Floating Filter**: Edge-to-edge photo grid with no top filter bar; float a compact `@expo/ui` `HorizontalFloatingToolbar` at the bottom for filtering + upload.
3. **Always-Visible Search + Segmented Control**: Keep search always visible using native `@expo/ui` `TextInput` + `SingleChoiceSegmentedButtonRow`, with edge-to-edge 3-column grid and no date headers.

**Selected Decision:** **Option 1 with Masonry Grid setup** (`FlashList` v2 `masonry` layout + collapsible native header search + `@expo/ui` `SingleChoiceSegmentedButtonRow` + borderless thumbnails).

---

### Question 2 — Asset Viewer (Lightbox) & Actions
**Options Evaluated:**
1. **(Recommended) Immersive Native Viewer**: Tap to hide/show chrome, minimal top bar (Back + `@expo/ui` `DropdownMenu` for *Set as App Background*, *Copy Link*, *Ask iKeen*), and a quiet bottom bar with *Share* + *Details* (`@expo/ui` `BottomSheet` for file info). Zero pill chips or `Sparkles`.
2. **Immersive Viewer + Monochrome Bottom Toolbar**: Four quiet monochrome icon+label buttons (*Share*, *Copy*, *Set Background*, *Ask iKeen*, no pills/badges) and *Details* in an `@expo/ui` `BottomSheet`.
3. **Sheet-Only Preview**: Skip full-screen modal and open assets in a native `@expo/ui` `ModalBottomSheet` with preview + action list.

**Selected Decision:** **Option 1 (Immersive Native Viewer)** — tap-to-toggle HUD, `@expo/ui` `DropdownMenu` for secondary actions, quiet bottom bar (`Share` + `Details`), and `@expo/ui` `BottomSheet` for metadata.

---

## 2. Web (`apps/web/app/(workspace)/app/library/page.tsx`)

### Design Audit Findings
- Filler subtitle (`"X assets across your notes, uploads, and AI creations"`) added noise.
- Four `rounded-full border` filter pills instead of clean typographic tabs.
- Forced `aspect-square rounded-xl border` cards ignored the existing [`MasonryGrid`](../../apps/web/components/ui/masonry-grid.tsx) component.
- Previewing wide images in a narrow side `Sheet` cramped the media.

### Question 3 — `/app/library` Layout, Filters & Preview
**Options Evaluated:**
1. **(Recommended) Editorial Masonry + Clean Toolbar**: Single quiet header row (`Library` title + inline borderless text tabs `All / Images / Audio / Files` + minimal search + quiet `Upload` button, zero filler subtitle), natural-aspect `MasonryGrid` (zero card borders, subtle hover filename & quick-copy), and a clean centered backdrop **Lightbox** (with quiet top-right action bar: *Set as Background*, *Copy Link*, *Open*, *Close*).
2. **Masonry + Side Sheet Inspector**: Keep side `Sheet` inspector on the right for metadata/audio/files, but switch the main canvas to borderless `MasonryGrid` and clean underline text tabs.
3. **Split View (Google Photos / Finder style)**: Borderless `MasonryGrid` on the left + quiet collapsible detail panel on the right when an item is selected.

**Selected Decision:** **Option 1 (Editorial Masonry + Clean Toolbar + Centered Lightbox)**.

---

## 3. Desktop (`apps/desktop/src/components/library/LibraryView.tsx`)

### Design Audit Findings (per `ikeen-desktop-design`)
- Two stacked top bars (header + filter/search bar) consumed vertical workspace.
- Neon `#39ff14` `Upload` button competed with the sidebar's primary `New Note` CTA.
- Forced `aspect-square rounded-lg border` grid clipped natural image aspect ratios.
- Generic boxed `Dialog` preview lacked native desktop ergonomics.

### Question 4 — Desktop Library Toolbar, Grid & Preview
**Options Evaluated:**
1. **(Recommended) Single-Bar Linear/Bear Minimalism + Lightbox**: Single `h-14` toolbar (Sidebar trigger, `Library` title, borderless text tabs, compact inline search, quiet ghost `Refresh` + subtle outline `Upload`), borderless Masonry grid for images & hairline monospace rows for Audio/Files, and a distraction-free keyboard-navigable Lightbox (`←`/`→`, `Esc`).
2. **Finder/Obsidian Split Inspector**: Single `h-14` toolbar + borderless Masonry grid on the left, and a persistent right-hand inspector pane (preview, inline audio player, metadata, actions) when an asset is clicked instead of a lightbox overlay.
3. **Single Toolbar + Frameless Dialog**: Single `h-14` toolbar + borderless Masonry grid with a frameless `Dialog` preview and keyboard `←`/`→` navigation.

**Selected Decision:** **Option 2 (Finder/Obsidian Split Inspector)** — single `h-14` toolbar + borderless Masonry grid / hairline monospace rows on the left, and a collapsible right-hand inspector pane (preview, inline audio player, monospace metadata, and actions) when an asset is selected, with `↑`/`↓`/`←`/`→` & `Esc` keyboard ergonomics.
