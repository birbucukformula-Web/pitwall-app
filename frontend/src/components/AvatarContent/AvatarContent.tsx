import { resolveAvatarSrc } from "../../utils/avatar";

type AvatarContentProps = {
  avatar?: string | null;
  initials: string;
  alt?: string;
};

export default function AvatarContent({
  avatar,
  initials,
  alt = "Profil fotoğrafı",
}: AvatarContentProps) {
  const src = resolveAvatarSrc(avatar);
  if (src) {
    return (
      <img
        src={src}
        alt={alt}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          borderRadius: "50%",
          display: "block",
        }}
      />
    );
  }

  return <>{initials}</>;
}
