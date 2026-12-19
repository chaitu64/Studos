# Modern, interactive UI refresh — design

## Intent
Make the StuDos Expo app feel like a polished, current student app people enjoy returning to. Visual and interaction polish only — no new features.

## Constraints
- Frontend only. Never modify `backend/` (check `git diff --name-only -- backend/` is empty).
- Keep the black / white / crimson identity (`src/constants/theme.ts`).
- No new dependencies: Reanimated, gesture-handler and expo-haptics are already installed.
- Respect reduce-motion, keep accessibility labels/roles, readable contrast. Must work on web and Android.
- Build on the uncommitted dark-dock work; don't overwrite it.

## Findings that shape the approach
- 92 files import theme tokens, but only ~10 use the shared `Button`/`Card`; most screens hand-roll `Pressable` + `StyleSheet`. So token changes reach far, component changes reach little.
- Motion primitives already exist (`ScalePressable`, `FadeInSlide`, `SpringPop`, `AnimatedSegmentedTabs`) and feed skeletons already shimmer. The gaps are: haptics only in Button/Chip, no list entrance motion, no tab-press scroll-to-top, `Shadows.primaryGlow` is black not crimson.

## Approaches
1. **Foundation, then screen-by-screen (chosen).** Shared haptics helper + token tweaks + entrance motion, then polish Home → Explore → Profile → Chat one at a time, verifying each in the browser. Steady, reviewable.
2. Rewrite every screen onto the shared components. Most consistent, but touches ~146 files at once; high regression risk.
3. Tokens only. Cheapest, but adds no interactivity.

## Design
- `src/utils/haptics.ts`: `tapHaptic()` / `selectHaptic()` / `successHaptic()`, no-op on web, never throws. Button and Chip use it; feed actions (like/save/spark), filter pills and tab bar presses call it.
- Theme: `Shadows.primaryGlow` becomes a real crimson glow; `Shadows.card` slightly deeper.
- `FadeInSlide` stagger: first ~6 feed rows fade/slide in on first mount only (reduce-motion respected).
- Home: pressing the Home tab while on Home scrolls to top (`useScrollToTop`); empty/error-state buttons use the shared `Button`.
- Next phases (each its own pass): Explore, Profile, Chat — same toolkit, plus per-screen layout fixes found while viewing them.

## Left to the builder
Exact easing/durations within the existing motion style (snappy, 150–220 ms).
