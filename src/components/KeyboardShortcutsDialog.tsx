import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLanguage } from "@/contexts/LanguageContext";
import { KEYBOARD_SHORTCUT_GUIDE, type ShortcutGuidePlatform, type ShortcutGuideVariant } from "@/lib/keyboardShortcutGuide";

function getPlatformLabel(platform: ShortcutGuidePlatform | undefined) {
  if (platform === "mac") return "Mac";
  if (platform === "windows") return "Win/Linux";
  return null;
}

function ShortcutVariantPill({ variant }: { variant: ShortcutGuideVariant }) {
  const platformLabel = getPlatformLabel(variant.platform);

  return (
    <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1.5">
      {platformLabel ? (
        <span className="rounded-full border border-white/10 bg-white/[0.08] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/55">
          {platformLabel}
        </span>
      ) : null}
      <span className="flex flex-wrap items-center gap-1 text-xs text-white/80">
        {variant.keys.map((key, index) => (
          <span key={`${variant.keys.join("-")}-${key}-${index}`} className="flex items-center gap-1">
            {index > 0 ? <span className="text-white/35">+</span> : null}
            <kbd className="min-w-[1.85rem] rounded-md border border-white/12 bg-black/30 px-2 py-1 text-center text-[11px] font-semibold uppercase tracking-[0.08em] text-white/92 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
              {key}
            </kbd>
          </span>
        ))}
      </span>
    </div>
  );
}

export function KeyboardShortcutsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useLanguage();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>{t("settings.shortcutsDialogTitle")}</DialogTitle>
          <DialogDescription>{t("settings.shortcutsDialogDescription")}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 md:grid-cols-2">
          {KEYBOARD_SHORTCUT_GUIDE.map((section) => (
            <section
              key={section.titleKey}
              className="rounded-[var(--surface-radius)] border border-white/10 bg-white/[0.03] p-4"
            >
              <h3 className="mb-3 text-sm font-semibold uppercase tracking-[0.16em] text-white/58">
                {t(section.titleKey)}
              </h3>
              <div className="space-y-3">
                {section.entries.map((entry) => (
                  <div
                    key={entry.descriptionKey}
                    className="rounded-[var(--surface-radius-sm)] border border-white/8 bg-black/20 p-3"
                  >
                    <p className="text-sm text-foreground">{t(entry.descriptionKey)}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {entry.variants.map((variant) => (
                        <ShortcutVariantPill
                          key={`${entry.descriptionKey}-${variant.platform || "all"}-${variant.keys.join("-")}`}
                          variant={variant}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            className="border-white/12 bg-white/[0.03] text-foreground hover:bg-white/[0.06]"
            onClick={() => onOpenChange(false)}
          >
            {t("common.close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
