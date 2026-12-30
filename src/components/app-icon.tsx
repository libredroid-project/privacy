import { APP_ICON } from "@/lib/brand";

export function AppIcon({ size = "md" }: { size?: "sm" | "md" }) {
  const pixels = size === "sm" ? 24 : 28;
  return <img src={APP_ICON} width={pixels} height={pixels} alt="" className="shrink-0" />;
}
