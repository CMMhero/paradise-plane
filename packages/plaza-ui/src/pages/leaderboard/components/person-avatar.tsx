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

export function PersonAvatar({
  name,
  url,
  size = "default",
}: {
  name: string;
  url: string | null;
  size?: "sm" | "default" | "lg";
}) {
  return (
    <Avatar size={size}>
      {url && <AvatarImage src={url} alt="" />}
      <AvatarFallback>{initials(name)}</AvatarFallback>
    </Avatar>
  );
}
