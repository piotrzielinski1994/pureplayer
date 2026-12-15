import {
  APP_TOKENS,
  applyDefaults as applyTwoSection,
  diffOverrides as diffTwoSection,
  type TwoSectionColors,
} from "@pziel/pureui";
import type {
  AppTokenName,
  FullThemeColors,
  ThemeColors,
} from "@/lib/settings/settings";

type FlatColors = ThemeColors | FullThemeColors;

const NO_EDITOR_TOKENS: readonly never[] = [];

function toTwoSection(
  colors: FlatColors,
): TwoSectionColors<AppTokenName, never> {
  return {
    light: { tokens: colors.light, editor: {} },
    dark: { tokens: colors.dark, editor: {} },
  };
}

function toFlat(colors: TwoSectionColors<AppTokenName, never>): ThemeColors {
  return { light: colors.light.tokens, dark: colors.dark.tokens };
}

export function applyDefaults(
  overrides: ThemeColors,
  defaults: FullThemeColors,
): ThemeColors {
  return toFlat(
    applyTwoSection<AppTokenName, never>(
      toTwoSection(overrides),
      toTwoSection(defaults),
    ),
  );
}

export function diffOverrides(
  edited: ThemeColors,
  defaults: FullThemeColors,
): ThemeColors {
  return toFlat(
    diffTwoSection<AppTokenName, never>(
      toTwoSection(edited),
      toTwoSection(defaults),
      APP_TOKENS,
      NO_EDITOR_TOKENS,
    ),
  );
}
