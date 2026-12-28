import { Component, Suspense, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { ErrorState } from "@/components/error-state";

interface Props {
  children: ReactNode;
  label: string;
  floating?: boolean;
}

/** A missing on-demand bundle should leave navigation and other views usable. */
export class SectionLoader extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    const { children, label, floating } = this.props;
    const frame = floating
      ? "fixed inset-x-4 bottom-6 z-50 mx-auto w-auto max-w-md rounded-2xl bg-zinc-950 p-4 shadow-xl"
      : "w-full py-10";

    if (this.state.failed) {
      return (
        <div className={frame}>
          <ErrorState compact title={`Could not load ${label}`}
            description="Check your connection and reload this page."
            onRetry={() => window.location.reload()} retryLabel="Reload page" />
        </div>
      );
    }
    return (
      <Suspense fallback={
        <div className={frame} role="status">
          <div className="flex items-center justify-center gap-2 text-sm text-zinc-400">
            <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
            Loading {label}…
          </div>
        </div>
      }>
        {children}
      </Suspense>
    );
  }
}
