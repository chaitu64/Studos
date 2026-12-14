import type { StudentTeamOpening } from '../../studentCommunityService';
import { formatStudentName } from '../../../utils/studentName';
import { requireSupabase } from '../../shared/supabase';
import { v2ReadRepository } from '../core/v2ReadRepository';

function validHttpUrl(value: string | null): value is string {
  if (!value) return false;
  try { return ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; }
}

/** Read-only collaboration discovery for the existing Connect > Teammates > Open roles cards. */
export const v2SwipeRepository = {
  async teamOpenings(): Promise<StudentTeamOpening[]> {
    const client = requireSupabase();
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in before reading V2 team openings.');
    const v2 = v2ReadRepository.schema();
    const { data, error } = await v2.from('contents').select('id,author_id,content_type,title,description,category_id,visibility,created_at,published_at')
      .in('content_type', ['team_opening', 'idea', 'project']).eq('status', 'published').is('deleted_at', null)
      .order('published_at', { ascending: false }).order('id', { ascending: false }).limit(101);
    if (error) throw error;
    const contents = data || [];
    if (!contents.length) return [];
    const ids = contents.map((row) => row.id);
    const authorIds = [...new Set(contents.map((row) => row.author_id))];
    const categoryIds = [...new Set(contents.map((row) => row.category_id).filter((value): value is string => Boolean(value)))];
    const [teamOpeningDetails, ideaDetails, projectDetails, profiles, skillRows, contentTagRows, contentLinks, ownProfileSkills, categories] = await Promise.all([
      v2.from('team_opening_details').select('content_id,team_id,event_name,event_url,role_title,positions_available,application_deadline,opening_status,event_organizer,event_format,event_location,event_starts_at,event_ends_at,preparation_starts_at,preparation_ends_at,project_summary,project_stage,responsibilities,required_skills,preferred_skills,hours_per_week_min,hours_per_week_max,meeting_schedule,attendance_requirements,eligibility_requirements,team_expectations,credit_and_ownership_terms,expense_terms,application_instructions').in('content_id', ids),
      v2.from('idea_details').select('content_id,problem_statement,proposed_solution,target_audience,idea_type,stage,roles_needed,collaboration_open').in('content_id', ids),
      v2.from('project_details').select('content_id,roles_needed,collaboration_open,project_status,github_url,demo_url').in('content_id', ids),
      v2.from('profiles').select('auth_user_id,first_name,middle_name,last_name,avatar_url,college,degree,branch,study_year').in('auth_user_id', authorIds),
      v2.from('content_skills').select('content_id,skill_id,relationship_type').in('content_id', ids).in('relationship_type', ['required', 'offered']),
      v2.from('content_tags').select('content_id,tag_id').in('content_id', ids),
      v2.from('content_links').select('content_id,url,position').in('content_id', ids).order('position'),
      v2.from('profile_skills').select('skill_id').eq('user_id', user.id),
      categoryIds.length ? v2.from('categories').select('id,name').in('id', categoryIds) : Promise.resolve({ data: [], error: null }),
    ]);
    for (const result of [teamOpeningDetails, ideaDetails, projectDetails, profiles, skillRows, contentTagRows, contentLinks, ownProfileSkills, categories]) if (result.error) throw result.error;
    const skillIds = [...new Set([...(skillRows.data || []).map((row) => row.skill_id), ...(ownProfileSkills.data || []).map((row) => row.skill_id)])];
    const tagIds = [...new Set((contentTagRows.data || []).map((row) => row.tag_id))];
    const teamIds = [...new Set((teamOpeningDetails.data || []).map((row) => row.team_id).filter((value): value is string => Boolean(value)))];
    const [skillNames, tagNames, teams] = await Promise.all([
      skillIds.length ? v2.from('skills').select('id,name').in('id', skillIds) : Promise.resolve({ data: [], error: null }),
      tagIds.length ? v2.from('tags').select('id,name').in('id', tagIds) : Promise.resolve({ data: [], error: null }),
      teamIds.length ? (v2ReadRepository.schema() as unknown as ReturnType<typeof requireSupabase>).from('teams').select('id,title,owner_id,payload').in('id', teamIds) : Promise.resolve({ data: [], error: null }),
    ]);
    if (skillNames.error) throw skillNames.error;
    if (tagNames.error) throw tagNames.error;
    if (teams.error) throw teams.error;
    const teamOwnerIds = [...new Set((teams.data || []).map((team) => team.owner_id).filter((id): id is string => Boolean(id)))];
    const missingOwnerIds = teamOwnerIds.filter((id) => !authorIds.includes(id));
    const ownerProfiles = missingOwnerIds.length
      ? await v2.from('profiles').select('auth_user_id,first_name,middle_name,last_name,avatar_url,college,degree,branch,study_year').in('auth_user_id', missingOwnerIds)
      : { data: [], error: null };
    if (ownerProfiles.error) throw ownerProfiles.error;
    const teamMemberRows = teamIds.length ? await v2.from('team_members').select('team_id,user_id').in('team_id', teamIds) : { data: [], error: null };
    if (teamMemberRows.error) throw teamMemberRows.error;
    const openingIds = [...new Set((teamOpeningDetails.data || []).map((row) => row.content_id))];
    const acceptedRows = openingIds.length ? await v2.from('collaboration_requests').select('content_id').in('content_id', openingIds).eq('status', 'accepted') : { data: [], error: null };
    if (acceptedRows.error) throw acceptedRows.error;
    const acceptedByOpening = new Map<string, number>();
    for (const request of acceptedRows.data || []) acceptedByOpening.set(request.content_id, (acceptedByOpening.get(request.content_id) || 0) + 1);
    const teamSizeById = new Map<string, number>();
    for (const member of teamMemberRows.data || []) teamSizeById.set(member.team_id, (teamSizeById.get(member.team_id) || 0) + 1);
    for (const team of teams.data || []) {
      if (team.owner_id && !(teamMemberRows.data || []).some((member) => member.team_id === team.id && member.user_id === team.owner_id)) teamSizeById.set(team.id, (teamSizeById.get(team.id) || 0) + 1);
    }
    const profileById = new Map([...(profiles.data || []), ...(ownerProfiles.data || [])].map((row) => [row.auth_user_id, row]));
    const teamOpeningById = new Map((teamOpeningDetails.data || []).map((row) => [row.content_id, row]));
    const teamTitleById = new Map((teams.data || []).map((team) => [team.id, team.title]));
    const teamOwnerById = new Map((teams.data || []).map((team) => [team.id, team.owner_id]));
    const teamPayloadById = new Map((teams.data || []).map((team) => [team.id, team.payload && typeof team.payload === 'object' && !Array.isArray(team.payload) ? team.payload as Record<string, unknown> : {}]));
    const ideaById = new Map((ideaDetails.data || []).map((row) => [row.content_id, row]));
    const projectById = new Map((projectDetails.data || []).map((row) => [row.content_id, row]));
    const categoryById = new Map((categories.data || []).map((row) => [row.id, row.name]));
    const skillById = new Map((skillNames.data || []).map((row) => [row.id, row.name]));
    const ownSkillIds = new Set((ownProfileSkills.data || []).map((row) => row.skill_id));
    const ownSkills = [...ownSkillIds].map((id) => skillById.get(id)).filter((value): value is string => Boolean(value));
    const requiredFor = (id: string) => [...new Set((skillRows.data || []).filter((row) => row.content_id === id && row.relationship_type === 'required').map((row) => skillById.get(row.skill_id)).filter((value): value is string => Boolean(value)))];
    const tagsFor = (id: string) => (contentTagRows.data || []).filter((row) => row.content_id === id).map((row) => tagNames.data?.find((tag) => tag.id === row.tag_id)?.name).filter((value): value is string => Boolean(value));
    const openContents = contents.filter((content) => {
      if (content.content_type === 'team_opening') {
        const detail = teamOpeningById.get(content.id);
        const remaining = detail ? detail.positions_available - (acceptedByOpening.get(content.id) || 0) : 0;
        return Boolean(detail?.team_id) && detail?.opening_status === 'open' && remaining > 0 && (!detail.application_deadline || Date.parse(detail.application_deadline) > Date.now());
      }
      if (content.content_type === 'idea') return ideaById.get(content.id)?.collaboration_open === true;
      if (content.content_type === 'project') return projectById.get(content.id)?.collaboration_open === true;
      return false;
    });
    return openContents.map((content) => {
      const opening = teamOpeningById.get(content.id);
      const leaderId = opening?.team_id ? teamOwnerById.get(opening.team_id) || content.author_id : content.author_id;
      const profile = profileById.get(leaderId);
      if (!profile) throw new Error('V2 collaboration author profile is unavailable under current profile permissions.');
      const teamPayload = opening?.team_id ? teamPayloadById.get(opening.team_id) : undefined;
      const detail = opening as (typeof opening & { event_organizer?: string | null; event_format?: string | null; event_location?: string | null; event_starts_at?: string | null; event_ends_at?: string | null; preparation_starts_at?: string | null; preparation_ends_at?: string | null; project_summary?: string | null; project_stage?: string | null; responsibilities?: string | null; required_skills?: string[] | null; preferred_skills?: string[] | null; hours_per_week_min?: number | null; hours_per_week_max?: number | null; meeting_schedule?: string | null; attendance_requirements?: string | null; eligibility_requirements?: string | null; team_expectations?: string | null; credit_and_ownership_terms?: string | null; expense_terms?: string | null; application_instructions?: string | null }) | undefined;
      const idea = ideaById.get(content.id);
      const project = projectById.get(content.id);
      const roles = opening ? [opening.role_title] : idea?.roles_needed || project?.roles_needed || [];
      const relatedSkills = requiredFor(content.id);
      const relatedLinks = (contentLinks.data || []).filter((row) => row.content_id === content.id).map((row) => row.url).filter(validHttpUrl);
      if (opening?.event_url && validHttpUrl(opening.event_url)) relatedLinks.unshift(opening.event_url);
      if (project?.github_url && validHttpUrl(project.github_url)) relatedLinks.unshift(project.github_url);
      if (project?.demo_url && validHttpUrl(project.demo_url)) relatedLinks.unshift(project.demo_url);
      const kind = content.content_type as 'team_opening' | 'idea' | 'project';
      return {
        id: `v2:${content.id}`, authorId: leaderId,
        visibility: content.visibility === 'private' ? 'private' : 'public',
        contentKind: kind, contentTitle: content.title,
        teamProjectTitle: typeof teamPayload?.project_title === 'string' ? teamPayload.project_title : null,
        teamTargetSize: typeof teamPayload?.team_size === 'number' ? teamPayload.team_size : null,
        eventName: opening?.event_name || (typeof teamPayload?.event_name === 'string' ? teamPayload.event_name : kind === 'idea' ? 'Idea' : kind === 'project' ? 'Project' : 'Team opening'),
        teamTitle: opening?.team_id ? teamTitleById.get(opening.team_id) || null : null,
        teamId: opening?.team_id || null,
        applicationDeadline: opening?.application_deadline || null, eventUrl: opening?.event_url || null,
        roleTitle: opening?.role_title || content.title, description: content.description,
        category: content.category_id ? categoryById.get(content.category_id) || null : null,
        skillsNeeded: [...new Set([...relatedSkills, ...(detail?.required_skills || [])])], rolesNeeded: roles,
        openings: opening ? Math.max(0, opening.positions_available - (acceptedByOpening.get(content.id) || 0)) : null,
        status: opening?.opening_status || (idea?.collaboration_open || project?.collaboration_open ? 'open' : ''),
        collaborationOpen: opening ? true : Boolean(idea?.collaboration_open || project?.collaboration_open),
        problemStatement: idea?.problem_statement || null, proposedSolution: idea?.proposed_solution || null,
        targetAudience: idea?.target_audience || null, stage: idea?.stage || project?.project_status || null,
        tags: tagsFor(content.id), links: [...new Set(relatedLinks)],
        eventOrganizer: detail?.event_organizer || null, eventFormat: detail?.event_format || null, eventLocation: detail?.event_location || null,
        eventStartsAt: detail?.event_starts_at || null, eventEndsAt: detail?.event_ends_at || null,
        preparationStartsAt: detail?.preparation_starts_at || null, preparationEndsAt: detail?.preparation_ends_at || null,
        projectSummary: detail?.project_summary || (typeof teamPayload?.project_description === 'string' ? teamPayload.project_description : null), projectStage: detail?.project_stage || null, responsibilities: detail?.responsibilities || null,
        preferredSkills: detail?.preferred_skills || [], hoursPerWeekMin: detail?.hours_per_week_min ?? (typeof teamPayload?.hours_per_week === 'number' ? teamPayload.hours_per_week : null), hoursPerWeekMax: detail?.hours_per_week_max ?? (typeof teamPayload?.hours_per_week === 'number' ? teamPayload.hours_per_week : null),
        meetingSchedule: detail?.meeting_schedule || (typeof teamPayload?.preparation_schedule === 'string' ? teamPayload.preparation_schedule : null), attendanceRequirements: detail?.attendance_requirements || null,
        eligibilityRequirements: detail?.eligibility_requirements || null, teamExpectations: detail?.team_expectations || null,
        creditAndOwnershipTerms: detail?.credit_and_ownership_terms || null, expenseTerms: detail?.expense_terms || null,
        applicationInstructions: detail?.application_instructions || null,
        teamSize: opening?.team_id ? teamSizeById.get(opening.team_id) || 0 : null,
        matchingSkills: relatedSkills.filter((skill) => ownSkills.some((offered) => offered.toLowerCase() === skill.toLowerCase())),
        missingSkills: relatedSkills.filter((skill) => !ownSkills.some((offered) => offered.toLowerCase() === skill.toLowerCase())),
        skillsOffered: ownSkills,
        createdAt: content.published_at || content.created_at,
        author: {
          id: leaderId, identity: { type: 'real', id: leaderId },
          name: formatStudentName(profile), avatar: profile.avatar_url || '', college: profile.college || '',
          degree: profile.degree || '', branch: profile.branch || '', studyYear: profile.study_year == null ? '' : String(profile.study_year),
        },
      };
    });
  },
};
