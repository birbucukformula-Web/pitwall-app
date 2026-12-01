import {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { authApi } from "../api/auth";
import { useAuth } from "./AuthContext";
import {
  AVATARS,
  isPresetAvatarId,
  resolveAvatarSrc,
  type PresetAvatar,
} from "../utils/avatar";

const STORAGE_PREFIX = "pitwall_avatar_";

type AvatarContextValue = {
  selectedAvatarId: string;
  selectedAvatar: PresetAvatar | null;
  avatarSrc: string | null;
  isCustomAvatar: boolean;
  isSavingAvatar: boolean;
  selectAvatar: (value: string) => Promise<void>;
  clearAvatar: () => Promise<void>;
};

const AvatarContext =
  createContext<AvatarContextValue | null>(null);

export function AvatarProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { user, updateUser } = useAuth();
  const queryClient = useQueryClient();
  const [isSavingAvatar, setIsSavingAvatar] = useState(false);

  const storageKey = user ? `${STORAGE_PREFIX}${user.id}` : null;
  const cachedAvatar =
    storageKey ? localStorage.getItem(storageKey) ?? "" : "";

  const activeAvatarValue =
    user?.avatar !== undefined && user?.avatar !== null
      ? user.avatar
      : cachedAvatar;

  const selectedAvatar =
    AVATARS.find((avatar) => avatar.id === activeAvatarValue) ?? null;

  const avatarSrc = resolveAvatarSrc(activeAvatarValue);
  const isCustomAvatar = Boolean(
    avatarSrc && !isPresetAvatarId(activeAvatarValue),
  );

  async function selectAvatar(value: string) {
    setIsSavingAvatar(true);
    try {
      const updatedUser = await authApi.updateMe({ avatar: value });
      updateUser(updatedUser);
      if (storageKey) {
        if (updatedUser.avatar) {
          localStorage.setItem(storageKey, updatedUser.avatar);
        } else {
          localStorage.removeItem(storageKey);
        }
      }
      queryClient.invalidateQueries({ queryKey: ["members"] });
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
    } finally {
      setIsSavingAvatar(false);
    }
  }

  async function clearAvatar() {
    await selectAvatar("");
  }

  return (
    <AvatarContext.Provider
      value={{
        selectedAvatarId: activeAvatarValue,
        selectedAvatar,
        avatarSrc,
        isCustomAvatar,
        isSavingAvatar,
        selectAvatar,
        clearAvatar,
      }}
    >
      {children}
    </AvatarContext.Provider>
  );
}

export function useAvatar() {
  const context = useContext(AvatarContext);

  if (!context) {
    throw new Error(
      "useAvatar must be used inside AvatarProvider",
    );
  }

  return context;
}
