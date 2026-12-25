import { requireSupabase } from '../../shared/supabase';
import { v2ReadRepository } from '../core/v2ReadRepository';

type OpenToTeamsProfile = {
  user_id: string; headline: string; introduction: string; desired_roles: string[]; skills: string[];
  interests: string[]; collaboration_preferences: string[]; hours_per_week_min: number | null;
  hours_per_week_max: number | null; available_from: string | null; available_until: string | null;
  hackathon_experience: string | null; contribution_preferences: string | null; discoverable: boolean; updated_at: string;
};
export type OpenToTeamsProfileInput = Omit<OpenToTeamsProfile, 'user_id' | 'updated_at'>;
type OpenToTeamsEvidence = { id: string; title: string; description: string; kind: 'project'|'achievement'; links: string[] };
export type OpenToTeamsPerson = OpenToTeamsProfile & {
  name: string; username: string | null; avatar: string; college: string; branch: string; degree: string; studyYear: string; graduationYear: number | null; onboardingCompleted: boolean; githubUrl?: string;
  linkedinUrl?: string; portfolioUrl?: string; evidence: OpenToTeamsEvidence[];
};
export type TeamInvitation = {
  id: string; team_id: string; opening_content_id: string | null; sender_id: string; recipient_id: string;
  proposed_role: string; message: string; status: 'pending'|'accepted'|'declined'|'withdrawn';
  created_at: string; responded_at: string | null; team_title?: string; sender_name?: string;
  event_name?: string; project_summary?: string; required_skills?: string[]; hours_per_week_min?: number | null;
  hours_per_week_max?: number | null; team_expectations?: string | null; event_starts_at?: string | null; event_ends_at?: string | null;
  event_organizer?: string | null; event_format?: string | null; event_location?: string | null; responsibilities?: string | null;
  eligibility_requirements?: string | null; attendance_requirements?: string | null; meeting_schedule?: string | null;
  credit_and_ownership_terms?: string | null; expense_terms?: string | null; application_instructions?: string | null;
  stale?: boolean;
};
const v2 = () => v2ReadRepository.schema() as any;
const authUser = async () => { const { data, error } = await requireSupabase().auth.getUser(); if (error) throw error; if (!data.user) throw new Error('Sign in to use Open to Teams.'); return data.user; };
const safeLinks = (values: unknown[]) => values.filter((x): x is string => typeof x === 'string' && /^https?:\/\//i.test(x));

export const v2OpenToTeamsRepository = {
  async evidenceOptions(): Promise<{id:string;title:string;kind:string}[]> {
    const { data: { user }, error: authError } = await requireSupabase().auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to select your work.');
    const {data,error}=await v2().from('contents').select('id,title,content_type').eq('author_id',user.id).in('content_type',['project','achievement']).eq('visibility','public').eq('status','published').is('deleted_at',null).order('created_at',{ascending:false}).limit(100);
    if(error) throw error; return (data||[]).map((r:any)=>({id:r.id,title:r.title,kind:r.content_type}));
  },
  async evidenceIds(): Promise<string[]> { const user=await authUser(); const {data,error}=await v2().from('open_to_teams_evidence').select('content_id').eq('user_id',user.id).order('sort_order'); if(error) throw error; return (data||[]).map((r:any)=>r.content_id); },
  async mine(): Promise<OpenToTeamsProfile|null> { const user=await authUser(); const {data,error}=await v2().from('open_to_teams_profiles').select('*').eq('user_id',user.id).maybeSingle(); if(error) throw error; return data; },
  async save(input:OpenToTeamsProfileInput):Promise<OpenToTeamsProfile> {
    const user=await authUser(); if(input.hours_per_week_min!=null&&input.hours_per_week_max!=null&&input.hours_per_week_max<input.hours_per_week_min) throw new Error('Maximum weekly hours must be at least the minimum.');
    const {data,error}=await v2().from('open_to_teams_profiles').upsert({...input,user_id:user.id,updated_at:new Date().toISOString()},{onConflict:'user_id'}).select('*').single(); if(error) throw error; return data;
  },
  async linkEvidence(contentIds:string[]) {
    const user=await authUser(); const ids=[...new Set(contentIds)];
    if(ids.length){const {data,error}=await v2().from('contents').select('id,author_id,content_type,visibility,status,deleted_at').in('id',ids);if(error)throw error;if((data||[]).length!==ids.length||(data||[]).some((r:any)=>r.author_id!==user.id||r.visibility!=='public'||r.status!=='published'||r.deleted_at||!['project','achievement'].includes(r.content_type)))throw new Error('Only your published public projects and achievements can be featured.');}
    const {error:delError}=await v2().from('open_to_teams_evidence').delete().eq('user_id',user.id);if(delError)throw delError;
    if(ids.length){const {error}=await v2().from('open_to_teams_evidence').insert(ids.map((content_id,sort_order)=>({user_id:user.id,content_id,sort_order})));if(error)throw error;}
  },
  async discover(options:{limit?:number;offset?:number}={}):Promise<{people:OpenToTeamsPerson[];hasMore:boolean;nextOffset:number}> {
    await authUser(); const limit=Math.min(50,Math.max(1,options.limit||20)); const offset=Math.max(0,options.offset||0);
    // Filters both directions of the actual V2 block table without exposing a
    // viewer's block graph. The function is installed by migration 037.
    const {data:discoveryIds,error:idError}=await v2().rpc('list_open_to_teams_discovery',{p_limit:limit+1,p_offset:offset});if(idError)throw new Error(`Find Talent discovery is unavailable: ${idError.message}`);
    const rawIds=(discoveryIds||[]).map((x:any)=>typeof x==='string'?x:x.user_id);const hasMore=rawIds.length>limit;const pageIds=rawIds.slice(0,limit);const nextOffset=offset+pageIds.length;if(!pageIds.length)return{people:[],hasMore:false,nextOffset};
    const profileColumns='id,auth_user_id,username,first_name,middle_name,last_name,avatar_url,college,degree,branch,study_year,graduation_year,bio,skills,interests,github_url,linkedin_url,portfolio_url,open_to_teams,onboarding_completed';
    const [identities,evidence]=await Promise.all([
      v2().from('profiles').select(profileColumns).in('auth_user_id',pageIds),
      v2().from('open_to_teams_evidence').select('user_id,content_id,sort_order').in('user_id',pageIds).order('sort_order'),
    ]); for(const result of [identities,evidence])if(result.error)throw result.error;
    const evidenceRows=evidence.data||[]; const contentIds=[...new Set(evidenceRows.map((x:any)=>x.content_id))];
    const [contents,links,projects,achievements]=await Promise.all([
      contentIds.length?v2().from('contents').select('id,title,description,author_id,content_type,visibility,status,deleted_at').in('id',contentIds):Promise.resolve({data:[],error:null}),
      contentIds.length?v2().from('content_links').select('content_id,url,position').in('content_id',contentIds).order('position'):Promise.resolve({data:[],error:null}),
      contentIds.length?v2().from('project_details').select('content_id,github_url,demo_url').in('content_id',contentIds):Promise.resolve({data:[],error:null}),
      contentIds.length?v2().from('achievement_details').select('content_id,credential_url').in('content_id',contentIds):Promise.resolve({data:[],error:null}),
    ]);for(const result of [contents,links,projects,achievements])if(result.error)throw result.error;
    // Connection details come only from the canonical studos_v2.profiles row.
    const profileById=new Map((identities.data||[]).map((x:any)=>[x.auth_user_id,x]));
    const publicContent=new Map((contents.data||[]).filter((c:any)=>c.visibility==='public'&&c.status==='published'&&!c.deleted_at).map((c:any)=>[c.id,c]));
    const people=pageIds.flatMap((id:string)=>{const i:any=profileById.get(id);if(!i)return[];
      const work:OpenToTeamsEvidence[]=evidenceRows.filter((e:any)=>e.user_id===id).flatMap((e:any)=>{const c:any=publicContent.get(e.content_id);if(!c||c.author_id!==id)return[];const project:any=(projects.data||[]).find((r:any)=>r.content_id===c.id);const achievement:any=(achievements.data||[]).find((r:any)=>r.content_id===c.id);const urls=[...(links.data||[]).filter((l:any)=>l.content_id===c.id).map((l:any)=>l.url),project?.github_url,project?.demo_url,achievement?.credential_url];return[{id:c.id,title:c.title,description:c.description||'',kind:c.content_type,links:safeLinks(urls)} as OpenToTeamsEvidence];});
      return[{user_id:id,headline:'',introduction:i.bio||'',desired_roles:[],skills:i.skills||[],interests:i.interests||[],collaboration_preferences:[],hours_per_week_min:null,hours_per_week_max:null,available_from:null,available_until:null,hackathon_experience:null,contribution_preferences:null,discoverable:i.open_to_teams === true,updated_at:'',name:[i.first_name,i.middle_name,i.last_name].filter(Boolean).join(' ')||'Student',username:i.username||null,avatar:i.avatar_url||'',college:i.college||'',branch:i.branch||'',degree:i.degree||'',studyYear:i.study_year||'',graduationYear:i.graduation_year??null,onboardingCompleted:i.onboarding_completed===true,githubUrl:i.github_url||undefined,linkedinUrl:i.linkedin_url||undefined,portfolioUrl:i.portfolio_url||undefined,evidence:work}];});
    return{people,hasMore,nextOffset};
  },
  async invite(input:{teamId:string;openingContentId?:string|null;recipientId:string;role:string;message:string}) {
    const user=await authUser();if(user.id===input.recipientId)throw new Error('You cannot invite yourself.');if(!input.role.trim())throw new Error('Choose or enter a proposed role.');
    const owned=await v2().from('teams').select('id').eq('id',input.teamId).eq('owner_id',user.id).maybeSingle();if(owned.error)throw owned.error;if(!owned.data)throw new Error('Only a team owner can invite students.');
    const [profile,member,pending]=await Promise.all([v2().from('open_to_teams_profiles').select('user_id').eq('user_id',input.recipientId).eq('discoverable',true).maybeSingle(),v2().from('team_members').select('user_id').eq('team_id',input.teamId).eq('user_id',input.recipientId).maybeSingle(),v2().from('team_invitations').select('id').eq('team_id',input.teamId).eq('recipient_id',input.recipientId).eq('status','pending').maybeSingle()]);
    for(const result of [profile,member,pending])if(result.error)throw result.error;if(!profile.data)throw new Error('This student is no longer discoverable.');if(member.data)throw new Error('This student is already a member of your team.');if(pending.data)throw new Error('A pending invitation already exists for this student and team.');
    if(input.openingContentId){const role=await v2().from('team_opening_details').select('role_title,opening_status,application_deadline,team_id').eq('content_id',input.openingContentId).maybeSingle();if(role.error)throw role.error;if(!role.data||role.data.team_id!==input.teamId||role.data.opening_status!=='open'||(role.data.application_deadline&&Date.parse(role.data.application_deadline)<=Date.now()))throw new Error('That role is no longer open for this team.');if(role.data.role_title.trim().toLowerCase()!==input.role.trim().toLowerCase())throw new Error('The proposed role must match the selected opening.');}
    const {data,error}=await v2().from('team_invitations').insert({team_id:input.teamId,opening_content_id:input.openingContentId||null,sender_id:user.id,recipient_id:input.recipientId,proposed_role:input.role.trim(),message:input.message.trim()}).select('*').single();if(error){if(error.code==='23505')throw new Error('A pending invitation already exists for this student and team.');throw new Error(error.message);}return data as TeamInvitation;
  },
  async invitations():Promise<TeamInvitation[]> {
    const user=await authUser();const {data,error}=await v2().from('team_invitations').select('*').or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`).order('created_at',{ascending:false});if(error)throw error;const rows=data||[];const teamIds=[...new Set(rows.map((r:any)=>r.team_id))];const senderIds=[...new Set(rows.map((r:any)=>r.sender_id))];
    const openingIds=rows.map((r:any)=>r.opening_content_id).filter(Boolean);const [teams,profiles,openings,contents]=await Promise.all([teamIds.length?v2().from('teams').select('id,title').in('id',teamIds):Promise.resolve({data:[],error:null}),senderIds.length?v2().from('profiles').select('auth_user_id,username,first_name,middle_name,last_name').in('auth_user_id',senderIds):Promise.resolve({data:[],error:null}),openingIds.length?v2().from('team_opening_details').select('content_id,event_name,event_organizer,event_format,event_location,project_summary,responsibilities,required_skills,hours_per_week_min,hours_per_week_max,team_expectations,eligibility_requirements,attendance_requirements,meeting_schedule,credit_and_ownership_terms,expense_terms,application_instructions,event_starts_at,event_ends_at,opening_status,application_deadline,role_title,team_id').in('content_id',openingIds):Promise.resolve({data:[],error:null}),openingIds.length?v2().from('contents').select('id,title,description,status,deleted_at').in('id',openingIds):Promise.resolve({data:[],error:null})]);for(const r of [teams,profiles,openings,contents])if(r.error)throw r.error;
    return rows.map((r:any)=>{const o:any=(openings.data||[]).find((x:any)=>x.content_id===r.opening_content_id);const p:any=(profiles.data||[]).find((x:any)=>x.auth_user_id===r.sender_id);const c:any=(contents.data||[]).find((x:any)=>x.id===r.opening_content_id);return{...r,team_title:(teams.data||[]).find((t:any)=>t.id===r.team_id)?.title||'Team',sender_name:p?[p.first_name,p.middle_name,p.last_name].filter(Boolean).join(' '):'Team leader',...(o||{}),project_summary:o?.project_summary||c?.description||null,stale:Boolean(o&&(o.opening_status!=='open'||(o.application_deadline&&Date.parse(o.application_deadline)<=Date.now())||c?.status!=='published'||c?.deleted_at))};});
  },
  async respond(id:string,accept:boolean) {
    const user=await authUser();
    if(accept){const {data,error}=await v2().rpc('accept_team_invitation',{p_invitation_id:id});if(error)throw error;if(!data)throw new Error('Team membership could not be confirmed.');return data;}
    const {data,error}=await v2().from('team_invitations').update({status:'declined',responded_at:new Date().toISOString()}).eq('id',id).eq('recipient_id',user.id).eq('status','pending').select('id').maybeSingle();if(error)throw error;if(!data)throw new Error('This invitation is no longer pending.');return data;
  },
};
