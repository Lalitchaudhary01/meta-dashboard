import * as React from "react";
import { cn } from "@/lib/utils";

interface AvatarProps extends React.HTMLAttributes<HTMLDivElement> {
  initials: string;
}

function Avatar({ initials, className, ...props }: AvatarProps) {
  return (
    <div
      className={cn(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-primary-light text-xs font-semibold text-primary-light-foreground select-none",
        className
      )}
      {...props}
    >
      {initials}
    </div>
  );
}

export { Avatar };

