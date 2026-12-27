import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Check, ChevronDown, Lock, Trash2 } from 'lucide-react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';

import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useBottomInset } from '@/context/BottomInsetContext';
import { useToast } from '@/context/ToastContext';
import { strings } from '@/lib/strings';
import SettingsCategoryHeader from '@/components/settings/SettingsCategoryHeader';
import ChangePasswordModal from '@/components/settings/ChangePasswordModal';
import ChangeEmailModal from '@/components/settings/ChangeEmailModal';
import DeleteAccountModal from '@/components/settings/DeleteAccountModal';
import PhoneNumberField from '@/components/auth/PhoneNumberField';
import SelectPickerModal from '@/components/ui/SelectPickerModal';
import AnimatedSwitch from '@/components/ui/AnimatedSwitch';

const GENDER_OPTIONS = [
  { value: 'Male', label: strings.genderMale },
  { value: 'Female', label: strings.genderFemale },
  { value: 'Non-binary', label: strings.genderNonBinary },
  { value: 'Prefer not to say', label: strings.genderPreferNotToSay },
];

function RoleCheckbox({ label, checked, onToggle }: { label: string; checked: boolean; onToggle: () => void }) {
  return (
    <Pressable onPress={onToggle} className="flex-1 flex-row items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950 p-3">
      <View className={`h-5 w-5 items-center justify-center rounded border ${checked ? 'border-transparent bg-emerald-600' : 'border-zinc-800 bg-zinc-950'}`}>
        {checked && <Check size={12} color="#ffffff" strokeWidth={3} />}
      </View>
      <Text className="text-sm font-medium text-zinc-200">{label}</Text>
    </Pressable>
  );
}

// Port of settings/page.tsx's "My Account" tab (Faz 7 Grup B). Overlaps in fields with
// EditProfileModal.tsx (real_name/bio/location/birth_date) — that's web's own structure
// too (a separate EditProfileModal.tsx exists there, same duplication), not something to
// merge away here. Phone input and the birth-date picker reuse what Faz 1/2 already
// built for Registration/EditProfileModal rather than introducing new patterns for them.
export default function SettingsAccountScreen() {
  const { user, updateUser, logout } = useAuth();
  const toast = useToast();
  const bottomInset = useBottomInset();

  const [username, setUsername] = useState(user?.username ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [realName, setRealName] = useState(user?.real_name ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [location, setLocation] = useState(user?.location ?? '');
  const [phoneNumber, setPhoneNumber] = useState(user?.phone_number ?? '');
  const [gender, setGender] = useState(user?.gender ?? '');
  const [birthDate, setBirthDate] = useState(user?.birth_date ?? '');
  const [showBirthDate, setShowBirthDate] = useState(user?.show_birth_date ?? false);
  const [isGamer, setIsGamer] = useState(user?.is_gamer ?? false);
  const [isDeveloper, setIsDeveloper] = useState(user?.is_developer ?? false);
  const [isInvestor, setIsInvestor] = useState(user?.is_investor ?? false);

  const [genderPickerOpen, setGenderPickerOpen] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [changeEmailOpen, setChangeEmailOpen] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);

  if (!user) return null;

  const handleSave = async () => {
    if (!username) {
      toast.error(strings.errorFields);
      return;
    }
    setIsSaving(true);
    try {
      const { data } = await api.patch('/users/me/', {
        username,
        real_name: realName,
        bio,
        location,
        phone_number: phoneNumber,
        gender,
        birth_date: birthDate,
        show_birth_date: showBirthDate,
        is_gamer: isGamer,
        is_developer: isDeveloper,
        is_investor: isInvestor,
      });
      updateUser(data);
      toast.success(strings.successSaveProfile);
    } catch (error) {
      const message = (error as { response?: { data?: { username?: string[] } } }).response?.data?.username?.[0];
      toast.error(message || 'Failed to save profile changes.');
    } finally {
      setIsSaving(false);
    }
  };

  const selectedGender = GENDER_OPTIONS.find((g) => g.value === gender);

  const handleDateChange = (event: DateTimePickerEvent, selected?: Date) => {
    setShowDatePicker(false);
    if (event.type === 'dismissed' || !selected) return;
    setBirthDate(selected.toISOString().slice(0, 10));
  };

  return (
    <View className="flex-1 bg-zinc-950">
      <SettingsCategoryHeader label={strings.myAccount} />
      <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, paddingTop: 0, paddingBottom: bottomInset + 16, gap: 32 }}>
        <View className="gap-4">
          <View className="gap-2">
            <Text className="text-sm font-bold uppercase tracking-wider text-zinc-400">{strings.username}</Text>
            <TextInput
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-3 text-white"
            />
          </View>

          <View className="gap-2">
            <Text className="text-sm font-bold uppercase tracking-wider text-zinc-400">{strings.email}</Text>
            <View className="flex-row items-center gap-2">
              <TextInput
                value={email}
                editable={false}
                className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-3 text-zinc-400"
              />
              <Pressable onPress={() => setChangeEmailOpen(true)} className="rounded-lg bg-zinc-800 px-4 py-3">
                <Text className="text-sm font-medium text-white">{strings.changeEmail}</Text>
              </Pressable>
            </View>
          </View>

          <View className="gap-2">
            <Text className="text-sm font-bold uppercase tracking-wider text-zinc-400">{strings.realName}</Text>
            <TextInput
              value={realName}
              onChangeText={setRealName}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-3 text-white"
            />
          </View>

          <View className="gap-2">
            <Text className="text-sm font-bold uppercase tracking-wider text-zinc-400">{strings.bio}</Text>
            <TextInput
              value={bio}
              onChangeText={setBio}
              multiline
              style={{ textAlignVertical: 'top' }}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-3 text-white"
            />
          </View>

          <View className="gap-2">
            <Text className="text-sm font-bold uppercase tracking-wider text-zinc-400">{strings.location}</Text>
            <TextInput
              value={location}
              onChangeText={setLocation}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-3 text-white"
            />
          </View>

          <View className="gap-2">
            <Text className="text-sm font-bold uppercase tracking-wider text-zinc-400">{strings.phoneNumber}</Text>
            <PhoneNumberField value={phoneNumber} onChange={setPhoneNumber} />
          </View>

          <View className="gap-2">
            <Text className="text-sm font-bold uppercase tracking-wider text-zinc-400">{strings.gender}</Text>
            <Pressable
              onPress={() => setGenderPickerOpen(true)}
              className="flex-row items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-3"
            >
              <Text className={selectedGender ? 'text-white' : 'text-zinc-600'}>{selectedGender?.label ?? strings.selectGender}</Text>
              <ChevronDown size={16} color="#71717a" />
            </Pressable>
          </View>

          <View className="gap-2">
            <Text className="text-sm font-bold uppercase tracking-wider text-zinc-400">{strings.birthDate}</Text>
            <Pressable onPress={() => setShowDatePicker(true)} className="rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-3">
              <Text className={birthDate ? 'text-white' : 'text-zinc-600'}>{birthDate || strings.selectDate}</Text>
            </Pressable>
          </View>

          <View className="flex-row items-center justify-between py-2">
            <View className="flex-1 pr-4">
              <Text className="text-sm font-bold uppercase tracking-wider text-zinc-400">{strings.showBirthDate}</Text>
              <Text className="text-xs text-zinc-500">{strings.showBirthDateHint}</Text>
            </View>
            <AnimatedSwitch value={showBirthDate} onValueChange={setShowBirthDate} />
          </View>

          <View className="gap-3 py-2">
            <Text className="text-sm font-bold uppercase tracking-wider text-zinc-400">{strings.roles}</Text>
            <View className="flex-row gap-2">
              <RoleCheckbox label={strings.gamer} checked={isGamer} onToggle={() => setIsGamer((v) => !v)} />
              <RoleCheckbox label={strings.developer} checked={isDeveloper} onToggle={() => setIsDeveloper((v) => !v)} />
              <RoleCheckbox label={strings.investor} checked={isInvestor} onToggle={() => setIsInvestor((v) => !v)} />
            </View>
          </View>

          <View className="flex-row items-center justify-between">
            <Pressable
              onPress={() => setChangePasswordOpen(true)}
              className="flex-row items-center gap-2 rounded-lg bg-zinc-800 px-4 py-3"
            >
              <Lock size={16} color="#ffffff" />
              <Text className="text-sm font-medium text-white">{strings.changePassword}</Text>
            </Pressable>
            <Pressable
              onPress={handleSave}
              disabled={isSaving}
              className="flex-row items-center gap-2 rounded-lg bg-emerald-600 px-6 py-3 disabled:opacity-50"
            >
              {isSaving && <ActivityIndicator size="small" color="#ffffff" />}
              <Text className="text-sm font-medium text-white">{isSaving ? strings.saving : strings.saveProfileChanges}</Text>
            </Pressable>
          </View>
        </View>

        <View className="gap-2 border-t border-zinc-800 pt-6">
          <Text className="text-sm font-bold uppercase tracking-wider text-red-500">{strings.dangerZone}</Text>
          <Text className="text-sm text-zinc-400">{strings.deleteAccountMsg}</Text>
          <Pressable
            onPress={() => setDeleteAccountOpen(true)}
            className="mt-2 flex-row items-center gap-2 self-start rounded-lg border border-red-500/30 px-4 py-2"
          >
            <Trash2 size={16} color="#ef4444" />
            <Text className="font-medium text-red-500">{strings.deleteAccount}</Text>
          </Pressable>
        </View>
      </ScrollView>

      <SelectPickerModal
        visible={genderPickerOpen}
        onClose={() => setGenderPickerOpen(false)}
        title={strings.selectGender}
        options={GENDER_OPTIONS}
        value={gender}
        onSelect={(value) => {
          setGender(value);
          setGenderPickerOpen(false);
        }}
      />

      {showDatePicker && (
        <DateTimePicker
          value={birthDate ? new Date(birthDate) : new Date(2000, 0, 1)}
          mode="date"
          display="default"
          maximumDate={new Date()}
          onChange={handleDateChange}
        />
      )}

      {/* One shared native Modal for all three dialogs below (only one of the three
          booleans is ever true at once) rather than three separate sibling `<Modal>`s —
          the same "multiple sibling Modals mounted simultaneously" jank found and fixed
          in Phase 2 applies here too, even though only one is ever visible. */}
      <Modal
        visible={changePasswordOpen || changeEmailOpen || deleteAccountOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setChangePasswordOpen(false);
          setChangeEmailOpen(false);
          setDeleteAccountOpen(false);
        }}
      >
        <View className="flex-1 items-center justify-center bg-black/80 p-4">
          {changePasswordOpen && <ChangePasswordModal onClose={() => setChangePasswordOpen(false)} />}
          {changeEmailOpen && (
            <ChangeEmailModal
              onClose={() => setChangeEmailOpen(false)}
              onEmailChanged={(newEmail) => {
                setEmail(newEmail);
                updateUser({ ...user, email: newEmail });
              }}
            />
          )}
          {deleteAccountOpen && (
            <DeleteAccountModal
              onClose={() => setDeleteAccountOpen(false)}
              onDeleted={() => {
                toast.success(strings.successDeleteAccount);
                logout();
              }}
            />
          )}
        </View>
      </Modal>
    </View>
  );
}
