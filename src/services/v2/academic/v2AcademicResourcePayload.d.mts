export type V2AcademicResourcePayloadInput = {
  title: string;
  description?: string;
  subject: string;
  resourceType: string;
  semester?: string;
  studyYear?: number;
  degree?: string;
  institutionId?: string;
  driveUrl: string;
  youtubeLink?: string;
  chatgptLink?: string;
  visibility?: 'public' | 'private' | 'institution';
};
export declare function buildV2AcademicResourcePayload(input: V2AcademicResourcePayloadInput): {
  title: string;
  description: string;
  visibility: 'public' | 'private' | 'institution';
  details: {
    subject: string;
    resource_type: string;
    external_url: string;
    external_file_id: string;
    semester: string | null;
    study_year: number | null;
    degree: string | null;
    institution_id: string | null;
    youtube_link: string | null;
    chatgpt_link: string | null;
  };
};
