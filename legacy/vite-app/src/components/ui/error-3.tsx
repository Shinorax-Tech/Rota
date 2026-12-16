// 21st.dev "500 Server Error Page" (olewandowski1/error-3), adapted for Rota:
// shown when a screen fails to draw. Retry redraws, "Start over" reloads the app.
import { Button } from "@/components/ui/button";
import { CircleAlert, RefreshCw } from "lucide-react";

export default function ErrorBlock({ onRetry, onReload }: { onRetry: () => void; onReload: () => void }) {
  return (
    <section role="alert" className="flex min-h-[60svh] w-full flex-col items-center justify-center gap-6 px-6 py-12 text-center text-foreground">
      <div className="flex size-16 items-center justify-center rounded-2xl border border-border bg-muted/30">
        <CircleAlert className="size-8 text-muted-foreground" aria-hidden="true" />
      </div>

      <div className="flex flex-col items-center gap-2">
        <h1 className="text-2xl font-bold tracking-tight">Something went wrong</h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          This screen didn’t load properly. It’s been reported, so it should get fixed. Trying again usually works.
        </p>
      </div>

      <div className="flex w-full max-w-xs flex-col items-center gap-2 sm:max-w-none sm:flex-row sm:justify-center">
        <Button className="w-full sm:w-auto" onClick={onRetry}>
          <RefreshCw className="mr-1.5 size-4" aria-hidden="true" />
          Try again
        </Button>
        <Button variant="outline" className="w-full sm:w-auto" onClick={onReload}>
          Start over
        </Button>
      </div>
    </section>
  );
}
