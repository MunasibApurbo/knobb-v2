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
import { cn } from "@/lib/utils/utils";
import { KEYBOARD_SHORTCUT_GUIDE, type ShortcutGuidePlatform, type ShortcutGuideVariant } from "@/lib/utils/keyboardShortcutGuide";

function getPlatformLabel(platform: ShortcutGuidePlatform | undefined) {
  if (platform === "mac") return "Mac";
  if (platform === "windows") return "Win/Linux";
  return null;
}

function ShortcutVariantPill({ variant }: { variant: ShortcutGuideVariant }) {
  const platformLabel = getPlatformLabel(variant.platform);

  return (
    <div className="flex items-center gap-2.5 rounded-full border border-white/8 bg-white/[0.04] px-3 py-1.5 shadow-sm transition-all hover:bg-white/[0.06]">
      {platformLabel ? (
        <span className="rounded-full border border-white/10 bg-white/[0.08] px-2 py-0.5 text-[9px] font-black uppercase tracking-[0.2em] text-white/45">
          {platformLabel}
        </span>
      ) : null}
      <span className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-white/75">
        {variant.keys.map((key, index) => (
          <span key={`${variant.keys.join("-")}-${key}-${index}`} className="flex items-center gap-1.5">
            {index > 0 ? <span className="text-white/20 font-light">+</span> : null}
            <kbd className="inline-flex min-w-[1.75rem] items-center justify-center rounded-[8px] border border-white/15 bg-black/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/95 shadow-[0_1px_2px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)]">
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
      <DialogContent className="max-w-4xl p-0 h-[85vh] overflow-hidden">
        <DialogHeader className="px-8 pt-8 pb-6 border-b border-white/[0.08]">
          <DialogTitle>{t("settings.shortcutsDialogTitle")}</DialogTitle>
          <DialogDescription>{t("settings.shortcutsDialogDescription")}</DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto scrollbar-thin">
          <div className="grid grid-cols-1 md:grid-cols-2">
            {KEYBOARD_SHORTCUT_GUIDE.map((section, sectionIndex) => (
              <section
                key={section.titleKey}
                className={cn(
                  "border-b border-white/[0.08] p-6 transition-colors hover:bg-white/[0.03]",
                  sectionIndex % 2 === 0 && "md:border-r border-white/[0.08]"
                )}
              >
                <div className="mb-6 flex items-center gap-3">
                  <div className="h-px w-6 bg-white/30" />
                  <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-white/40">
                    {t(section.titleKey)}
                  </h3>
                </div>
                <div className="space-y-6">
                  {section.entries.map((entry) => (
                    <div
                      key={entry.descriptionKey}
                      className="group relative"
                    >
                      <p className="mb-3 text-[14px] font-medium tracking-tight text-white/80 group-hover:text-white transition-colors">{t(entry.descriptionKey)}</p>
                      <div className="flex flex-wrap gap-2">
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
        </div>
      </DialogContent>
    </Dialog>
  );
}
