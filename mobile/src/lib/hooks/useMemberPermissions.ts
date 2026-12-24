import useSWR from 'swr';

import { fetcher } from '@/lib/api';

interface MemberPermissionsResult {
  role: { id: number; name: string; is_system: boolean } | null;
  permissions: string[];
}

// GET /my-permissions/?organisation=<id> (or ?project=<id>, which also resolves the
// parent organisation's role server-side) — the single source of truth both
// MemberManager-equivalent UI (invite/remove/role-assign) and FeedbackPanel/
// CommunityTranslationPanel's moderator actions key off. One shared SWR cache entry per
// (organisationId, projectId) pair, so a Team tab + a Feedback tab open on the same
// screen don't each fire their own request for the same answer.
export function useMemberPermissions(organisationId: number | null, projectId?: number | null) {
  const key = organisationId || projectId ? `/my-permissions/?${projectId ? `project=${projectId}` : `organisation=${organisationId}`}` : null;
  const { data } = useSWR<MemberPermissionsResult>(key, fetcher);
  const permissions = data?.permissions ?? [];

  return {
    role: data?.role ?? null,
    permissions,
    hasPermission: (permission: string) => permissions.includes(permission),
  };
}
