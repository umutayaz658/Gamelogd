'use client';

import { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Navbar from "@/components/Navbar";
import LeftSidebar from "@/components/LeftSidebar";
import api from '@/lib/api';
import { Organisation, OrganisationInvitation } from '@/types';
import { getImageUrl, formatHandle, wrapInParens } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';
import { useTranslation } from '@/lib/useTranslation';
import {
    Check, X, Upload,
    Globe, Twitter, Youtube, ArrowLeft
} from 'lucide-react';
import Link from 'next/link';
import InviteMemberButton from '@/components/team/InviteMemberButton';
import ExtraLinksEditor, { ExtraLink } from '@/components/ui/ExtraLinksEditor';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { useToast } from '@/context/ToastContext';

export default function OrganisationDashboardPage() {
    const { slug } = useParams() as { slug: string };
    const router = useRouter();
    const { t } = useTranslation();
    const { user: currentUser } = useAuth();
    const toast = useToast();

    // Reached either from the organisation profile's "Manage" button or from Devs
    // Workspace Settings' "Edit identity & members" link — both push a real history
    // entry, so router.back() naturally returns to whichever one the user came from.
    // The direct-load/refresh case (no prior entry in this tab) falls back to the profile.
    const doBack = () => {
        if (typeof window !== 'undefined' && window.history.length > 1) {
            router.back();
        } else {
            router.push(`/organisations/${slug}`);
        }
    };

    const [showUnsavedModal, setShowUnsavedModal] = useState(false);
    // Snapshot of the form fields as last loaded/saved from the server — compared against
    // live state to decide whether leaving needs a save-or-discard prompt.
    const initialSnapshotRef = useRef<string>('');

    const isDirty = () => {
        const current = JSON.stringify({ name, description, website, twitter, youtube, extraLinks });
        return current !== initialSnapshotRef.current || !!logo || !!banner;
    };

    const handleBack = () => {
        if (isDirty()) {
            setShowUnsavedModal(true);
            return;
        }
        doBack();
    };

    const handleSaveAndLeave = async () => {
        const ok = await saveSettings();
        if (ok) doBack();
    };

    const [organisation, setOrganisation] = useState<Organisation | null>(null);
    const [invitations, setInvitations] = useState<OrganisationInvitation[]>([]);
    const [loading, setLoading] = useState(true);
    const [saveLoading, setSaveLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<'general' | 'invites'>('general');

    // Edit form states
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [website, setWebsite] = useState('');
    const [twitter, setTwitter] = useState('');
    const [youtube, setYoutube] = useState('');
    const [extraLinks, setExtraLinks] = useState<ExtraLink[]>([]);

    const [logo, setLogo] = useState<File | null>(null);
    const [logoPreview, setLogoPreview] = useState<string | null>(null);
    const [banner, setBanner] = useState<File | null>(null);
    const [bannerPreview, setBannerPreview] = useState<string | null>(null);

    const logoInputRef = useRef<HTMLInputElement>(null);
    const bannerInputRef = useRef<HTMLInputElement>(null);

    const fetchData = async () => {
        if (!slug) return;
        try {
            const orgRes = await api.get(`/organisations/${slug}/`);
            const orgData = orgRes.data as Organisation;

            // Check permissions
            const requestingMember = orgData.members?.find(m => m.user.id === currentUser?.id);
            if (!requestingMember || (requestingMember.role !== 'owner' && requestingMember.role !== 'admin')) {
                setError("Access Denied: You do not have permission to manage this organisation.");
                setOrganisation(orgData);
                return;
            }

            setOrganisation(orgData);
            setName(orgData.name);
            setDescription(orgData.description || '');
            setWebsite(orgData.website || '');
            setTwitter(orgData.twitter || '');
            setYoutube(orgData.youtube || '');
            setExtraLinks(orgData.extra_links ?? []);
            initialSnapshotRef.current = JSON.stringify({
                name: orgData.name,
                description: orgData.description || '',
                website: orgData.website || '',
                twitter: orgData.twitter || '',
                youtube: orgData.youtube || '',
                extraLinks: orgData.extra_links ?? [],
            });

            if (orgData.logo) setLogoPreview(getImageUrl(orgData.logo));
            if (orgData.banner) setBannerPreview(getImageUrl(orgData.banner));

            // Fetch pending invitations
            const invitesRes = await api.get(`/organisation-invitations/?organisation_slug=${slug}`);
            setInvitations(invitesRes.data.results || invitesRes.data);
        } catch (err: any) {
            console.error("Error fetching dashboard details:", err);
            setError(err.response?.data?.detail || "Failed to load dashboard data.");
        }
    };

    useEffect(() => {
        setLoading(true);
        fetchData().finally(() => setLoading(false));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [slug, currentUser]);

    // Handle updates
    const saveSettings = async (): Promise<boolean> => {
        if (!organisation) return false;

        setSaveLoading(true);
        setError(null);
        setSuccessMessage(null);

        try {
            const formData = new FormData();
            formData.append('name', name);
            formData.append('description', description);
            formData.append('website', website);
            formData.append('twitter', twitter);
            formData.append('youtube', youtube);
            formData.append('extra_links', JSON.stringify(extraLinks.filter((l) => l.url.trim())));

            if (logo) formData.append('logo', logo);
            if (banner) formData.append('banner', banner);

            const res = await api.patch(`/organisations/${slug}/`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });

            setOrganisation(res.data);
            setSuccessMessage("Organisation settings updated successfully!");
            setLogo(null);
            setBanner(null);
            initialSnapshotRef.current = JSON.stringify({ name, description, website, twitter, youtube, extraLinks });
            return true;
        } catch (err: any) {
            console.error("Failed to update general settings:", err);
            setError(err.response?.data?.detail || "Failed to save settings. Please verify details.");
            return false;
        } finally {
            setSaveLoading(false);
        }
    };

    const handleGeneralSave = async (e: React.FormEvent) => {
        e.preventDefault();
        await saveSettings();
    };

    // Cancel invite
    const handleCancelInvite = async (inviteId: number) => {
        try {
            await api.delete(`/organisation-invitations/${inviteId}/`);
            setInvitations(prev => prev.filter(inv => inv.id !== inviteId));
            setSuccessMessage("Invitation cancelled.");
        } catch (err) {
            console.error("Failed to cancel invitation:", err);
            toast.error("Failed to cancel invitation.");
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

    // Access Denied template
    const requestingMember = organisation?.members?.find(m => m.user.id === currentUser?.id);
    const hasAccess = requestingMember && (requestingMember.role === 'owner' || requestingMember.role === 'admin');

    if (!hasAccess) {
        return (
            <div className="min-h-screen bg-zinc-950 text-white font-sans">
                <Navbar />
                <div className="w-full mx-auto lg:max-w-[64rem] xl:max-w-[80rem] 2xl:max-w-[96rem] px-4 py-20 text-center">
                    <h2 className="text-2xl font-bold mb-4">{t('accessDenied')}</h2>
                    <p className="text-zinc-400 mb-8">{t('noPermissionOrgDashboard')}</p>
                    <Link href={`/organisations/${slug}`} className="bg-zinc-900 hover:bg-zinc-800 px-6 py-2.5 rounded-xl font-bold border border-zinc-800 transition-all">
                        {t('backToProfile')}
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-zinc-950 text-white font-sans selection:bg-blue-500/30">
            <Navbar />

            <main className="w-full mx-auto lg:max-w-[64rem] xl:max-w-[80rem] 2xl:max-w-[96rem] px-4 pt-6 pb-12">
                <div className="grid grid-cols-12 gap-6">
                    {/* Left Sidebar */}
                    <div className="hidden lg:block col-span-3">
                        <LeftSidebar />
                    </div>

                    {/* Dashboard Area */}
                    <div className="col-span-12 lg:col-span-9 space-y-6">
                        
                        {/* Header */}
                        <div className="flex items-center justify-between pb-4 border-b border-zinc-800">
                            <div className="flex items-center gap-3">
                                <button
                                    onClick={handleBack}
                                    className="p-2 bg-zinc-900 border border-zinc-800 rounded-xl hover:text-blue-400 hover:border-zinc-700 transition-all"
                                    title={t('back')}
                                >
                                    <ArrowLeft className="h-5 w-5" />
                                </button>
                                <div>
                                    <h1 className="text-2xl font-extrabold text-white flex items-center gap-2">
                                        {organisation?.name} {t('dashboard')}
                                    </h1>
                                    <p className="text-xs text-zinc-500 font-medium">{t('manageVisualsSettingsTeamInvitations')}</p>
                                </div>
                            </div>
                        </div>

                        {/* Messages */}
                        {error && (
                            <div className="p-3.5 bg-red-500/10 border border-red-500/30 text-red-400 rounded-xl text-xs font-semibold whitespace-pre-line animate-in fade-in duration-200">
                                {error}
                            </div>
                        )}
                        {successMessage && (
                            <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-xl text-xs font-semibold flex items-center justify-between animate-in fade-in duration-200">
                                <span>{successMessage}</span>
                                <button onClick={() => setSuccessMessage(null)} className="text-emerald-500 hover:text-emerald-350"><X className="h-4 w-4" /></button>
                            </div>
                        )}

                        {/* Navigation Tabs */}
                        <div className="flex gap-4 border-b border-zinc-800">
                            <button
                                onClick={() => setActiveTab('general')}
                                className={`pb-4 px-2 text-base font-bold transition-all relative ${activeTab === 'general' ? 'text-white' : 'text-zinc-550 hover:text-zinc-350'}`}
                            >
                                {t('generalSettings')}
                                {activeTab === 'general' && <div className="absolute bottom-0 left-0 w-full h-1 bg-blue-500 rounded-t-full" />}
                            </button>
                            <button
                                onClick={() => setActiveTab('invites')}
                                className={`pb-4 px-2 text-base font-bold transition-all relative ${activeTab === 'invites' ? 'text-white' : 'text-zinc-550 hover:text-zinc-350'}`}
                            >
                                {t('inviteAndOutgoing')} {wrapInParens(invitations.length)}
                                {activeTab === 'invites' && <div className="absolute bottom-0 left-0 w-full h-1 bg-blue-500 rounded-t-full" />}
                            </button>
                        </div>

                        {/* Tabs Content */}
                        <div className="animate-in fade-in duration-300">
                            {activeTab === 'general' ? (
                                <form onSubmit={handleGeneralSave} className="bg-zinc-900/30 border border-zinc-800 rounded-2xl p-6 space-y-6">
                                    <h3 className="text-base font-bold text-white border-b border-zinc-800/40 pb-2">{t('visualIdentity')}</h3>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        {/* Banner upload */}
                                        <div className="space-y-2">
                                            <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider block">{t('bannerImage')}</label>
                                            <div 
                                                className="w-full h-36 rounded-xl bg-zinc-950 border border-dashed border-zinc-800 relative cursor-pointer overflow-hidden flex items-center justify-center text-center group hover:border-zinc-700 transition-all"
                                                onClick={() => bannerInputRef.current?.click()}
                                            >
                                                <input 
                                                    type="file"
                                                    ref={bannerInputRef}
                                                    onChange={(e) => {
                                                        const file = e.target.files?.[0];
                                                        if (file) {
                                                            setBanner(file);
                                                            setBannerPreview(URL.createObjectURL(file));
                                                        }
                                                    }}
                                                    className="hidden"
                                                    accept="image/*"
                                                />
                                                {bannerPreview ? (
                                                    <img src={bannerPreview} alt="Banner Preview" className="w-full h-full object-cover" />
                                                ) : (
                                                    <div className="p-4 space-y-1">
                                                        <Upload className="h-6 w-6 text-zinc-650 mx-auto group-hover:scale-110 transition-transform" />
                                                        <div className="text-xs font-semibold text-zinc-400">{t('changeBanner')}</div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {/* Logo upload */}
                                        <div className="space-y-2">
                                            <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider block">{t('logoAvatar')}</label>
                                            <div className="flex items-center gap-4">
                                                <div 
                                                    className="w-24 h-24 rounded-2xl bg-zinc-950 border border-dashed border-zinc-800 relative cursor-pointer overflow-hidden flex items-center justify-center text-center group hover:border-zinc-700 transition-all shrink-0"
                                                    onClick={() => logoInputRef.current?.click()}
                                                >
                                                    <input 
                                                        type="file"
                                                        ref={logoInputRef}
                                                        onChange={(e) => {
                                                            const file = e.target.files?.[0];
                                                            if (file) {
                                                                setLogo(file);
                                                                setLogoPreview(URL.createObjectURL(file));
                                                            }
                                                        }}
                                                        className="hidden"
                                                        accept="image/*"
                                                    />
                                                    {logoPreview ? (
                                                        <img src={logoPreview} alt="Logo Preview" className="w-full h-full object-cover" />
                                                    ) : (
                                                        <div className="p-2 space-y-1">
                                                            <Upload className="h-5 w-5 text-zinc-650 mx-auto group-hover:scale-110 transition-transform" />
                                                            <div className="text-[10px] font-semibold text-zinc-400">{t('changeLogo')}</div>
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="text-xs text-zinc-500">
                                                    {t('squareLogoHintOrg')}
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <h3 className="text-base font-bold text-white border-b border-zinc-800/40 pb-2 pt-4">{t('generalDetails')}</h3>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-1.5">
                                            <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider">{t('organisationName')}</label>
                                            <input 
                                                type="text"
                                                required
                                                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-white focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/50 outline-none transition-all text-sm font-medium"
                                                value={name}
                                                onChange={(e) => setName(e.target.value)}
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider">{t('slugHandle')}</label>
                                            <input 
                                                type="text"
                                                disabled
                                                className="w-full bg-zinc-950/60 border border-zinc-850 rounded-xl px-4 py-2.5 text-zinc-500 cursor-not-allowed outline-none text-sm font-mono"
                                                value={organisation?.slug}
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-1.5">
                                        <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider">{t('aboutBiography')}</label>
                                        <textarea 
                                            rows={4}
                                            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-white focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/50 outline-none transition-all text-sm font-medium"
                                            value={description}
                                            onChange={(e) => setDescription(e.target.value)}
                                            placeholder="Write bio, values, stack, games etc..."
                                        />
                                    </div>

                                    <div className="space-y-3">
                                        <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider block">{t('linksAndSocialProfiles')}</label>
                                        
                                        <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-1 focus-within:border-blue-500/50 transition-all">
                                            <Globe className="h-4 w-4 text-zinc-650 mr-2" />
                                            <input 
                                                type="url"
                                                className="flex-1 bg-transparent border-none text-white text-xs outline-none py-2"
                                                value={website}
                                                onChange={(e) => setWebsite(e.target.value)}
                                                placeholder="Website URL"
                                            />
                                        </div>

                                        <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-1 focus-within:border-blue-500/50 transition-all">
                                            <Twitter className="h-4 w-4 text-zinc-650 mr-2" />
                                            <input 
                                                type="url"
                                                className="flex-1 bg-transparent border-none text-white text-xs outline-none py-2"
                                                value={twitter}
                                                onChange={(e) => setTwitter(e.target.value)}
                                                placeholder="Twitter URL"
                                            />
                                        </div>

                                        <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-1 focus-within:border-blue-500/50 transition-all">
                                            <Youtube className="h-4 w-4 text-zinc-650 mr-2" />
                                            <input
                                                type="url"
                                                className="flex-1 bg-transparent border-none text-white text-xs outline-none py-2"
                                                value={youtube}
                                                onChange={(e) => setYoutube(e.target.value)}
                                                placeholder="YouTube URL"
                                            />
                                        </div>

                                        <ExtraLinksEditor value={extraLinks} onChange={setExtraLinks} />
                                    </div>

                                    <div className="flex md:justify-end pt-4 border-t border-zinc-800/40">
                                        <button
                                            type="submit"
                                            disabled={saveLoading || !name}
                                            className="w-full md:w-auto justify-center bg-blue-600 hover:bg-blue-500 disabled:bg-zinc-800 text-white px-6 py-2.5 rounded-xl font-bold transition-all shadow-lg shadow-blue-600/10 text-sm flex items-center gap-2"
                                        >
                                            {saveLoading ? (
                                                <>
                                                    <div className="animate-spin rounded-full h-4 w-4 border-2 border-white/20 border-t-white" />
                                                    <span>{t('saving')}</span>
                                                </>
                                            ) : (
                                                <>
                                                    <Check className="h-4 w-4" />
                                                    <span>{t('saveChanges')}</span>
                                                </>
                                            )}
                                        </button>
                                    </div>
                                </form>
                            ) : (
                                <div className="space-y-6">
                                    {/* Invite Member */}
                                    <div className="bg-zinc-900/30 border border-zinc-800 rounded-2xl p-6 flex items-center justify-between gap-4 flex-wrap">
                                        <div>
                                            <h3 className="text-base font-bold text-white">{t('inviteADeveloper')}</h3>
                                            <p className="text-xs text-zinc-500 mt-0.5">{t('inviteDeveloperHint')}</p>
                                        </div>
                                        {organisation && (
                                            <InviteMemberButton
                                                scope="organisation"
                                                organisationId={organisation.id}
                                                organisationSlug={organisation.slug}
                                                excludeUserIds={(organisation.members ?? []).map((m) => m.user.id)}
                                                onInvited={fetchData}
                                            />
                                        )}
                                    </div>

                                    {/* Active/Pending Outgoing Invitations */}
                                    <div className="bg-zinc-900/30 border border-zinc-800 rounded-2xl overflow-hidden">
                                        <div className="p-4 bg-zinc-950/60 border-b border-zinc-800">
                                            <h3 className="text-sm font-bold text-zinc-400 uppercase tracking-wider">{t('pendingOutgoingInvitations')}</h3>
                                        </div>
                                        <div className="divide-y divide-zinc-850">
                                            {invitations.length > 0 ? (
                                                invitations.map((invite) => (
                                                    <div key={invite.id} className="p-4 flex items-center justify-between gap-4">
                                                        <Link href={`/${invite.user.username}`} className="flex items-center gap-3 group min-w-0">
                                                            <div className="w-9 h-9 rounded-xl bg-zinc-950 overflow-hidden flex items-center justify-center font-bold text-white shrink-0 text-sm">
                                                                {invite.user.avatar ? (
                                                                    <img src={getImageUrl(invite.user.avatar)} alt={invite.user.username} className="w-full h-full object-cover" />
                                                                ) : (
                                                                    invite.user.username.charAt(0).toUpperCase()
                                                                )}
                                                            </div>
                                                            <div className="min-w-0">
                                                                <h4 className="font-bold text-white text-sm truncate group-hover:underline">{invite.user.real_name || invite.user.username}</h4>
                                                                <span className="text-xs text-zinc-550 block truncate">{[formatHandle(invite.user.username), '•', t('invitedToBe')].join(' ')} <strong className="text-zinc-400 capitalize">{invite.role}</strong></span>
                                                            </div>
                                                        </Link>

                                                        <button
                                                            onClick={() => handleCancelInvite(invite.id)}
                                                            className="flex items-center gap-1 px-3 py-1.5 bg-zinc-950 border border-zinc-800 hover:border-red-500/20 text-zinc-500 hover:text-red-400 rounded-xl text-xs font-bold transition-all flex-shrink-0"
                                                        >
                                                            <X className="h-3.5 w-3.5" />
                                                            <span>{t('cancel')}</span>
                                                        </button>
                                                    </div>
                                                ))
                                            ) : (
                                                <div className="text-center py-10 text-zinc-550 text-xs">
                                                    {t('noPendingInvitationsFound')}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                    </div>
                </div>
            </main>

            <ConfirmModal
                isOpen={showUnsavedModal}
                onClose={() => setShowUnsavedModal(false)}
                onConfirm={handleSaveAndLeave}
                title={t('unsavedChangesTitle')}
                message={t('unsavedChangesMessage')}
                confirmText={t('saveAndLeave')}
                tertiaryText={t('discardAndLeave')}
                onTertiary={doBack}
                hideCancelButton
            />
        </div>
    );
}
