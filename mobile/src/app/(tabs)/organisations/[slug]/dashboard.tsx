import { ComponentRef, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Dimensions,
  findNodeHandle,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TextInputFocusEvent,
  UIManager,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import useSWR from 'swr';
import { ArrowLeft, Check, Globe, Link as LinkIcon, Upload, UserPlus, X } from 'lucide-react-native';

import api, { fetcher, unwrapList } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useNotifications } from '@/context/NotificationContext';
import { getImageUrl, formatHandle } from '@/lib/utils';
import { strings } from '@/lib/strings';
import { Image } from '@/components/ui/Image';
import Avatar from '@/components/ui/Avatar';
import ExtraLinksEditor, { ExtraLink } from '@/components/ui/ExtraLinksEditor';
import InviteMemberModal from '@/components/team/InviteMemberModal';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import type { Organisation, OrganisationInvitation, Role } from '@/types';

interface PickedImage {
  uri: string;
  name: string;
  type: string;
}

type Tab = 'general' | 'invites';

// Port of frontend/src/app/organisations/[slug]/dashboard/page.tsx — reached from the
// organisation profile's "Manage" button (owner/admin only). This is NOT part of the
// out-of-scope Devs workspace: it's a standalone identity/settings/invites screen that
// Devs Workspace Settings also happens to link to (confirmed with the user after it was
// wrongly excluded earlier). Image cropping uses expo-image-picker's built-in editor per
// the same accepted iOS-always-square deviation as EditProfileModal.tsx.
export default function OrganisationDashboardScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { user } = useAuth();
  const toast = useToast();

  const { data: organisation, isLoading, mutate } = useSWR<Organisation>(
    slug ? `/organisations/${slug}/` : null,
    fetcher
  );
  const { data: rolesData } = useSWR<Role[] | { results: Role[] }>(
    organisation ? `/organisation-roles/?organisation=${organisation.id}` : null,
    fetcher
  );
  const { data: invitationsData, mutate: mutateInvitations } = useSWR<OrganisationInvitation[] | { results: OrganisationInvitation[] }>(
    slug ? `/organisation-invitations/?organisation_slug=${slug}` : null,
    fetcher
  );
  const roles = unwrapList<Role>(rolesData);
  const invitations = unwrapList<OrganisationInvitation>(invitationsData);

  const [activeTab, setActiveTab] = useState<Tab>('general');
  const [saving, setSaving] = useState(false);
  const [inviteVisible, setInviteVisible] = useState(false);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);
  const { setBottomBarHidden } = useNotifications();
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollOffsetRef = useRef(0);
  const focusedTargetRef = useRef<number | null>(null);

  // Hides BottomBarStack while this screen is focused — otherwise it floats right above
  // the keyboard once a text field here is focused. The keyboard-synced fade/slide
  // itself lives in BottomBarStack (driven by its own useAnimatedKeyboard, not this
  // screen's JS-bridge Keyboard events below, which lag too much on Android for that).
  useEffect(() => {
    setBottomBarHidden(isFocused);
    return () => setBottomBarHidden(false);
  }, [isFocused, setBottomBarHidden]);

  // Tracks real keyboard height by hand (KeyboardAvoidingView is a documented no-op this
  // many navigator layers deep under (tabs), see the messages thread screen) to reserve
  // enough scroll room below the last field for it to scroll above the keyboard, and to
  // auto-scroll whichever field was just focused into view above it — RN's ScrollView
  // doesn't reliably do this on its own at this nesting depth.
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (e) => {
      const height = Platform.OS === 'android' ? e.endCoordinates.height + insets.bottom : e.endCoordinates.height;
      setKeyboardHeight(height);
      const handle = focusedTargetRef.current;
      if (handle == null) return;
      UIManager.measure(handle, (_x, _y, _w, fieldHeight, _pageX, pageY) => {
        const visibleBottom = Dimensions.get('window').height - height;
        const margin = 16;
        if (pageY + fieldHeight > visibleBottom - margin) {
          const delta = pageY + fieldHeight - (visibleBottom - margin);
          scrollRef.current?.scrollTo({ y: scrollOffsetRef.current + delta, animated: true });
        }
      });
    });
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardHeight(0));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [insets.bottom]);

  const handleFieldFocus = (event: TextInputFocusEvent) => {
    focusedTargetRef.current = findNodeHandle(event.target) ?? null;
  };

  // Form state — keyed off `organisation` loading, same reset-on-data-arrival pattern as
  // EditProfileModal.tsx's visible-change reset (pure state update during render).
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [website, setWebsite] = useState('');
  const [twitter, setTwitter] = useState('');
  const [youtube, setYoutube] = useState('');
  const [extraLinks, setExtraLinks] = useState<ExtraLink[]>([]);
  const [logoFile, setLogoFile] = useState<PickedImage | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [bannerFile, setBannerFile] = useState<PickedImage | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);

  // Snapshot of the form fields as last loaded/saved from the server — compared against
  // live state to decide whether leaving needs a save-or-discard prompt. A ref can't be
  // written during render (react-hooks/refs), so this is plain state, set alongside the
  // other fields below.
  const [initialSnapshot, setInitialSnapshot] = useState('');

  const [prevOrgId, setPrevOrgId] = useState<number | null>(null);
  if (organisation && organisation.id !== prevOrgId) {
    setPrevOrgId(organisation.id);
    setName(organisation.name);
    setDescription(organisation.description || '');
    setWebsite(organisation.website || '');
    setTwitter(organisation.twitter || '');
    setYoutube(organisation.youtube || '');
    setExtraLinks(organisation.extra_links ?? []);
    setLogoPreview(getImageUrl(organisation.logo, organisation.name));
    setBannerPreview(organisation.banner ? getImageUrl(organisation.banner) : null);
    setInitialSnapshot(JSON.stringify({
      name: organisation.name,
      description: organisation.description || '',
      website: organisation.website || '',
      twitter: organisation.twitter || '',
      youtube: organisation.youtube || '',
      extraLinks: organisation.extra_links ?? [],
    }));
  }

  const viewerMember = organisation?.members?.find((m) => m.user.id === user?.id);
  const hasAccess = !!viewerMember && (viewerMember.role === 'owner' || viewerMember.role === 'admin');

  const isDirty = () => {
    const current = JSON.stringify({ name, description, website, twitter, youtube, extraLinks });
    return current !== initialSnapshot || !!logoFile || !!bannerFile;
  };

  const doBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace(`/organisations/${slug}` as never);
  };

  const handleBack = () => {
    if (isDirty()) {
      setShowUnsavedModal(true);
      return;
    }
    doBack();
  };

  // Android hardware/gesture back button — same dirty-check as the explicit arrow button,
  // since that's otherwise the only path this guard covers (no native stack header back
  // button on these screens, see (tabs)/_layout.tsx's headerShown: false).
  useEffect(() => {
    if (!isFocused) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isDirty()) {
        setShowUnsavedModal(true);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  });

  const pickImage = async (type: 'logo' | 'banner') => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images',
      allowsEditing: true,
      aspect: type === 'logo' ? [1, 1] : [3, 1],
      quality: 0.9,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    const picked: PickedImage = { uri: asset.uri, name: `${type}.jpg`, type: 'image/jpeg' };
    if (type === 'logo') {
      setLogoFile(picked);
      setLogoPreview(asset.uri);
    } else {
      setBannerFile(picked);
      setBannerPreview(asset.uri);
    }
  };

  const handleSave = async (): Promise<boolean> => {
    if (!organisation) return false;
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('name', name);
      formData.append('description', description);
      formData.append('website', website);
      formData.append('twitter', twitter);
      formData.append('youtube', youtube);
      formData.append('extra_links', JSON.stringify(extraLinks.filter((l) => l.url.trim())));
      if (logoFile) formData.append('logo', logoFile as unknown as Blob);
      if (bannerFile) formData.append('banner', bannerFile as unknown as Blob);

      const { data } = await api.patch<Organisation>(`/organisations/${slug}/`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      mutate(data, { revalidate: false });
      toast.success(strings.settingsUpdatedSuccessfully);
      setLogoFile(null);
      setBannerFile(null);
      setInitialSnapshot(JSON.stringify({ name, description, website, twitter, youtube, extraLinks }));
      return true;
    } catch {
      toast.error(strings.failedToSaveSettings);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndLeave = async () => {
    const ok = await handleSave();
    if (ok) doBack();
  };

  const handleCancelInvite = async (inviteId: number) => {
    try {
      await api.delete(`/organisation-invitations/${inviteId}/`);
      mutateInvitations((prev) => {
        const list = unwrapList<OrganisationInvitation>(prev);
        return list.filter((inv) => inv.id !== inviteId);
      }, { revalidate: false });
      toast.success(strings.invitationCancelled);
    } catch {
      toast.error(strings.failedToCancelInvitation);
    }
  };

  if (isLoading || !organisation) {
    return (
      <View className="flex-1 items-center justify-center bg-zinc-950">
        <ActivityIndicator size="small" color="#3b82f6" />
      </View>
    );
  }

  if (!hasAccess) {
    return (
      <View className="flex-1 items-center justify-center gap-4 bg-zinc-950 px-8">
        <Text className="text-xl font-bold text-white">{strings.accessDenied}</Text>
        <Text className="text-center text-sm text-zinc-500">{strings.noPermissionOrgDashboard}</Text>
        <Pressable onPress={() => router.replace(`/organisations/${slug}` as never)} className="rounded-xl border border-zinc-800 bg-zinc-900 px-5 py-2.5">
          <Text className="text-sm font-bold text-white">{strings.backToProfile}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-zinc-950">
      <View className="flex-row items-center gap-3 border-b border-zinc-800 px-4 py-3">
        <Pressable onPress={handleBack} className="rounded-xl border border-zinc-800 bg-zinc-900 p-2">
          <ArrowLeft size={18} color="#ffffff" />
        </Pressable>
        <View>
          <Text className="text-lg font-extrabold text-white">
            {organisation.name} {strings.dashboard}
          </Text>
          <Text className="text-xs text-zinc-500">{strings.manageVisualsSettingsTeamInvitations}</Text>
        </View>
      </View>

      <View className="flex-row gap-4 border-b border-zinc-800 px-4">
        <Pressable onPress={() => setActiveTab('general')} className="pb-3 pt-3">
          <Text className={`text-sm font-bold ${activeTab === 'general' ? 'text-white' : 'text-zinc-500'}`}>{strings.generalSettings}</Text>
          {activeTab === 'general' && <View className="absolute bottom-0 left-0 h-0.5 w-full rounded-t-full bg-blue-500" />}
        </Pressable>
        <Pressable onPress={() => setActiveTab('invites')} className="pb-3 pt-3">
          <Text className={`text-sm font-bold ${activeTab === 'invites' ? 'text-white' : 'text-zinc-500'}`}>
            {strings.inviteAndOutgoing} ({invitations.length})
          </Text>
          {activeTab === 'invites' && <View className="absolute bottom-0 left-0 h-0.5 w-full rounded-t-full bg-blue-500" />}
        </Pressable>
      </View>

      <ScrollView
        ref={scrollRef}
        onScroll={(e) => { scrollOffsetRef.current = e.nativeEvent.contentOffset.y; }}
        scrollEventThrottle={16}
        className="flex-1"
        contentContainerStyle={{ padding: 16, paddingBottom: 16 + keyboardHeight, gap: 20 }}
        keyboardShouldPersistTaps="handled"
      >
        {activeTab === 'general' ? (
          <>
            <Text className="text-sm font-bold text-white">{strings.visualIdentity}</Text>
            <View className="gap-4">
              <View className="gap-2">
                <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">{strings.bannerImage}</Text>
                <Pressable onPress={() => pickImage('banner')} className="h-28 w-full overflow-hidden rounded-xl border border-dashed border-zinc-800 bg-zinc-950">
                  {bannerPreview ? (
                    <Image source={{ uri: bannerPreview }} style={{ flex: 1 }} contentFit="cover" />
                  ) : (
                    <View className="flex-1 items-center justify-center gap-1">
                      <Upload size={18} color="#52525b" />
                      <Text className="text-xs font-semibold text-zinc-400">{strings.changeBanner}</Text>
                    </View>
                  )}
                </Pressable>
              </View>
              <View className="flex-row items-center gap-4">
                <Pressable onPress={() => pickImage('logo')} className="h-20 w-20 flex-shrink-0 overflow-hidden rounded-2xl border border-dashed border-zinc-800 bg-zinc-950">
                  <Avatar uri={logoPreview || getImageUrl(null, organisation.name)} style={{ flex: 1 }} />
                </Pressable>
                <View className="flex-1 gap-1">
                  <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">{strings.logoAvatar}</Text>
                  <Text className="text-xs text-zinc-500">{strings.squareLogoHintOrg}</Text>
                </View>
              </View>
            </View>

            <View className="gap-4">
              <Text className="border-b border-zinc-800/40 pb-2 text-sm font-bold text-white">{strings.generalDetails}</Text>
              <View className="gap-1.5">
                <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">{strings.organisationName}</Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  onFocus={handleFieldFocus}
                  className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-sm text-white"
                />
              </View>
              <View className="gap-1.5">
                <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">{strings.slugHandle}</Text>
                <View className="rounded-xl border border-zinc-850 bg-zinc-950/60 px-4 py-2.5">
                  <Text className="font-mono text-sm text-zinc-500">{organisation.slug}</Text>
                </View>
              </View>
              <View className="gap-1.5">
                <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">{strings.aboutBiography}</Text>
                <TextInput
                  value={description}
                  onChangeText={setDescription}
                  onFocus={handleFieldFocus}
                  multiline
                  numberOfLines={4}
                  className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-sm text-white"
                  style={{ textAlignVertical: 'top' }}
                />
              </View>
            </View>

            <View className="gap-3">
              <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">{strings.linksAndSocialProfiles}</Text>
              <View className="flex-row items-center rounded-xl border border-zinc-800 bg-zinc-950 px-3">
                <Globe size={14} color="#71717a" style={{ marginRight: 8 }} />
                <TextInput
                  value={website}
                  onChangeText={setWebsite}
                  onFocus={handleFieldFocus}
                  placeholder={strings.websiteUrlPlaceholder}
                  placeholderTextColor="#52525b"
                  autoCapitalize="none"
                  className="flex-1 py-2.5 text-xs text-white"
                />
              </View>
              <View className="flex-row items-center rounded-xl border border-zinc-800 bg-zinc-950 px-3">
                <LinkIcon size={14} color="#71717a" style={{ marginRight: 8 }} />
                <TextInput
                  value={twitter}
                  onChangeText={setTwitter}
                  onFocus={handleFieldFocus}
                  placeholder={strings.twitterUrlPlaceholder}
                  placeholderTextColor="#52525b"
                  autoCapitalize="none"
                  className="flex-1 py-2.5 text-xs text-white"
                />
              </View>
              <View className="flex-row items-center rounded-xl border border-zinc-800 bg-zinc-950 px-3">
                <LinkIcon size={14} color="#71717a" style={{ marginRight: 8 }} />
                <TextInput
                  value={youtube}
                  onChangeText={setYoutube}
                  onFocus={handleFieldFocus}
                  placeholder={strings.youtubeUrlPlaceholder}
                  placeholderTextColor="#52525b"
                  autoCapitalize="none"
                  className="flex-1 py-2.5 text-xs text-white"
                />
              </View>
              <ExtraLinksEditor value={extraLinks} onChange={setExtraLinks} onFieldFocus={handleFieldFocus} />
            </View>

            <Pressable
              onPress={handleSave}
              disabled={saving || !name.trim()}
              className={`flex-row items-center justify-center gap-2 rounded-xl py-3 ${saving || !name.trim() ? 'bg-zinc-800' : 'bg-blue-600'}`}
            >
              {saving ? <ActivityIndicator size="small" color="#ffffff" /> : <Check size={16} color="#ffffff" />}
              <Text className="text-sm font-bold text-white">{saving ? strings.saving : strings.saveChanges}</Text>
            </Pressable>
          </>
        ) : (
          <>
            <View className="gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/30 p-4">
              <Text className="text-sm font-bold text-white">{strings.inviteADeveloper}</Text>
              <Text className="text-xs text-zinc-500">{strings.inviteDeveloperHint}</Text>
              <Pressable
                onPress={() => setInviteVisible(true)}
                className="mt-2 flex-row items-center justify-center gap-1.5 self-start rounded-xl bg-blue-600 px-4 py-2"
              >
                <UserPlus size={14} color="#ffffff" />
                <Text className="text-xs font-bold text-white">{strings.inviteMember}</Text>
              </Pressable>
            </View>

            <View className="overflow-hidden rounded-2xl border border-zinc-800">
              <View className="border-b border-zinc-800 bg-zinc-950/60 p-3">
                <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{strings.pendingOutgoingInvitations}</Text>
              </View>
              {invitations.length > 0 ? (
                invitations.map((invite) => (
                  <View key={invite.id} className="flex-row items-center justify-between gap-3 border-b border-zinc-850 p-3">
                    <Pressable
                      onPress={() => router.push(`/${invite.user.username}` as never)}
                      className="min-w-0 flex-1 flex-row items-center gap-2.5"
                    >
                      <Avatar uri={getImageUrl(invite.user.avatar, invite.user.username)} className="h-9 w-9 rounded-xl bg-zinc-800" />
                      <View className="min-w-0 flex-1">
                        <Text numberOfLines={1} className="text-sm font-bold text-white">
                          {invite.user.real_name || invite.user.username}
                        </Text>
                        <Text numberOfLines={1} className="text-xs text-zinc-500">
                          {formatHandle(invite.user.username)} · {strings.invitedToBe} {invite.role}
                        </Text>
                      </View>
                    </Pressable>
                    <Pressable onPress={() => handleCancelInvite(invite.id)} className="flex-row items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 py-1.5">
                      <X size={12} color="#71717a" />
                      <Text className="text-xs font-bold text-zinc-400">{strings.cancel}</Text>
                    </Pressable>
                  </View>
                ))
              ) : (
                <Text className="py-10 text-center text-xs text-zinc-600">{strings.noPendingInvitationsFound}</Text>
              )}
            </View>
          </>
        )}
      </ScrollView>

      <InviteMemberModal
        visible={inviteVisible}
        scope="organisation"
        organisationId={organisation.id}
        organisationSlug={organisation.slug}
        roles={roles}
        excludeUserIds={(organisation.members ?? []).map((m) => m.user.id)}
        onClose={() => setInviteVisible(false)}
        onInvited={() => {
          setInviteVisible(false);
          mutateInvitations();
        }}
      />

      <ConfirmDialog
        visible={showUnsavedModal}
        onClose={() => setShowUnsavedModal(false)}
        onConfirm={handleSaveAndLeave}
        title={strings.unsavedChangesTitle}
        message={strings.unsavedChangesMessage}
        confirmText={strings.saveAndLeave}
        tertiaryText={strings.discardAndLeave}
        onTertiary={doBack}
                hideCancelButton
      />
    </View>
  );
}
