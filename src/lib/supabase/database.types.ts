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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      app_notifications: {
        Row: {
          created_at: string
          dedupe_key: string
          id: string
          payload: NonNullable<Json>
          profile_id: string
          read_at: string | null
          template: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dedupe_key: string
          id?: string
          payload?: NonNullable<Json>
          profile_id: string
          read_at?: string | null
          template: string
        }
        Update: {
          created_at?: string
          dedupe_key?: string
          id?: string
          payload?: NonNullable<Json>
          profile_id?: string
          read_at?: string | null
          template?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_notifications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          after: Json | null
          before: Json | null
          created_at: string
          entity: string
          entity_id: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: string
          updated_at?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      authorised_contacts: {
        Row: {
          accepted_at: string | null
          can_manage_bookings: boolean
          can_view_updates: boolean
          care_recipient_id: string
          contact_profile_id: string | null
          created_at: string
          family_profile_id: string
          id: string
          invite_email: string | null
          invite_phone: string | null
          revoked_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          can_manage_bookings?: boolean
          can_view_updates?: boolean
          care_recipient_id: string
          contact_profile_id?: string | null
          created_at?: string
          family_profile_id: string
          id?: string
          invite_email?: string | null
          invite_phone?: string | null
          revoked_at?: string | null
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          can_manage_bookings?: boolean
          can_view_updates?: boolean
          care_recipient_id?: string
          contact_profile_id?: string | null
          created_at?: string
          family_profile_id?: string
          id?: string
          invite_email?: string | null
          invite_phone?: string | null
          revoked_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "authorised_contacts_care_recipient_id_fkey"
            columns: ["care_recipient_id"]
            isOneToOne: false
            referencedRelation: "care_recipients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "authorised_contacts_contact_profile_id_fkey"
            columns: ["contact_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "authorised_contacts_family_profile_id_fkey"
            columns: ["family_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      availability: {
        Row: {
          caregiver_id: string
          created_at: string
          end_time: string
          id: string
          start_time: string
          updated_at: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          caregiver_id: string
          created_at?: string
          end_time: string
          id?: string
          start_time: string
          updated_at?: string
          weekday: number
        }
        Update: {
          caregiver_id?: string
          created_at?: string
          end_time?: string
          id?: string
          start_time?: string
          updated_at?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "availability_caregiver_id_fkey"
            columns: ["caregiver_id"]
            isOneToOne: false
            referencedRelation: "caregivers"
            referencedColumns: ["id"]
          },
        ]
      }
      availability_blocks: {
        Row: {
          caregiver_id: string
          created_at: string
          ends_on: string
          id: string
          reason: string
          starts_on: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          caregiver_id: string
          created_at?: string
          ends_on: string
          id?: string
          reason?: string
          starts_on: string
          updated_at?: string
        }
        Update: {
          caregiver_id?: string
          created_at?: string
          ends_on?: string
          id?: string
          reason?: string
          starts_on?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "availability_blocks_caregiver_id_fkey"
            columns: ["caregiver_id"]
            isOneToOne: false
            referencedRelation: "caregivers"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_posts: {
        Row: {
          author_profile_id: string | null
          content: NonNullable<Json>
          cover_alt: string
          cover_path: string | null
          created_at: string
          excerpt: string
          id: string
          published_at: string | null
          reading_minutes: number
          seo_description: string
          seo_title: string
          slug: string
          status: Database["public"]["Enums"]["blog_post_status"]
          tags: string[]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_profile_id?: string | null
          content?: NonNullable<Json>
          cover_alt?: string
          cover_path?: string | null
          created_at?: string
          excerpt?: string
          id?: string
          published_at?: string | null
          reading_minutes?: number
          seo_description?: string
          seo_title?: string
          slug: string
          status?: Database["public"]["Enums"]["blog_post_status"]
          tags?: string[]
          title?: string
          updated_at?: string
        }
        Update: {
          author_profile_id?: string | null
          content?: NonNullable<Json>
          cover_alt?: string
          cover_path?: string | null
          created_at?: string
          excerpt?: string
          id?: string
          published_at?: string | null
          reading_minutes?: number
          seo_description?: string
          seo_title?: string
          slug?: string
          status?: Database["public"]["Enums"]["blog_post_status"]
          tags?: string[]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blog_posts_author_profile_id_fkey"
            columns: ["author_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_requests: {
        Row: {
          area_id: string | null
          care_needs: string[]
          care_recipient_id: string
          contact_method: string
          created_at: string
          duties: string
          end_at: string
          family_profile_id: string
          hours: number
          id: string
          is_diaspora: boolean
          needs_review: boolean
          no_match_reason: string | null
          notes: string
          package_code: string | null
          quote_id: string | null
          quoted_service_kobo: number
          review_note: string
          review_started_at: string | null
          review_started_by: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          schedule_rule: Json | null
          service_code: string
          start_at: string
          status: Database["public"]["Enums"]["request_status"]
          terms_accepted_at: string | null
          updated_at: string
          urgent_override_by: string | null
        }
        ComputedFields: never
        Insert: {
          area_id?: string | null
          care_needs?: string[]
          care_recipient_id: string
          contact_method?: string
          created_at?: string
          duties?: string
          end_at: string
          family_profile_id: string
          hours: number
          id?: string
          is_diaspora?: boolean
          needs_review?: boolean
          no_match_reason?: string | null
          notes?: string
          package_code?: string | null
          quote_id?: string | null
          quoted_service_kobo: number
          review_note?: string
          review_started_at?: string | null
          review_started_by?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          schedule_rule?: Json | null
          service_code: string
          start_at: string
          status?: Database["public"]["Enums"]["request_status"]
          terms_accepted_at?: string | null
          updated_at?: string
          urgent_override_by?: string | null
        }
        Update: {
          area_id?: string | null
          care_needs?: string[]
          care_recipient_id?: string
          contact_method?: string
          created_at?: string
          duties?: string
          end_at?: string
          family_profile_id?: string
          hours?: number
          id?: string
          is_diaspora?: boolean
          needs_review?: boolean
          no_match_reason?: string | null
          notes?: string
          package_code?: string | null
          quote_id?: string | null
          quoted_service_kobo?: number
          review_note?: string
          review_started_at?: string | null
          review_started_by?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          schedule_rule?: Json | null
          service_code?: string
          start_at?: string
          status?: Database["public"]["Enums"]["request_status"]
          terms_accepted_at?: string | null
          updated_at?: string
          urgent_override_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "booking_requests_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "service_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_requests_care_recipient_id_fkey"
            columns: ["care_recipient_id"]
            isOneToOne: false
            referencedRelation: "care_recipients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_requests_family_profile_id_fkey"
            columns: ["family_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_requests_package_code_fkey"
            columns: ["package_code"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "booking_requests_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_requests_review_started_by_fkey"
            columns: ["review_started_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_requests_service_code_fkey"
            columns: ["service_code"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "booking_requests_urgent_override_by_fkey"
            columns: ["urgent_override_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          assessment_credit_kobo: number
          assessment_fee_kobo: number
          cancellation_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          care_recipient_id: string
          caregiver_id: string
          caregiver_net_kobo: number
          caregiver_search_since: string | null
          caregiver_search_urgent_at: string | null
          commission_bps: number
          commission_kobo: number
          completed_at: string | null
          confirmed_at: string | null
          created_at: string
          end_at: string
          family_profile_id: string
          fee_kobo: number
          id: string
          request_id: string
          review_window_ends_at: string | null
          service_kobo: number
          start_at: string
          status: Database["public"]["Enums"]["booking_status"]
          transport_kobo: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assessment_credit_kobo?: number
          assessment_fee_kobo?: number
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          care_recipient_id: string
          caregiver_id: string
          caregiver_net_kobo: number
          caregiver_search_since?: string | null
          caregiver_search_urgent_at?: string | null
          commission_bps: number
          commission_kobo: number
          completed_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          end_at: string
          family_profile_id: string
          fee_kobo: number
          id?: string
          request_id: string
          review_window_ends_at?: string | null
          service_kobo: number
          start_at: string
          status?: Database["public"]["Enums"]["booking_status"]
          transport_kobo?: number
          updated_at?: string
        }
        Update: {
          assessment_credit_kobo?: number
          assessment_fee_kobo?: number
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          care_recipient_id?: string
          caregiver_id?: string
          caregiver_net_kobo?: number
          caregiver_search_since?: string | null
          caregiver_search_urgent_at?: string | null
          commission_bps?: number
          commission_kobo?: number
          completed_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          end_at?: string
          family_profile_id?: string
          fee_kobo?: number
          id?: string
          request_id?: string
          review_window_ends_at?: string | null
          service_kobo?: number
          start_at?: string
          status?: Database["public"]["Enums"]["booking_status"]
          transport_kobo?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_care_recipient_id_fkey"
            columns: ["care_recipient_id"]
            isOneToOne: false
            referencedRelation: "care_recipients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_caregiver_id_fkey"
            columns: ["caregiver_id"]
            isOneToOne: false
            referencedRelation: "caregivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_family_profile_id_fkey"
            columns: ["family_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "booking_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      care_circle_subscriptions: {
        Row: {
          amount_kobo: number
          created_at: string
          family_profile_id: string
          id: string
          notes: string
          period_end: string
          period_start: string
          recorded_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_kobo: number
          created_at?: string
          family_profile_id: string
          id?: string
          notes?: string
          period_end: string
          period_start: string
          recorded_by?: string | null
          updated_at?: string
        }
        Update: {
          amount_kobo?: number
          created_at?: string
          family_profile_id?: string
          id?: string
          notes?: string
          period_end?: string
          period_start?: string
          recorded_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "care_circle_subscriptions_family_profile_id_fkey"
            columns: ["family_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "care_circle_subscriptions_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      care_recipients: {
        Row: {
          address: string
          age_band: Database["public"]["Enums"]["age_band"]
          archived_at: string | null
          area_id: string | null
          consent_basis: Database["public"]["Enums"]["consent_basis"] | null
          consent_by: string | null
          consent_recorded_at: string | null
          consent_wording_version: string | null
          created_at: string
          emergency_contact_name: string
          emergency_contact_phone: string
          family_profile_id: string
          gender: string | null
          health_notes: string
          id: string
          languages: string[]
          lat: number | null
          lng: number | null
          mobility_notes: string
          name: string
          routines: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          age_band: Database["public"]["Enums"]["age_band"]
          archived_at?: string | null
          area_id?: string | null
          consent_basis?: Database["public"]["Enums"]["consent_basis"] | null
          consent_by?: string | null
          consent_recorded_at?: string | null
          consent_wording_version?: string | null
          created_at?: string
          emergency_contact_name?: string
          emergency_contact_phone?: string
          family_profile_id: string
          gender?: string | null
          health_notes?: string
          id?: string
          languages?: string[]
          lat?: number | null
          lng?: number | null
          mobility_notes?: string
          name: string
          routines?: string
          updated_at?: string
        }
        Update: {
          address?: string
          age_band?: Database["public"]["Enums"]["age_band"]
          archived_at?: string | null
          area_id?: string | null
          consent_basis?: Database["public"]["Enums"]["consent_basis"] | null
          consent_by?: string | null
          consent_recorded_at?: string | null
          consent_wording_version?: string | null
          created_at?: string
          emergency_contact_name?: string
          emergency_contact_phone?: string
          family_profile_id?: string
          gender?: string | null
          health_notes?: string
          id?: string
          languages?: string[]
          lat?: number | null
          lng?: number | null
          mobility_notes?: string
          name?: string
          routines?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "care_recipients_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "service_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "care_recipients_family_profile_id_fkey"
            columns: ["family_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      care_waitlist: {
        Row: {
          area: string
          area_id: string | null
          consented_at: string
          created_at: string
          email: string
          full_name: string
          id: string
          lat: number | null
          lng: number | null
          notified_area_id: string | null
          notified_at: string | null
          phone: string | null
          service_code: string | null
          staff_note: string | null
          state: string
          status: Database["public"]["Enums"]["care_waitlist_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area: string
          area_id?: string | null
          consented_at?: string
          created_at?: string
          email: string
          full_name: string
          id?: string
          lat?: number | null
          lng?: number | null
          notified_area_id?: string | null
          notified_at?: string | null
          phone?: string | null
          service_code?: string | null
          staff_note?: string | null
          state: string
          status?: Database["public"]["Enums"]["care_waitlist_status"]
          updated_at?: string
        }
        Update: {
          area?: string
          area_id?: string | null
          consented_at?: string
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          lat?: number | null
          lng?: number | null
          notified_area_id?: string | null
          notified_at?: string | null
          phone?: string | null
          service_code?: string | null
          staff_note?: string | null
          state?: string
          status?: Database["public"]["Enums"]["care_waitlist_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "care_waitlist_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "service_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "care_waitlist_notified_area_id_fkey"
            columns: ["notified_area_id"]
            isOneToOne: false
            referencedRelation: "service_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "care_waitlist_service_code_fkey"
            columns: ["service_code"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["code"]
          },
        ]
      }
      caregiver_checks: {
        Row: {
          caregiver_id: string
          check_type: Database["public"]["Enums"]["check_type"]
          checked_at: string | null
          checked_by: string | null
          created_at: string
          id: string
          notes: string
          provider_ref: string | null
          result: Database["public"]["Enums"]["check_result"]
          scores: Json | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          caregiver_id: string
          check_type: Database["public"]["Enums"]["check_type"]
          checked_at?: string | null
          checked_by?: string | null
          created_at?: string
          id?: string
          notes?: string
          provider_ref?: string | null
          result?: Database["public"]["Enums"]["check_result"]
          scores?: Json | null
          updated_at?: string
        }
        Update: {
          caregiver_id?: string
          check_type?: Database["public"]["Enums"]["check_type"]
          checked_at?: string | null
          checked_by?: string | null
          created_at?: string
          id?: string
          notes?: string
          provider_ref?: string | null
          result?: Database["public"]["Enums"]["check_result"]
          scores?: Json | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "caregiver_checks_caregiver_id_fkey"
            columns: ["caregiver_id"]
            isOneToOne: false
            referencedRelation: "caregivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "caregiver_checks_checked_by_fkey"
            columns: ["checked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      caregiver_documents: {
        Row: {
          caregiver_id: string
          created_at: string
          expires_on: string | null
          id: string
          review_note: string
          reviewed_by: string | null
          status: Database["public"]["Enums"]["document_status"]
          storage_path: string
          type: Database["public"]["Enums"]["document_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          caregiver_id: string
          created_at?: string
          expires_on?: string | null
          id?: string
          review_note?: string
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["document_status"]
          storage_path: string
          type: Database["public"]["Enums"]["document_type"]
          updated_at?: string
        }
        Update: {
          caregiver_id?: string
          created_at?: string
          expires_on?: string | null
          id?: string
          review_note?: string
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["document_status"]
          storage_path?: string
          type?: Database["public"]["Enums"]["document_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "caregiver_documents_caregiver_id_fkey"
            columns: ["caregiver_id"]
            isOneToOne: false
            referencedRelation: "caregivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "caregiver_documents_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      caregiver_interviews: {
        Row: {
          caregiver_id: string
          created_at: string
          created_by: string | null
          details: string
          id: string
          mode: string
          place: string
          starts_at: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          caregiver_id: string
          created_at?: string
          created_by?: string | null
          details?: string
          id?: string
          mode: string
          place: string
          starts_at: string
          status?: string
          updated_at?: string
        }
        Update: {
          caregiver_id?: string
          created_at?: string
          created_by?: string | null
          details?: string
          id?: string
          mode?: string
          place?: string
          starts_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "caregiver_interviews_caregiver_id_fkey"
            columns: ["caregiver_id"]
            isOneToOne: false
            referencedRelation: "caregivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "caregiver_interviews_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      caregiver_references: {
        Row: {
          caregiver_id: string
          contacted_at: string | null
          created_at: string
          id: string
          name: string
          notes: string
          phone: string
          relationship: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          caregiver_id: string
          contacted_at?: string | null
          created_at?: string
          id?: string
          name: string
          notes?: string
          phone: string
          relationship?: string
          updated_at?: string
        }
        Update: {
          caregiver_id?: string
          contacted_at?: string | null
          created_at?: string
          id?: string
          name?: string
          notes?: string
          phone?: string
          relationship?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "caregiver_references_caregiver_id_fkey"
            columns: ["caregiver_id"]
            isOneToOne: false
            referencedRelation: "caregivers"
            referencedColumns: ["id"]
          },
        ]
      }
      caregiver_services: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          caregiver_id: string
          created_at: string
          id: string
          notes: string
          service_code: string
          status: Database["public"]["Enums"]["caregiver_service_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          caregiver_id: string
          created_at?: string
          id?: string
          notes?: string
          service_code: string
          status?: Database["public"]["Enums"]["caregiver_service_status"]
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          caregiver_id?: string
          created_at?: string
          id?: string
          notes?: string
          service_code?: string
          status?: Database["public"]["Enums"]["caregiver_service_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "caregiver_services_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "caregiver_services_caregiver_id_fkey"
            columns: ["caregiver_id"]
            isOneToOne: false
            referencedRelation: "caregivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "caregiver_services_service_code_fkey"
            columns: ["service_code"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["code"]
          },
        ]
      }
      caregiver_status_events: {
        Row: {
          actor_id: string | null
          caregiver_id: string
          created_at: string
          from_status: Database["public"]["Enums"]["caregiver_status"]
          id: string
          note: string
          to_status: Database["public"]["Enums"]["caregiver_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          caregiver_id: string
          created_at?: string
          from_status: Database["public"]["Enums"]["caregiver_status"]
          id?: string
          note?: string
          to_status: Database["public"]["Enums"]["caregiver_status"]
          updated_at?: string
        }
        Update: {
          actor_id?: string | null
          caregiver_id?: string
          created_at?: string
          from_status?: Database["public"]["Enums"]["caregiver_status"]
          id?: string
          note?: string
          to_status?: Database["public"]["Enums"]["caregiver_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "caregiver_status_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "caregiver_status_events_caregiver_id_fkey"
            columns: ["caregiver_id"]
            isOneToOne: false
            referencedRelation: "caregivers"
            referencedColumns: ["id"]
          },
        ]
      }
      caregiver_strikes: {
        Row: {
          booking_id: string | null
          caregiver_id: string
          created_at: string
          created_by: string | null
          id: string
          reason: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          caregiver_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          reason: string
          updated_at?: string
        }
        Update: {
          booking_id?: string | null
          caregiver_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          reason?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "caregiver_strikes_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "caregiver_strikes_caregiver_id_fkey"
            columns: ["caregiver_id"]
            isOneToOne: false
            referencedRelation: "caregivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "caregiver_strikes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      caregiver_waitlist: {
        Row: {
          area: string
          availability: string[]
          bls_certificate: string | null
          caregiver_certificate: string | null
          consented_at: string
          created_at: string
          email: string | null
          experience: string
          full_name: string
          id: string
          note: string | null
          phone: string
          police_certificate: string | null
          services: string[]
          source: string | null
          staff_note: string | null
          state: string
          status: Database["public"]["Enums"]["waitlist_status"]
          updated_at: string
          updated_by: string | null
          whatsapp: boolean
        }
        ComputedFields: never
        Insert: {
          area: string
          availability?: string[]
          bls_certificate?: string | null
          caregiver_certificate?: string | null
          consented_at?: string
          created_at?: string
          email?: string | null
          experience: string
          full_name: string
          id?: string
          note?: string | null
          phone: string
          police_certificate?: string | null
          services?: string[]
          source?: string | null
          staff_note?: string | null
          state: string
          status?: Database["public"]["Enums"]["waitlist_status"]
          updated_at?: string
          updated_by?: string | null
          whatsapp?: boolean
        }
        Update: {
          area?: string
          availability?: string[]
          bls_certificate?: string | null
          caregiver_certificate?: string | null
          consented_at?: string
          created_at?: string
          email?: string | null
          experience?: string
          full_name?: string
          id?: string
          note?: string | null
          phone?: string
          police_certificate?: string | null
          services?: string[]
          source?: string | null
          staff_note?: string | null
          state?: string
          status?: Database["public"]["Enums"]["waitlist_status"]
          updated_at?: string
          updated_by?: string | null
          whatsapp?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "caregiver_waitlist_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      caregivers: {
        Row: {
          account_last4: string | null
          age_groups: Database["public"]["Enums"]["age_band"][]
          agreement_accepted_at: string | null
          agreement_version: string | null
          application_step: number
          application_submitted_at: string | null
          bank_name: string | null
          bio: string
          created_at: string
          date_of_birth: string | null
          home_area_id: string | null
          home_lat: number | null
          home_lng: number | null
          id: string
          languages: string[]
          paystack_recipient_code: string | null
          paystack_subaccount_code: string | null
          photo_path: string | null
          profile_id: string
          reliability_strikes: number
          status: Database["public"]["Enums"]["caregiver_status"]
          travel_radius_km: number
          updated_at: string
          years_experience: number | null
        }
        ComputedFields: never
        Insert: {
          account_last4?: string | null
          age_groups?: Database["public"]["Enums"]["age_band"][]
          agreement_accepted_at?: string | null
          agreement_version?: string | null
          application_step?: number
          application_submitted_at?: string | null
          bank_name?: string | null
          bio?: string
          created_at?: string
          date_of_birth?: string | null
          home_area_id?: string | null
          home_lat?: number | null
          home_lng?: number | null
          id?: string
          languages?: string[]
          paystack_recipient_code?: string | null
          paystack_subaccount_code?: string | null
          photo_path?: string | null
          profile_id: string
          reliability_strikes?: number
          status?: Database["public"]["Enums"]["caregiver_status"]
          travel_radius_km?: number
          updated_at?: string
          years_experience?: number | null
        }
        Update: {
          account_last4?: string | null
          age_groups?: Database["public"]["Enums"]["age_band"][]
          agreement_accepted_at?: string | null
          agreement_version?: string | null
          application_step?: number
          application_submitted_at?: string | null
          bank_name?: string | null
          bio?: string
          created_at?: string
          date_of_birth?: string | null
          home_area_id?: string | null
          home_lat?: number | null
          home_lng?: number | null
          id?: string
          languages?: string[]
          paystack_recipient_code?: string | null
          paystack_subaccount_code?: string | null
          photo_path?: string | null
          profile_id?: string
          reliability_strikes?: number
          status?: Database["public"]["Enums"]["caregiver_status"]
          travel_radius_km?: number
          updated_at?: string
          years_experience?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "caregivers_home_area_id_fkey"
            columns: ["home_area_id"]
            isOneToOne: false
            referencedRelation: "service_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "caregivers_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      consents: {
        Row: {
          created_at: string
          given_at: string
          id: string
          profile_id: string
          subject: Database["public"]["Enums"]["consent_subject"]
          subject_id: string | null
          updated_at: string
          withdrawn_at: string | null
          wording_version: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          given_at?: string
          id?: string
          profile_id: string
          subject: Database["public"]["Enums"]["consent_subject"]
          subject_id?: string | null
          updated_at?: string
          withdrawn_at?: string | null
          wording_version: string
        }
        Update: {
          created_at?: string
          given_at?: string
          id?: string
          profile_id?: string
          subject?: Database["public"]["Enums"]["consent_subject"]
          subject_id?: string | null
          updated_at?: string
          withdrawn_at?: string | null
          wording_version?: string
        }
        Relationships: [
          {
            foreignKeyName: "consents_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_care_requests: {
        Row: {
          abroad: boolean
          age_band: Database["public"]["Enums"]["age_band"] | null
          arrangement: string
          budget: string
          care_needs: string
          caregiver_gender: string
          closed_reason: string
          contact_method: string
          conversation_id: string | null
          created_at: string
          duration: string
          email: string
          experience: string
          full_name: string
          hours_per_day: number | null
          id: string
          languages: string
          location: string
          other: string
          owner_id: string | null
          phone: string
          profile_id: string | null
          recipient: string
          services: string[]
          staff_note: string
          start_on: string | null
          start_time: string | null
          status: Database["public"]["Enums"]["custom_care_status"]
          status_changed_at: string
          updated_at: string
          weekdays: number[]
        }
        ComputedFields: never
        Insert: {
          abroad?: boolean
          age_band?: Database["public"]["Enums"]["age_band"] | null
          arrangement: string
          budget?: string
          care_needs: string
          caregiver_gender?: string
          closed_reason?: string
          contact_method?: string
          conversation_id?: string | null
          created_at?: string
          duration: string
          email: string
          experience?: string
          full_name: string
          hours_per_day?: number | null
          id?: string
          languages?: string
          location: string
          other?: string
          owner_id?: string | null
          phone?: string
          profile_id?: string | null
          recipient: string
          services: string[]
          staff_note?: string
          start_on?: string | null
          start_time?: string | null
          status?: Database["public"]["Enums"]["custom_care_status"]
          status_changed_at?: string
          updated_at?: string
          weekdays?: number[]
        }
        Update: {
          abroad?: boolean
          age_band?: Database["public"]["Enums"]["age_band"] | null
          arrangement?: string
          budget?: string
          care_needs?: string
          caregiver_gender?: string
          closed_reason?: string
          contact_method?: string
          conversation_id?: string | null
          created_at?: string
          duration?: string
          email?: string
          experience?: string
          full_name?: string
          hours_per_day?: number | null
          id?: string
          languages?: string
          location?: string
          other?: string
          owner_id?: string | null
          phone?: string
          profile_id?: string | null
          recipient?: string
          services?: string[]
          staff_note?: string
          start_on?: string | null
          start_time?: string | null
          status?: Database["public"]["Enums"]["custom_care_status"]
          status_changed_at?: string
          updated_at?: string
          weekdays?: number[]
        }
        Relationships: [
          {
            foreignKeyName: "custom_care_requests_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: true
            referencedRelation: "support_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custom_care_requests_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custom_care_requests_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      didit_events: {
        Row: {
          created_at: string
          event_id: string
          processed_at: string | null
          session_id: string | null
          status: string | null
          updated_at: string
          webhook_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          processed_at?: string | null
          session_id?: string | null
          status?: string | null
          updated_at?: string
          webhook_type: string
        }
        Update: {
          created_at?: string
          event_id?: string
          processed_at?: string | null
          session_id?: string | null
          status?: string | null
          updated_at?: string
          webhook_type?: string
        }
        Relationships: []
      }
      family_blocks: {
        Row: {
          caregiver_id: string
          created_at: string
          family_profile_id: string
          id: string
          reason: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          caregiver_id: string
          created_at?: string
          family_profile_id: string
          id?: string
          reason?: string
          updated_at?: string
        }
        Update: {
          caregiver_id?: string
          created_at?: string
          family_profile_id?: string
          id?: string
          reason?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "family_blocks_caregiver_id_fkey"
            columns: ["caregiver_id"]
            isOneToOne: false
            referencedRelation: "caregivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_blocks_family_profile_id_fkey"
            columns: ["family_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_entries: {
        Row: {
          amount_kobo: number
          category: string
          counterparty: string
          created_at: string
          created_by: string | null
          description: string
          id: string
          kind: string
          occurred_on: string
          paid_via: string
          receipt_path: string | null
          reference: string
          updated_at: string
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount_kobo: number
          category: string
          counterparty?: string
          created_at?: string
          created_by?: string | null
          description: string
          id?: string
          kind: string
          occurred_on: string
          paid_via?: string
          receipt_path?: string | null
          reference?: string
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          amount_kobo?: number
          category?: string
          counterparty?: string
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          kind?: string
          occurred_on?: string
          paid_via?: string
          receipt_path?: string | null
          reference?: string
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "finance_entries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_entries_voided_by_fkey"
            columns: ["voided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_months: {
        Row: {
          closed_at: string
          closed_by: string | null
          created_at: string
          id: string
          month: string
          note: string
          summary: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string
          closed_by?: string | null
          created_at?: string
          id?: string
          month: string
          note?: string
          summary: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          closed_at?: string
          closed_by?: string | null
          created_at?: string
          id?: string
          month?: string
          note?: string
          summary?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "finance_months_closed_by_fkey"
            columns: ["closed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      id_verifications: {
        Row: {
          caregiver_id: string
          created_at: string
          id: string
          provider: string
          session_id: string
          status: string
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          caregiver_id: string
          created_at?: string
          id?: string
          provider?: string
          session_id: string
          status?: string
          updated_at?: string
          url: string
        }
        Update: {
          caregiver_id?: string
          created_at?: string
          id?: string
          provider?: string
          session_id?: string
          status?: string
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "id_verifications_caregiver_id_fkey"
            columns: ["caregiver_id"]
            isOneToOne: false
            referencedRelation: "caregivers"
            referencedColumns: ["id"]
          },
        ]
      }
      incident_reports: {
        Row: {
          action_taken: string
          booking_id: string
          category: string
          created_at: string
          injured: boolean
          injury_details: string
          issue_id: string
          location: string
          occurred_at: string
          told: string[]
          visit_id: string | null
          what_happened: string
          witnesses: string
        }
        ComputedFields: never
        Insert: {
          action_taken: string
          booking_id: string
          category: string
          created_at?: string
          injured: boolean
          injury_details?: string
          issue_id: string
          location: string
          occurred_at: string
          told?: string[]
          visit_id?: string | null
          what_happened: string
          witnesses?: string
        }
        Update: {
          action_taken?: string
          booking_id?: string
          category?: string
          created_at?: string
          injured?: boolean
          injury_details?: string
          issue_id?: string
          location?: string
          occurred_at?: string
          told?: string[]
          visit_id?: string | null
          what_happened?: string
          witnesses?: string
        }
        Relationships: [
          {
            foreignKeyName: "incident_reports_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "incident_reports_issue_id_fkey"
            columns: ["issue_id"]
            isOneToOne: true
            referencedRelation: "issues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "incident_reports_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      issues: {
        Row: {
          alerts: NonNullable<Json>
          booking_id: string | null
          closed_at: string | null
          created_at: string
          description: string
          disputed_kobo: number
          id: string
          lat: number | null
          lng: number | null
          notes: string
          outcome: string | null
          owner_id: string | null
          raised_by: string
          severity: Database["public"]["Enums"]["issue_severity"]
          status: Database["public"]["Enums"]["issue_status"]
          type: Database["public"]["Enums"]["issue_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alerts?: NonNullable<Json>
          booking_id?: string | null
          closed_at?: string | null
          created_at?: string
          description: string
          disputed_kobo?: number
          id?: string
          lat?: number | null
          lng?: number | null
          notes?: string
          outcome?: string | null
          owner_id?: string | null
          raised_by: string
          severity?: Database["public"]["Enums"]["issue_severity"]
          status?: Database["public"]["Enums"]["issue_status"]
          type: Database["public"]["Enums"]["issue_type"]
          updated_at?: string
        }
        Update: {
          alerts?: NonNullable<Json>
          booking_id?: string | null
          closed_at?: string | null
          created_at?: string
          description?: string
          disputed_kobo?: number
          id?: string
          lat?: number | null
          lng?: number | null
          notes?: string
          outcome?: string | null
          owner_id?: string | null
          raised_by?: string
          severity?: Database["public"]["Enums"]["issue_severity"]
          status?: Database["public"]["Enums"]["issue_status"]
          type?: Database["public"]["Enums"]["issue_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "issues_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "issues_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "issues_raised_by_fkey"
            columns: ["raised_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          attempts: number
          channel: Database["public"]["Enums"]["notification_channel"]
          claimed_at: string | null
          created_at: string
          dedupe_key: string | null
          error: string | null
          id: string
          payload: NonNullable<Json>
          profile_id: string | null
          provider_ref: string | null
          send_after: string
          sent_at: string | null
          status: Database["public"]["Enums"]["notification_status"]
          template: string
          to_address: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          channel: Database["public"]["Enums"]["notification_channel"]
          claimed_at?: string | null
          created_at?: string
          dedupe_key?: string | null
          error?: string | null
          id?: string
          payload?: NonNullable<Json>
          profile_id?: string | null
          provider_ref?: string | null
          send_after?: string
          sent_at?: string | null
          status?: Database["public"]["Enums"]["notification_status"]
          template: string
          to_address?: string | null
          updated_at?: string
        }
        Update: {
          attempts?: number
          channel?: Database["public"]["Enums"]["notification_channel"]
          claimed_at?: string | null
          created_at?: string
          dedupe_key?: string | null
          error?: string | null
          id?: string
          payload?: NonNullable<Json>
          profile_id?: string | null
          provider_ref?: string | null
          send_after?: string
          sent_at?: string | null
          status?: Database["public"]["Enums"]["notification_status"]
          template?: string
          to_address?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      offers: {
        Row: {
          booking_id: string
          caregiver_id: string
          created_at: string
          decline_reason: string | null
          expires_at: string | null
          id: string
          responded_at: string | null
          status: Database["public"]["Enums"]["offer_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          caregiver_id: string
          created_at?: string
          decline_reason?: string | null
          expires_at?: string | null
          id?: string
          responded_at?: string | null
          status?: Database["public"]["Enums"]["offer_status"]
          updated_at?: string
        }
        Update: {
          booking_id?: string
          caregiver_id?: string
          created_at?: string
          decline_reason?: string | null
          expires_at?: string | null
          id?: string
          responded_at?: string | null
          status?: Database["public"]["Enums"]["offer_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "offers_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offers_caregiver_id_fkey"
            columns: ["caregiver_id"]
            isOneToOne: false
            referencedRelation: "caregivers"
            referencedColumns: ["id"]
          },
        ]
      }
      packages: {
        Row: {
          active: boolean
          code: string
          commission_bps: number
          created_at: string
          days: number
          hours: number
          id: string
          kind: Database["public"]["Enums"]["package_kind"]
          name: string
          needs_review: boolean
          price_kobo: number
          service_code: string | null
          sort_order: number
          special_needs_uplift: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          commission_bps: number
          created_at?: string
          days: number
          hours: number
          id?: string
          kind: Database["public"]["Enums"]["package_kind"]
          name: string
          needs_review?: boolean
          price_kobo: number
          service_code?: string | null
          sort_order?: number
          special_needs_uplift?: boolean
          updated_at?: string
        }
        Update: {
          active?: boolean
          code?: string
          commission_bps?: number
          created_at?: string
          days?: number
          hours?: number
          id?: string
          kind?: Database["public"]["Enums"]["package_kind"]
          name?: string
          needs_review?: boolean
          price_kobo?: number
          service_code?: string | null
          sort_order?: number
          special_needs_uplift?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "packages_service_code_fkey"
            columns: ["service_code"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["code"]
          },
        ]
      }
      payments: {
        Row: {
          amount_kobo: number
          booking_id: string
          card_country: string | null
          channel: string | null
          confirms_booking: boolean
          created_at: string
          currency: string
          fee_kobo: number
          id: string
          international_fee: boolean
          paid_at: string | null
          payer_profile_id: string
          paystack_reference: string
          raw_event: Json | null
          status: Database["public"]["Enums"]["payment_status"]
          updated_at: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount_kobo: number
          booking_id: string
          card_country?: string | null
          channel?: string | null
          confirms_booking?: boolean
          created_at?: string
          currency?: string
          fee_kobo: number
          id?: string
          international_fee?: boolean
          paid_at?: string | null
          payer_profile_id: string
          paystack_reference: string
          raw_event?: Json | null
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
          verified_at?: string | null
        }
        Update: {
          amount_kobo?: number
          booking_id?: string
          card_country?: string | null
          channel?: string | null
          confirms_booking?: boolean
          created_at?: string
          currency?: string
          fee_kobo?: number
          id?: string
          international_fee?: boolean
          paid_at?: string | null
          payer_profile_id?: string
          paystack_reference?: string
          raw_event?: Json | null
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_payer_profile_id_fkey"
            columns: ["payer_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_transfers: {
        Row: {
          amount_kobo: number
          created_at: string
          failure_reason: string | null
          id: string
          payout_id: string
          paystack_transfer_code: string | null
          recipient_code: string
          reference: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_kobo: number
          created_at?: string
          failure_reason?: string | null
          id?: string
          payout_id: string
          paystack_transfer_code?: string | null
          recipient_code: string
          reference: string
          status?: string
          updated_at?: string
        }
        Update: {
          amount_kobo?: number
          created_at?: string
          failure_reason?: string | null
          id?: string
          payout_id?: string
          paystack_transfer_code?: string | null
          recipient_code?: string
          reference?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payout_transfers_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: false
            referencedRelation: "payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      payouts: {
        Row: {
          amount_kobo: number
          booking_id: string
          caregiver_id: string
          created_at: string
          eligible_at: string | null
          held_kobo: number
          hold_reason: string | null
          id: string
          paystack_transfer_code: string | null
          released_at: string | null
          released_by: string | null
          released_kobo: number
          status: Database["public"]["Enums"]["payout_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_kobo: number
          booking_id: string
          caregiver_id: string
          created_at?: string
          eligible_at?: string | null
          held_kobo?: number
          hold_reason?: string | null
          id?: string
          paystack_transfer_code?: string | null
          released_at?: string | null
          released_by?: string | null
          released_kobo?: number
          status?: Database["public"]["Enums"]["payout_status"]
          updated_at?: string
        }
        Update: {
          amount_kobo?: number
          booking_id?: string
          caregiver_id?: string
          created_at?: string
          eligible_at?: string | null
          held_kobo?: number
          hold_reason?: string | null
          id?: string
          paystack_transfer_code?: string | null
          released_at?: string | null
          released_by?: string | null
          released_kobo?: number
          status?: Database["public"]["Enums"]["payout_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payouts_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payouts_caregiver_id_fkey"
            columns: ["caregiver_id"]
            isOneToOne: false
            referencedRelation: "caregivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payouts_released_by_fkey"
            columns: ["released_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      paystack_events: {
        Row: {
          created_at: string
          event_key: string
          event_type: string
          id: string
          payload: NonNullable<Json>
          processed_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_key: string
          event_type: string
          id?: string
          payload: NonNullable<Json>
          processed_at?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          event_key?: string
          event_type?: string
          id?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      placement_enquiries: {
        Row: {
          accommodation: string
          arrangements: string[]
          assignment_location: string
          care_needs: string
          caregiver_type: string
          caregivers_needed: number
          closed_reason: string
          conversation_id: string | null
          created_at: string
          email: string
          family_location: string
          fee_caregivers: number | null
          fee_kind: string | null
          fee_kobo: number | null
          fee_urgent: boolean
          follow_up_until: string | null
          full_name: string
          guarantee_until: string | null
          id: string
          other: string
          owner_id: string | null
          paid_at: string | null
          payment_requested_at: string | null
          payment_token: string | null
          phone: string
          profile_id: string | null
          relocation: string | null
          salary: string
          schedule: string
          staff_note: string
          start_on: string | null
          start_wanted: string
          status: Database["public"]["Enums"]["placement_status"]
          status_changed_at: string
          training: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accommodation?: string
          arrangements?: string[]
          assignment_location?: string
          care_needs?: string
          caregiver_type?: string
          caregivers_needed?: number
          closed_reason?: string
          conversation_id?: string | null
          created_at?: string
          email?: string
          family_location?: string
          fee_caregivers?: number | null
          fee_kind?: string | null
          fee_kobo?: number | null
          fee_urgent?: boolean
          follow_up_until?: string | null
          full_name: string
          guarantee_until?: string | null
          id?: string
          other?: string
          owner_id?: string | null
          paid_at?: string | null
          payment_requested_at?: string | null
          payment_token?: string | null
          phone?: string
          profile_id?: string | null
          relocation?: string | null
          salary?: string
          schedule?: string
          staff_note?: string
          start_on?: string | null
          start_wanted?: string
          status?: Database["public"]["Enums"]["placement_status"]
          status_changed_at?: string
          training?: string
          updated_at?: string
        }
        Update: {
          accommodation?: string
          arrangements?: string[]
          assignment_location?: string
          care_needs?: string
          caregiver_type?: string
          caregivers_needed?: number
          closed_reason?: string
          conversation_id?: string | null
          created_at?: string
          email?: string
          family_location?: string
          fee_caregivers?: number | null
          fee_kind?: string | null
          fee_kobo?: number | null
          fee_urgent?: boolean
          follow_up_until?: string | null
          full_name?: string
          guarantee_until?: string | null
          id?: string
          other?: string
          owner_id?: string | null
          paid_at?: string | null
          payment_requested_at?: string | null
          payment_token?: string | null
          phone?: string
          profile_id?: string | null
          relocation?: string | null
          salary?: string
          schedule?: string
          staff_note?: string
          start_on?: string | null
          start_wanted?: string
          status?: Database["public"]["Enums"]["placement_status"]
          status_changed_at?: string
          training?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "placement_enquiries_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: true
            referencedRelation: "support_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "placement_enquiries_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "placement_enquiries_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      placement_events: {
        Row: {
          by_profile_id: string | null
          created_at: string
          enquiry_id: string
          from_status: Database["public"]["Enums"]["placement_status"] | null
          id: string
          note: string
          to_status: Database["public"]["Enums"]["placement_status"]
        }
        ComputedFields: never
        Insert: {
          by_profile_id?: string | null
          created_at?: string
          enquiry_id: string
          from_status?: Database["public"]["Enums"]["placement_status"] | null
          id?: string
          note?: string
          to_status: Database["public"]["Enums"]["placement_status"]
        }
        Update: {
          by_profile_id?: string | null
          created_at?: string
          enquiry_id?: string
          from_status?: Database["public"]["Enums"]["placement_status"] | null
          id?: string
          note?: string
          to_status?: Database["public"]["Enums"]["placement_status"]
        }
        Relationships: [
          {
            foreignKeyName: "placement_events_by_profile_id_fkey"
            columns: ["by_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "placement_events_enquiry_id_fkey"
            columns: ["enquiry_id"]
            isOneToOne: false
            referencedRelation: "placement_enquiries"
            referencedColumns: ["id"]
          },
        ]
      }
      placement_payments: {
        Row: {
          amount_kobo: number
          channel: string | null
          created_at: string
          enquiry_id: string
          id: string
          paid_at: string | null
          paystack_reference: string
          raw_event: Json | null
          status: string
          terms_accepted_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_kobo: number
          channel?: string | null
          created_at?: string
          enquiry_id: string
          id?: string
          paid_at?: string | null
          paystack_reference: string
          raw_event?: Json | null
          status?: string
          terms_accepted_at: string
          updated_at?: string
        }
        Update: {
          amount_kobo?: number
          channel?: string | null
          created_at?: string
          enquiry_id?: string
          id?: string
          paid_at?: string | null
          paystack_reference?: string
          raw_event?: Json | null
          status?: string
          terms_accepted_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "placement_payments_enquiry_id_fkey"
            columns: ["enquiry_id"]
            isOneToOne: false
            referencedRelation: "placement_enquiries"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          country: string
          created_at: string
          email: string | null
          full_name: string
          id: string
          phone: string | null
          phone_verified: boolean
          role: Database["public"]["Enums"]["user_role"]
          setup_required: boolean
          status: Database["public"]["Enums"]["profile_status"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          country?: string
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          phone?: string | null
          phone_verified?: boolean
          role?: Database["public"]["Enums"]["user_role"]
          setup_required?: boolean
          status?: Database["public"]["Enums"]["profile_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          country?: string
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          phone?: string | null
          phone_verified?: boolean
          role?: Database["public"]["Enums"]["user_role"]
          setup_required?: boolean
          status?: Database["public"]["Enums"]["profile_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      public_holidays: {
        Row: {
          created_at: string
          day: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          day?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      quotes: {
        Row: {
          commission_bps: number
          conversation_id: string | null
          created_at: string
          created_by: string | null
          custom_care_request_id: string | null
          decline_reason: string | null
          description: string
          email: string
          end_date: string
          expires_on: string
          family_profile_id: string | null
          full_name: string
          hours_per_day: number
          id: string
          price_kobo: number
          request_id: string | null
          responded_at: string | null
          sent_at: string | null
          service_code: string
          staff_note: string
          start_date: string
          start_time: string
          status: Database["public"]["Enums"]["quote_status"]
          title: string
          updated_at: string
          weekdays: number[]
        }
        ComputedFields: never
        Insert: {
          commission_bps?: number
          conversation_id?: string | null
          created_at?: string
          created_by?: string | null
          custom_care_request_id?: string | null
          decline_reason?: string | null
          description?: string
          email: string
          end_date: string
          expires_on: string
          family_profile_id?: string | null
          full_name?: string
          hours_per_day: number
          id?: string
          price_kobo: number
          request_id?: string | null
          responded_at?: string | null
          sent_at?: string | null
          service_code: string
          staff_note?: string
          start_date: string
          start_time: string
          status?: Database["public"]["Enums"]["quote_status"]
          title: string
          updated_at?: string
          weekdays?: number[]
        }
        Update: {
          commission_bps?: number
          conversation_id?: string | null
          created_at?: string
          created_by?: string | null
          custom_care_request_id?: string | null
          decline_reason?: string | null
          description?: string
          email?: string
          end_date?: string
          expires_on?: string
          family_profile_id?: string | null
          full_name?: string
          hours_per_day?: number
          id?: string
          price_kobo?: number
          request_id?: string | null
          responded_at?: string | null
          sent_at?: string | null
          service_code?: string
          staff_note?: string
          start_date?: string
          start_time?: string
          status?: Database["public"]["Enums"]["quote_status"]
          title?: string
          updated_at?: string
          weekdays?: number[]
        }
        Relationships: [
          {
            foreignKeyName: "quotes_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "support_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_custom_care_request_id_fkey"
            columns: ["custom_care_request_id"]
            isOneToOne: false
            referencedRelation: "custom_care_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_family_profile_id_fkey"
            columns: ["family_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "booking_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_service_code_fkey"
            columns: ["service_code"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["code"]
          },
        ]
      }
      reconciliation_flags: {
        Row: {
          booking_id: string | null
          created_at: string
          details: NonNullable<Json>
          id: string
          kind: string
          payment_id: string | null
          paystack_reference: string | null
          resolution_note: string
          resolved_at: string | null
          resolved_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          kind: string
          payment_id?: string | null
          paystack_reference?: string | null
          resolution_note?: string
          resolved_at?: string | null
          resolved_by?: string | null
          updated_at?: string
        }
        Update: {
          booking_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          kind?: string
          payment_id?: string | null
          paystack_reference?: string | null
          resolution_note?: string
          resolved_at?: string | null
          resolved_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reconciliation_flags_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reconciliation_flags_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reconciliation_flags_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      refunds: {
        Row: {
          amount_kobo: number
          created_at: string
          created_by: string | null
          id: string
          kind: string
          payment_id: string
          paystack_refund_id: string | null
          reason: string
          status: Database["public"]["Enums"]["refund_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_kobo: number
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          payment_id: string
          paystack_refund_id?: string | null
          reason: string
          status?: Database["public"]["Enums"]["refund_status"]
          updated_at?: string
        }
        Update: {
          amount_kobo?: number
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          payment_id?: string
          paystack_refund_id?: string | null
          reason?: string
          status?: Database["public"]["Enums"]["refund_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "refunds_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "refunds_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      request_questions: {
        Row: {
          answer: string | null
          answered_at: string | null
          answered_by: string | null
          asked_at: string
          asked_by: string | null
          id: string
          question: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          answered_at?: string | null
          answered_by?: string | null
          asked_at?: string
          asked_by?: string | null
          id?: string
          question: string
          request_id: string
        }
        Update: {
          answer?: string | null
          answered_at?: string | null
          answered_by?: string | null
          asked_at?: string
          asked_by?: string | null
          id?: string
          question?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_questions_answered_by_fkey"
            columns: ["answered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "request_questions_asked_by_fkey"
            columns: ["asked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "request_questions_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "booking_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          booking_id: string
          caregiver_id: string
          comment: string
          created_at: string
          family_profile_id: string
          id: string
          rating: number
          updated_at: string
          visible: boolean
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          caregiver_id: string
          comment?: string
          created_at?: string
          family_profile_id: string
          id?: string
          rating: number
          updated_at?: string
          visible?: boolean
        }
        Update: {
          booking_id?: string
          caregiver_id?: string
          comment?: string
          created_at?: string
          family_profile_id?: string
          id?: string
          rating?: number
          updated_at?: string
          visible?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "reviews_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_caregiver_id_fkey"
            columns: ["caregiver_id"]
            isOneToOne: false
            referencedRelation: "caregivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_family_profile_id_fkey"
            columns: ["family_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      service_areas: {
        Row: {
          active: boolean
          auto_open: boolean
          centre_lat: number
          centre_lng: number
          city: string
          created_at: string
          id: string
          lga_code: string
          name: string
          opened_at: string | null
          radius_km: number
          recruiting: boolean
          state: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          auto_open?: boolean
          centre_lat: number
          centre_lng: number
          city: string
          created_at?: string
          id?: string
          lga_code: string
          name: string
          opened_at?: string | null
          radius_km: number
          recruiting?: boolean
          state?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          auto_open?: boolean
          centre_lat?: number
          centre_lng?: number
          city?: string
          created_at?: string
          id?: string
          lga_code?: string
          name?: string
          opened_at?: string | null
          radius_km?: number
          recruiting?: boolean
          state?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      services: {
        Row: {
          active: boolean
          code: string
          components: string[] | null
          created_at: string
          description: string
          hourly_rate_kobo: number
          id: string
          is_clinical: boolean
          min_hours: number
          name: string
          needs_review: boolean
          sort_order: number
          transport_at_cost: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          components?: string[] | null
          created_at?: string
          description?: string
          hourly_rate_kobo: number
          id?: string
          is_clinical?: boolean
          min_hours: number
          name: string
          needs_review?: boolean
          sort_order?: number
          transport_at_cost?: boolean
          updated_at?: string
        }
        Update: {
          active?: boolean
          code?: string
          components?: string[] | null
          created_at?: string
          description?: string
          hourly_rate_kobo?: number
          id?: string
          is_clinical?: boolean
          min_hours?: number
          name?: string
          needs_review?: boolean
          sort_order?: number
          transport_at_cost?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      settings: {
        Row: {
          created_at: string
          description: string
          id: string
          is_public: boolean
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          is_public?: boolean
          key: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          is_public?: boolean
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shortlists: {
        Row: {
          availability_confirmed: boolean
          caregiver_id: string
          chosen: boolean
          confirmed_by: string | null
          created_at: string
          id: string
          reasons: NonNullable<Json>
          request_id: string
          score: number
          sent_to_family_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          availability_confirmed?: boolean
          caregiver_id: string
          chosen?: boolean
          confirmed_by?: string | null
          created_at?: string
          id?: string
          reasons?: NonNullable<Json>
          request_id: string
          score?: number
          sent_to_family_at?: string | null
          updated_at?: string
        }
        Update: {
          availability_confirmed?: boolean
          caregiver_id?: string
          chosen?: boolean
          confirmed_by?: string | null
          created_at?: string
          id?: string
          reasons?: NonNullable<Json>
          request_id?: string
          score?: number
          sent_to_family_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shortlists_caregiver_id_fkey"
            columns: ["caregiver_id"]
            isOneToOne: false
            referencedRelation: "caregivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shortlists_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shortlists_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "booking_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      support_conversations: {
        Row: {
          closed_at: string | null
          closed_by: string | null
          created_at: string
          guest_email: string | null
          guest_key_hash: string | null
          guest_name: string | null
          id: string
          last_message_at: string
          last_message_preview: string
          last_sender: Database["public"]["Enums"]["support_sender"] | null
          owner_id: string | null
          profile_id: string | null
          started_on: string | null
          status: Database["public"]["Enums"]["support_status"]
          topic: Database["public"]["Enums"]["support_topic"]
          unread_staff: number
          unread_visitor: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          guest_email?: string | null
          guest_key_hash?: string | null
          guest_name?: string | null
          id?: string
          last_message_at?: string
          last_message_preview?: string
          last_sender?: Database["public"]["Enums"]["support_sender"] | null
          owner_id?: string | null
          profile_id?: string | null
          started_on?: string | null
          status?: Database["public"]["Enums"]["support_status"]
          topic?: Database["public"]["Enums"]["support_topic"]
          unread_staff?: number
          unread_visitor?: number
          updated_at?: string
        }
        Update: {
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          guest_email?: string | null
          guest_key_hash?: string | null
          guest_name?: string | null
          id?: string
          last_message_at?: string
          last_message_preview?: string
          last_sender?: Database["public"]["Enums"]["support_sender"] | null
          owner_id?: string | null
          profile_id?: string | null
          started_on?: string | null
          status?: Database["public"]["Enums"]["support_status"]
          topic?: Database["public"]["Enums"]["support_topic"]
          unread_staff?: number
          unread_visitor?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_conversations_closed_by_fkey"
            columns: ["closed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_conversations_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_conversations_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      support_messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          id: string
          sender: Database["public"]["Enums"]["support_sender"]
          sender_profile_id: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          id?: string
          sender: Database["public"]["Enums"]["support_sender"]
          sender_profile_id?: string | null
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          id?: string
          sender?: Database["public"]["Enums"]["support_sender"]
          sender_profile_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "support_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_messages_sender_profile_id_fkey"
            columns: ["sender_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      support_passports: {
        Row: {
          appointments: string
          care_recipient_id: string
          communication: string
          created_at: string
          do_not_do: string
          id: string
          mobility: string
          routines: string
          sensory: string
          triggers: string
          updated_at: string
          updated_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          appointments?: string
          care_recipient_id: string
          communication?: string
          created_at?: string
          do_not_do?: string
          id?: string
          mobility?: string
          routines?: string
          sensory?: string
          triggers?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          appointments?: string
          care_recipient_id?: string
          communication?: string
          created_at?: string
          do_not_do?: string
          id?: string
          mobility?: string
          routines?: string
          sensory?: string
          triggers?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "support_passports_care_recipient_id_fkey"
            columns: ["care_recipient_id"]
            isOneToOne: true
            referencedRelation: "care_recipients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_passports_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      visit_logs: {
        Row: {
          ate: string
          booking_id: string
          change_details: string
          changed: boolean
          created_at: string
          drank: string
          follow_up: string
          had_incident: boolean
          medicine: string
          mood: string
          needs_attention: boolean | null
          summary: string
          tasks: string[]
          visit_id: string
        }
        ComputedFields: never
        Insert: {
          ate: string
          booking_id: string
          change_details?: string
          changed: boolean
          created_at?: string
          drank: string
          follow_up?: string
          had_incident: boolean
          medicine: string
          mood: string
          needs_attention?: never
          summary: string
          tasks: string[]
          visit_id: string
        }
        Update: {
          ate?: string
          booking_id?: string
          change_details?: string
          changed?: boolean
          created_at?: string
          drank?: string
          follow_up?: string
          had_incident?: boolean
          medicine?: string
          mood?: string
          needs_attention?: never
          summary?: string
          tasks?: string[]
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "visit_logs_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visit_logs_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: true
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      visits: {
        Row: {
          booking_id: string
          caregiver_note: string
          check_in_at: string | null
          check_in_distance_m: number | null
          check_in_lat: number | null
          check_in_lng: number | null
          check_out_at: string | null
          check_out_distance_m: number | null
          check_out_lat: number | null
          check_out_lng: number | null
          created_at: string
          id: string
          slot_end: string | null
          slot_start: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          caregiver_note?: string
          check_in_at?: string | null
          check_in_distance_m?: number | null
          check_in_lat?: number | null
          check_in_lng?: number | null
          check_out_at?: string | null
          check_out_distance_m?: number | null
          check_out_lat?: number | null
          check_out_lng?: number | null
          created_at?: string
          id?: string
          slot_end?: string | null
          slot_start?: string | null
          updated_at?: string
        }
        Update: {
          booking_id?: string
          caregiver_note?: string
          check_in_at?: string | null
          check_in_distance_m?: number | null
          check_in_lat?: number | null
          check_in_lng?: number | null
          check_out_at?: string | null
          check_out_distance_m?: number | null
          check_out_lat?: number | null
          check_out_lng?: number | null
          created_at?: string
          id?: string
          slot_end?: string | null
          slot_start?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "visits_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_care_circle: { Args: { p_contact_id: string }; Returns: string }
      accept_provider_agreement: {
        Args: { p_version: string }
        Returns: string
      }
      accept_quote: {
        Args: {
          p_quote_id: string
          p_recipient_id: string
          p_terms_accepted?: boolean
        }
        Returns: string
      }
      add_to_shortlist: {
        Args: { p_caregiver_id: string; p_request_id: string }
        Returns: string
      }
      admin_overview: { Args: { p_period?: string }; Returns: Json }
      anonymise_person: {
        Args: { p_profile_id: string; p_reason: string }
        Returns: {
          bucket: string
          storage_path: string
          user_id: string
        }[]
      }
      answer_request_question: {
        Args: { p_answer: string; p_question_id: string }
        Returns: undefined
      }
      ask_request_question: {
        Args: { p_question: string; p_request_id: string }
        Returns: string
      }
      booking_caregiver: {
        Args: { p_booking_id: string }
        Returns: {
          first_name: string
          full_name: string
          phone: string
          photo_path: string
        }[]
      }
      booking_issues: {
        Args: { p_booking_id: string }
        Returns: {
          closed_at: string
          created_at: string
          description: string
          disputed_kobo: number
          issue_id: string
          outcome: string
          status: Database["public"]["Enums"]["issue_status"]
          type: Database["public"]["Enums"]["issue_type"]
        }[]
      }
      cancel_booking_request: {
        Args: { p_request_id: string }
        Returns: undefined
      }
      caregiver_application_missing: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      caregiver_availability: {
        Args: {
          p_age_band: string
          p_area_id: string
          p_lat: number
          p_lng: number
          p_package_code: string
          p_service_code: string
          p_start_date: string
          p_start_time: string
          p_weekdays?: number[]
        }
        Returns: Json
      }
      caregiver_checklist: {
        Args: { p_caregiver_id: string }
        Returns: {
          done: boolean
          item: string
          stage: Database["public"]["Enums"]["caregiver_status"]
        }[]
      }
      check_in: {
        Args: {
          p_booking_id: string
          p_lat: number
          p_lng: number
          p_slot_start: string
        }
        Returns: string
      }
      check_out: {
        Args: {
          p_lat: number
          p_lng: number
          p_note?: string
          p_visit_id: string
        }
        Returns: Database["public"]["Enums"]["booking_status"]
      }
      check_out_with_log: {
        Args: {
          p_ate: string
          p_change_details: string
          p_changed: boolean
          p_drank: string
          p_follow_up: string
          p_had_incident: boolean
          p_lat: number
          p_lng: number
          p_medicine: string
          p_mood: string
          p_summary: string
          p_tasks: string[]
          p_visit_id: string
        }
        Returns: Database["public"]["Enums"]["booking_status"]
      }
      choose_caregiver: { Args: { p_shortlist_id: string }; Returns: string }
      claim_notifications: {
        Args: { p_limit?: number }
        Returns: {
          attempts: number
          channel: Database["public"]["Enums"]["notification_channel"]
          claimed_at: string | null
          created_at: string
          dedupe_key: string | null
          error: string | null
          id: string
          payload: NonNullable<Json>
          profile_id: string | null
          provider_ref: string | null
          send_after: string
          sent_at: string | null
          status: Database["public"]["Enums"]["notification_status"]
          template: string
          to_address: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "notifications"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_payout_transfers: {
        Args: { p_max?: number }
        Returns: {
          amount_kobo: number
          caregiver_name: string
          recipient_code: string
          reference: string
          transfer_id: string
        }[]
      }
      close_finance_month: {
        Args: { p_month: string; p_note?: string }
        Returns: undefined
      }
      complete_account_setup: {
        Args: { p_country: string; p_phone: string; p_role: string }
        Returns: undefined
      }
      confirm_completion: { Args: { p_booking_id: string }; Returns: undefined }
      confirm_shortlist_availability: {
        Args: { p_confirmed: boolean; p_shortlist_id: string }
        Returns: undefined
      }
      contact_numbers: {
        Args: Record<PropertyKey, never>
        Returns: {
          coordinator_phone: string
          emergency_number: string
        }[]
      }
      create_booking_request: {
        Args: {
          p_care_needs?: string[]
          p_contact_method?: string
          p_duties: string
          p_hours: number
          p_notes: string
          p_package_code: string
          p_recipient_id: string
          p_service_code: string
          p_start_date: string
          p_start_time: string
          p_terms_accepted?: boolean
          p_weekdays: number[]
        }
        Returns: string
      }
      create_refund: {
        Args: {
          p_amount_kobo?: number
          p_booking_id: string
          p_no_show?: boolean
          p_reason: string
          p_who: string
        }
        Returns: {
          amount_kobo: number
          paystack_reference: string
          refund_id: string
        }[]
      }
      decline_quote: {
        Args: { p_quote_id: string; p_reason?: string }
        Returns: undefined
      }
      enqueue_daily_notices: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      enqueue_reminders: { Args: Record<PropertyKey, never>; Returns: number }
      export_person: { Args: { p_profile_id: string }; Returns: Json }
      file_incident_report: {
        Args: {
          p_action: string
          p_booking_id: string
          p_category: string
          p_injured: boolean
          p_injury_details: string
          p_lat?: number
          p_lng?: number
          p_occurred_at: string
          p_severity: string
          p_told: string[]
          p_visit_id: string
          p_what: string
          p_where: string
          p_witnesses: string
        }
        Returns: {
          area_name: string
          caregiver_name: string
          coordinator_phone: string
          emergency_contact_name: string
          emergency_contact_phone: string
          emergency_number: string
          issue_id: string
          raised_by_name: string
          raised_by_role: string
          recipient_first_name: string
          service_name: string
          severity: Database["public"]["Enums"]["issue_severity"]
        }[]
      }
      finance_caregiver_totals: {
        Args: { p_from: string; p_to: string }
        Returns: {
          bookings: number
          caregiver_id: string
          full_name: string
          last_paid_at: string
          paid_kobo: number
          transfers: number
        }[]
      }
      finance_ledger: {
        Args: { p_from: string; p_to: string }
        Returns: {
          booking_id: string
          category: string
          description: string
          money_in: number
          money_out: number
          occurred_at: string
          reference: string
          source: string
          source_id: string
        }[]
      }
      finance_months_series: {
        Args: { p_last_month: string }
        Returns: {
          closed: boolean
          money_in: number
          money_out: number
          month: string
        }[]
      }
      finance_summary: { Args: { p_from: string; p_to: string }; Returns: Json }
      finish_notification: {
        Args: {
          p_error: string
          p_id: string
          p_ok: boolean
          p_provider_ref: string
          p_retry: boolean
        }
        Returns: undefined
      }
      forget_documents: {
        Args: { p_document_ids: string[]; p_photo_caregiver_ids: string[] }
        Returns: number
      }
      invite_care_contact: {
        Args: {
          p_can_manage: boolean
          p_email: string
          p_phone: string
          p_recipient_id: string
        }
        Returns: string
      }
      leave_care_circle: { Args: { p_contact_id: string }; Returns: undefined }
      log_issue: {
        Args: {
          p_booking_id: string
          p_description: string
          p_disputed_kobo?: number
          p_severity: string
          p_type: string
        }
        Returns: string
      }
      mark_no_match: {
        Args: { p_reason: string; p_request_id: string }
        Returns: undefined
      }
      match_candidates: {
        Args: { p_request_id: string }
        Returns: {
          caregiver_id: string
          completed_count: number
          distance_km: number
          full_name: string
          home_area: string
          languages: string[]
          phone: string
          rating: number
          reasons: Json
          review_count: number
          score: number
          shortlist_id: string
          years_experience: number
        }[]
      }
      move_caregiver_stage: {
        Args: {
          p_caregiver_id: string
          p_note?: string
          p_to: Database["public"]["Enums"]["caregiver_status"]
        }
        Returns: undefined
      }
      my_care_circles: {
        Args: Record<PropertyKey, never>
        Returns: {
          accepted_at: string
          can_manage_bookings: boolean
          care_recipient_id: string
          family_name: string
          id: string
          invited_at: string
          recipient_name: string
        }[]
      }
      my_offers: {
        Args: Record<PropertyKey, never>
        Returns: {
          age_band: Database["public"]["Enums"]["age_band"]
          area_name: string
          booking_id: string
          booking_status: Database["public"]["Enums"]["booking_status"]
          cancellation_terms: string
          coordinator_phone: string
          decline_reason: string
          duties: string
          end_at: string
          expires_at: string
          hours_per_visit: number
          offer_id: string
          pay_kobo: number
          responded_at: string
          service_name: string
          start_at: string
          status: Database["public"]["Enums"]["offer_status"]
          transport_at_cost: boolean
          transport_kobo: number
          visits: number
          weekdays: number[]
        }[]
      }
      my_reviews: {
        Args: Record<PropertyKey, never>
        Returns: {
          comment: string
          created_at: string
          rating: number
          service_name: string
        }[]
      }
      my_shifts: {
        Args: { p_from: string; p_to: string }
        Returns: {
          address: string
          age_band: Database["public"]["Enums"]["age_band"]
          area_name: string
          booking_id: string
          booking_status: Database["public"]["Enums"]["booking_status"]
          check_in_at: string
          check_out_at: string
          duties: string
          emergency_contact_name: string
          emergency_contact_phone: string
          health_notes: string
          lat: number
          lng: number
          mobility_notes: string
          paid: boolean
          recipient_first_name: string
          routines: string
          service_code: string
          service_name: string
          slot_end: string
          slot_start: string
          visit_id: string
        }[]
      }
      placement_payment_view: {
        Args: { p_token: string }
        Returns: {
          assignment_location: string
          caregiver_type: string
          email: string
          enquiry_id: string
          fee_caregivers: number
          fee_kind: string
          fee_kobo: number
          fee_urgent: boolean
          full_name: string
          guarantee_days: number
          guarantee_until: string
          paid_at: string
          payable: boolean
          start_on: string
        }[]
      }
      prepare_checkout: {
        Args: { p_booking_id: string; p_international: boolean }
        Returns: {
          amount_kobo: number
          fee_kobo: number
          payer_email: string
          reference: string
          split: boolean
          subaccount_code: string
          transaction_charge_kobo: number
        }[]
      }
      prepare_placement_checkout: {
        Args: { p_token: string }
        Returns: {
          amount_kobo: number
          enquiry_id: string
          payer_email: string
          reference: string
        }[]
      }
      purge_rate_hits: { Args: Record<PropertyKey, never>; Returns: number }
      quote_request: {
        Args: {
          p_hours: number
          p_international?: boolean
          p_package_code: string
          p_service_code: string
          p_start_date?: string
          p_weekdays?: number[]
        }
        Returns: {
          assessment_fee_kobo: number
          dated_uplift_kobo: number
          fee_bps: number
          fee_kobo: number
          hours: number
          international: boolean
          min_hours: number
          needs_review: boolean
          service_kobo: number
          total_kobo: number
          transport_at_cost: boolean
        }[]
      }
      raise_alert: {
        Args: {
          p_booking_id: string
          p_description: string
          p_kind: string
          p_lat?: number
          p_lng?: number
        }
        Returns: {
          area_name: string
          caregiver_name: string
          coordinator_phone: string
          emergency_contact_name: string
          emergency_contact_phone: string
          emergency_number: string
          issue_id: string
          raised_by_name: string
          raised_by_role: string
          recipient_first_name: string
          service_name: string
        }[]
      }
      raise_family_issue: {
        Args: {
          p_booking_id: string
          p_description: string
          p_disputed_kobo?: number
          p_type: string
        }
        Returns: string
      }
      rate_limit_hit: {
        Args: {
          p_bucket: string
          p_key_hash: string
          p_limit: number
          p_window_seconds: number
        }
        Returns: {
          allowed: boolean
          retry_after_seconds: number
        }[]
      }
      reconcile_paystack_day: {
        Args: { p_from: string; p_to: string; p_transactions: Json }
        Returns: number
      }
      record_alerts: {
        Args: { p_alerts: Json; p_issue_id: string }
        Returns: undefined
      }
      record_care_consent: {
        Args: {
          p_basis: Database["public"]["Enums"]["consent_basis"]
          p_consent_by: string
          p_recipient_id: string
        }
        Returns: string
      }
      record_didit_status: {
        Args: { p_session_id: string; p_status: string }
        Returns: undefined
      }
      record_offer_answer: {
        Args: { p_accept: boolean; p_offer_id: string; p_reason?: string }
        Returns: undefined
      }
      record_payout_transfer: {
        Args: {
          p_reason?: string
          p_reference: string
          p_status: string
          p_transfer_code?: string
        }
        Returns: undefined
      }
      record_paystack_charge: {
        Args: {
          p_amount_kobo: number
          p_card_country: string
          p_channel: string
          p_currency: string
          p_paid_at: string
          p_raw: Json
          p_reference: string
        }
        Returns: string
      }
      record_paystack_charge_failed: {
        Args: { p_raw: Json; p_reference: string }
        Returns: undefined
      }
      record_paystack_refund: {
        Args: {
          p_paystack_refund_id: string
          p_raw: Json
          p_status: string
          p_transaction_reference: string
        }
        Returns: string
      }
      record_placement_charge: {
        Args: {
          p_amount_kobo: number
          p_channel: string
          p_currency: string
          p_paid_at: string
          p_raw: Json
          p_reference: string
        }
        Returns: string
      }
      record_placement_charge_failed: {
        Args: { p_raw: Json; p_reference: string }
        Returns: undefined
      }
      refresh_due_payouts: { Args: Record<PropertyKey, never>; Returns: number }
      refresh_payout_queue: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      refund_quote: {
        Args: { p_booking_id: string; p_no_show?: boolean; p_who: string }
        Returns: {
          already_refunded_kobo: number
          caregiver_share_kobo: number
          hours_before: number
          paid_kobo: number
          refund_kobo: number
          rule: string
          share_bps: number
        }[]
      }
      release_payouts: {
        Args: { p_payout_ids: string[] }
        Returns: {
          kobo_released: number
          payouts_released: number
        }[]
      }
      release_unpaid_booking: {
        Args: { p_booking_id: string }
        Returns: string
      }
      remove_from_shortlist: {
        Args: { p_shortlist_id: string }
        Returns: undefined
      }
      reopen_finance_month: {
        Args: { p_month: string; p_reason: string }
        Returns: undefined
      }
      reopen_offer: { Args: { p_booking_id: string }; Returns: string }
      replace_caregiver: {
        Args: {
          p_booking_id: string
          p_new_caregiver_id: string
          p_reason: string
          p_strike?: boolean
        }
        Returns: string
      }
      request_placement_payment: {
        Args: {
          p_caregivers: number
          p_enquiry_id: string
          p_fee_kind: string
          p_start_on: string
          p_urgent: boolean
        }
        Returns: string
      }
      request_shortlist: {
        Args: { p_request_id: string }
        Returns: {
          bio: string
          caregiver_id: string
          chosen: boolean
          first_name: string
          languages: string[]
          photo_path: string
          rating: number
          review_count: number
          services: string[]
          shortlist_id: string
          years_experience: number
        }[]
      }
      resolve_issue: {
        Args: {
          p_caregiver_keeps_kobo?: number
          p_issue_id: string
          p_outcome: string
        }
        Returns: {
          booking_status: Database["public"]["Enums"]["booking_status"]
          family_refund_kobo: number
        }[]
      }
      respond_to_offer: {
        Args: { p_accept: boolean; p_offer_id: string; p_reason?: string }
        Returns: undefined
      }
      retention_due_files: {
        Args: Record<PropertyKey, never>
        Returns: {
          bucket: string
          caregiver_id: string
          document_id: string
          storage_path: string
        }[]
      }
      retry_payout: { Args: { p_payout_id: string }; Returns: undefined }
      review_booking_request: {
        Args: { p_note: string; p_request_id: string }
        Returns: undefined
      }
      scheduler_status: { Args: Record<PropertyKey, never>; Returns: Json }
      send_quote: { Args: { p_quote_id: string }; Returns: undefined }
      send_shortlist: {
        Args: { p_request_id: string; p_shortlist_ids: string[] }
        Returns: number
      }
      set_placement_status: {
        Args: {
          p_closed_reason?: string
          p_enquiry_id: string
          p_note?: string
          p_status: Database["public"]["Enums"]["placement_status"]
        }
        Returns: undefined
      }
      set_refund_result: {
        Args: {
          p_failed: boolean
          p_paystack_refund_id: string
          p_refund_id: string
        }
        Returns: undefined
      }
      start_request_review: {
        Args: { p_request_id: string }
        Returns: undefined
      }
      submit_caregiver_application: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      submit_review: {
        Args: { p_booking_id: string; p_comment?: string; p_rating: number }
        Returns: string
      }
      sweep_offers: { Args: Record<PropertyKey, never>; Returns: number }
      sync_cron_secret: { Args: { p_secret: string }; Returns: undefined }
      update_finance_entry: {
        Args: {
          p_amount_kobo: number
          p_category: string
          p_counterparty: string
          p_description: string
          p_id: string
          p_occurred_on: string
          p_paid_via: string
          p_receipt_path: string
          p_reference: string
        }
        Returns: undefined
      }
      update_issue: {
        Args: {
          p_investigating?: boolean
          p_issue_id: string
          p_note?: string
          p_owner_id?: string
          p_severity?: string
        }
        Returns: undefined
      }
      void_finance_entry: {
        Args: { p_id: string; p_reason: string }
        Returns: undefined
      }
      withdraw_quote: { Args: { p_quote_id: string }; Returns: undefined }
    }
    Enums: {
      age_band: "infant" | "child" | "teen" | "adult" | "older_adult"
      blog_post_status: "draft" | "published"
      booking_status:
        | "awaiting_payment"
        | "confirmed"
        | "in_progress"
        | "review_window"
        | "issue_raised"
        | "completed"
        | "cancelled"
      care_waitlist_status: "waiting" | "notified" | "closed"
      caregiver_service_status: "pending" | "approved" | "rejected"
      caregiver_status:
        | "applied"
        | "checks"
        | "interview"
        | "approved"
        | "suspended"
        | "rejected"
      check_result: "pending" | "passed" | "failed"
      check_type:
        | "id"
        | "address"
        | "guarantor"
        | "reference"
        | "interview"
        | "practical"
      consent_basis:
        | "recipient_consent"
        | "legal_authority"
        | "parent_or_guardian"
      consent_subject:
        | "background_checks"
        | "provider_agreement"
        | "recipient_care"
        | "authorised_contact_sharing"
        | "privacy_notice"
      custom_care_status:
        | "new"
        | "under_review"
        | "quote_sent"
        | "accepted"
        | "declined"
        | "closed"
      document_status: "uploaded" | "verified" | "rejected" | "expired"
      document_type:
        | "id"
        | "certificate"
        | "reference"
        | "police_certificate"
        | "other"
        | "caregiver_certificate"
        | "bls_certificate"
      issue_severity: "low" | "medium" | "high" | "critical"
      issue_status: "open" | "investigating" | "resolved" | "closed"
      issue_type: "complaint" | "dispute" | "incident" | "emergency"
      notification_channel: "email" | "sms" | "whatsapp"
      notification_status: "queued" | "sent" | "failed"
      offer_status: "sent" | "accepted" | "declined" | "expired"
      package_kind: "shift" | "weekly" | "monthly"
      payment_status:
        | "initialized"
        | "paid"
        | "failed"
        | "refunded"
        | "partially_refunded"
      payout_status: "pending" | "eligible" | "on_hold" | "released" | "failed"
      placement_status:
        | "new"
        | "under_review"
        | "info_needed"
        | "quote_sent"
        | "sourcing"
        | "candidates_shared"
        | "placed"
        | "follow_up"
        | "completed"
        | "closed"
      profile_status: "active" | "suspended" | "deleted"
      quote_status: "draft" | "sent" | "accepted" | "declined" | "withdrawn"
      refund_status: "pending" | "processed" | "failed"
      request_status:
        | "requested"
        | "shortlisted"
        | "booked"
        | "no_match"
        | "cancelled"
      support_sender: "visitor" | "staff" | "system"
      support_status: "open" | "closed"
      support_topic:
        | "booking"
        | "existing_booking"
        | "applying"
        | "caregiver"
        | "other"
      user_role: "family" | "caregiver" | "coordinator" | "admin"
      waitlist_status: "new" | "contacted" | "invited" | "not_suitable"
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
    Enums: {
      age_band: ["infant", "child", "teen", "adult", "older_adult"],
      blog_post_status: ["draft", "published"],
      booking_status: [
        "awaiting_payment",
        "confirmed",
        "in_progress",
        "review_window",
        "issue_raised",
        "completed",
        "cancelled",
      ],
      care_waitlist_status: ["waiting", "notified", "closed"],
      caregiver_service_status: ["pending", "approved", "rejected"],
      caregiver_status: [
        "applied",
        "checks",
        "interview",
        "approved",
        "suspended",
        "rejected",
      ],
      check_result: ["pending", "passed", "failed"],
      check_type: [
        "id",
        "address",
        "guarantor",
        "reference",
        "interview",
        "practical",
      ],
      consent_basis: [
        "recipient_consent",
        "legal_authority",
        "parent_or_guardian",
      ],
      consent_subject: [
        "background_checks",
        "provider_agreement",
        "recipient_care",
        "authorised_contact_sharing",
        "privacy_notice",
      ],
      custom_care_status: [
        "new",
        "under_review",
        "quote_sent",
        "accepted",
        "declined",
        "closed",
      ],
      document_status: ["uploaded", "verified", "rejected", "expired"],
      document_type: [
        "id",
        "certificate",
        "reference",
        "police_certificate",
        "other",
        "caregiver_certificate",
        "bls_certificate",
      ],
      issue_severity: ["low", "medium", "high", "critical"],
      issue_status: ["open", "investigating", "resolved", "closed"],
      issue_type: ["complaint", "dispute", "incident", "emergency"],
      notification_channel: ["email", "sms", "whatsapp"],
      notification_status: ["queued", "sent", "failed"],
      offer_status: ["sent", "accepted", "declined", "expired"],
      package_kind: ["shift", "weekly", "monthly"],
      payment_status: [
        "initialized",
        "paid",
        "failed",
        "refunded",
        "partially_refunded",
      ],
      payout_status: ["pending", "eligible", "on_hold", "released", "failed"],
      placement_status: [
        "new",
        "under_review",
        "info_needed",
        "quote_sent",
        "sourcing",
        "candidates_shared",
        "placed",
        "follow_up",
        "completed",
        "closed",
      ],
      profile_status: ["active", "suspended", "deleted"],
      quote_status: ["draft", "sent", "accepted", "declined", "withdrawn"],
      refund_status: ["pending", "processed", "failed"],
      request_status: [
        "requested",
        "shortlisted",
        "booked",
        "no_match",
        "cancelled",
      ],
      support_sender: ["visitor", "staff", "system"],
      support_status: ["open", "closed"],
      support_topic: [
        "booking",
        "existing_booking",
        "applying",
        "caregiver",
        "other",
      ],
      user_role: ["family", "caregiver", "coordinator", "admin"],
      waitlist_status: ["new", "contacted", "invited", "not_suitable"],
    },
  },
} as const
