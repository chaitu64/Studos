export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      app_issue_reports: {
        Row: {
          category: string
          created_at: string
          description: string
          id: string
          priority: string
          screen: string | null
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          description: string
          id?: string
          priority?: string
          screen?: string | null
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string
          id?: string
          priority?: string
          screen?: string | null
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      chat_rooms: {
        Row: {
          created_at: string
          description: string
          id: string
          slug: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          slug: string
          title: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          slug?: string
          title?: string
        }
        Relationships: []
      }
      conversation_members: {
        Row: {
          conversation_id: string
          joined_at: string
          last_read_at: string | null
          last_read_message_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          joined_at?: string
          last_read_at?: string | null
          last_read_message_id?: string | null
          user_id: string
        }
        Update: {
          conversation_id?: string
          joined_at?: string
          last_read_at?: string | null
          last_read_message_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_members_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_requests: {
        Row: {
          conversation_id: string | null
          created_at: string
          id: string
          introductory_message: string | null
          recipient_id: string
          requester_id: string
          responded_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          conversation_id?: string | null
          created_at?: string
          id?: string
          introductory_message?: string | null
          recipient_id: string
          requester_id: string
          responded_at?: string | null
          status?: string
        }
        Update: {
          conversation_id?: string | null
          created_at?: string
          id?: string
          introductory_message?: string | null
          recipient_id?: string
          requester_id?: string
          responded_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_requests_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          conversation_type: string | null
          created_at: string
          created_by: string
          direct_member_high: string | null
          direct_member_low: string | null
          id: string
          kind: string
          last_message_at: string | null
          last_message_preview: string | null
          title: string | null
        }
        ComputedFields: never
        Insert: {
          conversation_type?: string | null
          created_at?: string
          created_by: string
          direct_member_high?: string | null
          direct_member_low?: string | null
          id?: string
          kind?: string
          last_message_at?: string | null
          last_message_preview?: string | null
          title?: string | null
        }
        Update: {
          conversation_type?: string | null
          created_at?: string
          created_by?: string
          direct_member_high?: string | null
          direct_member_low?: string | null
          id?: string
          kind?: string
          last_message_at?: string | null
          last_message_preview?: string | null
          title?: string | null
        }
        Relationships: []
      }
      help_request_comments: {
        Row: {
          author_id: string
          body: string
          created_at: string
          help_request_id: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          help_request_id: string
          id?: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          help_request_id?: string
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "help_request_comments_help_request_id_fkey"
            columns: ["help_request_id"]
            isOneToOne: false
            referencedRelation: "help_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      help_request_saves: {
        Row: {
          created_at: string
          help_request_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          help_request_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          help_request_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "help_request_saves_help_request_id_fkey"
            columns: ["help_request_id"]
            isOneToOne: false
            referencedRelation: "help_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      help_requests: {
        Row: {
          attachments: string[]
          author_id: string
          category: string
          created_at: string
          description: string
          help_type: string
          id: string
          skills_needed: string[]
          status: string
          title: string
          updated_at: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          attachments?: string[]
          author_id: string
          category?: string
          created_at?: string
          description: string
          help_type?: string
          id?: string
          skills_needed?: string[]
          status?: string
          title: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          attachments?: string[]
          author_id?: string
          category?: string
          created_at?: string
          description?: string
          help_type?: string
          id?: string
          skills_needed?: string[]
          status?: string
          title?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: []
      }
      idea_collaborators: {
        Row: {
          idea_id: string
          joined_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          idea_id: string
          joined_at?: string
          user_id: string
        }
        Update: {
          idea_id?: string
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_student_idea_live_collaborators_60394949a505e6ffd920ce9f123f"
            columns: ["idea_id"]
            isOneToOne: false
            referencedRelation: "ideas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_student_idea_live_collaborators_60394949a505e6ffd920ce9f123f"
            columns: ["idea_id"]
            isOneToOne: false
            referencedRelation: "ideas_feed"
            referencedColumns: ["id"]
          },
        ]
      }
      idea_comments: {
        Row: {
          body: string
          created_at: string
          id: string
          idea_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          idea_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          idea_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_student_idea_live_comments_f1bce0d2714ee6fa421bb1749d3dcc57"
            columns: ["idea_id"]
            isOneToOne: false
            referencedRelation: "ideas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_student_idea_live_comments_f1bce0d2714ee6fa421bb1749d3dcc57"
            columns: ["idea_id"]
            isOneToOne: false
            referencedRelation: "ideas_feed"
            referencedColumns: ["id"]
          },
        ]
      }
      idea_requests: {
        Row: {
          created_at: string
          id: string
          idea_id: string
          message: string | null
          reviewed_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          idea_id: string
          message?: string | null
          reviewed_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          idea_id?: string
          message?: string | null
          reviewed_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_student_idea_live_requests_58fdc4f2a102ec4d524ea79312401ce8"
            columns: ["idea_id"]
            isOneToOne: false
            referencedRelation: "ideas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_student_idea_live_requests_58fdc4f2a102ec4d524ea79312401ce8"
            columns: ["idea_id"]
            isOneToOne: false
            referencedRelation: "ideas_feed"
            referencedColumns: ["id"]
          },
        ]
      }
      idea_saves: {
        Row: {
          created_at: string
          idea_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          idea_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          idea_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_idea_live_saves_idea_id_fkey"
            columns: ["idea_id"]
            isOneToOne: false
            referencedRelation: "ideas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_idea_live_saves_idea_id_fkey"
            columns: ["idea_id"]
            isOneToOne: false
            referencedRelation: "ideas_feed"
            referencedColumns: ["id"]
          },
        ]
      }
      idea_sparks: {
        Row: {
          created_at: string
          idea_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          idea_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          idea_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_student_idea_live_sparks_b689951b674cd2eabc952904396f823b"
            columns: ["idea_id"]
            isOneToOne: false
            referencedRelation: "ideas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_student_idea_live_sparks_b689951b674cd2eabc952904396f823b"
            columns: ["idea_id"]
            isOneToOne: false
            referencedRelation: "ideas_feed"
            referencedColumns: ["id"]
          },
        ]
      }
      ideas: {
        Row: {
          author_id: string
          category: string | null
          collaboration_open: boolean
          created_at: string
          description: string
          github_url: string | null
          id: string
          idea_type: string
          links: string[]
          problem_statement: string
          proposed_solution: string
          roles_needed: string[]
          skills_needed: string[]
          stage: string
          tags: string[]
          target_audience: string
          title: string
          updated_at: string
          visibility: string
          youtube_url: string | null
        }
        ComputedFields: never
        Insert: {
          author_id: string
          category?: string | null
          collaboration_open?: boolean
          created_at?: string
          description: string
          github_url?: string | null
          id?: string
          idea_type?: string
          links?: string[]
          problem_statement?: string
          proposed_solution?: string
          roles_needed?: string[]
          skills_needed?: string[]
          stage?: string
          tags?: string[]
          target_audience?: string
          title: string
          updated_at?: string
          visibility?: string
          youtube_url?: string | null
        }
        Update: {
          author_id?: string
          category?: string | null
          collaboration_open?: boolean
          created_at?: string
          description?: string
          github_url?: string | null
          id?: string
          idea_type?: string
          links?: string[]
          problem_statement?: string
          proposed_solution?: string
          roles_needed?: string[]
          skills_needed?: string[]
          stage?: string
          tags?: string[]
          target_audience?: string
          title?: string
          updated_at?: string
          visibility?: string
          youtube_url?: string | null
        }
        Relationships: []
      }
      institutions: {
        Row: {
          affiliated_university: string | null
          aishe_code: string
          college_type: string | null
          created_at: string | null
          district: string | null
          id: string
          is_active: boolean
          location: string | null
          management: string | null
          name: string
          state: string | null
          university_type: string | null
          updated_at: string | null
          website: string | null
          year_of_establishment: number | null
        }
        ComputedFields: never
        Insert: {
          affiliated_university?: string | null
          aishe_code: string
          college_type?: string | null
          created_at?: string | null
          district?: string | null
          id?: string
          is_active?: boolean
          location?: string | null
          management?: string | null
          name: string
          state?: string | null
          university_type?: string | null
          updated_at?: string | null
          website?: string | null
          year_of_establishment?: number | null
        }
        Update: {
          affiliated_university?: string | null
          aishe_code?: string
          college_type?: string | null
          created_at?: string | null
          district?: string | null
          id?: string
          is_active?: boolean
          location?: string | null
          management?: string | null
          name?: string
          state?: string | null
          university_type?: string | null
          updated_at?: string | null
          website?: string | null
          year_of_establishment?: number | null
        }
        Relationships: []
      }
      leaderboard: {
        Row: {
          points: number
          rank: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          points?: number
          rank?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          points?: number
          rank?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          body: string
          client_message_id: string | null
          content: string
          conversation_id: string
          created_at: string
          id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          client_message_id?: string | null
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          sender_id: string
        }
        Update: {
          body?: string
          client_message_id?: string | null
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          event_type: string
          id: string
          is_read: boolean
          recipient_id: string
          target_path: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          event_type: string
          id?: string
          is_read?: boolean
          recipient_id: string
          target_path?: string | null
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          event_type?: string
          id?: string
          is_read?: boolean
          recipient_id?: string
          target_path?: string | null
          title?: string
        }
        Relationships: []
      }
      poll_options: {
        Row: {
          id: string
          option_text: string
          poll_id: string
          position: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          option_text: string
          poll_id: string
          position: number
        }
        Update: {
          id?: string
          option_text?: string
          poll_id?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "poll_options_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "polls"
            referencedColumns: ["id"]
          },
        ]
      }
      poll_votes: {
        Row: {
          created_at: string
          option_id: string
          poll_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          option_id: string
          poll_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          option_id?: string
          poll_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "poll_votes_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "polls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "poll_votes_poll_id_option_id_fkey"
            columns: ["poll_id", "option_id"]
            isOneToOne: false
            referencedRelation: "poll_options"
            referencedColumns: ["poll_id", "id"]
          },
        ]
      }
      polls: {
        Row: {
          author_id: string
          closes_at: string | null
          created_at: string
          description: string
          external_url: string | null
          id: string
          tags: string[]
          title: string
          updated_at: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          closes_at?: string | null
          created_at?: string
          description?: string
          external_url?: string | null
          id?: string
          tags?: string[]
          title: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          author_id?: string
          closes_at?: string | null
          created_at?: string
          description?: string
          external_url?: string | null
          id?: string
          tags?: string[]
          title?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: []
      }
      portfolio: {
        Row: {
          branch: string | null
          college: string | null
          content_id: string | null
          content_title: string | null
          content_type: string | null
          first_name: string | null
          last_name: string | null
          student_id: string | null
        }
        ComputedFields: never
        Insert: {
          branch?: string | null
          college?: string | null
          content_id?: string | null
          content_title?: string | null
          content_type?: string | null
          first_name?: string | null
          last_name?: string | null
          student_id?: string | null
        }
        Update: {
          branch?: string | null
          college?: string | null
          content_id?: string | null
          content_title?: string | null
          content_type?: string | null
          first_name?: string | null
          last_name?: string | null
          student_id?: string | null
        }
        Relationships: []
      }
      post_comments: {
        Row: {
          body: string
          created_at: string
          id: string
          post_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          post_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          post_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_likes: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          attachments: string[]
          author_id: string
          category: string | null
          content: string
          created_at: string
          id: string
          image_urls: string[]
          links: string[]
          metadata: NonNullable<Json>
          post_type: string
          tags: string[]
          title: string
          updated_at: string
          user_id: string | null
          visibility: string
        }
        ComputedFields: never
        Insert: {
          attachments?: string[]
          author_id: string
          category?: string | null
          content: string
          created_at?: string
          id?: string
          image_urls?: string[]
          links?: string[]
          metadata?: NonNullable<Json>
          post_type?: string
          tags?: string[]
          title: string
          updated_at?: string
          user_id?: string | null
          visibility?: string
        }
        Update: {
          attachments?: string[]
          author_id?: string
          category?: string | null
          content?: string
          created_at?: string
          id?: string
          image_urls?: string[]
          links?: string[]
          metadata?: NonNullable<Json>
          post_type?: string
          tags?: string[]
          title?: string
          updated_at?: string
          user_id?: string | null
          visibility?: string
        }
        Relationships: []
      }
      problem_saves: {
        Row: {
          created_at: string
          problem_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          problem_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          problem_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "problem_saves_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "problems"
            referencedColumns: ["id"]
          },
        ]
      }
      problem_suggestions: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          problem_id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          problem_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          problem_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "problem_suggestions_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "problems"
            referencedColumns: ["id"]
          },
        ]
      }
      problem_votes: {
        Row: {
          created_at: string
          problem_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          problem_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          problem_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "problem_votes_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "problems"
            referencedColumns: ["id"]
          },
        ]
      }
      problems: {
        Row: {
          attachments: string[]
          author_id: string
          category: string
          context: string
          created_at: string
          description: string
          expected_solution: string
          id: string
          skills_needed: string[]
          status: string
          tags: string[]
          title: string
          updated_at: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          attachments?: string[]
          author_id: string
          category?: string
          context?: string
          created_at?: string
          description: string
          expected_solution?: string
          id?: string
          skills_needed?: string[]
          status?: string
          tags?: string[]
          title: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          attachments?: string[]
          author_id?: string
          category?: string
          context?: string
          created_at?: string
          description?: string
          expected_solution?: string
          id?: string
          skills_needed?: string[]
          status?: string
          tags?: string[]
          title?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: []
      }
      profile_featured_repositories: {
        Row: {
          created_at: string
          position: number
          repository_full_name: string
          repository_id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          position?: number
          repository_full_name: string
          repository_id: number
          user_id: string
        }
        Update: {
          created_at?: string
          position?: number
          repository_full_name?: string
          repository_id?: number
          user_id?: string
        }
        Relationships: []
      }
      profile_private: {
        Row: {
          college_email: string | null
          created_at: string
          date_of_birth: string | null
          id: string
          phone_number: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          college_email?: string | null
          created_at?: string
          date_of_birth?: string | null
          id: string
          phone_number?: string | null
          updated_at?: string
        }
        Update: {
          college_email?: string | null
          created_at?: string
          date_of_birth?: string | null
          id?: string
          phone_number?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          auth_user_id: string
          avatar_url: string | null
          bio: string | null
          branch: string | null
          college: string | null
          created_at: string
          degree: string | null
          first_name: string | null
          github_url: string | null
          graduation_year: number | null
          id: string
          interests: string[] | null
          last_name: string | null
          linkedin_url: string | null
          middle_name: string | null
          onboarding_completed: boolean
          open_to_teams: boolean
          phone_number: string | null
          portfolio_url: string | null
          skills: string[] | null
          study_year: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_user_id: string
          avatar_url?: string | null
          bio?: string | null
          branch?: string | null
          college?: string | null
          created_at?: string
          degree?: string | null
          first_name?: string | null
          github_url?: string | null
          graduation_year?: number | null
          id?: string
          interests?: string[] | null
          last_name?: string | null
          linkedin_url?: string | null
          middle_name?: string | null
          onboarding_completed?: boolean
          open_to_teams?: boolean
          phone_number?: string | null
          portfolio_url?: string | null
          skills?: string[] | null
          study_year?: string | null
          updated_at?: string
        }
        Update: {
          auth_user_id?: string
          avatar_url?: string | null
          bio?: string | null
          branch?: string | null
          college?: string | null
          created_at?: string
          degree?: string | null
          first_name?: string | null
          github_url?: string | null
          graduation_year?: number | null
          id?: string
          interests?: string[] | null
          last_name?: string | null
          linkedin_url?: string | null
          middle_name?: string | null
          onboarding_completed?: boolean
          open_to_teams?: boolean
          phone_number?: string | null
          portfolio_url?: string | null
          skills?: string[] | null
          study_year?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      reports: {
        Row: {
          created_at: string
          details: string | null
          id: string
          reason: string
          reporter_id: string
          status: string
          target_id: string
          target_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: string | null
          id?: string
          reason: string
          reporter_id: string
          status?: string
          target_id: string
          target_type: string
        }
        Update: {
          created_at?: string
          details?: string | null
          id?: string
          reason?: string
          reporter_id?: string
          status?: string
          target_id?: string
          target_type?: string
        }
        Relationships: []
      }
      saved_posts: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_posts_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_resources: {
        Row: {
          created_at: string
          resource_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          resource_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          resource_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_resources_resource_id_fkey"
            columns: ["resource_id"]
            isOneToOne: false
            referencedRelation: "study_resources"
            referencedColumns: ["id"]
          },
        ]
      }
      service_saves: {
        Row: {
          created_at: string
          service_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          service_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          service_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_saves_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      services: {
        Row: {
          category: string
          created_at: string
          description: string
          id: string
          is_active: boolean
          price_from: number
          provider_id: string
          title: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          description: string
          id?: string
          is_active?: boolean
          price_from: number
          provider_id: string
          title: string
          visibility?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean
          price_from?: number
          provider_id?: string
          title?: string
          visibility?: string
        }
        Relationships: []
      }
      study_resources: {
        Row: {
          category: string
          chatgpt_link: string | null
          college: string | null
          created_at: string
          degree: string | null
          drive_file_id: string
          drive_url: string
          id: string
          semester: string | null
          study_year: number | null
          subject: string
          title: string
          user_id: string
          visibility: string
          youtube_link: string | null
        }
        ComputedFields: never
        Insert: {
          category: string
          chatgpt_link?: string | null
          college?: string | null
          created_at?: string
          degree?: string | null
          drive_file_id: string
          drive_url: string
          id?: string
          semester?: string | null
          study_year?: number | null
          subject: string
          title: string
          user_id: string
          visibility?: string
          youtube_link?: string | null
        }
        Update: {
          category?: string
          chatgpt_link?: string | null
          college?: string | null
          created_at?: string
          degree?: string | null
          drive_file_id?: string
          drive_url?: string
          id?: string
          semester?: string | null
          study_year?: number | null
          subject?: string
          title?: string
          user_id?: string
          visibility?: string
          youtube_link?: string | null
        }
        Relationships: []
      }
      team_openings: {
        Row: {
          author_id: string
          created_at: string
          description: string
          event_name: string
          id: string
          openings: number
          role_title: string
          skills_needed: string[]
          status: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          created_at?: string
          description: string
          event_name: string
          id?: string
          openings?: number
          role_title: string
          skills_needed?: string[]
          status?: string
          visibility?: string
        }
        Update: {
          author_id?: string
          created_at?: string
          description?: string
          event_name?: string
          id?: string
          openings?: number
          role_title?: string
          skills_needed?: string[]
          status?: string
          visibility?: string
        }
        Relationships: []
      }
      teams: {
        Row: {
          created_at: string
          id: string
          owner_id: string
          payload: NonNullable<Json>
          title: string
          updated_at: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          owner_id: string
          payload?: NonNullable<Json>
          title: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          created_at?: string
          id?: string
          owner_id?: string
          payload?: NonNullable<Json>
          title?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: []
      }
      user_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: []
      }
      user_chat_settings: {
        Row: {
          allow_requests: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          allow_requests?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          allow_requests?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      ideas_feed: {
        Row: {
          author: Json | null
          category: string | null
          collaboration_open: boolean | null
          comment_count: number | null
          created_at: string | null
          description: string | null
          github_url: string | null
          id: string | null
          idea_type: string | null
          pending_requests: number | null
          skills_needed: string[] | null
          spark_count: number | null
          stage: string | null
          tags: string[] | null
          title: string | null
          updated_at: string | null
          youtube_url: string | null
        }
        ComputedFields: never
        Insert: {
          author?: never
          category?: string | null
          collaboration_open?: boolean | null
          comment_count?: never
          created_at?: string | null
          description?: string | null
          github_url?: string | null
          id?: string | null
          idea_type?: string | null
          pending_requests?: never
          skills_needed?: string[] | null
          spark_count?: never
          stage?: string | null
          tags?: string[] | null
          title?: string | null
          updated_at?: string | null
          youtube_url?: string | null
        }
        Update: {
          author?: never
          category?: string | null
          collaboration_open?: boolean | null
          comment_count?: never
          created_at?: string | null
          description?: string | null
          github_url?: string | null
          id?: string | null
          idea_type?: string | null
          pending_requests?: never
          skills_needed?: string[] | null
          spark_count?: never
          stage?: string | null
          tags?: string[] | null
          title?: string | null
          updated_at?: string | null
          youtube_url?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      block_chat_user: { Args: { target_user_id: string }; Returns: undefined }
      can_send_chat_message_011: {
        Args: { target_conversation: string }
        Returns: boolean
      }
      cancel_conversation_request: {
        Args: { request_id: string }
        Returns: undefined
      }
      chat_inbox_activity: {
        Args: Record<PropertyKey, never>
        Returns: {
          conversation_id: string
          latest_at: string
          latest_text: string
          unread: number
        }[]
      }
      claim_chat_push: {
        Args: Record<PropertyKey, never>
        Returns: {
          conversation_id: string
          device_id: string
          device_token: string
          lease: string
          message_id: string
          recipient_id: string
          ticket: string
        }[]
      }
      create_community_poll: {
        Args: {
          option_values: string[]
          poll_closes_at?: string
          poll_description: string
          poll_external_url?: string
          poll_tags?: string[]
          poll_title: string
          poll_visibility?: string
        }
        Returns: string
      }
      create_direct_conversation: {
        Args: { other_user_id: string }
        Returns: string
      }
      direct_chat_contact_status: {
        Args: { target_user_id: string }
        Returns: string
      }
      ensure_student_profile: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      finish_chat_push: {
        Args: {
          expo_ticket?: string
          job_device: string
          job_lease: string
          job_message: string
          outcome: string
        }
        Returns: undefined
      }
      get_academic_pdf_admin_details: {
        Args: { p_id: string }
        Returns: {
          extraction_error: string
          extraction_status: string
          source_key: string
          source_url: string
        }[]
      }
      get_academic_pdf_subjects: {
        Args: { p_semester: number; p_year: number }
        Returns: {
          document_count: number
          subject_code: string
          subject_name: string
        }[]
      }
      get_community_poll: { Args: { target_poll_id: string }; Returns: Json }
      get_problem_engagement: {
        Args: { target_problem_ids: string[] }
        Returns: {
          has_upvoted: boolean
          is_saved: boolean
          problem_id: string
          suggestion_count: number
          vote_count: number
        }[]
      }
      is_chat_conversation_member_011: {
        Args: { target_conversation: string }
        Returns: boolean
      }
      is_conversation_member: {
        Args: { target_conversation: string }
        Returns: boolean
      }
      mark_chat_read: {
        Args: { target_conversation: string; through_message: string }
        Returns: undefined
      }
      register_chat_device: {
        Args: { device_token: string }
        Returns: undefined
      }
      request_direct_conversation: {
        Args: { request_message?: string; target_user_id: string }
        Returns: string
      }
      respond_to_conversation_request: {
        Args: { decision: string; request_id: string }
        Returns: string
      }
      save_student_profile: { Args: { p_profile: Json }; Returns: boolean }
      send_chat_message_029: {
        Args: {
          client_message_id: string
          message_text: string
          target_conversation: string
        }
        Returns: {
          created_at: string
          id: string
        }[]
      }
      set_chat_request_preference: {
        Args: { enabled: boolean }
        Returns: undefined
      }
      start_direct_conversation: {
        Args: { p_other_user: string }
        Returns: string
      }
      studos_chat_member_check: {
        Args: { p_conversation_id: string }
        Returns: boolean
      }
      submit_student_contact_request: {
        Args: {
          request_message: string
          target_service_id: string
          target_user_id: string
        }
        Returns: string
      }
      toggle_student_idea_save: {
        Args: { target_idea_id: string }
        Returns: boolean
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  studos_v2: {
    Tables: {
      open_to_teams_profiles: {
        Row: { user_id: string; headline: string; introduction: string; desired_roles: string[]; skills: string[]; interests: string[]; collaboration_preferences: string[]; hours_per_week_min: number | null; hours_per_week_max: number | null; available_from: string | null; available_until: string | null; hackathon_experience: string | null; contribution_preferences: string | null; discoverable: boolean; updated_at: string }
        Insert: { user_id: string; headline?: string; introduction?: string; desired_roles?: string[]; skills?: string[]; interests?: string[]; collaboration_preferences?: string[]; hours_per_week_min?: number | null; hours_per_week_max?: number | null; available_from?: string | null; available_until?: string | null; hackathon_experience?: string | null; contribution_preferences?: string | null; discoverable?: boolean; updated_at?: string }
        Update: { user_id?: string; headline?: string; introduction?: string; desired_roles?: string[]; skills?: string[]; interests?: string[]; collaboration_preferences?: string[]; hours_per_week_min?: number | null; hours_per_week_max?: number | null; available_from?: string | null; available_until?: string | null; hackathon_experience?: string | null; contribution_preferences?: string | null; discoverable?: boolean; updated_at?: string }
        Relationships: []
      }
      open_to_teams_evidence: {
        Row: { user_id: string; content_id: string; sort_order: number }
        Insert: { user_id: string; content_id: string; sort_order?: number }
        Update: { user_id?: string; content_id?: string; sort_order?: number }
        Relationships: []
      }
      team_invitations: {
        Row: { id: string; team_id: string; opening_content_id: string | null; sender_id: string; recipient_id: string; proposed_role: string; message: string; status: string; created_at: string; responded_at: string | null }
        Insert: { id?: string; team_id: string; opening_content_id?: string | null; sender_id: string; recipient_id: string; proposed_role: string; message: string; status?: string; created_at?: string; responded_at?: string | null }
        Update: { id?: string; team_id?: string; opening_content_id?: string | null; sender_id?: string; recipient_id?: string; proposed_role?: string; message?: string; status?: string; created_at?: string; responded_at?: string | null }
        Relationships: []
      }
      achievement_details: {
        Row: {
          achieved_date: string | null
          achievement_type: string
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          credential_id: string | null
          credential_url: string | null
          issuing_organization: string | null
        }
        ComputedFields: never
        Insert: {
          achieved_date?: string | null
          achievement_type?: string
          content_id: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          credential_id?: string | null
          credential_url?: string | null
          issuing_organization?: string | null
        }
        Update: {
          achieved_date?: string | null
          achievement_type?: string
          content_id?: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          credential_id?: string | null
          credential_url?: string | null
          issuing_organization?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "achievement_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id", "content_type"]
          },
        ]
      }
      attachments: {
        Row: {
          content_id: string
          created_at: string
          external_url: string | null
          file_name: string | null
          file_size: number | null
          id: string
          mime_type: string | null
          position: number
          storage_bucket: string | null
          storage_path: string | null
        }
        ComputedFields: never
        Insert: {
          content_id: string
          created_at?: string
          external_url?: string | null
          file_name?: string | null
          file_size?: number | null
          id?: string
          mime_type?: string | null
          position?: number
          storage_bucket?: string | null
          storage_path?: string | null
        }
        Update: {
          content_id?: string
          created_at?: string
          external_url?: string | null
          file_name?: string | null
          file_size?: number | null
          id?: string
          mime_type?: string | null
          position?: number
          storage_bucket?: string | null
          storage_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attachments_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
        ]
      }
      bookmarks: {
        Row: {
          content_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          content_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookmarks_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          id: string
          name: string
          parent_id: string | null
          slug: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
          parent_id?: string | null
          slug: string
        }
        Update: {
          id?: string
          name?: string
          parent_id?: string | null
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      collaboration_requests: {
        Row: {
          applicant_id: string
          applicant_evidence_url: string | null
          availability_confirmed: boolean
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          created_at: string
          id: string
          message: string | null
          requested_role: string | null
          responded_at: string | null
          reviewed_by: string | null
          status: Database["studos_v2"]["Enums"]["request_state"]
          terms_acknowledged: boolean
        }
        ComputedFields: never
        Insert: {
          applicant_id: string
          applicant_evidence_url?: string | null
          availability_confirmed?: boolean
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          created_at?: string
          id?: string
          message?: string | null
          requested_role?: string | null
          responded_at?: string | null
          reviewed_by?: string | null
          status?: Database["studos_v2"]["Enums"]["request_state"]
          terms_acknowledged?: boolean
        }
        Update: {
          applicant_id?: string
          applicant_evidence_url?: string | null
          availability_confirmed?: boolean
          content_id?: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          created_at?: string
          id?: string
          message?: string | null
          requested_role?: string | null
          responded_at?: string | null
          reviewed_by?: string | null
          status?: Database["studos_v2"]["Enums"]["request_state"]
          terms_acknowledged?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "collaboration_requests_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id", "content_type"]
          },
        ]
      }
      comment_reactions: {
        Row: {
          comment_id: string
          created_at: string
          reaction_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          created_at?: string
          reaction_type?: string
          user_id: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          reaction_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comment_reactions_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          author_id: string
          body: string
          content_id: string
          created_at: string
          id: string
          parent_comment_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          content_id: string
          created_at?: string
          id?: string
          parent_comment_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          body?: string
          content_id?: string
          created_at?: string
          id?: string
          parent_comment_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_parent_comment_id_content_id_fkey"
            columns: ["parent_comment_id", "content_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id", "content_id"]
          },
        ]
      }
      content_collaborators: {
        Row: {
          content_id: string
          joined_at: string
          role: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          joined_at?: string
          role?: string | null
          user_id: string
        }
        Update: {
          content_id?: string
          joined_at?: string
          role?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_collaborators_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
        ]
      }
      content_links: {
        Row: {
          content_id: string
          id: string
          label: string | null
          link_type: string
          position: number
          url: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          id?: string
          label?: string | null
          link_type: string
          position?: number
          url: string
        }
        Update: {
          content_id?: string
          id?: string
          label?: string | null
          link_type?: string
          position?: number
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_links_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
        ]
      }
      content_skills: {
        Row: {
          content_id: string
          relationship_type: string
          skill_id: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          relationship_type: string
          skill_id: string
        }
        Update: {
          content_id?: string
          relationship_type?: string
          skill_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_skills_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_skills_skill_id_fkey"
            columns: ["skill_id"]
            isOneToOne: false
            referencedRelation: "skills"
            referencedColumns: ["id"]
          },
        ]
      }
      content_tags: {
        Row: {
          content_id: string
          tag_id: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          tag_id: string
        }
        Update: {
          content_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_tags_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      contents: {
        Row: {
          author_id: string
          category_id: string | null
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          created_at: string
          deleted_at: string | null
          description: string
          id: string
          institution_id: string | null
          published_at: string | null
          status: Database["studos_v2"]["Enums"]["publication_state"]
          title: string
          updated_at: string
          visibility: Database["studos_v2"]["Enums"]["visibility_kind"]
        }
        ComputedFields: never
        Insert: {
          author_id: string
          category_id?: string | null
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          created_at?: string
          deleted_at?: string | null
          description?: string
          id?: string
          institution_id?: string | null
          published_at?: string | null
          status?: Database["studos_v2"]["Enums"]["publication_state"]
          title: string
          updated_at?: string
          visibility?: Database["studos_v2"]["Enums"]["visibility_kind"]
        }
        Update: {
          author_id?: string
          category_id?: string | null
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          created_at?: string
          deleted_at?: string | null
          description?: string
          id?: string
          institution_id?: string | null
          published_at?: string | null
          status?: Database["studos_v2"]["Enums"]["publication_state"]
          title?: string
          updated_at?: string
          visibility?: Database["studos_v2"]["Enums"]["visibility_kind"]
        }
        Relationships: [
          {
            foreignKeyName: "contents_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_members: {
        Row: {
          conversation_id: string
          joined_at: string
          last_read_at: string | null
          last_read_message_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          joined_at?: string
          last_read_at?: string | null
          last_read_message_id?: string | null
          user_id: string
        }
        Update: {
          conversation_id?: string
          joined_at?: string
          last_read_at?: string | null
          last_read_message_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      conversation_requests: {
        Row: {
          conversation_id: string | null
          created_at: string
          id: string
          introductory_message: string | null
          recipient_id: string
          requester_id: string
          responded_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          conversation_id?: string | null
          created_at?: string
          id?: string
          introductory_message?: string | null
          recipient_id: string
          requester_id: string
          responded_at?: string | null
          status?: string
        }
        Update: {
          conversation_id?: string | null
          created_at?: string
          id?: string
          introductory_message?: string | null
          recipient_id?: string
          requester_id?: string
          responded_at?: string | null
          status?: string
        }
        Relationships: []
      }
      conversations: {
        Row: {
          conversation_type: string | null
          created_at: string
          created_by: string
          direct_member_high: string | null
          direct_member_low: string | null
          id: string
          kind: string
          last_message_at: string | null
          last_message_preview: string | null
          title: string | null
        }
        ComputedFields: never
        Insert: {
          conversation_type?: string | null
          created_at?: string
          created_by: string
          direct_member_high?: string | null
          direct_member_low?: string | null
          id?: string
          kind?: string
          last_message_at?: string | null
          last_message_preview?: string | null
          title?: string | null
        }
        Update: {
          conversation_type?: string | null
          created_at?: string
          created_by?: string
          direct_member_high?: string | null
          direct_member_low?: string | null
          id?: string
          kind?: string
          last_message_at?: string | null
          last_message_preview?: string | null
          title?: string | null
        }
        Relationships: []
      }
      follows: {
        Row: {
          created_at: string
          follower_id: string
          following_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          follower_id: string
          following_id: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          following_id?: string
        }
        Relationships: []
      }
      help_request_details: {
        Row: {
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          deadline: string | null
          help_type: string
          related_content_id: string | null
          resolution_status: string
          urgency: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          deadline?: string | null
          help_type?: string
          related_content_id?: string | null
          resolution_status?: string
          urgency?: string
        }
        Update: {
          content_id?: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          deadline?: string | null
          help_type?: string
          related_content_id?: string | null
          resolution_status?: string
          urgency?: string
        }
        Relationships: [
          {
            foreignKeyName: "help_request_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "help_request_details_related_content_id_fkey"
            columns: ["related_content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
        ]
      }
      idea_details: {
        Row: {
          collaboration_open: boolean
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          idea_type: string | null
          problem_statement: string | null
          proposed_solution: string | null
          roles_needed: string[]
          stage: string
          target_audience: string | null
        }
        ComputedFields: never
        Insert: {
          collaboration_open?: boolean
          content_id: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          idea_type?: string | null
          problem_statement?: string | null
          proposed_solution?: string | null
          roles_needed?: string[]
          stage?: string
          target_audience?: string | null
        }
        Update: {
          collaboration_open?: boolean
          content_id?: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          idea_type?: string | null
          problem_statement?: string | null
          proposed_solution?: string | null
          roles_needed?: string[]
          stage?: string
          target_audience?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "idea_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id", "content_type"]
          },
        ]
      }
      institution_memberships: {
        Row: {
          institution_id: string
          user_id: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          institution_id: string
          user_id: string
          verified_at?: string | null
        }
        Update: {
          institution_id?: string
          user_id?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      messages: {
        Row: {
          body: string
          client_message_id: string | null
          content: string
          conversation_id: string
          created_at: string
          id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          client_message_id?: string | null
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          sender_id: string
        }
        Update: {
          body?: string
          client_message_id?: string | null
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          sender_id?: string
        }
        Relationships: []
      }
      migration_content_map: {
        Row: {
          content_id: string
          source_id: string
          source_schema: string
          source_table: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          source_id: string
          source_schema?: string
          source_table: string
        }
        Update: {
          content_id?: string
          source_id?: string
          source_schema?: string
          source_table?: string
        }
        Relationships: [
          {
            foreignKeyName: "migration_content_map_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
        ]
      }
      moderation_actions: {
        Row: {
          action_type: string
          created_at: string
          id: string
          moderator_id: string
          reason: string | null
          report_id: string
        }
        ComputedFields: never
        Insert: {
          action_type: string
          created_at?: string
          id?: string
          moderator_id: string
          reason?: string | null
          report_id: string
        }
        Update: {
          action_type?: string
          created_at?: string
          id?: string
          moderator_id?: string
          reason?: string | null
          report_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "moderation_actions_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          event_type: string
          id: string
          is_read: boolean
          recipient_id: string
          target_path: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          event_type: string
          id?: string
          is_read?: boolean
          recipient_id: string
          target_path?: string | null
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          event_type?: string
          id?: string
          is_read?: boolean
          recipient_id?: string
          target_path?: string | null
          title?: string
        }
        Relationships: []
      }
      poll_details: {
        Row: {
          closes_at: string | null
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          external_url: string | null
          poll_mode: string
          results_visibility: string
        }
        ComputedFields: never
        Insert: {
          closes_at?: string | null
          content_id: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          external_url?: string | null
          poll_mode?: string
          results_visibility?: string
        }
        Update: {
          closes_at?: string | null
          content_id?: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          external_url?: string | null
          poll_mode?: string
          results_visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "poll_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id", "content_type"]
          },
        ]
      }
      poll_options: {
        Row: {
          id: string
          option_text: string
          poll_id: string
          position: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          option_text: string
          poll_id: string
          position: number
        }
        Update: {
          id?: string
          option_text?: string
          poll_id?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "poll_options_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "poll_details"
            referencedColumns: ["content_id"]
          },
        ]
      }
      poll_votes: {
        Row: {
          created_at: string
          option_id: string
          poll_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          option_id: string
          poll_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          option_id?: string
          poll_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "poll_votes_poll_id_option_id_fkey"
            columns: ["poll_id", "option_id"]
            isOneToOne: false
            referencedRelation: "poll_options"
            referencedColumns: ["poll_id", "id"]
          },
        ]
      }
      problem_details: {
        Row: {
          accepted_solution_id: string | null
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          context: string | null
          domain: string | null
          expected_outcome: string | null
          resolution_status: string
        }
        ComputedFields: never
        Insert: {
          accepted_solution_id?: string | null
          content_id: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          context?: string | null
          domain?: string | null
          expected_outcome?: string | null
          resolution_status?: string
        }
        Update: {
          accepted_solution_id?: string | null
          content_id?: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          context?: string | null
          domain?: string | null
          expected_outcome?: string | null
          resolution_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "problem_details_content_id_accepted_solution_id_fkey"
            columns: ["content_id", "accepted_solution_id"]
            isOneToOne: false
            referencedRelation: "problem_solutions"
            referencedColumns: ["problem_id", "id"]
          },
          {
            foreignKeyName: "problem_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id", "content_type"]
          },
        ]
      }
      problem_solutions: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          problem_id: string
          status: string
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          problem_id: string
          status?: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          problem_id?: string
          status?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "problem_solutions_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "problem_details"
            referencedColumns: ["content_id"]
          },
        ]
      }
      profile_featured_items: {
        Row: {
          content_id: string
          position: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          position: number
          user_id: string
        }
        Update: {
          content_id?: string
          position?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_featured_items_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_links: {
        Row: {
          id: string
          link_type: string
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          link_type: string
          url: string
          user_id: string
        }
        Update: {
          id?: string
          link_type?: string
          url?: string
          user_id?: string
        }
        Relationships: []
      }
      profile_private: {
        Row: {
          college_email: string | null
          created_at: string
          date_of_birth: string | null
          id: string
          phone_number: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          college_email?: string | null
          created_at?: string
          date_of_birth?: string | null
          id: string
          phone_number?: string | null
          updated_at?: string
        }
        Update: {
          college_email?: string | null
          created_at?: string
          date_of_birth?: string | null
          id?: string
          phone_number?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      profile_skills: {
        Row: {
          proficiency: string | null
          skill_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          proficiency?: string | null
          skill_id: string
          user_id: string
        }
        Update: {
          proficiency?: string | null
          skill_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_skills_skill_id_fkey"
            columns: ["skill_id"]
            isOneToOne: false
            referencedRelation: "skills"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          auth_user_id: string
          avatar_url: string | null
          bio: string | null
          branch: string | null
          college: string | null
          created_at: string
          degree: string | null
          first_name: string | null
          github_url: string | null
          graduation_year: number | null
          id: string
          interests: string[] | null
          last_name: string | null
          linkedin_url: string | null
          middle_name: string | null
          onboarding_completed: boolean
          open_to_teams: boolean
          phone_number: string | null
          portfolio_url: string | null
          skills: string[] | null
          study_year: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_user_id: string
          avatar_url?: string | null
          bio?: string | null
          branch?: string | null
          college?: string | null
          created_at?: string
          degree?: string | null
          first_name?: string | null
          github_url?: string | null
          graduation_year?: number | null
          id?: string
          interests?: string[] | null
          last_name?: string | null
          linkedin_url?: string | null
          middle_name?: string | null
          onboarding_completed?: boolean
          open_to_teams?: boolean
          phone_number?: string | null
          portfolio_url?: string | null
          skills?: string[] | null
          study_year?: string | null
          updated_at?: string
        }
        Update: {
          auth_user_id?: string
          avatar_url?: string | null
          bio?: string | null
          branch?: string | null
          college?: string | null
          created_at?: string
          degree?: string | null
          first_name?: string | null
          github_url?: string | null
          graduation_year?: number | null
          id?: string
          interests?: string[] | null
          last_name?: string | null
          linkedin_url?: string | null
          middle_name?: string | null
          onboarding_completed?: boolean
          open_to_teams?: boolean
          phone_number?: string | null
          portfolio_url?: string | null
          skills?: string[] | null
          study_year?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      project_details: {
        Row: {
          collaboration_open: boolean
          completed_at: string | null
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          demo_url: string | null
          github_url: string | null
          project_status: string
          roles_needed: string[]
          started_at: string | null
        }
        ComputedFields: never
        Insert: {
          collaboration_open?: boolean
          completed_at?: string | null
          content_id: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          demo_url?: string | null
          github_url?: string | null
          project_status?: string
          roles_needed?: string[]
          started_at?: string | null
        }
        Update: {
          collaboration_open?: boolean
          completed_at?: string | null
          content_id?: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          demo_url?: string | null
          github_url?: string | null
          project_status?: string
          roles_needed?: string[]
          started_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id", "content_type"]
          },
        ]
      }
      reactions: {
        Row: {
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          created_at: string
          reaction_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          created_at?: string
          reaction_type: string
          user_id: string
        }
        Update: {
          content_id?: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          created_at?: string
          reaction_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reactions_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id", "content_type"]
          },
        ]
      }
      reports: {
        Row: {
          attachment_id: string | null
          comment_id: string | null
          content_id: string | null
          created_at: string
          details: string | null
          id: string
          message_id: string | null
          reason: string
          reported_user_id: string | null
          reporter_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          solution_id: string | null
          status: string
          tool_id: string | null
          tool_review_id: string | null
        }
        ComputedFields: never
        Insert: {
          attachment_id?: string | null
          comment_id?: string | null
          content_id?: string | null
          created_at?: string
          details?: string | null
          id?: string
          message_id?: string | null
          reason: string
          reported_user_id?: string | null
          reporter_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          solution_id?: string | null
          status?: string
          tool_id?: string | null
          tool_review_id?: string | null
        }
        Update: {
          attachment_id?: string | null
          comment_id?: string | null
          content_id?: string | null
          created_at?: string
          details?: string | null
          id?: string
          message_id?: string | null
          reason?: string
          reported_user_id?: string | null
          reporter_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          solution_id?: string | null
          status?: string
          tool_id?: string | null
          tool_review_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reports_attachment_id_fkey"
            columns: ["attachment_id"]
            isOneToOne: false
            referencedRelation: "attachments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_solution_id_fkey"
            columns: ["solution_id"]
            isOneToOne: false
            referencedRelation: "problem_solutions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "tools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_tool_review_id_fkey"
            columns: ["tool_review_id"]
            isOneToOne: false
            referencedRelation: "tool_reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      resource_details: {
        Row: {
          chatgpt_link: string | null
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          degree: string | null
          external_file_id: string | null
          external_url: string | null
          institution_id: string | null
          legacy_college: string | null
          resource_type: string
          semester: string | null
          study_year: number | null
          subject: string | null
          youtube_link: string | null
        }
        ComputedFields: never
        Insert: {
          chatgpt_link?: string | null
          content_id: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          degree?: string | null
          external_file_id?: string | null
          external_url?: string | null
          institution_id?: string | null
          legacy_college?: string | null
          resource_type: string
          semester?: string | null
          study_year?: number | null
          subject?: string | null
          youtube_link?: string | null
        }
        Update: {
          chatgpt_link?: string | null
          content_id?: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          degree?: string | null
          external_file_id?: string | null
          external_url?: string | null
          institution_id?: string | null
          legacy_college?: string | null
          resource_type?: string
          semester?: string | null
          study_year?: number | null
          subject?: string | null
          youtube_link?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "resource_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id", "content_type"]
          },
        ]
      }
      service_details: {
        Row: {
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          currency: string
          delivery_mode: string
          deliverables: string | null
          delivery_days_max: number | null
          delivery_days_min: number | null
          exclusions: string | null
          is_available: boolean
          price_amount: number | null
          pricing_type: string
          revisions_included: number | null
          skills: string[]
        }
        ComputedFields: never
        Insert: {
          content_id: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          currency?: string
          delivery_mode?: string
          deliverables?: string | null
          delivery_days_max?: number | null
          delivery_days_min?: number | null
          exclusions?: string | null
          is_available?: boolean
          price_amount?: number | null
          pricing_type?: string
          revisions_included?: number | null
          skills?: string[]
        }
        Update: {
          content_id?: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          currency?: string
          delivery_mode?: string
          deliverables?: string | null
          delivery_days_max?: number | null
          delivery_days_min?: number | null
          exclusions?: string | null
          is_available?: boolean
          price_amount?: number | null
          pricing_type?: string
          revisions_included?: number | null
          skills?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "service_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id", "content_type"]
          },
        ]
      }
      service_interest_requests: {
        Row: { id: string; service_content_id: string; requester_id: string; message: string; status: string; created_at: string; responded_at: string | null }
        Insert: { id?: string; service_content_id: string; requester_id: string; message: string; status?: string; created_at?: string; responded_at?: string | null }
        Update: { id?: string; service_content_id?: string; requester_id?: string; message?: string; status?: string; created_at?: string; responded_at?: string | null }
        Relationships: [
          { foreignKeyName: "service_interest_requests_service_content_id_fkey"; columns: ["service_content_id"]; isOneToOne: false; referencedRelation: "contents"; referencedColumns: ["id"] },
        ]
      }
      service_portfolio_evidence: {
        Row: { id: string; service_content_id: string; evidence_content_id: string; sort_order: number; created_at: string }
        Insert: { id?: string; service_content_id: string; evidence_content_id: string; sort_order?: number; created_at?: string }
        Update: { id?: string; service_content_id?: string; evidence_content_id?: string; sort_order?: number; created_at?: string }
        Relationships: [
          { foreignKeyName: "service_portfolio_evidence_service_content_id_fkey"; columns: ["service_content_id"]; isOneToOne: false; referencedRelation: "contents"; referencedColumns: ["id"] },
          { foreignKeyName: "service_portfolio_evidence_evidence_content_id_fkey"; columns: ["evidence_content_id"]; isOneToOne: false; referencedRelation: "contents"; referencedColumns: ["id"] },
        ]
      }
      skills: {
        Row: {
          id: string
          name: string
          normalized_name: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
          normalized_name?: never
        }
        Update: {
          id?: string
          name?: string
          normalized_name?: never
        }
        Relationships: []
      }
      tags: {
        Row: {
          id: string
          name: string
          normalized_name: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
          normalized_name?: never
        }
        Update: {
          id?: string
          name?: string
          normalized_name?: never
        }
        Relationships: []
      }
      teams: {
        Row: {
          created_at: string
          id: string
          owner_id: string
          payload: NonNullable<Json>
          title: string
          updated_at: string
          visibility: string
        }
        Insert: {
          created_at?: string
          id?: string
          owner_id: string
          payload?: NonNullable<Json>
          title: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          created_at?: string
          id?: string
          owner_id?: string
          payload?: NonNullable<Json>
          title?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: []
      }
      team_members: {
        Row: {
          joined_at: string
          role: string
          team_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          joined_at?: string
          role?: string
          team_id: string
          user_id: string
        }
        Update: {
          joined_at?: string
          role?: string
          team_id?: string
          user_id?: string
        }
        Relationships: []
      }
      team_opening_details: {
        Row: {
          application_deadline: string | null
          application_instructions: string | null
          attendance_requirements: string | null
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          credit_and_ownership_terms: string | null
          eligibility_requirements: string | null
          event_name: string
          event_organizer: string | null
          event_format: string | null
          event_location: string | null
          event_starts_at: string | null
          event_ends_at: string | null
          event_url: string | null
          expense_terms: string | null
          hours_per_week_min: number | null
          hours_per_week_max: number | null
          meeting_schedule: string | null
          opening_status: string
          preparation_starts_at: string | null
          preparation_ends_at: string | null
          positions_available: number
          preferred_skills: string[]
          project_stage: string | null
          project_summary: string | null
          role_title: string
          responsibilities: string | null
          required_skills: string[]
          team_id: string | null
          team_expectations: string | null
        }
        ComputedFields: never
        Insert: {
          application_deadline?: string | null
          application_instructions?: string | null
          attendance_requirements?: string | null
          content_id: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          credit_and_ownership_terms?: string | null
          eligibility_requirements?: string | null
          event_name: string
          event_organizer?: string | null
          event_format?: string | null
          event_location?: string | null
          event_starts_at?: string | null
          event_ends_at?: string | null
          event_url?: string | null
          expense_terms?: string | null
          hours_per_week_min?: number | null
          hours_per_week_max?: number | null
          meeting_schedule?: string | null
          opening_status?: string
          preparation_starts_at?: string | null
          preparation_ends_at?: string | null
          positions_available: number
          preferred_skills?: string[]
          project_stage?: string | null
          project_summary?: string | null
          role_title: string
          responsibilities?: string | null
          required_skills?: string[]
          team_id?: string | null
          team_expectations?: string | null
        }
        Update: {
          application_deadline?: string | null
          application_instructions?: string | null
          attendance_requirements?: string | null
          content_id?: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          credit_and_ownership_terms?: string | null
          eligibility_requirements?: string | null
          event_name?: string
          event_organizer?: string | null
          event_format?: string | null
          event_location?: string | null
          event_starts_at?: string | null
          event_ends_at?: string | null
          event_url?: string | null
          expense_terms?: string | null
          hours_per_week_min?: number | null
          hours_per_week_max?: number | null
          meeting_schedule?: string | null
          opening_status?: string
          preparation_starts_at?: string | null
          preparation_ends_at?: string | null
          positions_available?: number
          preferred_skills?: string[]
          project_stage?: string | null
          project_summary?: string | null
          role_title?: string
          responsibilities?: string | null
          required_skills?: string[]
          team_id?: string | null
          team_expectations?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_opening_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id", "content_type"]
          },
        ]
      }
      tool_bookmarks: {
        Row: {
          created_at: string
          tool_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          tool_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          tool_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tool_bookmarks_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "tools"
            referencedColumns: ["id"]
          },
        ]
      }
      tool_categories: {
        Row: {
          id: string
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
          slug: string
        }
        Update: {
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
      tool_category_links: {
        Row: {
          category_id: string
          tool_id: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          tool_id: string
        }
        Update: {
          category_id?: string
          tool_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tool_category_links_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "tool_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tool_category_links_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "tools"
            referencedColumns: ["id"]
          },
        ]
      }
      tool_offers: {
        Row: {
          description: string | null
          eligibility: string | null
          expires_at: string | null
          id: string
          last_verified_at: string | null
          redemption_url: string | null
          title: string
          tool_id: string
          verification_status: string
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          eligibility?: string | null
          expires_at?: string | null
          id?: string
          last_verified_at?: string | null
          redemption_url?: string | null
          title: string
          tool_id: string
          verification_status?: string
        }
        Update: {
          description?: string | null
          eligibility?: string | null
          expires_at?: string | null
          id?: string
          last_verified_at?: string | null
          redemption_url?: string | null
          title?: string
          tool_id?: string
          verification_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "tool_offers_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "tools"
            referencedColumns: ["id"]
          },
        ]
      }
      tool_reviews: {
        Row: {
          author_id: string
          created_at: string
          id: string
          rating: number
          review_text: string | null
          status: string
          tool_id: string
          updated_at: string
          use_case: string | null
        }
        ComputedFields: never
        Insert: {
          author_id: string
          created_at?: string
          id?: string
          rating: number
          review_text?: string | null
          status?: string
          tool_id: string
          updated_at?: string
          use_case?: string | null
        }
        Update: {
          author_id?: string
          created_at?: string
          id?: string
          rating?: number
          review_text?: string | null
          status?: string
          tool_id?: string
          updated_at?: string
          use_case?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tool_reviews_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "tools"
            referencedColumns: ["id"]
          },
        ]
      }
      tools: {
        Row: {
          created_at: string
          description: string
          id: string
          logo_url: string | null
          name: string
          pricing_model: string | null
          slug: string
          submitted_by: string | null
          updated_at: string
          verification_status: string
          website_url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          logo_url?: string | null
          name: string
          pricing_model?: string | null
          slug: string
          submitted_by?: string | null
          updated_at?: string
          verification_status?: string
          website_url: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          logo_url?: string | null
          name?: string
          pricing_model?: string | null
          slug?: string
          submitted_by?: string | null
          updated_at?: string
          verification_status?: string
          website_url?: string
        }
        Relationships: []
      }
      user_settings: {
        Row: {
          preferences: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          preferences?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          preferences?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      work_experience: {
        Row: {
          created_at: string
          description: string
          end_date: string | null
          experience_kind: string
          id: string
          organization: string
          removed_at: string | null
          role_title: string
          start_date: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          end_date?: string | null
          experience_kind: string
          id: string
          organization: string
          removed_at?: string | null
          role_title: string
          start_date: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string
          end_date?: string | null
          experience_kind?: string
          id?: string
          organization?: string
          removed_at?: string | null
          role_title?: string
          start_date?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_team_invitation: { Args: { p_invitation_id: string }; Returns: string }
      list_open_to_teams_discovery: { Args: { p_limit?: number; p_offset?: number }; Returns: { user_id: string }[] }
      accept_problem_solution: {
        Args: { p_problem_id: string; p_solution_id: string }
        Returns: undefined
      }
      add_external_attachment: {
        Args: { p_id: string; p_name?: string; p_url: string }
        Returns: string
      }
      can_read_content: { Args: { p_id: string }; Returns: boolean }
      cast_poll_vote: {
        Args: { p_option_id: string; p_poll_id: string }
        Returns: string
      }
      check_collaboration_open: { Args: { p_id: string }; Returns: undefined }
      create_comment: {
        Args: { p_body: string; p_id: string; p_parent?: string }
        Returns: string
      }
      create_content: {
        Args: {
          p_description?: string
          p_details?: Json
          p_institution_id?: string
          p_kind: Database["studos_v2"]["Enums"]["content_kind"]
          p_options?: string[]
          p_title: string
          p_visibility?: Database["studos_v2"]["Enums"]["visibility_kind"]
        }
        Returns: string
      }
      create_formal_team: {
        Args: { p_payload?: Json; p_title: string; p_visibility?: string }
        Returns: string
      }
      create_team_match_opening: {
        Args: {
          p_description: string
          p_details?: Json
          p_event_name: string
          p_positions_available: number
          p_role_title: string
          p_skills: string[]
          p_team_id: string
          p_title: string
          p_visibility: Database["studos_v2"]["Enums"]["visibility_kind"]
        }
        Returns: string
      }
      edit_service: {
        Args: { p_category_id: string; p_description: string; p_details: Json; p_id: string; p_title: string }
        Returns: string
      }
      edit_comment: { Args: { p_body: string; p_id: string }; Returns: string }
      edit_content: {
        Args: {
          p_category_id?: string
          p_description: string
          p_id: string
          p_title: string
        }
        Returns: string
      }
      get_content_engagement: {
        Args: { p_content_ids: string[] }
        Returns: {
          comment_count: number
          content_id: string
          reaction_breakdown: Json
          reaction_count: number
        }[]
      }
      get_follow_counts: {
        Args: { p_user_id: string }
        Returns: {
          follower_count: number
          following_count: number
          is_following: boolean
        }[]
      }
      get_poll_results: {
        Args: { p_poll_id: string }
        Returns: {
          option_id: string
          option_text: string
          position: number
          vote_count: number
        }[]
      }
      open_accepted_service_conversation: { Args: { p_request_id: string }; Returns: string }
      send_conversation_message: { Args: { p_body: string; p_client_message_id?: string | null; p_conversation_id: string }; Returns: Json }
      set_service_portfolio_evidence: { Args: { p_evidence_ids: string[]; p_service_content_id: string }; Returns: string[] }
      update_service_details: { Args: { p_content_id: string; p_details: Json }; Returns: string }
      get_tool_review_summaries: {
        Args: { p_tool_ids: string[] }
        Returns: {
          average_rating: number
          rating_breakdown: Json
          review_count: number
          tool_id: string
        }[]
      }
      owns_content: { Args: { p_id: string }; Returns: boolean }
      publish_content: { Args: { p_id: string }; Returns: string }
      put_work_experience: {
        Args: {
          p_description?: string
          p_end_date?: string
          p_id: string
          p_kind: string
          p_organization: string
          p_role_title: string
          p_start_date: string
        }
        Returns: string
      }
      remove_comment: { Args: { p_id: string }; Returns: string }
      remove_content: { Args: { p_id: string }; Returns: string }
      remove_profile_link: { Args: { p_link_id: string }; Returns: boolean }
      remove_work_experience: { Args: { p_id: string }; Returns: string }
      review_collaboration_request: {
        Args: { p_accept: boolean; p_request_id: string }
        Returns: undefined
      }
      reopen_team_opening: { Args: { p_id: string }; Returns: string }
      set_bookmark: {
        Args: { p_content_id: string; p_enabled: boolean }
        Returns: boolean
      }
      set_comment_reaction: {
        Args: { p_enabled: boolean; p_id: string; p_type?: string }
        Returns: boolean
      }
      set_content_metadata: {
        Args: {
          p_id: string
          p_relationship?: string
          p_skills: string[]
          p_tags: string[]
        }
        Returns: undefined
      }
      set_featured_items: {
        Args: { p_content_ids: string[] }
        Returns: undefined
      }
      set_follow: {
        Args: { p_enabled: boolean; p_user_id: string }
        Returns: boolean
      }
      set_profile_link: {
        Args: { p_link_id?: string; p_link_type: string; p_url: string }
        Returns: string
      }
      set_profile_skills: { Args: { p_skills: Json }; Returns: undefined }
      set_reaction: {
        Args: { p_content_id: string; p_enabled: boolean }
        Returns: boolean
      }
      set_tool_bookmark: {
        Args: { p_enabled: boolean; p_tool_id: string }
        Returns: boolean
      }
      submit_collaboration_request: {
        Args: {
          p_applicant_evidence_url?: string
          p_availability_confirmed?: boolean
          p_id: string
          p_message?: string
          p_role?: string
          p_terms_acknowledged?: boolean
        }
        Returns: string
      }
      submit_problem_solution: {
        Args: { p_body: string; p_problem_id: string; p_title?: string }
        Returns: string
      }
      submit_report: {
        Args: {
          p_details?: string
          p_reason: string
          p_target_id: string
          p_target_type: string
        }
        Returns: string
      }
      submit_tool: {
        Args: {
          p_description?: string
          p_name: string
          p_pricing?: string
          p_slug: string
          p_url: string
        }
        Returns: string
      }
      submit_tool_review: {
        Args: {
          p_rating: number
          p_review?: string
          p_tool_id: string
          p_use_case?: string
        }
        Returns: string
      }
      update_user_settings: { Args: { p_preferences: Json }; Returns: Json }
      update_team_opening: {
        Args: {
          p_description: string
          p_details?: Json
          p_event_name: string
          p_id: string
          p_positions_available: number
          p_role_title: string
          p_skills?: string[]
          p_title: string
          p_visibility: Database["studos_v2"]["Enums"]["visibility_kind"]
        }
        Returns: string
      }
      withdraw_collaboration_request: {
        Args: { p_request_id: string }
        Returns: undefined
      }
    }
    Enums: {
      content_kind:
        | "achievement"
        | "story"
        | "project"
        | "idea"
        | "poll"
        | "help_request"
        | "problem"
        | "service"
        | "team_opening"
        | "resource"
      publication_state: "draft" | "published" | "archived" | "removed"
      request_state: "pending" | "accepted" | "rejected" | "withdrawn"
      visibility_kind: "public" | "institution" | "private"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
  studos_v2: {
    Enums: {
      content_kind: [
        "achievement",
        "story",
        "project",
        "idea",
        "poll",
        "help_request",
        "problem",
        "service",
        "team_opening",
        "resource",
      ],
      publication_state: ["draft", "published", "archived", "removed"],
      request_state: ["pending", "accepted", "rejected", "withdrawn"],
      visibility_kind: ["public", "institution", "private"],
    },
  },
} as const
