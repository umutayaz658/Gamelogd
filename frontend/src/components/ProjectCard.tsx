'use client';

import { Project } from '@/types';
import { getImageUrl } from '@/lib/utils';
import Link from 'next/link';
import { Code2, Calendar } from 'lucide-react';
import { useTranslation } from '@/lib/useTranslation';

interface ProjectCardProps {
    project: Project;
}

export default function ProjectCard({ project }: ProjectCardProps) {
    const { t, language } = useTranslation();

    const formatDate = (dateStr: string) => {
        const date = new Date(dateStr);
        let locale = 'en-US';
        const l = language.toLowerCase();
        if (l === 'turkish' || l === 'tr') locale = 'tr-TR';
        else if (l === 'spanish' || l === 'es') locale = 'es-ES';
        else if (l === 'french' || l === 'fr') locale = 'fr-FR';
        else if (l === 'german' || l === 'de') locale = 'de-DE';
        
        return date.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
    };

    const statusLabel = project.status === 'released' ? t('released') :
        project.status === 'in_dev' ? t('inDevelopment') :
        project.status.replace('_', ' ');
    const statusClasses = project.status === 'released' ? 'bg-emerald-500/80 border-emerald-500/30 text-emerald-100' :
        project.status === 'beta' ? 'bg-blue-500/80 border-blue-500/30 text-blue-100' :
        project.status === 'alpha' ? 'bg-orange-500/80 border-orange-500/30 text-orange-100' :
        'bg-zinc-800/80 border-zinc-700 text-zinc-300';
    // Short enough to fit the compact mobile row — matches the native app's own
    // ProjectCardReadOnly.tsx badge text, which never spells out "In Development".
    const mobileStatusLabel = project.status === 'in_dev' ? 'In Dev' : statusLabel;

    return (
        <Link href={`/projects/${project.id}`} className="group block h-full">
            {/* Mobile — compact list row (an organisation with many projects needs a fast,
                scannable, searchable list on a narrow screen, not a wall of tall hero-image
                cards) — matches the mobile app's own ProjectCardReadOnly.tsx row style, and
                MemberManager's row style on the same page's Team tab. No owner/org byline:
                every card here already belongs to a single owner (the organisation page it's
                on, or the active /devs workspace), so repeating it on every row is redundant.
                Tech stack is dropped here (one tap away on the project's own detail page). */}
            <div className="md:hidden flex items-start gap-3 rounded-2xl bg-zinc-900/50 border border-zinc-800 p-3">
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-black">
                    <img src={getImageUrl(project.logo)} alt={project.title} className="h-full w-full object-cover" />
                </div>
                <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-bold text-white truncate">{project.title}</h3>
                    <p className="flex items-center gap-1 text-xs text-zinc-500 mt-0.5">
                        <Calendar className="w-3 h-3" />
                        {formatDate(project.created_at)}
                    </p>
                    {!!project.description && (
                        <p className="text-xs text-zinc-500 mt-1 line-clamp-2">{project.description}</p>
                    )}
                </div>
                <span className={`text-[10px] uppercase font-bold px-2 py-1 rounded-md shrink-0 ${statusClasses}`}>
                    {mobileStatusLabel}
                </span>
            </div>

            {/* Desktop — original full card, unchanged */}
            <div className="hidden md:flex overflow-hidden rounded-2xl bg-zinc-900 border border-zinc-800 hover:border-blue-500/50 transition-all duration-300 flex-col h-full">
                {/* Logo Image */}
                <div className="relative aspect-[4/3] shrink-0 bg-black overflow-hidden">
                    <img
                        src={getImageUrl(project.logo)}
                        alt={project.title}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />

                    {/* Status Badge */}
                    <div className="absolute top-3 left-3">
                        <span className={`text-[10px] uppercase font-bold px-2.5 py-1 rounded-md backdrop-blur-md border shadow-lg ${statusClasses}`}>
                            {statusLabel}
                        </span>
                    </div>
                </div>

                {/* Content */}
                <div className="p-5 flex flex-col flex-1 min-w-0">
                    <div className="flex items-start justify-between mb-2 gap-3">
                        <h3 className="text-lg font-bold text-white group-hover:text-blue-400 transition-colors line-clamp-1 flex-1 min-w-0">
                            {project.title}
                        </h3>
                        <span className="flex items-center gap-1.5 text-xs text-zinc-500 shrink-0 pt-0.5">
                            <Calendar className="w-3.5 h-3.5" />
                            {formatDate(project.created_at)}
                        </span>
                    </div>

                    <p className="text-sm text-zinc-400 line-clamp-3 mb-4 flex-1">
                        {project.description}
                    </p>

                    {/* Footer / Tech Stack */}
                    <div className="flex items-center gap-2 overflow-hidden mt-auto pt-4 border-t border-zinc-800/50">
                        <Code2 className="w-4 h-4 text-zinc-600 shrink-0" />
                        <div className="flex flex-wrap gap-1.5">
                            {project.tech_stack.slice(0, 3).map((tech, i) => (
                                <span key={i} className="text-[11px] font-medium px-2 py-0.5 bg-zinc-800/50 rounded text-zinc-300 border border-zinc-700/50">
                                    {tech}
                                </span>
                            ))}
                            {project.tech_stack.length > 3 && (
                                <span className="text-[11px] font-medium px-2 py-0.5 text-zinc-500">
                                    {['+', project.tech_stack.length - 3].join('')}
                                </span>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </Link>
    );
}
