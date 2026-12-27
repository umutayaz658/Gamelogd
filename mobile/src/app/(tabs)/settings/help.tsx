import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Bug, ChevronRight, HelpCircle, MessageCircle, Search, Send, X } from 'lucide-react-native';

import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useBottomInset } from '@/context/BottomInsetContext';
import { useToast } from '@/context/ToastContext';
import { strings } from '@/lib/strings';
import SettingsCategoryHeader from '@/components/settings/SettingsCategoryHeader';
import SelectPickerModal from '@/components/ui/SelectPickerModal';

// `job` (web's faqQ6/faqA6, Dev Hub job applications) is hidden here too — see
// strings.ts's own note on why — simply by never being included below.
const FAQS = [
  { category: strings.faqCategoryAccount, question: strings.faqQ1, answer: strings.faqA1 },
  { category: strings.faqCategoryAccount, question: strings.faqQ2, answer: strings.faqA2 },
  { category: strings.faqCategoryLibrary, question: strings.faqQ3, answer: strings.faqA3 },
  { category: strings.faqCategoryLibrary, question: strings.faqQ4, answer: strings.faqA4 },
  { category: strings.faqCategoryDna, question: strings.faqQ5, answer: strings.faqA5 },
];

const FAQ_CATEGORIES = ['All', strings.faqCategoryAccount, strings.faqCategoryLibrary, strings.faqCategoryDna];

const SUPPORT_CATEGORIES = [
  { value: 'General', label: strings.categoryGeneral },
  { value: 'Account', label: strings.categoryAccount },
  { value: 'Billing', label: strings.categoryBilling },
  { value: 'Partnership', label: strings.categoryPartnership },
  { value: 'Feedback', label: strings.categoryFeedback },
];

const SEVERITY_OPTIONS = [
  { value: 'Low', label: strings.severityLow },
  { value: 'Medium', label: strings.severityMedium },
  { value: 'High', label: strings.severityHigh },
  { value: 'Critical', label: strings.severityCritical },
];

// None of the 3 modal components below (FaqModal/ContactSupportModal/ReportProblemModal)
// own a `<Modal>` wrapper — they're only ever rendered one at a time from the single
// shared `<Modal>` SettingsHelpScreen owns at the bottom of this file, so mounting all
// three as separate sibling `<Modal>`s (even with only one `visible`) doesn't reintroduce
// the "multiple sibling Modals" jank already found and fixed once in Phase 2.
function FaqModal({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

  const filtered = FAQS.filter((faq) => {
    const matchesSearch =
      faq.question.toLowerCase().includes(query.toLowerCase()) || faq.answer.toLowerCase().includes(query.toLowerCase());
    const matchesCategory = category === 'All' || faq.category === category;
    return matchesSearch && matchesCategory;
  });

  return (
    <View className="max-h-[80%] w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-900 p-6">
      <View className="mb-4 flex-row items-center justify-between gap-3">
        <View className="flex-1 flex-row items-center gap-2">
          <HelpCircle size={18} color="#10b981" />
          <Text className="text-lg font-bold text-white">{strings.faqsTitle}</Text>
        </View>
        <Pressable onPress={onClose} hitSlop={8}>
          <X size={20} color="#a1a1aa" />
        </Pressable>
      </View>

      <View className="mb-3 flex-row items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3">
        <Search size={16} color="#71717a" />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={strings.searchPlaceholder}
          placeholderTextColor="#52525b"
          className="flex-1 py-2 text-sm text-white"
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-4 -mx-1">
        <View className="flex-row gap-1 px-1">
          {FAQ_CATEGORIES.map((cat) => (
            <Pressable
              key={cat}
              onPress={() => setCategory(cat)}
              className={`rounded-lg px-3 py-1.5 ${category === cat ? 'border border-zinc-700 bg-zinc-800' : ''}`}
            >
              <Text className={`text-xs font-semibold ${category === cat ? 'text-white' : 'text-zinc-500'}`}>
                {cat === 'All' ? strings.all : cat}
              </Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <ScrollView>
        {filtered.length > 0 ? (
          <View className="gap-2">
            {filtered.map((faq, index) => {
              const isExpanded = expandedIndex === index;
              return (
                <View key={index} className="overflow-hidden rounded-xl border border-zinc-850 bg-zinc-950">
                  <Pressable
                    onPress={() => setExpandedIndex(isExpanded ? null : index)}
                    className="flex-row items-center justify-between p-4"
                  >
                    <Text className="flex-1 pr-2 text-sm font-medium text-white">{faq.question}</Text>
                    <ChevronRight
                      size={16}
                      color={isExpanded ? '#ffffff' : '#71717a'}
                      style={{ transform: [{ rotate: isExpanded ? '90deg' : '0deg' }] }}
                    />
                  </Pressable>
                  {isExpanded && (
                    <View className="border-t border-zinc-900/50 px-4 pb-4 pt-1">
                      <Text className="text-sm leading-relaxed text-zinc-400">{faq.answer}</Text>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        ) : (
          <Text className="py-8 text-center text-sm text-zinc-500">{strings.noMatchingQuestionsFound}</Text>
        )}
      </ScrollView>
    </View>
  );
}

function ContactSupportModal({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const [category, setCategory] = useState('General');
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!subject || !description) {
      toast.error(strings.requiredFieldsError);
      return;
    }
    setIsSubmitting(true);
    try {
      await api.post('/support-tickets/', { ticket_type: 'support', subject, category, description });
      toast.success(strings.successSupportSubmit);
      setSubject('');
      setDescription('');
      onClose();
    } catch {
      toast.error(strings.errorSupportSubmit);
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedCategory = SUPPORT_CATEGORIES.find((c) => c.value === category);

  return (
    <>
      <ScrollView className="max-h-[85%] w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-900 p-6">
        <View className="mb-4 flex-row items-center justify-between gap-3">
          <View className="flex-1 flex-row items-center gap-2">
            <MessageCircle size={18} color="#10b981" />
            <Text className="text-lg font-bold text-white">{strings.contactSupport}</Text>
          </View>
          <Pressable onPress={onClose} hitSlop={8}>
            <X size={20} color="#a1a1aa" />
          </Pressable>
        </View>

        <View className="gap-4">
          <View className="gap-1">
            <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{strings.realName}</Text>
            <TextInput
              value={user?.real_name || user?.username || ''}
              editable={false}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-400"
            />
          </View>
          <View className="gap-1">
            <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{strings.email}</Text>
            <TextInput
              value={user?.email || ''}
              editable={false}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-400"
            />
          </View>
          <View className="gap-1">
            <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{strings.categoryLabel}</Text>
            <Pressable
              onPress={() => setCategoryPickerOpen(true)}
              className="flex-row items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2.5"
            >
              <Text numberOfLines={1} className="flex-1 pr-2 text-white">
                {selectedCategory?.label}
              </Text>
              <ChevronRight size={16} color="#71717a" style={{ transform: [{ rotate: '90deg' }] }} />
            </Pressable>
          </View>
          <View className="gap-1">
            <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{strings.subjectLabel}</Text>
            <TextInput
              value={subject}
              onChangeText={setSubject}
              placeholder={strings.subjectPlaceholder}
              placeholderTextColor="#52525b"
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-white"
            />
          </View>
          <View className="gap-1">
            <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{strings.descriptionLabel}</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder={strings.descPlaceholder}
              placeholderTextColor="#52525b"
              multiline
              style={{ textAlignVertical: 'top' }}
              className="min-h-[96px] rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-white"
            />
          </View>

          <Pressable
            onPress={handleSubmit}
            disabled={isSubmitting}
            className="flex-row items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 disabled:opacity-50"
          >
            {isSubmitting ? <ActivityIndicator size="small" color="#ffffff" /> : <Send size={14} color="#ffffff" />}
            <Text className="font-semibold text-white">{strings.submitRequest}</Text>
          </Pressable>
        </View>
      </ScrollView>

      <SelectPickerModal
        visible={categoryPickerOpen}
        onClose={() => setCategoryPickerOpen(false)}
        title={strings.categoryLabel}
        options={SUPPORT_CATEGORIES}
        value={category}
        onSelect={(value) => {
          setCategory(value);
          setCategoryPickerOpen(false);
        }}
      />
    </>
  );
}

function ReportProblemModal({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [severity, setSeverity] = useState('Medium');
  const [severityPickerOpen, setSeverityPickerOpen] = useState(false);
  const [steps, setSteps] = useState('');
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!title || !description || !steps) {
      toast.error(strings.requiredFieldsError);
      return;
    }
    setIsSubmitting(true);
    try {
      await api.post('/support-tickets/', {
        ticket_type: 'bug',
        subject: title,
        category: severity,
        description,
        steps_to_reproduce: steps,
        severity,
      });
      toast.success(strings.successBugSubmit);
      setTitle('');
      setSteps('');
      setDescription('');
      onClose();
    } catch {
      toast.error(strings.errorBugSubmit);
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedSeverity = SEVERITY_OPTIONS.find((s) => s.value === severity);

  return (
    <>
      <ScrollView className="max-h-[85%] w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-900 p-6">
        <View className="mb-4 flex-row items-center justify-between gap-3">
          <View className="flex-1 flex-row items-center gap-2">
            <Bug size={18} color="#10b981" />
            <Text className="text-lg font-bold text-white">{strings.reportProblem}</Text>
          </View>
          <Pressable onPress={onClose} hitSlop={8}>
            <X size={20} color="#a1a1aa" />
          </Pressable>
        </View>

        <View className="gap-4">
          <View className="gap-1">
            <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{strings.bugTitleLabel}</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder={strings.bugTitlePlaceholder}
              placeholderTextColor="#52525b"
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-white"
            />
          </View>
          <View className="gap-1">
            <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{strings.severityLabel}</Text>
            <Pressable
              onPress={() => setSeverityPickerOpen(true)}
              className="flex-row items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2.5"
            >
              <Text numberOfLines={1} className="flex-1 pr-2 text-white">
                {selectedSeverity?.label}
              </Text>
              <ChevronRight size={16} color="#71717a" style={{ transform: [{ rotate: '90deg' }] }} />
            </Pressable>
          </View>
          <View className="gap-1">
            <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{strings.stepsLabel}</Text>
            <TextInput
              value={steps}
              onChangeText={setSteps}
              placeholder={strings.stepsPlaceholder}
              placeholderTextColor="#52525b"
              multiline
              style={{ textAlignVertical: 'top' }}
              className="min-h-[72px] rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-white"
            />
          </View>
          <View className="gap-1">
            <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{strings.descriptionLabel}</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder={strings.bugDescPlaceholder}
              placeholderTextColor="#52525b"
              multiline
              style={{ textAlignVertical: 'top' }}
              className="min-h-[72px] rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-white"
            />
          </View>

          <Pressable
            onPress={handleSubmit}
            disabled={isSubmitting}
            className="flex-row items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 disabled:opacity-50"
          >
            {isSubmitting ? <ActivityIndicator size="small" color="#ffffff" /> : <Send size={14} color="#ffffff" />}
            <Text className="font-semibold text-white">{strings.submitBug}</Text>
          </Pressable>
        </View>
      </ScrollView>

      <SelectPickerModal
        visible={severityPickerOpen}
        onClose={() => setSeverityPickerOpen(false)}
        title={strings.severityLabel}
        options={SEVERITY_OPTIONS}
        value={severity}
        onSelect={(value) => {
          setSeverity(value);
          setSeverityPickerOpen(false);
        }}
      />
    </>
  );
}

// Port of settings/page.tsx's "Help Center" tab — 3 cards opening the 3 modals above.
export default function SettingsHelpScreen() {
  const bottomInset = useBottomInset();
  const [faqsOpen, setFaqsOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  return (
    <View className="flex-1 bg-zinc-950">
      <SettingsCategoryHeader label={strings.helpCenter} />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 16, paddingTop: 0, paddingBottom: bottomInset + 16, gap: 16 }}
      >
        <Pressable
          onPress={() => setFaqsOpen(true)}
          className="flex-row items-center gap-4 rounded-xl border border-zinc-800 bg-zinc-950 p-6"
        >
          <View className="rounded-full bg-emerald-500/10 p-3">
            <HelpCircle size={24} color="#10b981" />
          </View>
          <View className="flex-1">
            <Text className="mb-1 text-lg font-bold text-white">{strings.browseFaqs}</Text>
            <Text className="text-sm text-zinc-400">{strings.browseFaqsDesc}</Text>
          </View>
        </Pressable>

        <Pressable
          onPress={() => setSupportOpen(true)}
          className="flex-row items-center gap-4 rounded-xl border border-zinc-800 bg-zinc-950 p-6"
        >
          <View className="rounded-full bg-blue-500/10 p-3">
            <MessageCircle size={24} color="#3b82f6" />
          </View>
          <View className="flex-1">
            <Text className="mb-1 text-lg font-bold text-white">{strings.contactSupport}</Text>
            <Text className="text-sm text-zinc-400">{strings.contactSupportDesc}</Text>
          </View>
        </Pressable>

        <Pressable
          onPress={() => setReportOpen(true)}
          className="flex-row items-center gap-4 rounded-xl border border-zinc-800 bg-zinc-950 p-6"
        >
          <View className="rounded-full bg-red-500/10 p-3">
            <Bug size={24} color="#ef4444" />
          </View>
          <View className="flex-1">
            <Text className="mb-1 text-lg font-bold text-white">{strings.reportProblem}</Text>
            <Text className="text-sm text-zinc-400">{strings.reportProblemDesc}</Text>
          </View>
        </Pressable>
      </ScrollView>

      {/* One shared native Modal for all three dialogs (only one of the three booleans is
          ever true at once) rather than three separate sibling `<Modal>`s — the same
          "multiple sibling Modals mounted simultaneously" jank found and fixed in Phase 2
          applies here too, even though only one is ever visible. */}
      <Modal
        visible={faqsOpen || supportOpen || reportOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setFaqsOpen(false);
          setSupportOpen(false);
          setReportOpen(false);
        }}
      >
        <View className="flex-1 items-center justify-center bg-black/75 p-4">
          {faqsOpen && <FaqModal onClose={() => setFaqsOpen(false)} />}
          {supportOpen && <ContactSupportModal onClose={() => setSupportOpen(false)} />}
          {reportOpen && <ReportProblemModal onClose={() => setReportOpen(false)} />}
        </View>
      </Modal>
    </View>
  );
}
