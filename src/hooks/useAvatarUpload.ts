import { useAuth } from "@/hooks/use-auth";
import { useUserMutation } from "@/hooks/useUserMutation";
import { useProfile } from "@/hooks/useProfile";
import { supabase } from "@/integrations/supabase/client";
import { shrinkPhotoForSquare } from "@/lib/image";

const MAX_BYTES = 10 * 1024 * 1024;
/** La carte joueur affiche la photo sur 244 points, soit 732 pixels d'un iPhone. */
const SHORT_SIDE = 768;

/** Change la photo de profil, puis efface les anciennes. */
export function useAvatarUpload() {
  const { user } = useAuth();
  const { updateAvatar } = useProfile(user?.email?.split("@")[0] ?? "Toi");
  return useUserMutation(
    async (userId, file: File) => {
      if (file.size > MAX_BYTES) throw new Error("Photo trop lourde : 10 Mo au maximum.");
      const photo = await shrinkPhotoForSquare(file, SHORT_SIDE);
      const avatars = supabase.storage.from("avatars");
      const path = `${userId}/avatar-${Date.now()}.jpg`;
      const { error } = await avatars.upload(path, photo, {
        upsert: true,
        contentType: "image/jpeg",
      });
      if (error) throw error;
      await updateAvatar(avatars.getPublicUrl(path).data.publicUrl);
      const { data: files } = await avatars.list(userId);
      const old = (files ?? []).map((f) => `${userId}/${f.name}`).filter((name) => name !== path);
      if (old.length > 0) await avatars.remove(old);
    },
    { success: "Photo mise à jour" },
  );
}
