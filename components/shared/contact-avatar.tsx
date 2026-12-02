import { cn } from "@/lib/utils";

interface ContactAvatarProps {
  name: string;
  size?: "sm" | "md" | "lg";
  online?: boolean;
  className?: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const SIZE_CLASSES = {
  sm: "h-7 w-7 text-[10.5px]",
  md: "h-9 w-9 text-xs",
  lg: "h-11 w-11 text-sm",
} as const;

export function ContactAvatar({
  name,
  size = "md",
  online,
  className,
}: ContactAvatarProps) {
  return (
    <div className={cn("relative inline-flex shrink-0", className)}>
      <div
        aria-hidden="true"
        className={cn(
          "flex items-center justify-center rounded-full border border-border bg-primary-light font-semibold text-primary-light-foreground select-none",
          SIZE_CLASSES[size]
        )}
      >
        {getInitials(name)}
      </div>
      {online !== undefined ? (
        <span
          aria-label={online ? "Online" : "Offline"}
          className={cn(
            "absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-card",
            online ? "bg-primary" : "bg-tertiary/60"
          )}
        />
      ) : null}
    </div>
  );
}

