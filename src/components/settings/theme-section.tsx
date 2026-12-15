import { Button, parseFlatThemeColors, ThemeModePicker } from "@pziel/pureui";
import { useMemo, useState } from "react";
import { CodeEditor } from "@/components/ui/code-editor";
import { jsonEditorExtensions } from "@/lib/theme/editor-theme";
import { applyDefaults, diffOverrides } from "@/lib/theme/overrides";
import { useTheme } from "@/lib/theme/theme-context";
import { DEFAULT_THEME_COLORS } from "@/lib/theme/theme-defaults";

function ColorEditor() {
  const { colors, effectiveMode, setColors } = useTheme();
  const effective = applyDefaults(colors, DEFAULT_THEME_COLORS);
  const [text, setText] = useState(() => JSON.stringify(effective, null, 2));

  const parsed = parseFlatThemeColors(text);
  const extensions = useMemo(
    () => jsonEditorExtensions(effectiveMode === "dark"),
    [effectiveMode],
  );

  return (
    <div className="mt-2 flex flex-col gap-2">
      <span className="text-xs text-muted-foreground">
        Customize colors per mode. Each token shows its current value; edit a
        value to override it, or set it back to the default to clear the
        override.
      </span>
      <div className="h-64 border border-border">
        <CodeEditor
          value={text}
          onChange={setText}
          extensions={extensions}
          ariaLabel="Theme colors JSON"
        />
      </div>
      <div className="flex justify-end">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={parsed === null}
          onClick={() =>
            parsed !== null &&
            setColors(diffOverrides(parsed, DEFAULT_THEME_COLORS))
          }
        >
          Save
        </Button>
      </div>
    </div>
  );
}

export function ThemeSection() {
  const { mode, setMode } = useTheme();

  return (
    <section className="flex flex-col gap-1">
      <h2 className="text-lg font-medium">Theme</h2>
      <span className="text-xs text-muted-foreground">
        Choose the app appearance, or follow your OS preference.
      </span>
      <ThemeModePicker value={mode} onValueChange={setMode} className="mt-2" />
      <ColorEditor />
    </section>
  );
}
