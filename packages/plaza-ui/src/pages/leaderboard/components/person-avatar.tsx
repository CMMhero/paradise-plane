import { AvatarBorder, usePersonStyles } from "../../../components/cosmetics";
import { Avatar, AvatarFallback, AvatarImage } from "../../../components/ui/avatar";

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase())
      .join("") || "?"
  );
}

const AVATAR_PX = { sm: 24, default: 32, lg: 40 } as const;

export function PersonAvatar({
  name,
  url,
  size = "default",
  sub,
}: {
  name: string;
  url: string | null;
  size?: "sm" | "default" | "lg";
  /** Their Collection border comes from the surrounding `PeopleStyles`. */
  sub?: string;
}) {
  const { border } = usePersonStyles(sub);
  return (
    <AvatarBorder border={border} size={AVATAR_PX[size]}>
      <Avatar size={size}>
        {url && <AvatarImage src={url} alt="" />}
        <AvatarFallback>{initials(name)}</AvatarFallback>
      </Avatar>
    </AvatarBorder>
  );
}
