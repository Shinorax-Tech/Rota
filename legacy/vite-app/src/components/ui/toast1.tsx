// 21st.dev "Toast" (sonner toast with an Undo action), adapted for Rota:
// one Toaster styled like Rota's ink pill, and an undo helper the actions call
// after ticking or deleting something.
import { toast, Toaster } from "sonner";

/** Mount once, above the tab bar */
export function RotaToaster() {
  return (
    <Toaster
      position="bottom-center"
      offset={{ bottom: "calc(6.5rem + env(safe-area-inset-bottom))" }}
      mobileOffset={{ bottom: "calc(6.5rem + env(safe-area-inset-bottom))", left: 16, right: 16 }}
      visibleToasts={2}
      toastOptions={{
        duration: 5000,
        unstyled: true,
        classNames: {
          toast:
            "flex w-full items-center gap-3 rounded-full bg-[#1c1626] py-2.5 pr-2.5 pl-5 text-sm text-white shadow-lg shadow-black/15",
          content: "min-w-0 flex-1",
          title: "truncate font-medium",
          description: "truncate text-xs text-white/60",
          actionButton:
            "shrink-0 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-[#1c1626] transition-transform active:scale-95",
        },
      }}
    />
  );
}

/** "Done · Undo" toast. The undo runs at most once. */
export function undoToast(title: string, onUndo: () => void, description?: string) {
  let used = false;
  toast(title, {
    description,
    action: {
      label: "Undo",
      onClick: () => {
        if (used) return;
        used = true;
        onUndo();
      },
    },
  });
}

/** Same pill, no action: tells people a save didn't reach the server */
export function errorToast(title: string, description?: string) {
  toast(title, { description, id: title });
}

/** Same pill, no action: confirms something worked */
export function infoToast(title: string, description?: string) {
  toast(title, { description });
}
