export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '12.2.3 (519615d)';
  };
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      book_registration_requests: {
        Row: {
          user_id: string;
          request_id: string;
          payload: Json;
          book_id: string;
          user_book_id: string;
          created_at: string;
        };
        Insert: {
          user_id: string;
          request_id: string;
          payload: Json;
          book_id: string;
          user_book_id: string;
          created_at?: string;
        };
        Update: {
          user_id?: string;
          request_id?: string;
          payload?: Json;
          book_id?: string;
          user_book_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      books: {
        Row: {
          author: string | null;
          cover_url: string | null;
          id: string;
          isbn: string | null;
          title: string;
          total_pages: number | null;
        };
        Insert: {
          author?: string | null;
          cover_url?: string | null;
          id?: string;
          isbn?: string | null;
          title: string;
          total_pages?: number | null;
        };
        Update: {
          author?: string | null;
          cover_url?: string | null;
          id?: string;
          isbn?: string | null;
          title?: string;
          total_pages?: number | null;
        };
        Relationships: [];
      };
      comments: {
        Row: {
          content: string;
          created_at: string;
          entry_id: string;
          id: string;
          parent_id: string | null;
          user_id: string;
        };
        Insert: {
          content: string;
          created_at?: string;
          entry_id: string;
          id?: string;
          parent_id?: string | null;
          user_id: string;
        };
        Update: {
          content?: string;
          created_at?: string;
          entry_id?: string;
          id?: string;
          parent_id?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'comments_entry_id_fkey';
            columns: ['entry_id'];
            isOneToOne: false;
            referencedRelation: 'entries';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'comments_parent_id_fkey';
            columns: ['parent_id'];
            isOneToOne: false;
            referencedRelation: 'comments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'comments_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      monthly_excerpts: {
        Row: {
          id: string;
          user_id: string;
          month: string;
          is_shared: boolean;
          first_shared_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          month: string;
          is_shared?: boolean;
          first_shared_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          month?: string;
          is_shared?: boolean;
          first_shared_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'monthly_excerpts_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      monthly_excerpt_items: {
        Row: { excerpt_id: string; entry_id: string; position: number };
        Insert: { excerpt_id: string; entry_id: string; position: number };
        Update: { excerpt_id?: string; entry_id?: string; position?: number };
        Relationships: [
          {
            foreignKeyName: 'monthly_excerpt_items_excerpt_id_fkey';
            columns: ['excerpt_id'];
            isOneToOne: false;
            referencedRelation: 'monthly_excerpts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'monthly_excerpt_items_entry_id_fkey';
            columns: ['entry_id'];
            isOneToOne: false;
            referencedRelation: 'entries';
            referencedColumns: ['id'];
          },
        ];
      };
      book_sentence_picks: {
        Row: { user_book_id: string; user_id: string; entry_id: string; created_at: string };
        Insert: { user_book_id: string; user_id: string; entry_id: string; created_at?: string };
        Update: { user_book_id?: string; user_id?: string; entry_id?: string; created_at?: string };
        Relationships: [
          {
            foreignKeyName: 'book_sentence_picks_user_book_id_fkey';
            columns: ['user_book_id'];
            isOneToOne: true;
            referencedRelation: 'user_books';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'book_sentence_picks_entry_id_fkey';
            columns: ['entry_id'];
            isOneToOne: false;
            referencedRelation: 'entries';
            referencedColumns: ['id'];
          },
        ];
      };
      book_closings: {
        Row: {
          user_book_id: string;
          user_id: string;
          body: string;
          is_private: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_book_id: string;
          user_id: string;
          body: string;
          is_private?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          user_book_id?: string;
          user_id?: string;
          body?: string;
          is_private?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'book_closings_user_book_id_fkey';
            columns: ['user_book_id'];
            isOneToOne: true;
            referencedRelation: 'user_books';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'book_closings_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      monthly_sentence_picks: {
        Row: { user_id: string; month: string; entry_id: string; created_at: string };
        Insert: { user_id: string; month: string; entry_id: string; created_at?: string };
        Update: { user_id?: string; month?: string; entry_id?: string; created_at?: string };
        Relationships: [
          {
            foreignKeyName: 'monthly_sentence_picks_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'monthly_sentence_picks_entry_id_fkey';
            columns: ['entry_id'];
            isOneToOne: false;
            referencedRelation: 'entries';
            referencedColumns: ['id'];
          },
        ];
      };
      monthly_sentence_settings: {
        Row: { user_id: string; rule: string };
        Insert: { user_id: string; rule: string };
        Update: { user_id?: string; rule?: string };
        Relationships: [
          {
            foreignKeyName: 'monthly_sentence_settings_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      monthly_excerpt_likes: {
        Row: { user_id: string; excerpt_id: string; created_at: string };
        Insert: { user_id: string; excerpt_id: string; created_at?: string };
        Update: { user_id?: string; excerpt_id?: string; created_at?: string };
        Relationships: [
          {
            foreignKeyName: 'monthly_excerpt_likes_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'monthly_excerpt_likes_excerpt_id_fkey';
            columns: ['excerpt_id'];
            isOneToOne: false;
            referencedRelation: 'monthly_excerpts';
            referencedColumns: ['id'];
          },
        ];
      };
      monthly_excerpt_comments: {
        Row: {
          id: string;
          excerpt_id: string;
          user_id: string;
          content: string;
          parent_id: string | null;
          client_comment_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          excerpt_id: string;
          user_id: string;
          content: string;
          parent_id?: string | null;
          client_comment_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          excerpt_id?: string;
          user_id?: string;
          content?: string;
          parent_id?: string | null;
          client_comment_id?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'monthly_excerpt_comments_excerpt_id_fkey';
            columns: ['excerpt_id'];
            isOneToOne: false;
            referencedRelation: 'monthly_excerpts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'monthly_excerpt_comments_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'monthly_excerpt_comments_parent_id_excerpt_id_fkey';
            columns: ['parent_id', 'excerpt_id'];
            isOneToOne: false;
            referencedRelation: 'monthly_excerpt_comments';
            referencedColumns: ['id', 'excerpt_id'];
          },
        ];
      };
      entry_reflections: {
        Row: {
          id: string;
          entry_id: string;
          user_id: string;
          body: string;
          is_private: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: { id: string; entry_id: string; body: string; is_private?: boolean };
        Update: { body?: string; is_private?: boolean };
        Relationships: [
          {
            foreignKeyName: 'entry_reflections_entry_id_fkey';
            columns: ['entry_id'];
            isOneToOne: false;
            referencedRelation: 'entries';
            referencedColumns: ['id'];
          },
        ];
      };
      entries: {
        Row: {
          created_at: string | null;
          date: string;
          from_page: number | null;
          id: string;
          is_private: boolean;
          note: string | null;
          quote: string | null;
          to_page: number | null;
          user_book_id: string;
        };
        Insert: {
          created_at?: string | null;
          date: string;
          from_page?: number | null;
          id?: string;
          is_private?: boolean;
          note?: string | null;
          quote?: string | null;
          to_page?: number | null;
          user_book_id: string;
        };
        Update: {
          created_at?: string | null;
          date?: string;
          from_page?: number | null;
          id?: string;
          is_private?: boolean;
          note?: string | null;
          quote?: string | null;
          to_page?: number | null;
          user_book_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'fk_user_book_id';
            columns: ['user_book_id'];
            isOneToOne: false;
            referencedRelation: 'user_books';
            referencedColumns: ['id'];
          },
        ];
      };
      friends: {
        Row: {
          accepted_at: string | null;
          friend_id: string;
          id: string;
          requested_at: string | null;
          status: string;
          user_id: string;
        };
        Insert: {
          accepted_at?: string | null;
          friend_id: string;
          id?: string;
          requested_at?: string | null;
          status: string;
          user_id: string;
        };
        Update: {
          accepted_at?: string | null;
          friend_id?: string;
          id?: string;
          requested_at?: string | null;
          status?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'friends_friend_id_fkey';
            columns: ['friend_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'friends_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      likes: {
        Row: {
          created_at: string | null;
          entry_id: string;
          id: string;
          user_id: string;
        };
        Insert: {
          created_at?: string | null;
          entry_id: string;
          id?: string;
          user_id: string;
        };
        Update: {
          created_at?: string | null;
          entry_id?: string;
          id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'fk_likes_entry_id';
            columns: ['entry_id'];
            isOneToOne: false;
            referencedRelation: 'entries';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'fk_likes_user_id';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      notifications: {
        Row: {
          actor_id: string;
          comment_id: string | null;
          created_at: string;
          debate_answer_id: string | null;
          debate_id: string | null;
          entry_id: string | null;
          friendship_id: string | null;
          id: string;
          monthly_excerpt_comment_id: string | null;
          monthly_excerpt_id: string | null;
          read_at: string | null;
          type: string;
          user_id: string;
        };
        Insert: {
          actor_id: string;
          comment_id?: string | null;
          created_at?: string;
          debate_answer_id?: string | null;
          debate_id?: string | null;
          entry_id?: string | null;
          friendship_id?: string | null;
          id?: string;
          monthly_excerpt_comment_id?: string | null;
          monthly_excerpt_id?: string | null;
          read_at?: string | null;
          type: string;
          user_id: string;
        };
        Update: {
          actor_id?: string;
          comment_id?: string | null;
          created_at?: string;
          debate_answer_id?: string | null;
          debate_id?: string | null;
          entry_id?: string | null;
          friendship_id?: string | null;
          id?: string;
          monthly_excerpt_comment_id?: string | null;
          monthly_excerpt_id?: string | null;
          read_at?: string | null;
          type?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notifications_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_actor_id_fkey';
            columns: ['actor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_entry_id_fkey';
            columns: ['entry_id'];
            isOneToOne: false;
            referencedRelation: 'entries';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_comment_id_fkey';
            columns: ['comment_id'];
            isOneToOne: false;
            referencedRelation: 'comments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_friendship_id_fkey';
            columns: ['friendship_id'];
            isOneToOne: false;
            referencedRelation: 'friends';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_monthly_excerpt_id_fkey';
            columns: ['monthly_excerpt_id'];
            isOneToOne: false;
            referencedRelation: 'monthly_excerpts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_monthly_excerpt_comment_id_fkey';
            columns: ['monthly_excerpt_comment_id'];
            isOneToOne: false;
            referencedRelation: 'monthly_excerpt_comments';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          bio: string | null;
          bookmark_user_book_id: string | null;
          created_at: string | null;
          featured_entry_id: string | null;
          id: string;
          name: string;
          nickname: string;
          profile_image: string | null;
          tag: string;
        };
        Insert: {
          bio?: string | null;
          bookmark_user_book_id?: string | null;
          created_at?: string | null;
          featured_entry_id?: string | null;
          id: string;
          name: string;
          nickname: string;
          profile_image?: string | null;
          tag: string;
        };
        Update: {
          bio?: string | null;
          bookmark_user_book_id?: string | null;
          created_at?: string | null;
          featured_entry_id?: string | null;
          id?: string;
          name?: string;
          nickname?: string;
          profile_image?: string | null;
          tag?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'profiles_bookmark_user_book_id_fkey';
            columns: ['bookmark_user_book_id'];
            isOneToOne: false;
            referencedRelation: 'user_books';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'profiles_featured_entry_id_fkey';
            columns: ['featured_entry_id'];
            isOneToOne: false;
            referencedRelation: 'entries';
            referencedColumns: ['id'];
          },
        ];
      };
      user_books: {
        Row: {
          book_id: string;
          created_at: string | null;
          finished_at: string | null;
          id: string;
          is_finished: boolean | null;
          last_read_page: number | null;
          progress: number | null;
          started_at: string | null;
          user_id: string;
        };
        Insert: {
          book_id: string;
          created_at?: string | null;
          finished_at?: string | null;
          id?: string;
          is_finished?: boolean | null;
          last_read_page?: number | null;
          progress?: number | null;
          started_at?: string | null;
          user_id: string;
        };
        Update: {
          book_id?: string;
          created_at?: string | null;
          finished_at?: string | null;
          id?: string;
          is_finished?: boolean | null;
          last_read_page?: number | null;
          progress?: number | null;
          started_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_books_book_id_fkey';
            columns: ['book_id'];
            isOneToOne: false;
            referencedRelation: 'books';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      // 문장 토론(20261117090000). 테이블은 RPC로만 다루므로 함수만 적는다.
      can_see_debate_notification: {
        Args: { p_debate_id: string; p_answer_id: string };
        Returns: boolean;
      };
      can_view_debate: { Args: { p_id: string }; Returns: boolean };
      debate_notification_visible_to: {
        Args: { p_user: string; p_debate_id: string; p_answer_id: string };
        Returns: boolean;
      };
      create_debate: {
        Args: { p_entry_id: string; p_question: string; p_underlines: Json };
        Returns: string;
      };
      update_debate_question: { Args: { p_id: string; p_question: string }; Returns: undefined };
      delete_debate: { Args: { p_id: string }; Returns: undefined };
      count_entry_debates: { Args: { p_entry_id: string }; Returns: number };
      add_debate_answer: {
        Args: {
          p_debate_id: string;
          p_underline: number | null;
          p_stance: string;
          p_body: string;
          p_evidence_entry_id: string | null;
        };
        Returns: string;
      };
      add_debate_reply: { Args: { p_answer_id: string; p_body: string }; Returns: string };
      edit_debate_answer: {
        Args: { p_id: string; p_stance: string | null; p_body: string };
        Returns: undefined;
      };
      delete_debate_answer: { Args: { p_id: string }; Returns: undefined };
      set_debate_move: { Args: { p_answer_id: string; p_on: boolean }; Returns: number };
      set_debate_summary: {
        Args: { p_id: string; p_summary: string; p_answer_ids: string[] };
        Returns: undefined;
      };
      clear_debate_summary: { Args: { p_id: string }; Returns: undefined };
      get_debate: { Args: { p_id: string }; Returns: Json };
      get_debate_answers: {
        Args: {
          p_id: string;
          p_position: number | null;
          p_all_sentence: boolean;
          p_after: number;
          p_limit: number;
        };
        Returns: Json;
      };
      get_debate_replies: { Args: { p_answer_id: string }; Returns: Json };
      get_debate_movers: { Args: { p_answer_id: string }; Returns: Json };
      list_debates: {
        Args: { p_closed: boolean; p_before: string | null; p_limit: number };
        Returns: Json;
      };
      set_debate_answer_hidden: {
        Args: { p_answer_id: string; p_hidden: boolean };
        Returns: undefined;
      };
      report_debate: {
        Args: {
          p_debate_id: string;
          p_answer_id: string | null;
          p_reason: string;
          p_memo: string | null;
        };
        Returns: undefined;
      };
      mutate_entry_with_reflection_ack: {
        Args: {
          p_entry_id: string;
          p_patch?: Json;
          p_delete?: boolean;
          p_reflection_count?: number | null;
        };
        Returns: Json;
      };
      entry_reflections_enabled: { Args: Record<PropertyKey, never>; Returns: boolean };
      get_entry_reflection_summaries: {
        Args: { p_entry_ids: string[] };
        Returns: { entry_id: string; total: number; latest: Json }[];
      };
      register_book_idempotently: {
        Args: {
          p_request_id: string;
          p_title: string;
          p_author: string;
          p_total_pages?: number | null;
          p_isbn?: string | null;
          p_cover_url?: string | null;
        };
        Returns: Json;
      };
      search_library: {
        Args: {
          p_query: string;
          p_kind: string;
          p_book_id?: string;
          p_from?: string;
          p_to?: string;
          p_cursor?: Json;
        };
        Returns: Json;
      };
      reading_rhythm: {
        Args: { p_since: string };
        Returns: { month: string; day: number; slot: number; count: number }[];
      };
      get_entry_months: {
        Args: Record<string, never>;
        Returns: { month: string; entry_count: number; closing_count: number }[];
      };
      save_monthly_excerpt: {
        Args: { p_month: string; p_entry_ids: string[]; p_is_shared: boolean };
        Returns: string;
      };
      set_monthly_excerpt_shared: {
        Args: { p_id: string; p_is_shared: boolean };
        Returns: undefined;
      };
      get_my_monthly_excerpt: { Args: { p_month: string }; Returns: Json };
      get_monthly_sentences: {
        Args: { p_owner: string; p_before?: string; p_limit?: number };
        Returns: Json;
      };
      get_monthly_sentence_candidates: {
        Args: { p_month: string; p_offset?: number; p_limit?: number };
        Returns: Json;
      };
      set_monthly_sentence: {
        Args: { p_month: string; p_entry_id: string | null };
        Returns: Json;
      };
      set_monthly_sentence_rule: { Args: { p_rule: string }; Returns: undefined };
      get_book_sentence: { Args: { p_user_book_id: string }; Returns: Json };
      set_book_sentence: {
        Args: { p_user_book_id: string; p_entry_id: string | null };
        Returns: Json;
      };
      get_book_closing: { Args: { p_user_book_id: string }; Returns: Json };
      save_book_closing: {
        Args: {
          p_user_book_id: string;
          p_body: string;
          p_is_private: boolean;
          p_known_updated_at: string | null;
        };
        Returns: Json;
      };
      delete_book_closing: {
        Args: { p_user_book_id: string; p_known_updated_at: string | null };
        Returns: Json;
      };
      get_diary_years: { Args: Record<PropertyKey, never>; Returns: Json };
      get_diary_year: { Args: { p_year: number }; Returns: Json };
      get_diary_shelf: { Args: Record<PropertyKey, never>; Returns: Json };
      begin_photo_text_read: { Args: { p_version: number }; Returns: string };
      photo_text_consented: { Args: { p_version: number }; Returns: boolean };
      set_photo_text_consent: { Args: { p_version: number }; Returns: undefined };
      withdraw_photo_text_consent: { Args: Record<PropertyKey, never>; Returns: undefined };
      get_monthly_excerpt_candidates: {
        Args: { p_month: string; p_user_book_id?: string; p_page?: number; p_limit?: number };
        Returns: Json;
      };
      get_monthly_excerpt_month_books: {
        Args: { p_month: string };
        Returns: { user_book_id: string; title: string; quote_count: number }[];
      };
      get_my_monthly_excerpt_years: {
        Args: Record<string, never>;
        Returns: { year: number; excerpt_count: number; has_unmade: boolean }[];
      };
      get_my_monthly_excerpt_year: { Args: { p_year: number }; Returns: Json };
      get_monthly_excerpt_prompt: { Args: { p_today: string }; Returns: Json };
      can_view_monthly_excerpt: { Args: { p_id: string }; Returns: boolean };
      get_friend_monthly_excerpt: { Args: { p_owner: string; p_month: string }; Returns: Json };
      get_friend_monthly_excerpt_years: {
        Args: { p_owner: string };
        Returns: { year: number; excerpt_count: number }[];
      };
      get_friend_monthly_excerpt_year: {
        Args: { p_owner: string; p_year: number };
        Returns: Json;
      };
      notify_debate_event: { Args: { p_type: string; p_target: string }; Returns: undefined };
      notify_monthly_excerpt_event: {
        Args: { p_excerpt_id: string; p_type: string; p_comment_id?: string };
        Returns: undefined;
      };
      retract_debate_notification: {
        Args: { p_type: string; p_target: string };
        Returns: undefined;
      };
      retract_monthly_excerpt_like_notification: {
        Args: { p_excerpt_id: string };
        Returns: undefined;
      };
      get_monthly_excerpt_reactions: { Args: { p_id: string }; Returns: Json };
      get_books_page: { Args: Record<string, never>; Returns: Json };
      get_profile_retrospect: {
        Args: { p_user_id: string; p_today: string; p_public_only?: boolean };
        Returns: Json;
      };
      get_featured_bookmark: {
        Args: { p_user_book_id: string; p_owner_id: string; p_public_only?: boolean };
        Returns: Json;
      };
      get_dashboard_core: { Args: { p_today: string }; Returns: Json };
      get_reading_stats: { Args: { p_user_id: string }; Returns: Json };
      get_book_reading_stats: { Args: Record<string, never>; Returns: Json };
      get_social_feed: { Args: { p_page?: number; p_limit?: number }; Returns: Json };
      get_social_feed_items: { Args: { p_page?: number; p_limit?: number }; Returns: Json };
      get_monthly_recap: { Args: { p_today: string }; Returns: Json };
      get_recall_entry: { Args: { p_today: string }; Returns: Json };
      enable_entry_share: {
        Args: { p_entry_id: string };
        Returns: boolean;
      };
      update_user_book_progress: {
        Args: { p_book_id: string; p_user_id: string };
        Returns: undefined;
      };
      notify_entry_event: {
        Args: { p_entry_id: string; p_type: string; p_comment_id?: string };
        Returns: undefined;
      };
      notify_friend_event: {
        Args: { p_recipient: string; p_type: string };
        Returns: undefined;
      };
      retract_like_notification: {
        Args: { p_entry_id: string };
        Returns: undefined;
      };
    };
    Enums: {
      status: 'accepted' | 'pending';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema['Enums']
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      status: ['accepted', 'pending'],
    },
  },
} as const;
