# Mobile UI/UX Libraries & Skills Installation Plan

## Context & Objective

The project currently uses:
- **Expo SDK 57** + React Native 0.86
- **Expo Router v57** for navigation
- **Uniwind (Tailwind CSS v4)** for styling via `className`
- **@expo/ui** for some primitives (BottomSheet, Switch, Host/RNHostView)
- **lucide-react-native** for icons
- **react-native-reanimated** for animations
- **react-native-gesture-handler** for gestures
- **react-native-svg** for vector graphics
- **zustand** + **TanStack Query** for state/data

Goal: Identify and install **top-tier React Native/Expo UI/UX libraries** that:
1. Integrate seamlessly with the existing Uniwind + Expo stack
2. Provide high-quality, accessible components
3. Support dark mode and theming via CSS variables
4. Have good TypeScript support
5. Don't add significant bundle size

---

## Current Stack Analysis

| Category | Current | Assessment |
|----------|---------|------------|
| Styling | Uniwind (Tailwind v4) | ✅ Excellent |
| Navigation | Expo Router | ✅ Excellent |
| Icons | lucide-react-native + @expo/material-symbols | ✅ Good |
| Animation | react-native-reanimated 4.x | ✅ Excellent |
| Gestures | react-native-gesture-handler | ✅ Good |
| State | Zustand + TanStack Query | ✅ Excellent |
| UI Primitives | @expo/ui (limited) + custom | ⚠️ Could improve |
| Charts/Visualization | None | ❌ Missing |
| Form Handling | Manual | ⚠️ Could improve |

---

## Recommended Libraries

### Tier 1: Core Component Libraries (Pick ONE)

#### Option A: **Tamagui** (Recommended for this stack)
- **Why**: Built for React Native + Web, excellent Uniwind/Tailwind integration, compiler optimizations, theming via CSS variables
- **Install**: `npx expo install tamagui @tamagui/animations-reanimated @tamagui/config @tamagui/font-inter @tamagui/lucide-react-native`
- **Size**: ~30KB gzipped (tree-shaken)
- **Compatibility**: Works with Expo Router, Uniwind, Reanimated

#### Option B: **NativeBase v3** 
- **Why**: Comprehensive component library, theming, dark mode, accessible
- **Install**: `npx expo install native-base react-native-svg react-native-safe-area-context`
- **Size**: ~80KB gzipped
- **Note**: Uses its own styling system (Styled System), may conflict with Uniwind

#### Option C: **React Native Paper** (Material Design 3)
- **Why**: Material You design, accessible, theming
- **Install**: `npx expo install react-native-paper react-native-vector-icons`
- **Size**: ~60KB gzipped
- **Note**: Material Design only, may not match custom design

**Recommendation**: **Tamagui** — best Uniwind integration, universal, performant, uses CSS variables for theming (matches existing `global.css` approach).

---

### Tier 2: Enhancement Libraries (Add All)

| Library | Purpose | Install Command |
|---------|---------|-----------------|
| **React Native Skia** | GPU-accelerated 2D graphics, charts, complex animations | `npx expo install @shopify/react-native-skia` |
| **Reanimated Carousel** | Smooth carousels/sliders | `npx expo install react-native-reanimated-carousel` |
| **FlashList** (Already installed) | High-performance lists | ✅ `@shopify/flash-list` |
| **React Native Gesture Handler** (Already installed) | Gesture handling | ✅ |
| **Motiv** | Spring animations wrapper | `npx expo install motiv` |
| **React Native MMKV** | Fast key-value storage | `npx expo install react-native-mmkv` |
| **Expo Blur** | Blur views for modals/overlays | `npx expo install expo-blur` |
| **React Native Bottom Sheet** (Already via @expo/ui) | Bottom sheets | ✅ `@expo/ui` |

---

### Tier 3: Developer Experience

| Library | Purpose | Install Command |
|---------|---------|-----------------|
| **React Native Testing Library** | Component testing | `npx expo install @testing-library/react-native @testing-library/jest-native` |
| **Storybook** | Component development | `npx expo install @storybook/react-native` |
| **Reactotron** | Debugging | `npx expo install reactotron-react-native` |

---

### Tier 4: Form & Validation

| Library | Purpose | Install Command |
|---------|---------|-----------------|
| **React Hook Form** + **Zod** (Already have Zod) | Form handling + validation | `npx expo install react-hook-form @hookform/resolvers` |
| **Conform** | Server-first forms | Alternative to RHF |

---

### Tier 5: Vercel/Cloud Skills (For reference)

From available skills:
- `vercel:ai-sdk` — AI integration
- `vercel:nextjs` — Next.js patterns (web app)
- `vercel:deploy` — Deployment
- `vercel:storage` — Vercel KV/Blob/Postgres

---

## Implementation Plan

### Phase 1: Install Tamagui Core (Day 1)
```bash
cd apps/mobile
npx expo install tamagui @tamagui/animations-reanimated @tamagui/config @tamagui/font-inter @tamagui/lucide-react-native @tamagui/web
```

**Configuration** (`apps/mobile/tamagui.config.ts`):
- Extend `@tamagui/config/v3`
- Map Uniwind CSS variables to Tamagui tokens
- Configure fonts (Spline Sans already used)
- Enable compiler with `babel-preset-expo` + `tamagui` plugin

### Phase 2: Install Enhancement Libraries (Day 2)
```bash
cd apps/mobile
npx expo install @shopify/react-native-skia react-native-reanimated-carousel motiv expo-blur react-native-mmkv
npx expo install react-hook-form @hookform/resolvers
```

### Phase 3: Create Design System Wrapper (Day 3)
Create `apps/mobile/src/ui/` directory with:
- `tokens.ts` — Tamagui token definitions (colors, spacing, typography from `global.css`)
- `components/` — Wrapper components using Tamagui primitives
- `themed.tsx` — Themed component exports

### Phase 4: Migration Strategy (Day 4-5)
1. Keep existing Uniwind components working
2. New components use Tamagui
3. Gradually migrate high-impact components (Button, Card, Input, Modal, Sheet)
4. Update `note-editor.tsx` and `history` screens to use new components

---

## Skills to Install/Reference

### From Project Skills (Already Available)
```json
{
  "building-native-ui": "Mobile UI development patterns",
  "react-native": "React Native best practices",
  "supabase-postgres-best-practices": "If using Supabase",
  "ui-ux-pro-max": "UI/UX design principles"
}
```

### Additional Skills to Consider Adding
```bash
# These would be added to .claude/skills/ if available
# - expo-router-advanced
# - tamagui-integration
# - react-native-skia-patterns
# - reanimated-advanced
```

---

## Verification Checklist

- [ ] `bun run check-types` passes in `apps/mobile`
- [ ] `npx expo start` runs without errors
- [ ] Tamagui components render correctly (test with a simple Button)
- [ ] Dark mode works via CSS variables
- [ ] Reanimated animations still work
- [ ] FlashList still works
- [ ] Bundle size impact < 50KB gzipped
- [ ] Existing Uniwind components still work

---

## Risk Mitigation

| Risk | Mitigation |
|------|------------|
| Tamagui conflicts with Uniwind | Use `tamagui` only for new components; keep Uniwind for existing |
| Bundle size increase | Tree-shake Tamagui; only import used components |
| TypeScript errors | Install `@tamagui/types` and configure `tsconfig.json` |
| Reanimated version mismatch | Tamagui v1 requires Reanimated 3.x, but we have 4.x — use `@tamagui/animations-reanimated` v1 which supports Reanimated 4 |

---

## Next Steps

1. **User approval** of library selection (Tamagui vs NativeBase vs Paper)
2. **Install Tier 1** (Tamagui core)
3. **Install Tier 2** (Enhancement libraries)
4. **Create design system wrapper** 
5. **Migrate key screens** (note editor, history diff)

Would you like me to proceed with **Option A: Tamagui** as the core component library, or do you prefer NativeBase/Paper?