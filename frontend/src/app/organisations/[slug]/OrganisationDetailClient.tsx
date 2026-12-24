'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Navbar from "@/components/Navbar";
import LeftSidebar from "@/components/LeftSidebar";
import ProjectCard from "@/components/ProjectCard";
import PostCard from "@/components/PostCard";
import api from '@/lib/api';
import { Organisation, OrganisationInvitation, Project, Post } from '@/types';
import { sanitizeUrl } from '@/lib/url';
import { useAuth } from '@/context/AuthContext';
import { useAuthGate } from '@/context/AuthGateContext';
import { useTranslation } from '@/lib/useTranslation';
import {
    Check, Users, Globe, Twitter, Youtube, Calendar, Link2,
    FolderKanban, Layout, Users2, Settings, Share2, UserPlus, UserCheck, Search
} from 'lucide-react';
import Link from 'next/link';
import ShareCardModal from '@/components/ShareCardModal';
import MemberManager from '@/components/team/MemberManager';
import { useConfirm } from '@/context/ConfirmContext';
import { trackEvent } from '@/lib/analytics';

const TWITTER_LABEL = 'Twitter';
const YOUTUBE_LABEL = 'YouTube';

export default function OrganisationDetailClient() {
    const { slug } = useParams() as { slug: string };
    const { t } = useTranslation();
    const { user } = useAuth();
    const { requireAuth } = useAuthGate();
    const router = useRouter();
    const confirm = useConfirm();

    const [organisation, setOrganisation] = useState<Organisation | null>(null);
    const [projects, setProjects] = useState<Project[]>([]);
    const [devlogs, setDevlogs] = useState<Post[]>([]);
    const [loading, setLoading] = useState(true);
    const [followLoading, setFollowLoading] = useState(false);
    const [isShareCardModalOpen, setIsShareCardModalOpen] = useState(false);
    const [activeTab, setActiveTab] = useState<'projects' | 'devlogs' | 'team'>('projects');
    const [projectQuery, setProjectQuery] = useState('');
    const [pendingInvitation, setPendingInvitation] = useState<OrganisationInvitation | null>(null);
    const [isInviteActionLoading, setIsInviteActionLoading] = useState(false);

    const fetchOrganisationData = async () => {
        if (!slug) return;
        try {
            // Fetch organisation details
            const orgRes = await api.get(`/organisations/${slug}/`);
            setOrganisation(orgRes.data);

            // Fetch projects associated with this organisation
            const projRes = await api.get(`/projects/?organisation_slug=${slug}`);
            setProjects(projRes.data.results || projRes.data);

            // Fetch devlogs associated with this organisation
            const devlogRes = await api.get(`/posts/?organisation_slug=${slug}`);
            setDevlogs(devlogRes.data.results || devlogRes.data);
        } catch (error) {
            console.error("Failed to fetch organisation details:", error);
        }
    };

    const fetchPendingInvitation = async () => {
        if (!user) { setPendingInvitation(null); return; }
        try {
            // No organisation_slug param here on purpose: that filter is admin-only server-side
            // (see OrganisationInvitationViewSet.get_queryset) and a plain invitee is not yet an
            // org member, so it would 403. The unfiltered endpoint already scopes results to
            // "invitations sent to me" — just narrow to this organisation client-side.
            const res = await api.get('/organisation-invitations/');
            const invitations: OrganisationInvitation[] = res.data.results ?? res.data;
            const mine = invitations.find((inv) => inv.organisation_details.slug === slug && inv.user.id === user.id);
            setPendingInvitation(mine ?? null);
        } catch (error) {
            console.error("Failed to fetch pending invitation:", error);
        }
    };

    useEffect(() => {
        setLoading(true);
        fetchOrganisationData().finally(() => setLoading(false));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [slug]);

    useEffect(() => {
        fetchPendingInvitation();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [slug, user]);

    const handleAcceptOrgInvite = async () => {
        if (!pendingInvitation || isInviteActionLoading) return;
        setIsInviteActionLoading(true);
        try {
            await api.post(`/organisation-invitations/${pendingInvitation.id}/accept/`);
            setPendingInvitation(null);
            await fetchOrganisationData();
        } catch (error) {
            console.error("Failed to accept invite:", error);
        } finally {
            setIsInviteActionLoading(false);
        }
    };

    const handleDeclineOrgInvite = async () => {
        if (!pendingInvitation || isInviteActionLoading) return;
        if (!(await confirm({ message: "Are you sure you want to decline this invitation?", confirmText: 'Decline', isDanger: true }))) return;
        setIsInviteActionLoading(true);
        try {
            await api.post(`/organisation-invitations/${pendingInvitation.id}/decline/`);
            setPendingInvitation(null);
        } catch (error) {
            console.error("Failed to decline invite:", error);
        } finally {
            setIsInviteActionLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-zinc-950 text-white font-sans">
                <Navbar />
                <div className="flex justify-center items-center h-[70vh]">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500" />
                </div>
            </div>
        );
    }

    if (!organisation) {
        return (
            <div className="min-h-screen bg-zinc-950 text-white font-sans">
                <Navbar />
                <div className="w-full mx-auto lg:max-w-[64rem] xl:max-w-[80rem] 2xl:max-w-[96rem] px-4 py-20 text-center">
                    <h2 className="text-2xl font-bold mb-4">{t('organisationNotFound' as any) || 'Organisation Not Found'}</h2>
                    <p className="text-zinc-400 mb-8">{t('organisationNotFoundDesc' as any) || 'The organisation you are looking for does not exist or has been deleted.'}</p>
                    <Link href="/devs" className="bg-blue-600 hover:bg-blue-500 px-6 py-2.5 rounded-xl font-bold transition-all">
                        {t('backToDevsHub' as any) || 'Back to Devs Hub'}
                    </Link>
                </div>
            </div>
        );
    }

    // Raw path, not getImageUrl() — that function's "no source" fallback is the
    // ui-avatars/placehold.co initials-or-"No Image" placeholder meant for avatars, not a
    // bannerless-organisation empty state; passing it through would always render a
    // (truthy) placeholder <img> instead of leaving the empty dark banner visible.
    const bannerUrl = organisation.banner;
    // Same reasoning as bannerUrl — raw path, so the initials-fallback branch below
    // actually renders instead of always losing to a (truthy) placeholder <img>.
    const logoUrl = organisation.logo;

    const isMember = organisation.members?.some(m => m.user.id === user?.id);
    const userMemberObj = organisation.members?.find(m => m.user.id === user?.id);
    const canManage = userMemberObj && (userMemberObj.role === 'owner' || userMemberObj.role === 'admin');

    const projectSearch = projectQuery.trim().toLowerCase();
    const filteredProjects = projectSearch
        ? projects.filter((p) => p.title.toLowerCase().includes(projectSearch))
        : projects;

    const handleFollowToggle = async () => {
        if (requireAuth('follow')) return;

        setFollowLoading(true);
        try {
            if (organisation.is_following) {
                await api.post(`/organisations/${slug}/unfollow/`);
                setOrganisation(prev => prev ? {
                    ...prev,
                    is_following: false,
                    followers_count: Math.max(0, (prev.followers_count || 1) - 1)
                } : null);
            } else {
                await api.post(`/organisations/${slug}/follow/`);
                trackEvent('follow', { target_type: 'organisation' });
                setOrganisation(prev => prev ? {
                    ...prev,
                    is_following: true,
                    followers_count: (prev.followers_count || 0) + 1
                } : null);
            }
        } catch (error) {
            console.error("Error toggling organisation follow:", error);
        } finally {
            setFollowLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-zinc-950 text-white font-sans selection:bg-blue-500/30">
            <Navbar />

            <main className="w-full mx-auto lg:max-w-[64rem] xl:max-w-[80rem] 2xl:max-w-[96rem] px-4 pt-0 md:pt-6 pb-12">
                <div className="grid grid-cols-12 gap-6">
                    {/* Left Sidebar */}
                    <div className="hidden lg:block col-span-3">
                        <LeftSidebar />
                    </div>

                    {/* Profile Content */}
                    <div className="col-span-12 lg:col-span-9 space-y-6">
                        
                        {/* Header Container — no card/margin on mobile (the rounded, bordered
                            card look exists only to sit next to the desktop left sidebar;
                            on mobile it's the whole width of the screen, so it's rendered
                            edge-to-edge there instead, like the mobile app's own header). */}
                        <div className="-mx-4 md:mx-0 overflow-hidden md:bg-zinc-900/40 md:backdrop-blur-md md:border md:border-zinc-800 md:rounded-3xl md:shadow-xl">
                            {/* Banner Image */}
                            <div className="h-48 md:h-64 bg-gradient-to-br from-blue-900/30 via-zinc-950/20 to-zinc-900 relative">
                                {bannerUrl && (
                                    <img
                                        src={bannerUrl}
                                        alt={`${organisation.name} banner`}
                                        className="w-full h-full object-cover"
                                    />
                                )}
                            </div>

                            {/* Info Section — mobile only: the logo's bottom half and the
                                action buttons share one row (buttons pinned to the right of
                                the logo), name/slug sit below that row. Desktop keeps its own
                                separate layout (name next to the logo, buttons at the far end)
                                below this block — the two no longer share one responsive DOM
                                tree since their actual arrangement, not just sizing, differs. */}
                            <div className="px-4 pb-0 pt-0 relative md:hidden">
                                <div className="flex items-end justify-between">
                                    <div className="w-24 h-24 -mt-12 rounded-3xl border-4 border-zinc-900 bg-zinc-950 overflow-hidden shadow-2xl flex items-center justify-center font-bold text-white text-3xl">
                                        {logoUrl ? (
                                            <img src={logoUrl} alt={organisation.name} className="w-full h-full object-cover" />
                                        ) : (
                                            organisation.name.charAt(0).toUpperCase()
                                        )}
                                    </div>

                                    <div className="flex items-center gap-2 pb-1">
                                        <button
                                            onClick={() => setIsShareCardModalOpen(true)}
                                            title={t('shareAsImage')}
                                            className="flex items-center justify-center p-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 text-zinc-300 hover:text-white rounded-xl transition-all"
                                        >
                                            <Share2 className="h-3.5 w-3.5" />
                                        </button>
                                        {canManage && (
                                            <Link
                                                href={`/organisations/${organisation.slug}/dashboard`}
                                                title={t('manage')}
                                                className="flex items-center justify-center p-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 text-white rounded-xl transition-all"
                                            >
                                                <Settings className="h-3.5 w-3.5" />
                                            </Link>
                                        )}

                                        <button
                                            onClick={handleFollowToggle}
                                            disabled={followLoading}
                                            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs transition-all duration-200 ${
                                                organisation.is_following
                                                    ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 hover:bg-red-500/10 hover:border-red-500/30 hover:text-red-400'
                                                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                            } ${followLoading ? 'opacity-50 pointer-events-none' : ''}`}
                                        >
                                            {organisation.is_following ? (
                                                <>
                                                    <UserCheck className="h-3.5 w-3.5" />
                                                    <span>{t('following')}</span>
                                                </>
                                            ) : (
                                                <>
                                                    <UserPlus className="h-3.5 w-3.5" />
                                                    <span>{t('follow')}</span>
                                                </>
                                            )}
                                        </button>
                                    </div>
                                </div>

                                <div className="mt-3 space-y-1.5">
                                    <h1 className="text-2xl font-extrabold text-white flex items-center gap-2">
                                        {organisation.name}
                                        {organisation.is_verified && (
                                            <span className="inline-flex items-center justify-center bg-blue-500/10 border border-blue-500/20 text-blue-400 p-0.5 rounded-lg" title="Verified Studio">
                                                <Check className="h-4 w-4 stroke-[3]" />
                                            </span>
                                        )}
                                    </h1>
                                    <span className="font-mono text-xs text-zinc-500">{['/organisations', organisation.slug].join('/')}</span>
                                </div>
                            </div>

                            {/* Bio & Social Links bar — mobile: joined-date/followers now share
                                their own row (date left, followers right) instead of sitting in
                                the name's meta row / at the end of the social-links row. */}
                            <div className="px-4 pb-6 pt-3 md:hidden space-y-3">
                                {organisation.description && (
                                    <p className="text-zinc-300 text-sm leading-relaxed">{organisation.description}</p>
                                )}
                                <div className="flex items-center justify-between">
                                    <span className="flex items-center gap-1 text-xs text-zinc-400">
                                        <Calendar className="h-3.5 w-3.5" />
                                        {t('joined')} {new Date(organisation.created_at).toLocaleDateString()}
                                    </span>
                                    <span className="flex items-center gap-1 text-zinc-400 font-semibold text-sm">
                                        <Users className="h-4 w-4 text-zinc-550" />
                                        <strong>{organisation.followers_count}</strong> {t('followers')}
                                    </span>
                                </div>
                                {(organisation.website || organisation.twitter || organisation.youtube || (organisation.extra_links ?? []).length > 0) && (
                                    <div className="flex items-center gap-4 text-zinc-500">
                                        {organisation.website && (
                                            <a href={sanitizeUrl(organisation.website)} target="_blank" rel="noreferrer" className="hover:text-white transition-colors">
                                                <Globe className="h-4 w-4" />
                                            </a>
                                        )}
                                        {organisation.twitter && (
                                            <a href={sanitizeUrl(organisation.twitter)} target="_blank" rel="noreferrer" className="hover:text-white transition-colors">
                                                <Twitter className="h-4 w-4" />
                                            </a>
                                        )}
                                        {organisation.youtube && (
                                            <a href={sanitizeUrl(organisation.youtube)} target="_blank" rel="noreferrer" className="hover:text-white transition-colors">
                                                <Youtube className="h-4 w-4" />
                                            </a>
                                        )}
                                        {(organisation.extra_links ?? []).map((link, i) => (
                                            <a key={i} href={sanitizeUrl(link.url)} target="_blank" rel="noreferrer" className="hover:text-white transition-colors">
                                                <Link2 className="h-4 w-4" />
                                            </a>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Info Section — desktop only (unchanged from before the mobile
                                split: name next to the logo, buttons at the far end of the row). */}
                            <div className="hidden md:flex px-6 pb-6 pt-0 relative items-end justify-between gap-6">
                                <div className="flex flex-row items-end gap-5">
                                    <div className="w-32 h-32 rounded-3xl border-4 border-zinc-900 bg-zinc-950 overflow-hidden shadow-2xl flex items-center justify-center font-bold text-white text-4xl absolute -top-16 left-6">
                                        {logoUrl ? (
                                            <img src={logoUrl} alt={organisation.name} className="w-full h-full object-cover" />
                                        ) : (
                                            organisation.name.charAt(0).toUpperCase()
                                        )}
                                    </div>

                                    <div className="pt-2 ml-40 space-y-1.5">
                                        <h1 className="text-3xl font-extrabold text-white flex items-center gap-2">
                                            {organisation.name}
                                            {organisation.is_verified && (
                                                <span className="inline-flex items-center justify-center bg-blue-500/10 border border-blue-500/20 text-blue-400 p-0.5 rounded-lg" title="Verified Studio">
                                                    <Check className="h-4 w-4 stroke-[3]" />
                                                </span>
                                            )}
                                        </h1>
                                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-zinc-400">
                                            <span className="font-mono text-zinc-500">{['/organisations', organisation.slug].join('/')}</span>
                                            <span className="flex items-center gap-1">
                                                <Calendar className="h-3.5 w-3.5" />
                                                {t('joined')} {new Date(organisation.created_at).toLocaleDateString()}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center gap-3 self-end flex-wrap">
                                    <button
                                        onClick={() => setIsShareCardModalOpen(true)}
                                        title={t('shareAsImage')}
                                        className="flex items-center justify-center p-2.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 text-zinc-300 hover:text-white rounded-xl transition-all"
                                    >
                                        <Share2 className="h-4 w-4" />
                                    </button>
                                    {canManage && (
                                        <Link
                                            href={`/organisations/${organisation.slug}/dashboard`}
                                            className="flex items-center gap-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 text-white px-4 py-2.5 rounded-xl font-bold transition-all text-sm"
                                        >
                                            <Settings className="h-4 w-4" />
                                            <span>{t('manage')}</span>
                                        </Link>
                                    )}

                                    {/* Follow toggle button */}
                                    <button
                                        onClick={handleFollowToggle}
                                        disabled={followLoading}
                                        className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all duration-200 ${
                                            organisation.is_following
                                                ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 hover:bg-red-500/10 hover:border-red-500/30 hover:text-red-400'
                                                : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-900/20'
                                        } ${followLoading ? 'opacity-50 pointer-events-none' : ''}`}
                                    >
                                        {organisation.is_following ? (
                                            <>
                                                <UserCheck className="w-4 h-4" />
                                                <span>{t('following')}</span>
                                            </>
                                        ) : (
                                            <>
                                                <UserPlus className="w-4 h-4" />
                                                <span>{t('follow')}</span>
                                            </>
                                        )}
                                    </button>
                                </div>
                            </div>

                            {/* Bio & Social Links bar — desktop only (unchanged). */}
                            <div className="hidden md:flex px-6 pb-6 border-t border-zinc-800/40 pt-4 items-center justify-between gap-4">
                                <div className="max-w-2xl text-zinc-300 text-sm leading-relaxed">
                                    {organisation.description || t('noBioAvailable')}
                                </div>

                                <div className="flex items-center gap-4 text-zinc-500">
                                    {organisation.website && (
                                        <a href={sanitizeUrl(organisation.website)} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-white transition-colors text-sm font-semibold">
                                            <Globe className="h-4 w-4" />
                                            <span>{t('website')}</span>
                                        </a>
                                    )}
                                    {organisation.twitter && (
                                        <a href={sanitizeUrl(organisation.twitter)} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-white transition-colors text-sm font-semibold">
                                            <Twitter className="h-4 w-4" />
                                            <span>{TWITTER_LABEL}</span>
                                        </a>
                                    )}
                                    {organisation.youtube && (
                                        <a href={sanitizeUrl(organisation.youtube)} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-white transition-colors text-sm font-semibold">
                                            <Youtube className="h-4 w-4" />
                                            <span>{YOUTUBE_LABEL}</span>
                                        </a>
                                    )}
                                    {(organisation.extra_links ?? []).map((link, i) => (
                                        <a key={i} href={sanitizeUrl(link.url)} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-white transition-colors text-sm font-semibold">
                                            <Link2 className="h-4 w-4" />
                                            <span>{link.label}</span>
                                        </a>
                                    ))}
                                    <div className="w-px h-4 bg-zinc-800" />
                                    <span className="flex items-center gap-1 text-zinc-400 font-semibold text-sm">
                                        <Users className="h-4 w-4 text-zinc-550" />
                                        <strong>{organisation.followers_count}</strong> {t('followers')}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Pending team invitation — its own banner between the header and the
                            tabs (not squeezed into the header's Share/Manage/Follow row, which
                            it used to replace entirely, hiding those buttons and giving the
                            viewer no explanation of what they were accepting/declining). */}
                        {pendingInvitation && (
                            <>
                                <div className="md:hidden flex items-center gap-2 bg-blue-500/10 border border-blue-500/20 rounded-xl px-3 py-2 mb-4">
                                    <p className="text-xs text-zinc-300 line-clamp-2 flex-1 min-w-0">{t('orgInviteBannerShort')}</p>
                                    <button
                                        onClick={handleAcceptOrgInvite}
                                        disabled={isInviteActionLoading}
                                        className="flex-shrink-0 px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-lg transition-all"
                                    >
                                        {t('accept')}
                                    </button>
                                    <button
                                        onClick={handleDeclineOrgInvite}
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
                                            <p className="text-xs text-zinc-400">{t('orgInviteDesc').replace('{organisation}', organisation.name)}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={handleAcceptOrgInvite}
                                            disabled={isInviteActionLoading}
                                            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl transition-all shadow-lg shadow-blue-950/20"
                                        >
                                            {t('acceptInvite')}
                                        </button>
                                        <button
                                            onClick={handleDeclineOrgInvite}
                                            disabled={isInviteActionLoading}
                                            className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-bold rounded-xl border border-zinc-700 transition-all"
                                        >
                                            {t('decline')}
                                        </button>
                                    </div>
                                </div>
                            </>
                        )}

                        {/* Profile Tabs — compact (mobile app-sized) at mobile width, original
                            size preserved from md: up. -mx-4/px-4 on mobile: the border-b needs
                            to reach the true screen edges (like the mobile app's own tabs row),
                            not stop short at the page's own padding like it does on desktop. */}
                        <div className="-mx-4 md:mx-0 flex gap-1 md:gap-4 border-b border-zinc-800 overflow-x-auto no-scrollbar px-4 md:px-0">
                            <button
                                onClick={() => setActiveTab('projects')}
                                className={`flex-shrink-0 whitespace-nowrap flex items-center gap-1.5 md:gap-2 pb-3 md:pb-4 px-3 md:px-2 text-sm md:text-lg font-bold transition-all relative ${activeTab === 'projects'
                                    ? 'text-white'
                                    : 'text-zinc-550 hover:text-zinc-350'
                                    }`}
                            >
                                <FolderKanban className="h-4 w-4 md:h-5 md:w-5" />
                                {t('projects')}
                                {activeTab === 'projects' && (
                                    <div className="absolute bottom-0 left-0 w-full h-1 bg-blue-500 rounded-t-full" />
                                )}
                            </button>

                            <button
                                onClick={() => setActiveTab('devlogs')}
                                className={`flex-shrink-0 whitespace-nowrap flex items-center gap-1.5 md:gap-2 pb-3 md:pb-4 px-3 md:px-2 text-sm md:text-lg font-bold transition-all relative ${activeTab === 'devlogs'
                                    ? 'text-white'
                                    : 'text-zinc-550 hover:text-zinc-350'
                                    }`}
                            >
                                <Layout className="h-4 w-4 md:h-5 md:w-5" />
                                {t('devlogs')}
                                {activeTab === 'devlogs' && (
                                    <div className="absolute bottom-0 left-0 w-full h-1 bg-blue-500 rounded-t-full" />
                                )}
                            </button>

                            <button
                                onClick={() => setActiveTab('team')}
                                className={`flex-shrink-0 whitespace-nowrap flex items-center gap-1.5 md:gap-2 pb-3 md:pb-4 px-3 md:px-2 text-sm md:text-lg font-bold transition-all relative ${activeTab === 'team'
                                    ? 'text-white'
                                    : 'text-zinc-550 hover:text-zinc-350'
                                    }`}
                            >
                                <Users2 className="h-4 w-4 md:h-5 md:w-5" />
                                {t('team')}
                                {activeTab === 'team' && (
                                    <div className="absolute bottom-0 left-0 w-full h-1 bg-blue-500 rounded-t-full" />
                                )}
                            </button>
                        </div>

                        {/* Tabs Content */}
                        <div className="animate-in fade-in duration-300">
                            {activeTab === 'projects' ? (
                                <>
                                    {projects.length > 0 && (
                                        <div className="relative mb-4 md:mb-6 w-full md:max-w-xs">
                                            <Search className="w-4 h-4 text-zinc-600 absolute left-3 top-1/2 -translate-y-1/2" />
                                            <input
                                                value={projectQuery}
                                                onChange={(e) => setProjectQuery(e.target.value)}
                                                placeholder="Search projects..."
                                                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-9 pr-3 py-2 text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-blue-500 transition-all"
                                            />
                                        </div>
                                    )}
                                    {filteredProjects.length > 0 ? (
                                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-6 w-full">
                                            {filteredProjects.map((project) => (
                                                <ProjectCard key={project.id} project={project} />
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="text-center py-20 text-zinc-500 bg-zinc-900/20 rounded-2xl border border-zinc-800/40">
                                            {projectSearch
                                                ? t('noProjectsMatch')
                                                : (t('noProjectsFound') || 'Bu organizasyon için henüz bir proje oluşturulmamış.')}
                                        </div>
                                    )}
                                </>
                            ) : activeTab === 'devlogs' ? (
                                <div className="flex flex-col gap-6 w-full">
                                    {devlogs.length > 0 ? (
                                        devlogs.map((post) => (
                                            <PostCard key={post.id} post={post} />
                                        ))
                                    ) : (
                                        <div className="text-center py-20 text-zinc-500 bg-zinc-900/20 rounded-2xl border border-zinc-800/40">
                                            {t('noDevlogsFound') || 'Bu organizasyon için henüz bir devlog paylaşılmamış.'}
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="w-full">
                                    <MemberManager
                                        scope="organisation"
                                        organisationId={organisation.id}
                                        organisationSlug={organisation.slug}
                                        members={organisation.members ?? []}
                                        onRefresh={fetchOrganisationData}
                                    />
                                </div>
                            )}
                        </div>

                    </div>
                </div>
            </main>

            <ShareCardModal
                isOpen={isShareCardModalOpen}
                onClose={() => setIsShareCardModalOpen(false)}
                cardType="organisation"
                entityId={organisation.slug}
                shareTitle={organisation.name}
                shareText={organisation.description?.slice(0, 100)}
            />
        </div>
    );
}
