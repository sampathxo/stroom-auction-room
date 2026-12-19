export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          email: string;
          display_name: string | null;
          role: 'admin' | 'viewer';
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          display_name?: string | null;
          role?: 'admin' | 'viewer';
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          display_name?: string | null;
          role?: 'admin' | 'viewer';
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      teams: {
        Row: {
          team_id: string;
          team_order: number;
          team_name: string;
          short_code: string;
          city: string;
          tagline: string;
          primary_color: string;
          secondary_color: string;
          logo_path: string;
          fallback_logo_path: string;
          initial_purse_in_rupees: number;
          remaining_purse_in_rupees: number;
          players_count: number;
          overseas_players_count: number;
          role_counts: Json;
          max_squad_size: number;
          max_overseas: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          team_id: string;
          team_order: number;
          team_name: string;
          short_code: string;
          city: string;
          tagline?: string;
          primary_color: string;
          secondary_color: string;
          logo_path: string;
          fallback_logo_path: string;
          initial_purse_in_rupees?: number;
          remaining_purse_in_rupees?: number;
          players_count?: number;
          overseas_players_count?: number;
          role_counts?: Json;
          max_squad_size?: number;
          max_overseas?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['teams']['Insert']>;
        Relationships: [];
      };
      auction_sets: {
        Row: {
          set_id: string;
          code: string;
          name: string;
          subtitle: string;
          tier: 'Capped' | 'Uncapped';
          set_order: number;
          total_players: number;
          ind_count: number;
          os_count: number;
          avg_points: number;
          status: 'pending' | 'active' | 'completed';
          created_at: string;
          updated_at: string;
        };
        Insert: {
          set_id: string;
          code: string;
          name: string;
          subtitle?: string;
          tier: 'Capped' | 'Uncapped';
          set_order: number;
          total_players: number;
          ind_count?: number;
          os_count?: number;
          avg_points: number;
          status?: 'pending' | 'active' | 'completed';
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['auction_sets']['Insert']>;
        Relationships: [];
      };
      players: {
        Row: {
          player_id: string;
          name: string;
          points: number;
          role: 'Batsman' | 'Bowler' | 'All-Rounder' | 'Wicketkeeper';
          country: string;
          nationality_type: 'Indian' | 'Overseas';
          base_price_in_rupees: number;
          base_price_display: string;
          set_id: string;
          set_order: number;
          set_name: string;
          tier: 'Capped' | 'Uncapped';
          global_index: number;
          matches: number;
          span: string;
          is_pinned_deccan_legend: boolean;
          status: 'available' | 'live' | 'sold' | 'unsold' | 'withdrawn';
          sold_team_id: string | null;
          sold_team_code: string | null;
          sold_price_in_rupees: number | null;
          sold_at: string | null;
          sold_by_uid: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          player_id: string;
          name: string;
          points: number;
          role: 'Batsman' | 'Bowler' | 'All-Rounder' | 'Wicketkeeper';
          country: string;
          nationality_type: 'Indian' | 'Overseas';
          base_price_in_rupees: number;
          base_price_display: string;
          set_id: string;
          set_order: number;
          set_name: string;
          tier: 'Capped' | 'Uncapped';
          global_index: number;
          matches?: number;
          span?: string;
          is_pinned_deccan_legend?: boolean;
          status?: 'available' | 'live' | 'sold' | 'unsold' | 'withdrawn';
          sold_team_id?: string | null;
          sold_team_code?: string | null;
          sold_price_in_rupees?: number | null;
          sold_at?: string | null;
          sold_by_uid?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['players']['Insert']>;
        Relationships: [];
      };
      squads: {
        Row: {
          id: string;
          team_id: string;
          player_id: string;
          player_name: string;
          role: 'Batsman' | 'Bowler' | 'All-Rounder' | 'Wicketkeeper';
          country: string;
          nationality_type: 'Indian' | 'Overseas';
          points: number;
          set_id: string;
          sold_price_in_rupees: number;
          sold_at: string;
          sold_by_uid: string | null;
        };
        Insert: {
          id?: string;
          team_id: string;
          player_id: string;
          player_name: string;
          role: 'Batsman' | 'Bowler' | 'All-Rounder' | 'Wicketkeeper';
          country: string;
          nationality_type: 'Indian' | 'Overseas';
          points: number;
          set_id: string;
          sold_price_in_rupees: number;
          sold_at?: string;
          sold_by_uid?: string | null;
        };
        Update: Partial<Database['public']['Tables']['squads']['Insert']>;
        Relationships: [];
      };
      auction_history: {
        Row: {
          id: string;
          player_id: string;
          player_name: string;
          set_id: string;
          team_id: string | null;
          team_code: string | null;
          amount_in_rupees: number;
          type:
            | 'opening'
            | 'increment'
            | 'hammer_sold'
            | 'hammer_unsold'
            | 'withdrawn'
            | 'sale_reversed'
            | 'set_started'
            | 'set_reopened'
            | 'auction_paused'
            | 'auction_resumed'
            | 'undo';
          note: string | null;
          created_by_uid: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          player_id: string;
          player_name: string;
          set_id: string;
          team_id?: string | null;
          team_code?: string | null;
          amount_in_rupees?: number;
          type: Database['public']['Tables']['auction_history']['Row']['type'];
          note?: string | null;
          created_by_uid: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['auction_history']['Insert']>;
        Relationships: [];
      };
      auction_settings: {
        Row: {
          id: string;
          current_set_id: string | null;
          current_player_id: string | null;
          auction_status: 'idle' | 'live' | 'paused' | 'sold' | 'unsold' | 'completed';
          auction_started_at: string | null;
          last_updated_at: string;
          current_bid_in_rupees: number;
          current_leading_team_id: string | null;
          current_leading_team_code: string | null;
          bid_count: number;
          announcement: string;
          round_name: string;
          updated_by_uid: string | null;
        };
        Insert: {
          id?: string;
          current_set_id?: string | null;
          current_player_id?: string | null;
          auction_status?: 'idle' | 'live' | 'paused' | 'sold' | 'unsold' | 'completed';
          auction_started_at?: string | null;
          last_updated_at?: string;
          current_bid_in_rupees?: number;
          current_leading_team_id?: string | null;
          current_leading_team_code?: string | null;
          bid_count?: number;
          announcement?: string;
          round_name?: string;
          updated_by_uid?: string | null;
        };
        Update: Partial<Database['public']['Tables']['auction_settings']['Insert']>;
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          action:
            | 'SALE_CONFIRMED'
            | 'SALE_REVERSED'
            | 'PLAYER_UNSOLD'
            | 'PLAYER_WITHDRAWN'
            | 'SET_STARTED'
            | 'SET_ADVANCED'
            | 'SET_REOPENED'
            | 'AUCTION_PAUSED'
            | 'AUCTION_RESUMED'
            | 'DATABASE_IMPORTED'
            | 'PURSES_RECONCILED'
            | 'UNSOLD_REOPENED'
            | 'PLAYER_UPDATED'
            | 'SETTINGS_UPDATED';
          actor_uid: string;
          actor_email: string | null;
          target_id: string;
          summary: string;
          details: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          action: Database['public']['Tables']['audit_logs']['Row']['action'];
          actor_uid: string;
          actor_email?: string | null;
          target_id: string;
          summary: string;
          details?: Json;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['audit_logs']['Insert']>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      confirm_player_sale: {
        Args: {
          p_player_id: string;
          p_team_id: string;
          p_sold_price_in_rupees: number;
        };
        Returns: Json;
      };
      reverse_player_sale: {
        Args: {
          p_player_id: string;
          p_reason: string;
        };
        Returns: Json;
      };
      activate_auction_set: {
        Args: { p_set_id: string };
        Returns: Json;
      };
      advance_to_next_set: {
        Args: { p_current_set_id: string };
        Returns: Json;
      };
      reopen_completed_set: {
        Args: { p_set_id: string; p_reason: string };
        Returns: Json;
      };
      bring_player_to_stage: {
        Args: { p_player_id: string };
        Returns: Json;
      };
      place_live_bid: {
        Args: { p_team_id: string; p_bid_amount_in_rupees: number };
        Returns: Json;
      };
      undo_last_bid: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      hammer_sold: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      hammer_unsold: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      mark_player_unsold: {
        Args: { p_player_id: string };
        Returns: Json;
      };
      mark_player_withdrawn: {
        Args: { p_player_id: string };
        Returns: Json;
      };
      toggle_pause_auction: {
        Args: { p_pause: boolean };
        Returns: Json;
      };
      update_auction_announcement: {
        Args: { p_announcement: string; p_round_name: string };
        Returns: Json;
      };
      clear_stage_to_idle: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      reopen_unsold_players: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      reconcile_all_team_totals: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
