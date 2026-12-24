import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  Clock,
  Filter,
  Gauge,
  Heart,
  HelpCircle,
  Lightbulb,
  Palette,
  Pin,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react-native';

import api from '@/lib/api';
import Avatar from '@/components/ui/Avatar';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import SelectPickerModal from '@/components/ui/SelectPickerModal';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useMemberPermissions } from '@/lib/hooks/useMemberPermissions';
import { formatHandle, getImageUrl, getRelativeTime } from '@/lib/utils';
import { strings } from '@/lib/strings';
import type { FeedbackPriority, FeedbackStatus, FeedbackType, PlaytestFeedback } from '@/types';

const TYPE_META: Record<FeedbackType, { label: string; Icon: typeof Bug }> = {
  bug: { label: strings.feedbackTypeBug, Icon: Bug },
  suggestion: { label: strings.feedbackTypeSuggestion, Icon: Lightbulb },
  crash: { label: strings.feedbackTypeCrash, Icon: AlertTriangle },
  ui_ux: { label: strings.feedbackTypeUiUx, Icon: Palette },
  performance: { label: strings.feedbackTypePerformance, Icon: Gauge },
  other: { label: strings.feedbackTypeOther, Icon: HelpCircle },
};

const PRIORITY_LABEL: Record<FeedbackPriority, string> = {
  low: strings.priorityLow,
  medium: strings.priorityMedium,
  high: strings.priorityHigh,
  urgent: strings.priorityUrgent,
};
const PRIORITY_TEXT_COLOR: Record<FeedbackPriority, string> = { low: '#a1a1aa', medium: '#60a5fa', high: '#fbbf24', urgent: '#f87171' };
const PRIORITY_DOT_COLOR: Record<FeedbackPriority, string> = { low: '#71717a', medium: '#3b82f6', high: '#f59e0b', urgent: '#ef4444' };
const PRIORITY_ORDER: FeedbackPriority[] = ['low', 'medium', 'high', 'urgent'];

type StatusFilter = 'all' | 'pinned' | 'in_progress' | 'resolved';
type PriorityFilter = 'all' | FeedbackPriority;
type OpenFilter = 'status' | 'priority' | null;

interface FeedbackPanelProps {
  projectId: number;
  organisationId: number | null;
}

// Port of frontend/src/components/devs/FeedbackPanel.tsx — trimmed of "Convert to Task"
// (Devs/Kanban-only, `allowConvertToTask` is always false on the public project page there
// too, so dropping it isn't a mobile-only simplification). Submit/list/filter/like + moderator
// actions (pin, mark in progress/resolved, delete) are all here.
export default function FeedbackPanel({ projectId, organisationId }: FeedbackPanelProps) {
  const { user } = useAuth();
  const toast = useToast();
  const { hasPermission } = useMemberPermissions(organisationId, projectId);

  const [feedback, setFeedback] = useState<PlaytestFeedback[]>([]);
  const [loading, setLoading] = useState(false);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');
  const [openFilter, setOpenFilter] = useState<OpenFilter>(null);

  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [fbTitle, setFbTitle] = useState('');
  const [fbType, setFbType] = useState<FeedbackType>('bug');
  const [fbPriority, setFbPriority] = useState<FeedbackPriority>('medium');
  const [fbBuild, setFbBuild] = useState('');
  const [fbDesc, setFbDesc] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<PlaytestFeedback | null>(null);

  const canPin = hasPermission('feedback.pin');
  const canMarkInProgress = hasPermission('feedback.mark_in_progress');
  const canMarkResolved = hasPermission('feedback.mark_resolved');
  const canDeleteAny = hasPermission('feedback.delete');
  const showModeratorRow = canPin || canMarkInProgress || canMarkResolved;

  const fetchFeedback = () => {
    setLoading(true);
    const params = new URLSearchParams({ project: String(projectId) });
    if (statusFilter !== 'all') params.append('status', statusFilter);
    if (priorityFilter !== 'all') params.append('priority', priorityFilter);
    api
      .get(`/playtest-feedback/?${params.toString()}`)
      .then((res) => setFeedback(res.data.results ?? res.data))
      .catch(() => setFeedback([]))
      .finally(() => setLoading(false));
  };

  // Deferred via a macrotask (same technique as useGameSearch.ts's debounce) rather than
  // calling fetchFeedback() directly in the effect body — it synchronously flips `loading`.
  useEffect(() => {
    const timeout = setTimeout(() => fetchFeedback(), 0);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, statusFilter, priorityFilter]);

  const resetForm = () => {
    setFbTitle('');
    setFbType('bug');
    setFbPriority('medium');
    setFbBuild('');
    setFbDesc('');
  };

  const handleSubmit = () => {
    if (!fbDesc.trim() || submitting) return;
    setSubmitting(true);
    api
      .post('/playtest-feedback/', {
        project: projectId,
        title: fbTitle.trim(),
        type: fbType,
        priority: fbPriority,
        description: fbDesc.trim(),
        build_version: fbBuild.trim(),
      })
      .then(() => {
        fetchFeedback();
        resetForm();
        setShowSubmitModal(false);
      })
      .catch(() => toast.error(strings.failedToSubmitFeedback))
      .finally(() => setSubmitting(false));
  };

  const handleLike = (fb: PlaytestFeedback) => {
    const wasLiked = fb.is_liked;
    setFeedback((prev) =>
      prev.map((f) => (f.id === fb.id ? { ...f, is_liked: !wasLiked, likes_count: Math.max(0, f.likes_count + (wasLiked ? -1 : 1)) } : f))
    );
    api.post('/likes/', { playtest_feedback: fb.id }).catch(() => {
      setFeedback((prev) =>
        prev.map((f) => (f.id === fb.id ? { ...f, is_liked: wasLiked, likes_count: Math.max(0, f.likes_count + (wasLiked ? 1 : -1)) } : f))
      );
    });
  };

  const togglePin = (fb: PlaytestFeedback) => {
    api
      .post(`/playtest-feedback/${fb.id}/toggle-pin/`)
      .then(() => fetchFeedback())
      .catch(() => toast.error(strings.failedToUpdatePinState));
  };

  const setStatus = (fb: PlaytestFeedback, newStatus: FeedbackStatus) => {
    const nextStatus = fb.status === newStatus ? 'open' : newStatus;
    api
      .post(`/playtest-feedback/${fb.id}/set-status/`, { status: nextStatus })
      .then((res) => {
        if (statusFilter !== 'all') fetchFeedback();
        else setFeedback((prev) => prev.map((f) => (f.id === fb.id ? res.data : f)));
      })
      .catch(() => toast.error(strings.failedToUpdateFeedbackStatus));
  };

  const performDelete = () => {
    if (!confirmDeleteTarget) return;
    const fb = confirmDeleteTarget;
    api
      .delete(`/playtest-feedback/${fb.id}/`)
      .then(() => setFeedback((prev) => prev.filter((f) => f.id !== fb.id)))
      .catch(() => toast.error(strings.failedToDeleteFeedback))
      .finally(() => setConfirmDeleteTarget(null));
  };

  const statusOptions = [
    { value: 'all', label: strings.filterAll },
    { value: 'pinned', label: strings.pin },
    { value: 'in_progress', label: strings.inProgress },
    { value: 'resolved', label: strings.resolvedCapitalized },
  ];
  const priorityOptions = [
    { value: 'all', label: strings.filterAllPriorities },
    ...PRIORITY_ORDER.map((p) => ({ value: p, label: PRIORITY_LABEL[p] })),
  ];

  return (
    <View className="gap-4">
      <View className="flex-row items-center gap-2">
        <Pressable onPress={() => setOpenFilter('status')} className="flex-row items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2">
          <Filter size={12} color="#a1a1aa" />
          <Text className="text-xs font-bold text-zinc-300">{statusOptions.find((o) => o.value === statusFilter)?.label}</Text>
        </Pressable>
        <Pressable onPress={() => setOpenFilter('priority')} className="flex-row items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2">
          <Filter size={12} color="#a1a1aa" />
          <Text className="text-xs font-bold text-zinc-300">{priorityOptions.find((o) => o.value === priorityFilter)?.label}</Text>
        </Pressable>
        <Text className="text-xs text-zinc-500">
          {feedback.length} {feedback.length !== 1 ? strings.itemsLower : strings.itemLower}
        </Text>
        {user && (
          <Pressable onPress={() => setShowSubmitModal(true)} className="ml-auto flex-row items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2">
            <Plus size={14} color="#ffffff" />
            <Text className="text-xs font-bold text-white">{strings.submitFeedback}</Text>
          </Pressable>
        )}
      </View>

      <View className="gap-3">
        {!loading && feedback.length === 0 ? (
          <Text className="py-16 text-center text-sm text-zinc-600">{strings.noFeedbackYet}</Text>
        ) : (
          feedback.map((fb) => {
            const { label: typeLabel, Icon: TypeIcon } = TYPE_META[fb.type] ?? TYPE_META.other;
            const author = fb.author;
            const isAuthor = !!user && !!author && user.id === author.id;
            const canDelete = isAuthor || canDeleteAny;
            return (
              <View key={fb.id} className={`rounded-2xl border p-4 ${fb.is_pinned ? 'border-amber-500/30' : 'border-zinc-800'} bg-zinc-900`}>
                <View className="flex-row gap-3">
                  <Pressable onPress={() => author && router.push(`/${author.username}` as never)}>
                    <Avatar uri={getImageUrl(author?.avatar, author?.username)} className="h-10 w-10 rounded-full bg-zinc-800" />
                  </Pressable>
                  <View className="min-w-0 flex-1">
                    <View className="flex-row items-start justify-between gap-2">
                      <View className="flex-1 flex-row flex-wrap items-center gap-1.5">
                        <Text className="text-sm font-bold text-white">{author?.real_name || author?.username || strings.unknownLabel}</Text>
                        {author && <Text className="text-sm text-zinc-500">{formatHandle(author.username)}</Text>}
                        <Text className="text-sm text-zinc-700">•</Text>
                        <Text className="text-sm text-zinc-500">{getRelativeTime(fb.submitted_at)}</Text>
                        {fb.is_pinned && (
                          <View className="flex-row items-center gap-1 rounded border border-amber-500/20 bg-amber-500/10 px-1.5 py-0.5">
                            <Pin size={10} color="#fbbf24" />
                            <Text className="text-[10px] font-bold text-amber-400">{strings.pinnedUppercase}</Text>
                          </View>
                        )}
                        {fb.status === 'in_progress' && (
                          <View className="flex-row items-center gap-1 rounded border border-blue-500/20 bg-blue-500/10 px-1.5 py-0.5">
                            <Clock size={10} color="#60a5fa" />
                            <Text className="text-[10px] font-bold text-blue-400">{strings.inProgressUppercase}</Text>
                          </View>
                        )}
                        {fb.status === 'resolved' && (
                          <View className="flex-row items-center gap-1 rounded border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5">
                            <CheckCircle2 size={10} color="#34d399" />
                            <Text className="text-[10px] font-bold text-emerald-400">{strings.resolvedUppercase}</Text>
                          </View>
                        )}
                      </View>
                      {canDelete && (
                        <Pressable onPress={() => setConfirmDeleteTarget(fb)}>
                          <Trash2 size={16} color="#52525b" />
                        </Pressable>
                      )}
                    </View>

                    <View className="mt-2 flex-row flex-wrap items-center gap-2">
                      <View className="flex-row items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800/60 px-2 py-1">
                        <TypeIcon size={12} color="#d4d4d8" />
                        <Text className="text-xs font-bold text-zinc-300">{typeLabel}</Text>
                      </View>
                      <View
                        className="flex-row items-center gap-1.5 rounded-lg border px-2 py-1"
                        style={{ borderColor: `${PRIORITY_TEXT_COLOR[fb.priority]}4D` }}
                      >
                        <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: PRIORITY_DOT_COLOR[fb.priority] }} />
                        <Text className="text-xs font-bold" style={{ color: PRIORITY_TEXT_COLOR[fb.priority] }}>
                          {PRIORITY_LABEL[fb.priority]}
                        </Text>
                      </View>
                      {!!fb.build_version && (
                        <Text className="font-mono text-xs text-zinc-600">
                          {strings.buildLabel} {fb.build_version}
                        </Text>
                      )}
                    </View>

                    {!!fb.title && <Text className="mt-3 font-bold leading-tight text-white">{fb.title}</Text>}
                    <Text className="mt-1.5 text-sm leading-relaxed text-zinc-300">{fb.description}</Text>

                    <View className="mt-3 flex-row items-center justify-between gap-2">
                      <Pressable onPress={() => handleLike(fb)} className="flex-shrink-0 flex-row items-center gap-1.5">
                        <Heart size={16} color={fb.is_liked ? '#ec4899' : '#71717a'} fill={fb.is_liked ? '#ec4899' : 'none'} />
                        <Text className={`text-sm ${fb.is_liked ? 'text-pink-500' : 'text-zinc-500'}`}>{fb.likes_count}</Text>
                      </Pressable>

                      {showModeratorRow && (
                        <View className="flex-row items-center gap-1">
                          {canPin && (
                            <Pressable
                              onPress={() => togglePin(fb)}
                              className={`flex-row items-center gap-1 rounded-lg border px-2 py-1.5 ${
                                fb.is_pinned ? 'border-amber-500/30 bg-amber-500/10' : 'border-zinc-700 bg-zinc-800'
                              }`}
                            >
                              <Pin size={12} color={fb.is_pinned ? '#fbbf24' : '#a1a1aa'} />
                              <Text className={`text-xs font-semibold ${fb.is_pinned ? 'text-amber-400' : 'text-zinc-400'}`}>
                                {fb.is_pinned ? strings.unpin : strings.pin}
                              </Text>
                            </Pressable>
                          )}
                          {canMarkInProgress && (
                            <Pressable
                              onPress={() => setStatus(fb, 'in_progress')}
                              className={`flex-row items-center gap-1 rounded-lg border px-2 py-1.5 ${
                                fb.status === 'in_progress' ? 'border-blue-500/30 bg-blue-500/10' : 'border-zinc-700 bg-zinc-800'
                              }`}
                            >
                              <Clock size={12} color={fb.status === 'in_progress' ? '#60a5fa' : '#a1a1aa'} />
                              <Text className={`text-xs font-semibold ${fb.status === 'in_progress' ? 'text-blue-400' : 'text-zinc-400'}`}>
                                {strings.inProgress}
                              </Text>
                            </Pressable>
                          )}
                          {canMarkResolved && (
                            <Pressable
                              onPress={() => setStatus(fb, 'resolved')}
                              className={`flex-row items-center gap-1 rounded-lg border px-2 py-1.5 ${
                                fb.status === 'resolved' ? 'border-emerald-500/30 bg-emerald-500/10' : 'border-zinc-700 bg-zinc-800'
                              }`}
                            >
                              <CheckCircle2 size={12} color={fb.status === 'resolved' ? '#34d399' : '#a1a1aa'} />
                              <Text className={`text-xs font-semibold ${fb.status === 'resolved' ? 'text-emerald-400' : 'text-zinc-400'}`}>
                                {strings.resolvedCapitalized}
                              </Text>
                            </Pressable>
                          )}
                        </View>
                      )}
                    </View>
                  </View>
                </View>
              </View>
            );
          })
        )}
      </View>

      <SelectPickerModal
        visible={openFilter === 'status'}
        onClose={() => setOpenFilter(null)}
        title={strings.status}
        options={statusOptions}
        value={statusFilter}
        onSelect={(v) => setStatusFilter(v as StatusFilter)}
      />
      <SelectPickerModal
        visible={openFilter === 'priority'}
        onClose={() => setOpenFilter(null)}
        title={strings.priority}
        options={priorityOptions}
        value={priorityFilter}
        onSelect={(v) => setPriorityFilter(v as PriorityFilter)}
      />

      <Modal visible={showSubmitModal} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setShowSubmitModal(false)}>
        <View className="flex-1 bg-black">
          <View className="flex-row items-center justify-between border-b border-zinc-800 px-4 py-3">
            <Pressable onPress={() => setShowSubmitModal(false)} className="rounded-full p-2">
              <X size={20} color="#a1a1aa" />
            </Pressable>
            <Text className="font-bold text-white">{strings.submitFeedback}</Text>
            <View className="w-9" />
          </View>

          <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, gap: 16 }} keyboardShouldPersistTaps="handled">
            <View className="gap-2">
              <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{strings.titleLabel}</Text>
              <TextInput
                value={fbTitle}
                onChangeText={setFbTitle}
                placeholder={strings.feedbackTitlePlaceholder}
                placeholderTextColor="#52525b"
                className="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm text-white"
              />
            </View>

            <View className="gap-2">
              <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{strings.typeLabel}</Text>
              <View className="flex-row flex-wrap gap-2">
                {(Object.keys(TYPE_META) as FeedbackType[]).map((tp) => {
                  const { label, Icon } = TYPE_META[tp];
                  const active = fbType === tp;
                  return (
                    <Pressable
                      key={tp}
                      onPress={() => setFbType(tp)}
                      className={`flex-row items-center gap-1.5 rounded-lg border px-3 py-1.5 ${
                        active ? 'border-zinc-500 bg-zinc-700' : 'border-zinc-700 bg-zinc-900'
                      }`}
                    >
                      <Icon size={14} color={active ? '#ffffff' : '#71717a'} />
                      <Text className={`text-xs font-semibold ${active ? 'text-white' : 'text-zinc-500'}`}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View className="gap-2">
              <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{strings.priority}</Text>
              <View className="flex-row gap-2">
                {PRIORITY_ORDER.map((p) => {
                  const active = fbPriority === p;
                  return (
                    <Pressable
                      key={p}
                      onPress={() => setFbPriority(p)}
                      className="flex-1 items-center rounded-lg border py-1.5"
                      style={{
                        borderColor: active ? PRIORITY_TEXT_COLOR[p] : '#3f3f46',
                        backgroundColor: active ? `${PRIORITY_TEXT_COLOR[p]}1A` : 'transparent',
                      }}
                    >
                      <Text className="text-xs font-bold" style={{ color: active ? PRIORITY_TEXT_COLOR[p] : '#71717a' }}>
                        {PRIORITY_LABEL[p]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <TextInput
              value={fbBuild}
              onChangeText={setFbBuild}
              placeholder={strings.feedbackBuildPlaceholder}
              placeholderTextColor="#52525b"
              className="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 font-mono text-sm text-white"
            />

            <View className="gap-2">
              <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{strings.description}</Text>
              <TextInput
                value={fbDesc}
                onChangeText={setFbDesc}
                placeholder={strings.feedbackDescPlaceholder}
                placeholderTextColor="#52525b"
                multiline
                className="min-h-[160px] rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm leading-relaxed text-white"
                textAlignVertical="top"
              />
            </View>
          </ScrollView>

          <View className="flex-row gap-3 border-t border-zinc-800 p-5">
            <Pressable onPress={() => setShowSubmitModal(false)} className="flex-1 items-center rounded-xl py-3">
              <Text className="font-bold text-zinc-400">{strings.cancel}</Text>
            </Pressable>
            <Pressable
              onPress={handleSubmit}
              disabled={!fbDesc.trim() || submitting}
              className={`flex-1 flex-row items-center justify-center gap-2 rounded-xl py-3 ${fbDesc.trim() ? 'bg-blue-600' : 'bg-zinc-700'}`}
            >
              <Send size={16} color="#ffffff" />
              <Text className="font-bold text-white">{strings.submit}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        visible={confirmDeleteTarget !== null}
        title={strings.deleteFeedbackTitle}
        message={strings.deleteFeedbackDesc}
        isDanger
        onConfirm={performDelete}
        onClose={() => setConfirmDeleteTarget(null)}
      />
    </View>
  );
}
