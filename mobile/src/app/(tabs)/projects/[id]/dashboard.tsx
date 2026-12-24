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
import { ArrowLeft, Check, ChevronDown, Globe, Link as LinkIcon, Upload, UserPlus, X } from 'lucide-react-native';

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
import type { Project, ProjectMember, Role } from '@/types';

interface PickedImage {
  uri: string;
  name: string;
  type: string;
}

type Tab = 'general' | 'invites';

const AVAILABLE_TECH = [
  'Unity', 'Unreal Engine', 'Godot', 'GameMaker', 'C#', 'C++', 'Python', 'JavaScript', 'TypeScript',
  'Blender', 'Maya', 'ZBrush', 'Photoshop', 'Illustrator', 'FMOD', 'Wwise', 'Audacity', 'React', 'Next.js',
];

// Port of frontend/src/app/projects/[id]/dashboard/page.tsx — reached from the project
// profile's "Manage" button (owner/admin/editor). Same correction as the organisation
// dashboard: not part of the out-of-scope Devs workspace, a standalone identity/settings/
// invites screen. The tech-stack picker is an inline expand/collapse grid instead of web's
// absolutely-positioned dropdown — same toggle-a-fixed-list result, native-appropriate
// mechanism (same "different technique, same visual result" precedent as the country-code
// picker in the register wizard).
export default function ProjectDashboardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const toast = useToast();

  const { data: project, isLoading, mutate } = useSWR<Project>(id ? `/projects/${id}/` : null, fetcher);
  const { data: rolesData } = useSWR<Role[] | { results: Role[] }>(
    project ? `/organisation-roles/?project=${project.id}` : null,
    fetcher
  );
  const roles = unwrapList<Role>(rolesData);
  const pendingMembers = (project?.members ?? []).filter((m) => m.status === 'pending');

  const [activeTab, setActiveTab] = useState<Tab>('general');
  const [saving, setSaving] = useState(false);
  const [inviteVisible, setInviteVisible] = useState(false);
  const [showTechPicker, setShowTechPicker] = useState(false);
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

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [techStack, setTechStack] = useState<string[]>([]);
  const [website, setWebsite] = useState('');
  const [twitter, setTwitter] = useState('');
  const [youtube, setYoutube] = useState('');
  const [extraLinks, setExtraLinks] = useState<ExtraLink[]>([]);
  const [logoFile, setLogoFile] = useState<PickedImage | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [coverFile, setCoverFile] = useState<PickedImage | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);

  // Snapshot of the form fields as last loaded/saved from the server — compared against
  // live state to decide whether leaving needs a save-or-discard prompt. A ref can't be
  // written during render (react-hooks/refs), so this is plain state, set alongside the
  // other fields below.
  const [initialSnapshot, setInitialSnapshot] = useState('');

  const [prevProjectId, setPrevProjectId] = useState<number | null>(null);
  if (project && project.id !== prevProjectId) {
    setPrevProjectId(project.id);
    setTitle(project.title);
    setDescription(project.description || '');
    setTechStack(project.tech_stack || []);
    setWebsite(project.website || '');
    setTwitter(project.twitter || '');
    setYoutube(project.youtube || '');
    setExtraLinks(project.extra_links ?? []);
    setLogoPreview(getImageUrl(project.logo, project.title));
    setCoverPreview(project.cover_image ? getImageUrl(project.cover_image) : null);
    setInitialSnapshot(JSON.stringify({
      title: project.title,
      description: project.description || '',
      techStack: project.tech_stack || [],
      website: project.website || '',
      twitter: project.twitter || '',
      youtube: project.youtube || '',
      extraLinks: project.extra_links ?? [],
    }));
  }

  const isOwner = !!user && !!project && project.owner.id === user.id;
  const viewerMember = project?.members?.find((m) => m.user.id === user?.id);
  const hasAccess = isOwner || ((viewerMember?.role === 'admin' || viewerMember?.role === 'editor') && viewerMember?.status === 'active');

  const isDirty = () => {
    const current = JSON.stringify({ title, description, techStack, website, twitter, youtube, extraLinks });
    return current !== initialSnapshot || !!logoFile || !!coverFile;
  };

  const doBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace(`/projects/${id}` as never);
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

  const pickImage = async (type: 'logo' | 'cover') => {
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
      setCoverFile(picked);
      setCoverPreview(asset.uri);
    }
  };

  const toggleTech = (tech: string) => {
    setTechStack((prev) => (prev.includes(tech) ? prev.filter((t) => t !== tech) : [...prev, tech]));
  };

  const handleSave = async (): Promise<boolean> => {
    if (!project) return false;
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('title', title);
      formData.append('description', description);
      formData.append('tech_stack', JSON.stringify(techStack));
      formData.append('website', website);
      formData.append('twitter', twitter);
      formData.append('youtube', youtube);
      formData.append('extra_links', JSON.stringify(extraLinks.filter((l) => l.url.trim())));
      if (logoFile) formData.append('logo', logoFile as unknown as Blob);
      if (coverFile) formData.append('cover_image', coverFile as unknown as Blob);

      const { data } = await api.patch<Project>(`/projects/${id}/`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      mutate(data, { revalidate: false });
      toast.success(strings.settingsUpdatedSuccessfully);
      setLogoFile(null);
      setCoverFile(null);
      setInitialSnapshot(JSON.stringify({ title, description, techStack, website, twitter, youtube, extraLinks }));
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

  const handleCancelInvite = async (memberId: number | string) => {
    try {
      await api.delete(`/project-members/${memberId}/`);
      mutate(
        (prev) => (prev ? { ...prev, members: (prev.members ?? []).filter((m) => m.id !== memberId) } : prev),
        { revalidate: false }
      );
      toast.success(strings.invitationCancelled);
    } catch {
      toast.error(strings.failedToCancelInvitation);
    }
  };

  if (isLoading || !project) {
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
        <Text className="text-center text-sm text-zinc-500">{strings.noPermissionProjectDashboard}</Text>
        <Pressable onPress={() => router.replace(`/projects/${id}` as never)} className="rounded-xl border border-zinc-800 bg-zinc-900 px-5 py-2.5">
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
            {project.title} {strings.dashboard}
          </Text>
          <Text className="text-xs text-zinc-500">{strings.manageIdentitySettingsInvitations}</Text>
        </View>
      </View>

      <View className="flex-row gap-4 border-b border-zinc-800 px-4">
        <Pressable onPress={() => setActiveTab('general')} className="pb-3 pt-3">
          <Text className={`text-sm font-bold ${activeTab === 'general' ? 'text-white' : 'text-zinc-500'}`}>{strings.generalSettings}</Text>
          {activeTab === 'general' && <View className="absolute bottom-0 left-0 h-0.5 w-full rounded-t-full bg-emerald-500" />}
        </Pressable>
        <Pressable onPress={() => setActiveTab('invites')} className="pb-3 pt-3">
          <Text className={`text-sm font-bold ${activeTab === 'invites' ? 'text-white' : 'text-zinc-500'}`}>
            {strings.inviteAndOutgoing} ({pendingMembers.length})
          </Text>
          {activeTab === 'invites' && <View className="absolute bottom-0 left-0 h-0.5 w-full rounded-t-full bg-emerald-500" />}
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
                <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">{strings.coverImage}</Text>
                <Pressable onPress={() => pickImage('cover')} className="h-28 w-full overflow-hidden rounded-xl border border-dashed border-zinc-800 bg-zinc-950">
                  {coverPreview ? (
                    <Image source={{ uri: coverPreview }} style={{ flex: 1 }} contentFit="cover" />
                  ) : (
                    <View className="flex-1 items-center justify-center gap-1">
                      <Upload size={18} color="#52525b" />
                      <Text className="text-xs font-semibold text-zinc-400">{strings.changeCoverImage}</Text>
                    </View>
                  )}
                </Pressable>
              </View>
              <View className="flex-row items-center gap-4">
                <Pressable onPress={() => pickImage('logo')} className="h-20 w-20 flex-shrink-0 overflow-hidden rounded-2xl border border-dashed border-zinc-800 bg-zinc-950">
                  <Avatar uri={logoPreview || getImageUrl(null, project.title)} style={{ flex: 1 }} />
                </Pressable>
                <View className="flex-1 gap-1">
                  <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">{strings.logoAvatar}</Text>
                  <Text className="text-xs text-zinc-500">{strings.squareLogoHint}</Text>
                </View>
              </View>
            </View>

            <View className="gap-4">
              <Text className="border-b border-zinc-800/40 pb-2 text-sm font-bold text-white">{strings.generalDetails}</Text>
              <View className="gap-1.5">
                <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">{strings.projectTitle}</Text>
                <TextInput
                  value={title}
                  onChangeText={setTitle}
                  onFocus={handleFieldFocus}
                  className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-sm text-white"
                />
              </View>
              <View className="gap-1.5">
                <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">{strings.description}</Text>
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

              <View className="gap-1.5">
                <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">{strings.techStack}</Text>
                <Pressable
                  onPress={() => setShowTechPicker((v) => !v)}
                  className="min-h-[50px] flex-row flex-wrap items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2"
                >
                  {techStack.length > 0 ? (
                    techStack.map((tech) => (
                      <View key={tech} className="flex-row items-center gap-1 rounded bg-blue-500/10 px-2 py-1">
                        <Text className="text-xs font-bold text-blue-400">{tech}</Text>
                        <Pressable onPress={() => toggleTech(tech)} hitSlop={6}>
                          <X size={12} color="#60a5fa" />
                        </Pressable>
                      </View>
                    ))
                  ) : (
                    <Text className="text-sm text-zinc-700">{strings.selectTechnologiesUsed}</Text>
                  )}
                  <ChevronDown size={14} color="#71717a" style={{ marginLeft: 'auto' }} />
                </Pressable>
                {showTechPicker && (
                  <View className="flex-row flex-wrap gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 p-3">
                    {AVAILABLE_TECH.map((tech) => {
                      const selected = techStack.includes(tech);
                      return (
                        <Pressable
                          key={tech}
                          onPress={() => toggleTech(tech)}
                          className={`rounded-lg px-3 py-2 ${selected ? 'bg-blue-500' : 'bg-zinc-950'}`}
                        >
                          <Text className={`text-xs font-medium ${selected ? 'text-white' : 'text-zinc-400'}`}>{tech}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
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
              disabled={saving || !title.trim()}
              className={`flex-row items-center justify-center gap-2 rounded-xl py-3 ${saving || !title.trim() ? 'bg-zinc-800' : 'bg-blue-600'}`}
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
              {pendingMembers.length > 0 ? (
                pendingMembers.map((invite: ProjectMember) => (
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
        scope="project"
        organisationId={project.organisation ?? null}
        projectId={project.id}
        roles={roles}
        excludeUserIds={[project.owner.id, ...(project.members ?? []).map((m) => m.user.id)]}
        onClose={() => setInviteVisible(false)}
        onInvited={() => {
          setInviteVisible(false);
          mutate();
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
