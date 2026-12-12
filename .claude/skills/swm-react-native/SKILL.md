---
name: swm-react-native
description: "Software Mansion's React Native patterns (New Architecture) for animations (Reanimated 4), gestures (Gesture Handler 3), SVG icons and charts, and worklets/threading. Use when building or reviewing any animation, gesture, swipe, sheet, icon, chart, or UI-thread work in Arth."
license: MIT
---

> **Arth note (vendored):** trimmed copy of `software-mansion-labs/skills` → `react-native-best-practices` (see `.claude/skills/README.md`). Only the animations, gestures, svg and multithreading sub-skills are included. Arth's rules in `CLAUDE.md` win over this skill — in particular, any library it suggests installing needs the dependency review and owner approval first.

# React Native Best Practices

Software Mansion's production patterns for React Native apps on the New Architecture.

Read the relevant sub-skill for the topic at hand. All sub-skills are in `references/`.

## Sub-skills

| Sub-skill | When to use |
|-----------|------------|
| `references/animations/SKILL.md` | CSS transitions, CSS animations, CSS pseudo-selectors and callbacks, shared value animations, GPU shader animations (WebGPU, TypeGPU), layout animations (entering/exiting, transitions, keyframes), scroll-driven animations, animation functions (withSpring, withTiming, withDecay), core hooks (useSharedValue, useAnimatedStyle), interpolation, particle systems, procedural noise, SDF rendering, animation performance, 120fps, accessibility, Reanimated 4 |
| `references/gestures/SKILL.md` | Tap, pan, pinch, rotation, swipe, long press, fling, hover, drag, Pressable, RectButton, Swipeable, DrawerLayout, VirtualGestureDetector, gesture composition, gesture testing -- any touch interaction with Gesture Handler |
| `references/svg/SKILL.md` | Vector graphics, icons, charts, illustrations using React Native SVG |
| `references/multithreading/SKILL.md` | Multithreading, react-native-worklets, background processing, Worker Runtimes, UI thread, scheduleOnUI, scheduleOnRN, Serializable, Synchronizable, offloading computation from the JS thread |
