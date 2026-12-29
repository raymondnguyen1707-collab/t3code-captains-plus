import { LayoutGridIcon } from "lucide-react";

/** The mark of the hub. A build for one company puts its logo here. */
export const HubMark = ({ className }: { readonly className?: string }) => (
  <LayoutGridIcon aria-hidden className={className} />
);
