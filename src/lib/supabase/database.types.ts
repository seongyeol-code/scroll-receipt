/**
 * Supabase public 스키마 타입.
 *
 * `supabase gen types typescript` 로 생성한 것이 아니라 손으로 작성했다.
 * 이유는 생성된 타입보다 **더 좁게** 잡을 수 있기 때문이다:
 *
 *  1. `videos.emotion_tone` 은 DB 의 CHECK 제약과 동일한 7개 리터럴 유니온이다.
 *     생성 타입은 `string | null` 이라, LLM 이 허용값 밖의 문자열을 뱉으면
 *     런타임에 배치 INSERT 전체가 터진다. 유니온으로 잡으면 컴파일 타임에 걸린다.
 *  2. `view_events.source` 도 같은 이유로 3개 리터럴 유니온.
 *  3. `videos.is_short` 는 GENERATED 컬럼이라 Insert/Update 에서 제외했다.
 *     타입 시스템이 "직접 INSERT 하지 마" 규칙을 강제한다.
 *
 * 스키마를 바꾸면 이 파일도 같이 고쳐야 한다. 마이그레이션은 docs/migrations/ 참조.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

/** videos.emotion_tone CHECK 제약과 동일 */
export type EmotionToneValue =
  | 'informational'
  | 'stimulating'
  | 'humor'
  | 'healing'
  | 'anger'
  | 'sad'
  | 'inspiring';

/** view_events.source 허용값 */
export type ViewEventSource = 'takeout' | 'quick_preview' | 'extension';

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          avatar_url: string | null;
          /** categories.slug 배열 */
          interests: string[];
          /** null = 온보딩 미완료 */
          onboarded_at: string | null;
          created_at: string;
          updated_at: string;
        };
        // auth.users 트리거가 자동 INSERT 한다. 애플리케이션에서 직접 넣지 않는다.
        Insert: {
          id: string;
          display_name?: string | null;
          avatar_url?: string | null;
          interests?: string[];
          onboarded_at?: string | null;
        };
        Update: {
          display_name?: string | null;
          avatar_url?: string | null;
          interests?: string[];
          onboarded_at?: string | null;
        };
        Relationships: [];
      };

      categories: {
        Row: {
          id: number;
          slug: string;
          name_ko: string;
          emoji: string | null;
          sort_order: number;
        };
        // 시드 데이터. 애플리케이션에서 쓰기 금지 (RLS 도 막고 있음).
        Insert: never;
        Update: never;
        Relationships: [];
      };

      videos: {
        Row: {
          /** YouTube video ID */
          id: string;
          title: string;
          channel_id: string | null;
          channel_name: string | null;
          duration_seconds: number | null;
          /** GENERATED (duration_seconds <= 60). duration 미상이면 null */
          is_short: boolean | null;
          description: string | null;
          published_at: string | null;
          category_id: number | null;
          emotion_tone: EmotionToneValue | null;
          llm_summary: string | null;
          llm_analysis: Json | null;
          /** null = 아직 LLM 분석 안 됨 */
          analyzed_at: string | null;
        };
        Insert: {
          id: string;
          title: string;
          channel_id?: string | null;
          channel_name?: string | null;
          duration_seconds?: number | null;
          // is_short 는 GENERATED — 넣을 수 없다
          description?: string | null;
          published_at?: string | null;
          category_id?: number | null;
          emotion_tone?: EmotionToneValue | null;
          llm_summary?: string | null;
          llm_analysis?: Json | null;
          analyzed_at?: string | null;
        };
        Update: {
          title?: string;
          channel_id?: string | null;
          channel_name?: string | null;
          duration_seconds?: number | null;
          description?: string | null;
          published_at?: string | null;
          category_id?: number | null;
          emotion_tone?: EmotionToneValue | null;
          llm_summary?: string | null;
          llm_analysis?: Json | null;
          analyzed_at?: string | null;
        };
        Relationships: [];
      };

      view_events: {
        Row: {
          id: number;
          user_id: string;
          video_id: string;
          watched_at: string;
          source: ViewEventSource;
        };
        Insert: {
          user_id: string;
          video_id: string;
          watched_at: string;
          source?: ViewEventSource;
        };
        // UPDATE 정책이 없다 (RLS 상 금지)
        Update: never;
        Relationships: [];
      };

      receipts: {
        Row: {
          id: number;
          user_id: string;
          /** YYYY-MM-DD */
          receipt_date: string;
          /** ReceiptStats (docs/contracts/receipt-stats.md) */
          stats: Json;
        };
        Insert: {
          user_id: string;
          receipt_date: string;
          stats: Json;
        };
        Update: {
          stats?: Json;
        };
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: Record<never, never>;
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
}

/** 편의 별칭 */
export type Tables<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Row'];
export type TablesInsert<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Insert'];
export type TablesUpdate<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Update'];
