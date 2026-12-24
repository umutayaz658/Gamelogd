'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Navbar from "@/components/Navbar";
import LeftSidebar from "@/components/LeftSidebar";
import PostCard from "@/components/PostCard";
import api from '@/lib/api';
import { Project, Post } from '@/types';
import { getImageUrl } from '@/lib/utils';
import { sanitizeUrl } from '@/lib/url';
import { Users, Layout, Info, Edit2, Plus, Settings, ChevronDown, UserPlus, UserCheck, Bug, Calendar, Globe, Twitter, Youtube, Link2, Share2 } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { useAuthGate } from '@/context/AuthGateContext';
import CreateDevlogModal from '@/components/modals/CreateDevlogModal';
import ShareCardModal from '@/components/ShareCardModal';
import { useTranslation } from '@/lib/useTranslation';
import MemberManager from '@/components/team/MemberManager';
import FeedbackPanel from '@/components/devs/FeedbackPanel';
import CommunityLocalisationPanel from '@/components/localisation/CommunityLocalisationPanel';
import { useConfirm } from '@/context/ConfirmContext';
import { trackEvent } from '@/lib/analytics';

const TWITTER_LABEL = 'Twitter';
const YOUTUBE_LABEL = 'YouTube';

export default function ProjectDetailClient() {
    const params = useParams();
    const router = useRouter();
    const projectId = params.id;
    const { user } = useAuth();
    const { requireAuth } = useAuthGate();
    const { t } = useTranslation();
    const confirm = useConfirm();

    const [project, setProject] = useState<Project | null>(null);
    const [devlogs, setDevlogs] = useState<Post[]>([]);
    const [activeTab, setActiveTab] = useState<'about' | 'devlogs' | 'feedback' | 'translations' | 'participants'>('devlogs');
    const [loading, setLoading] = useState(true);

    // Status Dropdown
    const [showStatusDropdown, setShowStatusDropdown] = useState(false);

    // Follow State
    const [isFollowing, setIsFollowing] = useState(false);
    const [followersCount, setFollowersCount] = useState(0);
    const [isFollowLoading, setIsFollowLoading] = useState(false);
    const [showDevlogModal, setShowDevlogModal] = useState(false);
    const [isShareCardModalOpen, setIsShareCardModalOpen] = useState(false);
    const [isInviteActionLoading, setIsInviteActionLoading] = useState(false);

    const fetchProjectData = useCallback(async () => {
        if (!projectId) return;
        setLoading(true);
        try {
            const projectRes = await api.get(`/projects/${projectId}/`);
            setProject(projectRes.data);
            setIsFollowing(projectRes.data.is_following || false);
            setFollowersCount(projectRes.data.followers_count || 0);

            const postsRes = await api.get(`/posts/?project_parent=${projectId}`);
            setDevlogs(postsRes.data.results || postsRes.data);
        } catch (error) {
            console.error("Failed to load project:", error);
        } finally {
            setLoading(false);
        }
    }, [projectId]);

    useEffect(() => {
        fetchProjectData();
    }, [fetchProjectData]);

    const isOwner = user?.id === project?.owner.id;
    const userMember = project?.members?.find(m => m.user.id === user?.id);
    const isAdmin = isOwner || (userMember?.role === 'admin' && userMember?.status === 'active');
    const isEditor = isAdmin || (userMember?.role === 'editor' && userMember?.status === 'active');

    const handleAcceptInvite = async () => {
        if (!userMember || isInviteActionLoading) return;
        setIsInviteActionLoading(true);
        try {
            await api.post(`/project-members/${userMember.id}/accept/`);
            await fetchProjectData();
        } catch (error) {
            console.error("Failed to accept invite:", error);
        } finally {
            setIsInviteActionLoading(false);
        }
    };

    const handleDeclineInvite = async () => {
        if (!userMember || isInviteActionLoading) return;
        if (!(await confirm({ message: "Are you sure you want to decline this invitation?", confirmText: 'Decline', isDanger: true }))) return;
        setIsInviteActionLoading(true);
        try {
            await api.delete(`/project-members/${userMember.id}/`);
            router.push('/devs');
        } catch (error) {
            console.error("Failed to decline invite:", error);
        } finally {
            setIsInviteActionLoading(false);
        }
    };

    const handleFollowToggle = async () => {
        if (requireAuth('follow')) return;
        if (!project || isFollowLoading) return;
        setIsFollowLoading(true);
        try {
            if (isFollowing) {
                await api.post(`/projects/${project.id}/unfollow/`);
                setIsFollowing(false);
                setFollowersCount(prev => Math.max(0, prev - 1));
            } else {
                await api.post(`/projects/${project.id}/follow/`);
                trackEvent('follow', { target_type: 'project' });
                setIsFollowing(true);
                setFollowersCount(prev => prev + 1);
            }
        } catch (error) {
            console.error("Failed to toggle follow:", error);
        } finally {
            setIsFollowLoading(false);
        }
    };

    const handleUpdateStatus = async (newStatus: string) => {
        if (!project) return;
        try {
            await api.patch(`/projects/${project.id}/`, { status: newStatus });
            setProject({ ...project, status: newStatus as any });
            setShowStatusDropdown(false);
        } catch (error) {
            console.error("Failed to update status", error);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-500" />
            </div>
        );
    }

    if (!project) {
        return (
            <div className="min-h-screen bg-zinc-950 text-white flex flex-col items-center justify-center">
                <h1 className="text-2xl font-bold mb-4">{t('projectNotFound')}</h1>
                <Link href="/devs" className="text-emerald-500 hover:underline">
                    {t('backToDevHub')}
                </Link>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-zinc-950 text-white font-sans selection:bg-emerald-500/30">
            <Navbar />

            <main className="w-full mx-auto lg:max-w-[64rem] xl:max-w-[80rem] 2xl:max-w-[96rem] px-4 pt-0 md:pt-6 pb-12">
                <div className="grid grid-cols-12 gap-6">
                    <div className="hidden lg:block col-span-3">
                        <LeftSidebar />
                    </div>

                    <div className="col-span-12 lg:col-span-9">

                        {/* Header Container — no card/margin on mobile (the rounded, bordered
                            card look exists only to sit next to the desktop left sidebar; on
                            mobile it's rendered edge-to-edge instead, like the mobile app's own
                            header). */}
                        <div className="-mx-4 md:mx-0 overflow-hidden md:bg-zinc-900/40 md:backdrop-blur-md md:border md:border-zinc-800 md:rounded-3xl md:shadow-xl mb-6">
                            {/* Banner Image */}
                            <div className="h-48 md:h-64 bg-gradient-to-br from-emerald-900/30 via-zinc-950/20 to-zinc-900 relative">
                                {project.cover_image && (
                                    <img
                                        src={project.cover_image}
                                        alt={project.title}
                                        className="w-full h-full object-cover"
                                    />
                                )}
                            </div>

                            {/* Info Section — mobile only: the logo's bottom half and the action
                                buttons share one row (buttons pinned to the right of the logo),
                                the title/status badge sit below that row. Desktop keeps its own
                                separate layout further below. */}
                            <div className="px-4 pb-0 pt-0 relative md:hidden">
                                <div className="flex items-end justify-between">
                                    <div className="w-24 h-24 -mt-12 rounded-3xl border-4 border-zinc-900 bg-zinc-950 overflow-hidden shadow-2xl flex items-center justify-center font-bold text-white text-3xl">
                                        {project.logo ? (
                                            <img src={project.logo} alt={project.title} className="w-full h-full object-cover" />
                                        ) : (
                                            project.title.charAt(0).toUpperCase()
                                        )}
                                    </div>

                                    <div className="flex items-center gap-2 pb-1 flex-wrap justify-end">
                                        <button
                                            onClick={() => setIsShareCardModalOpen(true)}
                                            title={t('shareAsImage')}
                                            className="flex items-center justify-center p-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 text-zinc-300 hover:text-white rounded-xl transition-all"
                                        >
                                            <Share2 className="h-3.5 w-3.5" />
                                        </button>
                                        {isAdmin && (
                                            <Link
                                                href={`/projects/${project.id}/dashboard`}
                                                title={t('manage')}
                                                className="flex items-center justify-center p-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 text-white rounded-xl transition-all"
                                            >
                                                <Settings className="h-3.5 w-3.5" />
                                            </Link>
                                        )}
                                        {isEditor && (
                                            <button
                                                onClick={() => setShowDevlogModal(true)}
                                                className="flex items-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold text-xs transition-all duration-200"
                                            >
                                                <Plus className="w-3.5 h-3.5" /> {t('devlogShort')}
                                            </button>
                                        )}
                                        <button
                                            onClick={handleFollowToggle}
                                            disabled={isFollowLoading}
                                            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs transition-all duration-200 ${
                                                isFollowing
                                                    ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 hover:bg-red-500/10 hover:border-red-500/30 hover:text-red-400'
                                                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                            } ${isFollowLoading ? 'opacity-50 pointer-events-none' : ''}`}
                                        >
                                            {isFollowing ? (
                                                <><UserCheck className="h-3.5 w-3.5" /><span>{t('following')}</span></>
                                            ) : (
                                                <><UserPlus className="h-3.5 w-3.5" /><span>{t('follow')}</span></>
                                            )}
                                        </button>
                                    </div>
                                </div>

                                <div className="mt-3">
                                    <h1 className="text-2xl font-extrabold text-white flex items-center gap-2 flex-wrap">
                                        {project.title}
                                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border ${
                                                project.status === 'released' ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' :
                                                project.status === 'beta' ? 'bg-blue-500/20 border-blue-500 text-blue-400' :
                                                project.status === 'alpha' ? 'bg-purple-500/20 border-purple-500 text-purple-400' :
                                                'bg-amber-500/20 border-amber-500 text-amber-400'
                                            }`}>
                                            {project.status.replaceAll('_', ' ')}
                                        </span>
                                    </h1>
                                </div>
                            </div>

                            {/* Created By & Social Links bar — mobile: Created-By row (the
                                project's own description lives in the About tab, not the
                                header), then started-date/followers sharing one row, then the
                                social-link icons — matching the mobile app's EntityHeader. */}
                            <div className="px-4 pb-6 pt-3 md:hidden space-y-3">
                                {project.organisation_details ? (
                                    <Link href={`/organisations/${project.organisation_details.slug}`} className="flex items-center gap-2 group">
                                        <img
                                            src={getImageUrl(project.organisation_details.logo, project.organisation_details.name)}
                                            alt={project.organisation_details.name}
                                            className="h-8 w-8 rounded-full bg-zinc-800 object-cover border-2 border-transparent group-hover:border-emerald-500 transition-all"
                                        />
                                        <div>
                                            <p className="text-xs text-zinc-500">{t('createdBy')}</p>
                                            <p className="text-sm font-bold text-white group-hover:text-emerald-400 transition-colors">
                                                {project.organisation_details.name}
                                            </p>
                                        </div>
                                    </Link>
                                ) : (
                                    <Link href={`/${project.owner.username}`} className="flex items-center gap-2 group">
                                        <img
                                            src={getImageUrl(project.owner.avatar, project.owner.username)}
                                            alt={project.owner.username}
                                            className="h-8 w-8 rounded-full bg-zinc-800 object-cover border-2 border-transparent group-hover:border-emerald-500 transition-all"
                                        />
                                        <div>
                                            <p className="text-xs text-zinc-500">{t('createdBy')}</p>
                                            <p className="text-sm font-bold text-white group-hover:text-emerald-400 transition-colors">
                                                {project.owner.real_name || project.owner.username}
                                            </p>
                                        </div>
                                    </Link>
                                )}

                                <div className="flex items-center justify-between">
                                    <span className="flex items-center gap-1 text-xs text-zinc-400">
                                        <Calendar className="h-3.5 w-3.5" />
                                        {t('started')} {new Date(project.created_at).toLocaleDateString()}
                                    </span>
                                    <span className="flex items-center gap-1 text-zinc-400 font-semibold text-sm">
                                        <Users className="h-4 w-4 text-zinc-550" />
                                        <strong>{followersCount}</strong> {t('followers').toLowerCase()}
                                    </span>
                                </div>

                                {(project.website || project.twitter || project.youtube || (project.extra_links ?? []).length > 0) && (
                                    <div className="flex items-center gap-4 text-zinc-500">
                                        {project.website && (
                                            <a href={sanitizeUrl(project.website)} target="_blank" rel="noreferrer" className="hover:text-white transition-colors">
                                                <Globe className="h-4 w-4" />
                                            </a>
                                        )}
                                        {project.twitter && (
                                            <a href={sanitizeUrl(project.twitter)} target="_blank" rel="noreferrer" className="hover:text-white transition-colors">
                                                <Twitter className="h-4 w-4" />
                                            </a>
                                        )}
                                        {project.youtube && (
                                            <a href={sanitizeUrl(project.youtube)} target="_blank" rel="noreferrer" className="hover:text-white transition-colors">
                                                <Youtube className="h-4 w-4" />
                                            </a>
                                        )}
                                        {(project.extra_links ?? []).map((link, i) => (
                                            <a key={i} href={sanitizeUrl(link.url)} target="_blank" rel="noreferrer" className="hover:text-white transition-colors">
                                                <Link2 className="h-4 w-4" />
                                            </a>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Info Section — desktop only (unchanged from before the mobile split). */}
                            <div className="hidden md:flex px-6 pb-6 pt-0 relative items-end justify-between gap-6">
                                {/* Logo overlapping banner */}
                                <div className="flex flex-row items-end gap-5">
                                    <div className="w-32 h-32 rounded-3xl border-4 border-zinc-900 bg-zinc-950 overflow-hidden shadow-2xl flex items-center justify-center font-bold text-white text-4xl absolute -top-16 left-6">
                                        {project.logo ? (
                                            <img src={project.logo} alt={project.title} className="w-full h-full object-cover" />
                                        ) : (
                                            project.title.charAt(0).toUpperCase()
                                        )}
                                    </div>

                                    {/* Text Info */}
                                    <div className="pt-2 ml-40 space-y-1.5">
                                        <h1 className="text-3xl font-extrabold text-white flex items-center gap-2">
                                            {project.title}
                                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border ${
                                                    project.status === 'released' ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' :
                                                    project.status === 'beta' ? 'bg-blue-500/20 border-blue-500 text-blue-400' :
                                                    project.status === 'alpha' ? 'bg-purple-500/20 border-purple-500 text-purple-400' :
                                                    'bg-amber-500/20 border-amber-500 text-amber-400'
                                                }`}>
                                                {project.status.replaceAll('_', ' ')}
                                            </span>
                                        </h1>
                                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-zinc-400">
                                            <span className="flex items-center gap-1">
                                                <Calendar className="h-3.5 w-3.5" />
                                                {t('started')} {new Date(project.created_at).toLocaleDateString()}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {/* Action Buttons */}
                                <div className="flex items-center gap-3 self-end flex-wrap">
                                    <button
                                        onClick={() => setIsShareCardModalOpen(true)}
                                        title={t('shareAsImage')}
                                        className="flex items-center justify-center p-2.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 text-zinc-300 hover:text-white rounded-xl transition-all"
                                    >
                                        <Share2 className="h-4 w-4" />
                                    </button>
                                    {isAdmin && (
                                        <Link
                                            href={`/projects/${project.id}/dashboard`}
                                            className="flex items-center gap-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 text-white px-4 py-2.5 rounded-xl font-bold transition-all text-sm"
                                        >
                                            <Settings className="h-4 w-4" />
                                            <span>{t('manage')}</span>
                                        </Link>
                                    )}
                                    {isEditor && (
                                        <button
                                            onClick={() => setShowDevlogModal(true)}
                                            className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold text-sm transition-all duration-200 shadow-lg shadow-blue-900/20"
                                        >
                                            <Plus className="w-4 h-4" /> {t('devlogShort')}
                                        </button>
                                    )}
                                    {/* Follow Button */}
                                    <button
                                        onClick={handleFollowToggle}
                                        disabled={isFollowLoading}
                                        className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all duration-200 ${
                                            isFollowing
                                                ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 hover:bg-red-500/10 hover:border-red-500/30 hover:text-red-400'
                                                : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-900/20'
                                        } ${isFollowLoading ? 'opacity-50 pointer-events-none' : ''}`}
                                    >
                                        {isFollowing ? (
                                            <><UserCheck className="w-4 h-4" /> {t('following')}</>
                                        ) : (
                                            <><UserPlus className="w-4 h-4" /> {t('follow')}</>
                                        )}
                                    </button>
                                </div>
                            </div>

                            {/* Created By & Social Links bar — desktop only (unchanged). */}
                            <div className="hidden md:flex px-6 pb-6 border-t border-zinc-800/40 pt-4 items-center justify-between gap-4">
                                {project.organisation_details ? (
                                    <Link href={`/organisations/${project.organisation_details.slug}`} className="flex items-center gap-2 group">
                                        <img
                                            src={getImageUrl(project.organisation_details.logo, project.organisation_details.name)}
                                            alt={project.organisation_details.name}
                                            className="h-8 w-8 rounded-full bg-zinc-800 object-cover border-2 border-transparent group-hover:border-emerald-500 transition-all"
                                        />
                                        <div>
                                            <p className="text-xs text-zinc-500">{t('createdBy')}</p>
                                            <p className="text-sm font-bold text-white group-hover:text-emerald-400 transition-colors">
                                                {project.organisation_details.name}
                                            </p>
                                        </div>
                                    </Link>
                                ) : (
                                    <Link href={`/${project.owner.username}`} className="flex items-center gap-2 group">
                                        <img
                                            src={getImageUrl(project.owner.avatar, project.owner.username)}
                                            alt={project.owner.username}
                                            className="h-8 w-8 rounded-full bg-zinc-800 object-cover border-2 border-transparent group-hover:border-emerald-500 transition-all"
                                        />
                                        <div>
                                            <p className="text-xs text-zinc-500">{t('createdBy')}</p>
                                            <p className="text-sm font-bold text-white group-hover:text-emerald-400 transition-colors">
                                                {project.owner.real_name || project.owner.username}
                                            </p>
                                        </div>
                                    </Link>
                                )}

                                <div className="flex items-center gap-4 text-zinc-500">
                                    {project.website && (
                                        <a href={sanitizeUrl(project.website)} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-white transition-colors text-sm font-semibold">
                                            <Globe className="h-4 w-4" />
                                            <span>{t('website')}</span>
                                        </a>
                                    )}
                                    {project.twitter && (
                                        <a href={sanitizeUrl(project.twitter)} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-white transition-colors text-sm font-semibold">
                                            <Twitter className="h-4 w-4" />
                                            <span>{TWITTER_LABEL}</span>
                                        </a>
                                    )}
                                    {project.youtube && (
                                        <a href={sanitizeUrl(project.youtube)} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-white transition-colors text-sm font-semibold">
                                            <Youtube className="h-4 w-4" />
                                            <span>{YOUTUBE_LABEL}</span>
                                        </a>
                                    )}
                                    {(project.extra_links ?? []).map((link, i) => (
                                        <a key={i} href={sanitizeUrl(link.url)} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-white transition-colors text-sm font-semibold">
                                            <Link2 className="h-4 w-4" />
                                            <span>{link.label}</span>
                                        </a>
                                    ))}
                                    <div className="w-px h-4 bg-zinc-800" />
                                    <span className="flex items-center gap-1 text-zinc-400 font-semibold text-sm">
                                        <Users className="h-4 w-4 text-zinc-550" />
                                        <strong>{followersCount}</strong> {t('followers').toLowerCase()}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Pending team invitation — its own banner between the header and the
                            tabs (not squeezed into the header's Share/Manage/Devlog/Follow row,
                            which it used to replace entirely, hiding those buttons and giving the
                            viewer no explanation of what they were accepting/declining — same fix
                            already applied to OrganisationDetailClient.tsx). */}
                        {userMember && userMember.status === 'pending' && (
                            <>
                                <div className="md:hidden flex items-center gap-2 bg-blue-500/10 border border-blue-500/20 rounded-xl px-3 py-2 mb-4">
                                    <p className="text-xs text-zinc-300 line-clamp-2 flex-1 min-w-0">{t('projectInviteBannerShort')}</p>
                                    <button
                                        onClick={handleAcceptInvite}
                                        disabled={isInviteActionLoading}
                                        className="flex-shrink-0 px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-lg transition-all"
                                    >
                                        {t('accept')}
                                    </button>
                                    <button
                                        onClick={handleDeclineInvite}
                                        disabled={isInviteActionLoading}
                                        className="flex-shrink-0 px-3 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-bold rounded-lg border border-zinc-700 transition-all"
                                    >
                                        {t('decline')}
                                    </button>
                                </div>

                                <div className="hidden md:flex mb-6 items-center justify-between gap-4 bg-blue-500/10 border border-blue-500/20 rounded-2xl p-4 animate-in fade-in duration-300">
                                    <div className="flex items-center gap-3">
                                        <div className="p-2.5 bg-blue-500/20 rounded-xl text-blue-400">
                                            <UserPlus className="h-5 w-5" />
                                        </div>
                                        <div>
                                            <p className="text-sm font-bold text-white">{t('orgInviteHeader')}</p>
                                            <p className="text-xs text-zinc-400">{t('projectInviteDesc').replace('{project}', project.title)}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={handleAcceptInvite}
                                            disabled={isInviteActionLoading}
                                            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl transition-all shadow-lg shadow-blue-950/20"
                                        >
                                            {t('acceptInvite')}
                                        </button>
                                        <button
                                            onClick={handleDeclineInvite}
                                            disabled={isInviteActionLoading}
                                            className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-bold rounded-xl border border-zinc-700 transition-all"
                                        >
                                            {t('decline')}
                                        </button>
                                    </div>
                                </div>
                            </>
                        )}

                        {/* Tabs — compact (mobile app-sized) at mobile width, original size
                            preserved from md: up, matching OrganisationDetailClient.tsx's own
                            fix. -mx-4/px-4 on mobile: the border-b needs to reach the true
                            screen edges, not stop short at the page's own padding. */}
                        <div className="-mx-4 md:mx-0 flex gap-1 md:gap-4 border-b border-zinc-800 mb-6 relative overflow-x-auto no-scrollbar px-4 md:px-0">
                            <button
                                onClick={() => setActiveTab('devlogs')}
                                className={`flex-shrink-0 whitespace-nowrap flex items-center gap-1.5 md:gap-2 pb-3 md:pb-4 px-3 md:px-2 text-sm md:text-lg font-bold transition-all relative ${activeTab === 'devlogs' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                                    }`}
                            >
                                <Layout className="h-4 w-4 md:h-5 md:w-5" />
                                {t('devlogs')}
                                {activeTab === 'devlogs' && (
                                    <div className="absolute bottom-0 left-0 w-full h-1 bg-emerald-500 rounded-t-full" />
                                )}
                            </button>
                            <button
                                onClick={() => setActiveTab('about')}
                                className={`flex-shrink-0 whitespace-nowrap flex items-center gap-1.5 md:gap-2 pb-3 md:pb-4 px-3 md:px-2 text-sm md:text-lg font-bold transition-all relative ${activeTab === 'about' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                                    }`}
                            >
                                <Info className="h-4 w-4 md:h-5 md:w-5" />
                                {t('about')}
                                {activeTab === 'about' && (
                                    <div className="absolute bottom-0 left-0 w-full h-1 bg-emerald-500 rounded-t-full" />
                                )}
                            </button>
                            <button
                                onClick={() => setActiveTab('feedback')}
                                className={`flex-shrink-0 whitespace-nowrap flex items-center gap-1.5 md:gap-2 pb-3 md:pb-4 px-3 md:px-2 text-sm md:text-lg font-bold transition-all relative ${activeTab === 'feedback' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                                    }`}
                            >
                                <Bug className="h-4 w-4 md:h-5 md:w-5" />
                                {t('feedback')}
                                {activeTab === 'feedback' && (
                                    <div className="absolute bottom-0 left-0 w-full h-1 bg-emerald-500 rounded-t-full" />
                                )}
                            </button>
                            <button
                                onClick={() => setActiveTab('translations')}
                                className={`flex-shrink-0 whitespace-nowrap flex items-center gap-1.5 md:gap-2 pb-3 md:pb-4 px-3 md:px-2 text-sm md:text-lg font-bold transition-all relative ${activeTab === 'translations' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                                    }`}
                            >
                                <Globe className="h-4 w-4 md:h-5 md:w-5" />
                                {t('localisation')}
                                {activeTab === 'translations' && (
                                    <div className="absolute bottom-0 left-0 w-full h-1 bg-emerald-500 rounded-t-full" />
                                )}
                            </button>
                            <button
                                onClick={() => setActiveTab('participants')}
                                className={`flex-shrink-0 whitespace-nowrap flex items-center gap-1.5 md:gap-2 pb-3 md:pb-4 px-3 md:px-2 text-sm md:text-lg font-bold transition-all relative ${activeTab === 'participants' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                                    }`}
                            >
                                <Users className="h-4 w-4 md:h-5 md:w-5" />
                                {t('team')}
                                {activeTab === 'participants' && (
                                    <div className="absolute bottom-0 left-0 w-full h-1 bg-emerald-500 rounded-t-full" />
                                )}
                            </button>
                        </div>

                        {/* Content Area — fade only, no slide-in-from-*: those utilities apply a
                            `transform` (even an identity matrix, which still counts per spec), and
                            any such transform on an ancestor creates a new containing block that
                            breaks `position: sticky` for descendants (same root cause already
                            documented/fixed for `position: fixed` modals elsewhere in this codebase —
                            see InviteModal.tsx/ConfirmDeleteModal.tsx). FeedbackPanel's and
                            CommunityLocalisationPanel's sticky filter rows (`stickyTopClassName`
                            below) live inside this wrapper, so it can't carry a transform. */}
                        <div className="animate-in fade-in duration-500">
                            {activeTab === 'devlogs' ? (
                                <div className="flex flex-col gap-6 w-full">
                                    {devlogs.length > 0 ? (
                                        devlogs.map((post) => (
                                            <PostCard key={post.id} post={post} />
                                        ))
                                    ) : (
                                        <div className="p-12 text-center bg-zinc-900/50 rounded-2xl border border-zinc-800 border-dashed">
                                            <Layout className="h-12 w-12 text-zinc-700 mx-auto mb-3" />
                                            <p className="text-zinc-400 text-lg">{t('noDevlogsYet')}</p>
                                        </div>
                                    )}
                                </div>
                            ) : activeTab === 'about' ? (
                                <div className="grid grid-cols-1 gap-6">
                                    {/* About & Stats */}
                                    <div className="space-y-6">
                                        <div className="bg-zinc-900 p-6 rounded-2xl border border-zinc-800">
                                            <div className="flex items-center justify-between mb-4">
                                                <h3 className="text-xl font-bold">{t('aboutProject')}</h3>
                                                {isAdmin && (
                                                    <Link
                                                        href={`/projects/${project.id}/dashboard`}
                                                        className="text-zinc-400 hover:text-white flex items-center gap-1 text-sm bg-zinc-800 px-3 py-1.5 rounded-lg transition-colors"
                                                    >
                                                        <Edit2 className="w-4 h-4" /> {t('edit')}
                                                    </Link>
                                                )}
                                            </div>

                                            <div className="space-y-6">
                                                <h2 className="text-2xl font-black text-white">{project.title}</h2>
                                                <p className="text-zinc-300 whitespace-pre-wrap leading-relaxed">
                                                    {project.description}
                                                </p>
                                                {project.tech_stack.length > 0 && (
                                                    <div className="pt-2">
                                                        <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3">{t('techStack')}</h4>
                                                        <div className="flex flex-wrap gap-2">
                                                            {project.tech_stack.map((tech, i) => (
                                                                <span key={i} className="px-3 py-1 bg-zinc-950 border border-zinc-800 rounded-lg text-xs font-mono text-zinc-400">
                                                                    {tech}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>

                                            <div className="mt-8 pt-8 border-t border-zinc-800">
                                                <h4 className="font-bold mb-3 text-zinc-400 uppercase text-sm tracking-wider">{t('projectStats')}</h4>
                                                <div className="grid grid-cols-2 gap-4">
                                                    <div className="bg-zinc-950 p-4 rounded-xl border border-zinc-800">
                                                        <div className="text-zinc-500 text-xs mb-1">{t('started')}</div>
                                                        <div className="font-mono text-white">{new Date(project.created_at).toLocaleDateString()}</div>
                                                    </div>
                                                    <div className="bg-zinc-950 p-4 rounded-xl border border-zinc-800">
                                                        <div className="text-zinc-500 text-xs mb-1">{t('status')}</div>
                                                        {isAdmin ? (
                                                            <div className="relative">
                                                                <button 
                                                                    onClick={() => setShowStatusDropdown(!showStatusDropdown)}
                                                                    className="font-mono text-emerald-400 capitalize flex items-center gap-1 hover:text-emerald-300 transition-colors"
                                                                >
                                                                    {project.status === 'released' ? t('released') :
                                                                     project.status === 'in_dev' ? t('inDevelopment') :
                                                                     project.status.replaceAll('_', ' ')} <ChevronDown className="w-3 h-3" />
                                                                </button>
                                                                {showStatusDropdown && (
                                                                    <>
                                                                        <div className="fixed inset-0 z-10" onClick={() => setShowStatusDropdown(false)} />
                                                                        <div className="absolute top-full left-0 mt-1 w-40 bg-zinc-900 border border-zinc-800 rounded-xl shadow-xl overflow-hidden z-20 animate-in fade-in zoom-in-95">
                                                                            {['in_dev', 'alpha', 'beta', 'released'].map(s => {
                                                                                const statusLabel = s === 'in_dev' ? t('inDevelopment') :
                                                                                                    s === 'released' ? t('released') :
                                                                                                    s;
                                                                                return (
                                                                                    <button 
                                                                                        key={s}
                                                                                        onClick={() => handleUpdateStatus(s)}
                                                                                        className={`w-full text-left px-4 py-2 text-sm capitalize transition-colors ${project.status === s ? 'bg-emerald-500/10 text-emerald-400' : 'text-zinc-300 hover:bg-zinc-800 hover:text-white'}`}
                                                                                    >
                                                                                        {statusLabel.replaceAll('_', ' ')}
                                                                                    </button>
                                                                                );
                                                                            })}
                                                                        </div>
                                                                    </>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <div className="font-mono text-emerald-400 capitalize">
                                                                {project.status === 'released' ? t('released') :
                                                                 project.status === 'in_dev' ? t('inDevelopment') :
                                                                 project.status.replaceAll('_', ' ')}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ) : activeTab === 'feedback' ? (
                                <FeedbackPanel
                                    projectId={project.id}
                                    organisationId={project.organisation ?? null}
                                    stickyTopClassName="top-16"
                                />
                            ) : activeTab === 'translations' ? (
                                <CommunityLocalisationPanel
                                    projectId={project.id}
                                    organisationId={project.organisation ?? null}
                                    stickyTopClassName="top-16"
                                />
                            ) : activeTab === 'participants' ? (
                                <div className="w-full">
                                    <MemberManager
                                        scope="project"
                                        organisationId={project.organisation ?? null}
                                        projectId={project.id}
                                        members={project.members ?? []}
                                        projectOwner={project.owner}
                                        onRefresh={fetchProjectData}
                                    />
                                </div>
                            ) : null}
                        </div>

                    </div>
                </div>
            </main>

            {/* Create Devlog Modal */}
            <CreateDevlogModal
                isOpen={showDevlogModal}
                onClose={() => setShowDevlogModal(false)}
                projectId={project.id}
                onSuccess={(newPost) => {
                    setDevlogs(prev => [newPost, ...prev]);
                }}
            />

            <ShareCardModal
                isOpen={isShareCardModalOpen}
                onClose={() => setIsShareCardModalOpen(false)}
                cardType="project"
                entityId={project.id}
                shareTitle={project.title}
                shareText={project.description?.slice(0, 100)}
            />

        </div>
    );
}
