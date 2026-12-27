import { useRef } from "react";
import { Camera, Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useAvatarUpload } from "@/hooks/useAvatarUpload";
import { useProfile } from "@/hooks/useProfile";

/** Ta photo, avec l'appareil qui dit qu'elle se change d'un toucher. */
export function ProfilePhoto({ size }: { size: number }) {
  const { user } = useAuth();
  const { pseudo, avatarUrl } = useProfile(user?.email?.split("@")[0] ?? "Toi");
  const upload = useAvatarUpload();
  const input = useRef<HTMLInputElement>(null);
  const Badge = upload.isPending ? Loader2 : Camera;

  return (
    <>
      <button
        type="button"
        aria-label="Changer ta photo"
        disabled={upload.isPending}
        onClick={() => input.current?.click()}
        className="relative shrink-0"
        style={{ width: size, height: size }}
      >
        {avatarUrl ? (
          <img src={avatarUrl} alt="" className="h-full w-full rounded-full object-cover" />
        ) : (
          <span
            aria-hidden
            className="flex h-full w-full items-center justify-center rounded-full bg-white/[0.09] font-extrabold"
            style={{ fontSize: size * 0.42 }}
          >
            {pseudo.charAt(0).toUpperCase()}
          </span>
        )}
        <span
          aria-hidden
          className="absolute -bottom-0.5 -right-0.5 flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 border-[#0b0a10] bg-[#1b1a23] text-primary-glow"
        >
          <Badge className={upload.isPending ? "h-3 w-3 animate-spin" : "h-3 w-3"} />
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        aria-label="Photo de profil"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) upload.mutate(file);
          event.target.value = "";
        }}
      />
    </>
  );
}
