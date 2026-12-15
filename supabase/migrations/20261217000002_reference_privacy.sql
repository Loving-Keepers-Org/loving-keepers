-- Caregivers add and remove their own references but cannot change one afterwards, so they
-- cannot clear "contacted" or write into staff fields. What a referee says is recorded by staff
-- in caregiver_checks (staff only), never on the reference row the caregiver can read.

drop policy "caregiver manages own references" on public.caregiver_references;

create policy "caregiver reads own references" on public.caregiver_references
  for select to authenticated using (caregiver_id = (select private.current_caregiver_id()));

create policy "caregiver adds a reference" on public.caregiver_references
  for insert to authenticated
  with check (caregiver_id = (select private.current_caregiver_id()) and contacted_at is null and notes = '');

create policy "caregiver removes an uncalled reference" on public.caregiver_references
  for delete to authenticated
  using (caregiver_id = (select private.current_caregiver_id()) and contacted_at is null);
