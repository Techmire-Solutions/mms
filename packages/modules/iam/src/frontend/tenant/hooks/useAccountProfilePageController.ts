import { useRef, useState, type ChangeEvent } from "react";
import { useTranslation } from "@mms/fe-core/i18n";
import { useTenantProfile } from "../host/useTenantProfile";
import { genderAvatarGradient } from "@mms/fe-core/ui/semanticTone";
import { useAccountProfileContactActions } from "./useAccountProfileContactActions";
import { useAccountProfileSecurityActions } from "./useAccountProfileSecurityActions";
import { computeAccountProfileCompleteness } from "../lib/accountProfileCompleteness";

export function useAccountProfilePageController() {
  const { t } = useTranslation();
  const { data: profile, isLoading, isError, refetch } = useTenantProfile();
  const contact = useAccountProfileContactActions();
  const security = useAccountProfileSecurityActions();

  const [showCropper, setShowCropper] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loginVerified = Boolean(profile?.emailVerifiedAt);

  const completeness = computeAccountProfileCompleteness(profile?.contact);

  const avatarGradient = genderAvatarGradient(profile?.contact?.gender ?? "");

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setShowCropper(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleAvatarCrop = async (url: string) => {
    await contact.handleAvatarCrop(url);
    setShowCropper(null);
  };

  return {
    t,
    profile,
    isLoading,
    isError,
    refetch,
    ...contact,
    ...security,
    showCropper,
    setShowCropper,
    fileInputRef,
    loginVerified,
    completeness,
    avatarGradient,
    handleFileChange,
    handleAvatarCrop,
  };
}
