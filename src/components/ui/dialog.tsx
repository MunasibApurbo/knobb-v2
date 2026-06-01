import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "@/lib/icons/lucide-wrapper";

import { OVERLAY_SURFACE_CLASS } from "@/components/ui/surfaceStyles";
import { cn } from "@/lib/utils/utils";

const Dialog = DialogPrimitive.Root;

const DialogTrigger = DialogPrimitive.Trigger;

const DialogPortal = DialogPrimitive.Portal;

const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-[90] bg-black/10 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className,
    )}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, ...props }, ref) => {
  // Extract max-w classes to apply to the wrapper as well
  const maxWidthClass = className?.split(' ').find(c => c.startsWith('max-w-')) || "max-w-lg";

  return (
    <DialogPortal>
      <DialogOverlay />
      <div className="fixed inset-0 z-[91] flex items-center justify-center p-4 sm:p-6">
        <div className={cn("relative w-full", maxWidthClass)}>
          <DialogPrimitive.Content
            ref={ref}
            className={cn(
              `apple-popup-motion [--apple-popup-shift-y:18px] pointer-events-auto relative grid w-full max-h-[calc(100vh-2rem)] gap-4 overflow-y-auto rounded-[var(--overlay-radius)] p-6 text-foreground ${OVERLAY_SURFACE_CLASS} duration-200 sm:max-h-[calc(100vh-4rem)]`,
              className,
            )}
            {...props}
          >
            {children}
            <DialogPrimitive.Close
              data-dialog-close
              className="group absolute right-4 top-4 z-[92] flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-white/78 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-all hover:bg-white/12 hover:text-white active:scale-90"
            >
              <X className="h-5 w-5 transform transition-transform duration-300 group-hover:rotate-90" />
              <span className="sr-only">Close</span>
            </DialogPrimitive.Close>
          </DialogPrimitive.Content>
        </div>
      </div>
    </DialogPortal>
  );
});
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col space-y-1.5 text-center sm:text-left", className)} {...props} />
);
DialogHeader.displayName = "DialogHeader";

const DialogFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2", className)} {...props} />
);
DialogFooter.displayName = "DialogFooter";

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("text-lg font-semibold leading-none tracking-tight", className)}
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description ref={ref} className={cn("text-sm text-muted-foreground", className)} {...props} />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
};
