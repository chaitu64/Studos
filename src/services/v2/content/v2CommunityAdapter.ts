import type { StudentIdentity } from '../../../types/index';
import { requireSupabase } from '../../shared/supabase';
import { notifySavedContentChanged } from '../../shared/events/savedContentEvents';
import { v2ReadRepository } from '../core/v2ReadRepository';
import { v2FeedRepository, type V2FeedItem } from './v2FeedRepository';
import { v2ContentWriteRepository, V2ContentDraft } from './v2ContentWriteRepository';
import { v2InteractionRepository } from '../interactions/v2InteractionRepository';
import type { ProblemEngagement } from '../interactions/v2ProblemInteractionAdapter';
import { v2TeamOpeningRepository } from './v2TeamOpeningRepository';

type Author = { id: string; identity: StudentIdentity; name: string; avatar: string; college: string; degree: string; branch: string; studyYear: string };
export type StudentProblem = { id: string; authorId: string; visibility: 'public' | 'private'; title: string; description: string; context: string; expectedSolution: string; attachments: string[]; category: string; tags: string[]; skillsNeeded: string[]; status: string; createdAt: string; updatedAt: string; author: Author; engagement?: ProblemEngagement };
export type StudentHelpRequest = { id: string; authorId: string; visibility: 'public' | 'private'; title: string; description: string; attachments: string[]; category: string; skillsNeeded: string[]; helpType: string; status: string; createdAt: string; updatedAt: string; author: Author; isSavedByViewer?: boolean };
export type StudentHelpRequestComment = { id: string; helpRequestId: string; authorId: string; authorName: string; authorAvatar: string; body: string; createdAt: string; updatedAt: string; isOwn: boolean };
export type StudentTeamOpening = { id: string; authorId: string; visibility: 'public' | 'private'; eventName: string; roleTitle: string; description: string; skillsNeeded: string[]; openings: number | null; status: string; applicationDeadline?: string | null; eventUrl?: string | null; contentKind?: 'idea' | 'project' | 'team_opening'; contentTitle?: string; teamProjectTitle?: string | null; teamTargetSize?: number | null; category?: string | null; teamTitle?: string | null; teamId?: string | null; teamSize?: number | null; rolesNeeded?: string[]; problemStatement?: string | null; proposedSolution?: string | null; targetAudience?: string | null; stage?: string | null; collaborationOpen?: boolean; tags?: string[]; links?: string[]; skillsOffered?: string[]; matchingSkills?: string[]; missingSkills?: string[]; eventOrganizer?: string | null; eventFormat?: string | null; eventLocation?: string | null; eventStartsAt?: string | null; eventEndsAt?: string | null; preparationStartsAt?: string | null; preparationEndsAt?: string | null; projectSummary?: string | null; projectStage?: string | null; responsibilities?: string | null; preferredSkills?: string[]; hoursPerWeekMin?: number | null; hoursPerWeekMax?: number | null; meetingSchedule?: string | null; attendanceRequirements?: string | null; eligibilityRequirements?: string | null; teamExpectations?: string | null; creditAndOwnershipTerms?: string | null; expenseTerms?: string | null; applicationInstructions?: string | null; createdAt: string; author: Author };

const drafts = { problem: new V2ContentDraft(), help: new V2ContentDraft(), opening: new V2ContentDraft() };
function author(item: V2FeedItem): Author { return { id: item.author.id, identity: { type: 'real', id: item.author.id }, name: item.author.name, avatar: item.author.avatar, college: item.author.college, degree: '', branch: item.author.branch, studyYear: '' }; }
function visibility(item: V2FeedItem): 'public' | 'private' { return item.content.visibility === 'private' ? 'private' : 'public'; }
function attachments(item: V2FeedItem) { return item.attachments.flatMap((row) => row.external_url ? [row.external_url] : []); }
function problem(item: V2FeedItem): StudentProblem { return { id: item.content.id, authorId: item.content.author_id, visibility: visibility(item), title: item.content.title, description: item.content.description, context: item.problem?.context || '', expectedSolution: item.problem?.expected_outcome || '', attachments: attachments(item), category: item.problem?.domain || '', tags: item.tags, skillsNeeded: item.skills, status: item.problem?.resolution_status || '', createdAt: item.content.created_at, updatedAt: item.content.created_at, author: author(item), engagement: { voteCount: item.reactionCount, hasUpvoted: item.reaction, isSaved: item.bookmark, suggestionCount: null } }; }
function help(item: V2FeedItem): StudentHelpRequest { return { id: item.content.id, authorId: item.content.author_id, visibility: visibility(item), title: item.content.title, description: item.content.description, attachments: attachments(item), category: '', skillsNeeded: item.skills, helpType: item.help?.help_type || '', status: item.help?.resolution_status || '', createdAt: item.content.created_at, updatedAt: item.content.created_at, author: author(item), isSavedByViewer: item.bookmark }; }
function opening(item: V2FeedItem): StudentTeamOpening { return { id: item.content.id, authorId: item.content.author_id, visibility: visibility(item), eventName: item.teamOpening?.event_name || '', roleTitle: item.teamOpening?.role_title || item.content.title, description: item.content.description, skillsNeeded: item.skills, openings: item.teamOpening?.positions_available ?? null, status: item.teamOpening?.opening_status || '', contentKind: 'team_opening', contentTitle: item.content.title, tags: item.tags, links: item.links, createdAt: item.content.created_at, author: author(item) }; }
async function detail(id: string, kind: V2FeedItem['content']['content_type']) { const item = await v2FeedRepository.detail(id); if (!item || item.content.content_type !== kind) throw new Error(`V2 ${kind} unavailable.`); return item; }
async function page(kind: V2FeedItem['content']['content_type'], offset = 0, limit = 60, authorId?: string) { const result: V2FeedItem[] = []; let cursor = null; while (result.length < offset + limit) { const next = await v2FeedRepository.page({ kind, authorId, cursor, limit: Math.min(20, offset + limit - result.length) }); result.push(...next.items); if (!next.hasMore || !next.nextCursor) break; cursor = next.nextCursor; } return result.slice(offset, offset + limit); }
async function byIds(ids: string[], kind: V2FeedItem['content']['content_type']) { return (await v2FeedRepository.byIds(ids)).filter((item) => item.content.content_type === kind); }
async function commentView(row: { id: string; content_id: string; author_id: string; body: string; created_at: string; updated_at: string }): Promise<StudentHelpRequestComment> { const { data: { user } } = await requireSupabase().auth.getUser(); return { id: row.id, helpRequestId: row.content_id, authorId: row.author_id, authorName: 'STUDOS member', authorAvatar: '', body: row.body, createdAt: row.created_at, updatedAt: row.updated_at, isOwn: row.author_id === user?.id }; }

export const studentCommunityService = {
  async problem(id: string) { return problem(await detail(id, 'problem')); },
  async problems(offset = 0, limit = 60) { return (await page('problem', offset, limit)).map(problem); },
  async problemsByAuthor(authorId: string) { return (await page('problem', 0, 100, authorId)).map(problem); },
  async problemsByIds(ids: string[]) { return (await byIds(ids, 'problem')).map(problem); },
  async helpRequest(id: string) { return help(await detail(id, 'help_request')); },
  async helpRequests(offset = 0, limit = 60) { return (await page('help_request', offset, limit)).map(help); },
  async helpRequestsByAuthor(authorId: string) { return (await page('help_request', 0, 100, authorId)).map(help); },
  async helpRequestsByIds(ids: string[]) { return (await byIds(ids, 'help_request')).map(help); },
  async teamOpenings() { return (await page('team_opening', 0, 80)).map(opening).filter((row) => row.status === 'open'); },
  async toggleHelpSaved(id: string) { await detail(id, 'help_request'); const saved = await v2InteractionRepository.bookmarkState([id]); const next = await v2InteractionRepository.setBookmark(id, !saved.has(id)); notifySavedContentChanged({ kind: 'help', id, saved: next }); return next; },
  async savedHelpRows() { return (await v2InteractionRepository.savedContent(200)).filter((row) => row.kind === 'help_request').map((row) => ({ help_request_id: row.id, created_at: row.createdAt })); },
  async helpRequestComments(id: string) { await detail(id, 'help_request'); const [rows, counts] = await Promise.all([v2InteractionRepository.comments(id, { limit: 100 }), v2InteractionRepository.engagement([id])]); return { comments: await Promise.all(rows.map(commentView)), total: counts[0]?.comment_count ?? rows.length }; },
  async addHelpRequestComment(id: string, body: string) { await detail(id, 'help_request'); const commentId = await v2InteractionRepository.createComment(id, body); const row = await v2InteractionRepository.comment(commentId); if (!row) throw new Error('Comment was not confirmed.'); return commentView(row); },
  async updateHelpRequestComment(id: string, body: string) { await v2InteractionRepository.editComment(id, body); const row = await v2InteractionRepository.comment(id); if (!row) throw new Error('Edited comment unavailable.'); return { body: row.body, updatedAt: row.updated_at }; },
  async deleteHelpRequestComment(id: string) { await v2InteractionRepository.removeComment(id); },
  async reportHelpRequest(id: string, reason: 'spam' | 'misleading' | 'inappropriate' | 'other') { await detail(id, 'help_request'); const { requireV2WriteAuthority } = await import('../core/v2WriteAuthority'); requireV2WriteAuthority('content'); const { error } = await v2ReadRepository.schema().rpc('submit_report', { p_target_type: 'content', p_target_id: id, p_reason: reason }); if (error) throw error; },
  async createProblem(input: { title: string; description: string; context?: string; expectedSolution?: string; attachments?: string[]; category: string; tags: string[]; skillsNeeded?: string[]; visibility?: 'public' | 'private' }) { const id = await drafts.problem.submit({ kind: 'problem', title: input.title, description: input.description, visibility: input.visibility || 'public', details: { context: input.context || null, expected_outcome: input.expectedSolution || null, domain: input.category }, tags: input.tags, skills: input.skillsNeeded, skillRelationship: 'required', links: input.attachments }); return this.problem(id); },
  async createHelpRequest(input: { title: string; description: string; attachments?: string[]; category: string; skillsNeeded: string[]; helpType: string; visibility?: 'public' | 'private' }) { const id = await drafts.help.submit({ kind: 'help_request', title: input.title, description: input.description, visibility: input.visibility || 'public', details: { help_type: input.helpType }, skills: input.skillsNeeded, skillRelationship: 'required', links: input.attachments }); return this.helpRequest(id); },
  async createTeamOpening(input: { teamId: string; eventName: string; roleTitle: string; description: string; skillsNeeded: string[]; openings: number; visibility?: 'public' | 'private' }) {
    const eventName = input.eventName.trim();
    const roleTitle = input.roleTitle.trim();
    const description = input.description.trim();
    const skills = [...new Set(input.skillsNeeded.map((skill) => skill.trim()).filter(Boolean))];
    if (eventName.length < 2 || eventName.length > 120) throw new Error('Enter a project or team name between 2 and 120 characters.');
    if (roleTitle.length < 2 || roleTitle.length > 120) throw new Error('Enter a teammate role between 2 and 120 characters.');
    if (description.length < 10 || description.length > 2000) throw new Error('Describe the role in 10 to 2,000 characters.');
    if (!Number.isInteger(input.openings) || input.openings < 1 || input.openings > 50) throw new Error('Openings must be a whole number between 1 and 50.');
    if (skills.length > 30 || skills.some((skill) => skill.length > 80)) throw new Error('Use up to 30 skills of 80 characters each.');
    if (input.visibility && input.visibility !== 'public' && input.visibility !== 'private') throw new Error('Choose public or private visibility.');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.teamId)) throw new Error('Select a team you own.');
    const verification: { item?: V2FeedItem } = {};
    await drafts.opening.submit({ kind: 'team_opening', title: roleTitle, description,
      visibility: input.visibility || 'public', details: { event_name: eventName, role_title: roleTitle, positions_available: input.openings },
      skills, skillRelationship: 'required' }, 'team_opening', async (id) => {
        const published = await detail(id, 'team_opening');
        const persistedSkills = new Set(published.skills.map((skill) => skill.toLowerCase()));
        if (!published.teamOpening || published.teamOpening.team_id !== input.teamId || published.teamOpening.event_name !== eventName || published.teamOpening.role_title !== roleTitle || published.teamOpening.positions_available !== input.openings || published.content.visibility !== (input.visibility || 'public') || skills.some((skill) => !persistedSkills.has(skill.toLowerCase()))) throw new Error('The published teammate role did not match the submitted details. Retry to confirm the saved draft.');
        verification.item = published;
      }, (id) => v2TeamOpeningRepository.bindDraft(id, input.teamId, input.visibility || 'public'));
    const confirmed = verification.item;
    if (!confirmed) throw new Error('The published teammate role could not be confirmed.');
    return opening(confirmed);
  },
  async updateProblem(id: string, patch: { title: string; description: string; context?: string; expectedSolution?: string; attachments?: string[]; category: string; tags: string[]; skillsNeeded?: string[]; visibility?: 'public' | 'private' }) { await detail(id, 'problem'); if (patch.context || patch.expectedSolution || patch.attachments?.length || patch.tags.length || patch.skillsNeeded?.length || patch.visibility) throw new Error('Changing problem metadata requires an approved V2 subtype edit contract.'); await v2ContentWriteRepository.editContent(id, patch.title, patch.description); },
  async deleteProblem(id: string) { await detail(id, 'problem'); await v2ContentWriteRepository.removeContent(id); },
  async updateHelpRequest(id: string, patch: { title: string; description: string; attachments?: string[]; category: string; skillsNeeded: string[]; helpType: string; visibility?: 'public' | 'private' }) { await detail(id, 'help_request'); if (patch.attachments?.length || patch.skillsNeeded.length || patch.helpType || patch.visibility) throw new Error('Changing help request metadata requires an approved V2 subtype edit contract.'); await v2ContentWriteRepository.editContent(id, patch.title, patch.description); },
  async deleteHelpRequest(id: string) { await detail(id, 'help_request'); await v2ContentWriteRepository.removeContent(id); },
};
