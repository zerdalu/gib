import { NodeFrame, type NodePort } from "@/components/node-frame";
import { Link } from "@router/index";
import { NodePortSides, NodePortTones } from "@/variants";
import { ArrowLeftIcon } from "@phosphor-icons/react";
import type { ReactElement } from "react";

const NOT_FOUND_PORTS: readonly NodePort[] = [
  { side: NodePortSides.Top, tone: NodePortTones.Muted, id: "not-found-in" },
];

export function NotFound(): ReactElement {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col items-center justify-center px-6 py-10 text-text-primary">
      <NodeFrame active ports={NOT_FOUND_PORTS} className="w-full" contentClassName="flex flex-col gap-4 p-panel">
        <div className="flex flex-col gap-1.5">
          <span className="font-mono text-xs tracking-mono text-accent-primary uppercase">404</span>
          <h1 className="font-title text-xl font-heading tracking-heading text-text-primary">Page not found</h1>
          <p className="font-sans text-sm leading-relaxed text-text-secondary">
            The route you requested does not exist or has moved.
          </p>
        </div>

        <div>
          <Link
            to="/"
            className="inline-flex h-control-md min-h-hit min-w-hit items-center gap-2 rounded-control border border-node-border bg-node-glass px-control-px-md font-mono text-xs font-ui tracking-mono text-text-primary shadow-control focus-ring transition-control duration-control ease-ui hover:border-border-strong hover:bg-surface-hover active:scale-press active:bg-surface-active"
          >
            <ArrowLeftIcon aria-hidden="true" className="size-4 shrink-0" />
            <span>Back to home</span>
          </Link>
        </div>
      </NodeFrame>
    </main>
  );
}
