// Hand-authored to mirror supabase/migrations/20260820120000_init_schema.sql.
// Once you can run `supabase start` (Docker) locally, replace this file with
// the real output of `pnpm --filter @verba/shared-types gen` and stop
// hand-editing it — this is a stand-in for that, not a permanent source of truth.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          role: 'teacher' | 'student';
          name: string;
          subscription_tier: 'free' | 'premium';
          created_at: string;
        };
        Insert: {
          id: string;
          role: 'teacher' | 'student';
          name: string;
          subscription_tier?: 'free' | 'premium';
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['profiles']['Insert']>;
        Relationships: [];
      };
      rooms: {
        Row: { id: string; teacher_id: string; name: string; invite_code: string; created_at: string };
        Insert: {
          id?: string;
          teacher_id: string;
          name: string;
          invite_code?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['rooms']['Insert']>;
        Relationships: [];
      };
      room_members: {
        Row: { room_id: string; student_id: string; joined_at: string };
        Insert: { room_id: string; student_id: string; joined_at?: string };
        Update: Partial<Database['public']['Tables']['room_members']['Insert']>;
        Relationships: [];
      };
      plans: {
        Row: { id: string; room_id: string; title: string; due_date: string | null; created_at: string };
        Insert: {
          id?: string;
          room_id: string;
          title: string;
          due_date?: string | null;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['plans']['Insert']>;
        Relationships: [];
      };
      plan_words: {
        Row: { plan_id: string; word_id: string };
        Insert: { plan_id: string; word_id: string };
        Update: Partial<Database['public']['Tables']['plan_words']['Insert']>;
        Relationships: [];
      };
      words: {
        Row: {
          id: string;
          foreign_lang: string;
          translation: string;
          transcription: string | null;
          etymology: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          foreign_lang: string;
          translation: string;
          transcription?: string | null;
          etymology?: string | null;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['words']['Insert']>;
        Relationships: [];
      };
      word_content: {
        Row: {
          word_id: string;
          mnemonics: string | null;
          tags: string[];
          region: string | null;
          source: string | null;
        };
        Insert: {
          word_id: string;
          mnemonics?: string | null;
          tags?: string[];
          region?: string | null;
          source?: string | null;
        };
        Update: Partial<Database['public']['Tables']['word_content']['Insert']>;
        Relationships: [];
      };
      confusable_groups: {
        Row: { id: string; word_ids: string[] };
        Insert: { id?: string; word_ids: string[] };
        Update: Partial<Database['public']['Tables']['confusable_groups']['Insert']>;
        Relationships: [];
      };
      example_sentences: {
        Row: {
          id: string;
          word_id: string;
          sentence: string;
          blank_position: number | null;
          source: string | null;
          region: string | null;
        };
        Insert: {
          id?: string;
          word_id: string;
          sentence: string;
          blank_position?: number | null;
          source?: string | null;
          region?: string | null;
        };
        Update: Partial<Database['public']['Tables']['example_sentences']['Insert']>;
        Relationships: [];
      };
      synonym_sets: {
        Row: { id: string; word_ids: string[]; sentences: string[] };
        Insert: { id?: string; word_ids: string[]; sentences?: string[] };
        Update: Partial<Database['public']['Tables']['synonym_sets']['Insert']>;
        Relationships: [];
      };
      user_words: {
        Row: { user_id: string; word_id: string; ignored: boolean };
        Insert: { user_id: string; word_id: string; ignored?: boolean };
        Update: Partial<Database['public']['Tables']['user_words']['Insert']>;
        Relationships: [];
      };
      progress: {
        Row: {
          student_id: string;
          word_id: string;
          interval: number;
          ease_factor: number;
          next_review_at: string;
          correct_count: number;
          wrong_count: number;
          last_result: 'correct' | 'wrong' | null;
        };
        Insert: {
          student_id: string;
          word_id: string;
          interval?: number;
          ease_factor?: number;
          next_review_at?: string;
          correct_count?: number;
          wrong_count?: number;
          last_result?: 'correct' | 'wrong' | null;
        };
        Update: Partial<Database['public']['Tables']['progress']['Insert']>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      join_room: {
        Args: { p_invite_code: string };
        Returns: Json;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
