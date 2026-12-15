-- Row level security on every table.
-- Model:
--   * end users read only their own rows, plus what a paid booking or a Family Care Circle grant opens up
--   * end users write only rows they own, and guard triggers protect trust-bearing columns
--   * money and booking state change only through server code (service role) or staff
--   * staff rights need two-step sign-in (aal2), checked in private.is_staff()

-- Anonymous visitors only ever read the public rate card.
revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
grant select on public.services, public.packages, public.service_areas, public.settings to anon;

-- Append-only and server-only tables.
revoke insert, update, delete, truncate on public.audit_log from authenticated;
revoke all on public.paystack_events from authenticated;

do $$
declare t text;
begin
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Reference data and settings
-- ---------------------------------------------------------------------------
create policy "public reads active services" on public.services
  for select to anon, authenticated using (active or (select private.is_staff()));
create policy "admins manage services" on public.services
  for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "public reads active packages" on public.packages
  for select to anon, authenticated using (active or (select private.is_staff()));
create policy "admins manage packages" on public.packages
  for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "public reads active areas" on public.service_areas
  for select to anon, authenticated using (active or (select private.is_staff()));
create policy "admins manage areas" on public.service_areas
  for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "public reads public settings" on public.settings
  for select to anon, authenticated using (is_public or (select private.is_staff()));
create policy "admins manage settings" on public.settings
  for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- Profiles and caregivers
-- ---------------------------------------------------------------------------
create policy "read own, staff, or linked by paid booking" on public.profiles
  for select to authenticated using (
    user_id = (select auth.uid())
    or (select private.is_staff())
    or private.profile_linked_by_live_booking(id)
  );
create policy "update own profile" on public.profiles
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "staff update profiles" on public.profiles
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "read own caregiver record, staff, or booked family" on public.caregivers
  for select to authenticated using (
    profile_id = (select private.current_profile_id())
    or (select private.is_staff())
    or private.family_has_live_booking_with(id)
  );
create policy "update own caregiver record" on public.caregivers
  for update to authenticated
  using (profile_id = (select private.current_profile_id()))
  with check (profile_id = (select private.current_profile_id()));
create policy "staff manage caregivers" on public.caregivers
  for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "caregiver reads own services" on public.caregiver_services
  for select to authenticated using (caregiver_id = (select private.current_caregiver_id()));
create policy "caregiver applies for a service" on public.caregiver_services
  for insert to authenticated with check (
    caregiver_id = (select private.current_caregiver_id())
    and status = 'pending' and approved_by is null and approved_at is null
  );
create policy "caregiver withdraws a pending service" on public.caregiver_services
  for delete to authenticated using (caregiver_id = (select private.current_caregiver_id()) and status = 'pending');
create policy "staff manage caregiver services" on public.caregiver_services
  for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "caregiver reads own documents" on public.caregiver_documents
  for select to authenticated using (caregiver_id = (select private.current_caregiver_id()));
create policy "caregiver uploads a document" on public.caregiver_documents
  for insert to authenticated with check (
    caregiver_id = (select private.current_caregiver_id()) and status = 'uploaded' and reviewed_by is null
  );
create policy "caregiver removes an unreviewed document" on public.caregiver_documents
  for delete to authenticated using (caregiver_id = (select private.current_caregiver_id()) and status = 'uploaded');
create policy "staff manage documents" on public.caregiver_documents
  for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "caregiver manages own references" on public.caregiver_references
  for all to authenticated
  using (caregiver_id = (select private.current_caregiver_id()))
  with check (caregiver_id = (select private.current_caregiver_id()) and contacted_at is null);
create policy "staff manage references" on public.caregiver_references
  for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "staff manage checks" on public.caregiver_checks
  for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "caregiver reads own strikes" on public.caregiver_strikes
  for select to authenticated using (caregiver_id = (select private.current_caregiver_id()));
create policy "staff manage strikes" on public.caregiver_strikes
  for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "caregiver manages own availability" on public.availability
  for all to authenticated
  using (caregiver_id = (select private.current_caregiver_id()))
  with check (caregiver_id = (select private.current_caregiver_id()));
create policy "staff manage availability" on public.availability
  for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "caregiver manages own blocked dates" on public.availability_blocks
  for all to authenticated
  using (caregiver_id = (select private.current_caregiver_id()))
  with check (caregiver_id = (select private.current_caregiver_id()));
create policy "staff manage blocked dates" on public.availability_blocks
  for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

-- ---------------------------------------------------------------------------
-- Families, recipients, passport, Family Care Circle
-- ---------------------------------------------------------------------------
-- Authorised contacts are deliberately absent here: they see visits, nothing else.
create policy "family, staff, or caregiver on a paid booking read recipients" on public.care_recipients
  for select to authenticated using (
    family_profile_id = (select private.current_profile_id())
    or (select private.is_staff())
    or private.caregiver_assigned_to_recipient(id)
  );
create policy "family manages own recipients" on public.care_recipients
  for all to authenticated
  using (family_profile_id = (select private.current_profile_id()))
  with check (family_profile_id = (select private.current_profile_id()));
create policy "staff update recipients" on public.care_recipients
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "family, staff, or assigned caregiver read the passport" on public.support_passports
  for select to authenticated using (
    private.owns_recipient(care_recipient_id)
    or (select private.is_staff())
    or private.caregiver_assigned_to_recipient(care_recipient_id)
  );
create policy "family manages the passport" on public.support_passports
  for all to authenticated
  using (private.owns_recipient(care_recipient_id))
  with check (private.owns_recipient(care_recipient_id));
create policy "staff manage passports" on public.support_passports
  for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "family, the contact, or staff read circle members" on public.authorised_contacts
  for select to authenticated using (
    family_profile_id = (select private.current_profile_id())
    or contact_profile_id = (select private.current_profile_id())
    or (select private.is_staff())
  );
-- Contacts can be added only for the family's own recipient, and only once consent is on record.
create policy "family adds circle members with consent" on public.authorised_contacts
  for insert to authenticated with check (
    family_profile_id = (select private.current_profile_id())
    and accepted_at is null
    and exists (
      select 1 from public.care_recipients r
      where r.id = care_recipient_id
        and r.family_profile_id = (select private.current_profile_id())
        and r.consent_recorded_at is not null
    )
  );
create policy "family edits or removes circle members" on public.authorised_contacts
  for update to authenticated
  using (family_profile_id = (select private.current_profile_id()))
  with check (family_profile_id = (select private.current_profile_id()) and private.owns_recipient(care_recipient_id));
create policy "family deletes circle members" on public.authorised_contacts
  for delete to authenticated using (family_profile_id = (select private.current_profile_id()));
create policy "staff manage circle members" on public.authorised_contacts
  for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "family manages own blocks" on public.family_blocks
  for all to authenticated
  using (family_profile_id = (select private.current_profile_id()))
  with check (family_profile_id = (select private.current_profile_id()));
create policy "staff read blocks" on public.family_blocks
  for select to authenticated using ((select private.is_staff()));

create policy "family reads own subscriptions" on public.care_circle_subscriptions
  for select to authenticated using (family_profile_id = (select private.current_profile_id()));
create policy "staff manage subscriptions" on public.care_circle_subscriptions
  for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "read own consents" on public.consents
  for select to authenticated using (profile_id = (select private.current_profile_id()) or (select private.is_staff()));
create policy "give own consent" on public.consents
  for insert to authenticated with check (profile_id = (select private.current_profile_id()) and withdrawn_at is null);

-- ---------------------------------------------------------------------------
-- Requests, matching, bookings, visits
-- Requests and bookings are created by server code so prices are never taken from the browser.
-- ---------------------------------------------------------------------------
create policy "requests: family, managing contact, offered caregiver, staff" on public.booking_requests
  for select to authenticated using (
    family_profile_id = (select private.current_profile_id())
    or private.contact_can_manage(care_recipient_id)
    or (select private.is_staff())
    or private.caregiver_offered_request(id)
  );
create policy "staff manage requests" on public.booking_requests
  for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "bookings: family, managing contact, assigned caregiver, staff" on public.bookings
  for select to authenticated using (
    family_profile_id = (select private.current_profile_id())
    or private.contact_can_manage(care_recipient_id)
    or caregiver_id = (select private.current_caregiver_id())
    or (select private.is_staff())
  );
create policy "staff manage bookings" on public.bookings
  for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

-- Families see shortlisted caregivers through a server function that hides surname and phone.
create policy "staff manage shortlists" on public.shortlists
  for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "caregiver reads own offers" on public.offers
  for select to authenticated using (caregiver_id = (select private.current_caregiver_id()));
create policy "staff manage offers" on public.offers
  for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "family side, caregiver, circle, or staff read visits" on public.visits
  for select to authenticated using (
    private.booking_visible_to_family_side(booking_id)
    or private.booking_assigned_to_me(booking_id)
    or private.contact_can_view_booking(booking_id)
    or (select private.is_staff())
  );
create policy "staff manage visits" on public.visits
  for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

-- ---------------------------------------------------------------------------
-- Money: read-only for end users, written by server code (webhook, admin actions).
-- ---------------------------------------------------------------------------
create policy "payer or staff read payments" on public.payments
  for select to authenticated using (payer_profile_id = (select private.current_profile_id()) or (select private.is_staff()));

create policy "payer or staff read refunds" on public.refunds
  for select to authenticated using (
    (select private.is_staff())
    or exists (
      select 1 from public.payments p
      where p.id = payment_id and p.payer_profile_id = (select private.current_profile_id())
    )
  );

create policy "caregiver or staff read payouts" on public.payouts
  for select to authenticated using (caregiver_id = (select private.current_caregiver_id()) or (select private.is_staff()));
create policy "staff hold or release payouts" on public.payouts
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

-- paystack_events: RLS on, no policies; only the service role touches it.

-- ---------------------------------------------------------------------------
-- Issues, reviews, notifications, audit
-- ---------------------------------------------------------------------------
-- Issues and emergencies are raised through server code so holds and alerts happen together.
create policy "raiser or staff read issues" on public.issues
  for select to authenticated using (raised_by = (select private.current_profile_id()) or (select private.is_staff()));
create policy "staff manage issues" on public.issues
  for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "family, caregiver, or staff read reviews" on public.reviews
  for select to authenticated using (
    family_profile_id = (select private.current_profile_id())
    or (caregiver_id = (select private.current_caregiver_id()) and visible)
    or (select private.is_staff())
  );
create policy "family reviews a completed booking once" on public.reviews
  for insert to authenticated with check (
    family_profile_id = (select private.current_profile_id())
    and visible
    and exists (
      select 1 from public.bookings b
      where b.id = booking_id
        and b.family_profile_id = (select private.current_profile_id())
        and b.caregiver_id = reviews.caregiver_id
        and b.status = 'completed'
    )
  );
create policy "staff moderate reviews" on public.reviews
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "read own notifications" on public.notifications
  for select to authenticated using (profile_id = (select private.current_profile_id()) or (select private.is_staff()));

create policy "admins read the audit log" on public.audit_log
  for select to authenticated using ((select private.is_admin()));
