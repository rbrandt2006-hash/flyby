import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { MessageSquare, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ChatDockProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A search is running: shown as a dot on the button while the window is closed. */
  busy?: boolean;
  /** The planner itself. Fills the window; scrolls inside itself as needed. */
  children: ReactNode;
}

/**
 * The trip planner as a chat window behind a button in the corner, so the
 * home page leads with the traveler's own trips and calendar rather than a
 * chat box. It holds the same planner that used to sit at the top of the page.
 *
 * Rendered into <body> so no animated or scrolling parent can shift or clip
 * it. It sits below the full-page hotel step (z-40), the app's header and
 * mobile nav (z-50) and every dialog (z-50), all of which the planner opens
 * on top of itself.
 */
export function ChatDock({ open, onOpenChange, busy = false, children }: ChatDockProps) {
  return createPortal(
    <>
      <AnimatePresence>
        {open && (
          <motion.section
            key="chat-dock"
            role="dialog"
            aria-label="Trip planner"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className={cn(
              "fixed z-30 flex flex-col overflow-hidden bg-card shadow-xl",
              // Phones: the whole space between the header and the bottom nav.
              "inset-x-0 top-14 bottom-12 border-y border-border",
              // Larger screens: a window above the button. Its height leaves the
              // 4rem header, a 1rem gap and the 6rem it sits above the bottom.
              "md:inset-auto md:right-6 md:bottom-20 md:rounded-lg md:border",
              "md:w-[min(720px,calc(100vw-3rem))] md:h-[min(780px,calc(100vh-9.5rem))]",
            )}
          >
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-muted/40 px-4 py-2.5">
              <h2 className="text-sm font-semibold">Trip planner</h2>
              <Button variant="ghost" size="icon-sm" onClick={() => onOpenChange(false)} aria-label="Close trip planner">
                <X className="h-4 w-4" />
              </Button>
            </header>
            <div className="flex min-h-0 flex-1 flex-col">{children}</div>
          </motion.section>
        )}
      </AnimatePresence>

      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        aria-label={open ? "Close trip planner" : "Open trip planner"}
        aria-expanded={open}
        title={open ? "Close trip planner" : "Plan a trip"}
        className={cn(
          "fixed z-30 right-4 bottom-16 md:right-6 md:bottom-6 flex h-10 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium",
          "bg-primary text-primary-foreground shadow-lg transition-colors hover:bg-primary/90",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          // On a phone the open window covers this corner and has its own close button.
          open && "hidden md:flex",
        )}
      >
        {open ? <X className="h-4 w-4" /> : <MessageSquare className="h-4 w-4" />}
        <span>{open ? "Close" : "Plan a trip"}</span>
        {!open && busy && (
          <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-background" aria-hidden />
        )}
      </button>
    </>,
    document.body,
  );
}
