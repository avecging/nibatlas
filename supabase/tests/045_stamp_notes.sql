begin;
select no_plan();
insert into auth.users(id,aud,role,email) values
 ('10000000-0000-4000-8000-000000000451','authenticated','authenticated','note-one@example.test'),
 ('10000000-0000-4000-8000-000000000452','authenticated','authenticated','note-two@example.test');
insert into public.stamp_collections(id,user_id,stamp_id,shop_id,stamp_design_version,
 shop_timezone,verification_method,verification_version,shop_name_snapshot,place_snapshot,stamp_snapshot)
values('20000000-0000-4000-8000-000000000451','10000000-0000-4000-8000-000000000451',
 '00000000-0000-4000-8000-000000000601','00000000-0000-4000-8000-000000000301',1,
 'Asia/Singapore','geofence',1,'Historical name',
 '{"countryCode":"SG","countryLabel":"Singapore","localityName":"Historical locality","localitySlug":"singapore"}',
 '{"id":"00000000-0000-4000-8000-000000000601","designVersion":1,"artworkKind":"generated_template","ink":"teal","paletteVersion":1,"templateData":{"tier":"shop","motif":"storefront"}}');
create temporary table seen(revision uuid);
grant all on seen to authenticated;

select ok(not has_table_privilege('authenticated','public.stamp_notes','SELECT,INSERT,UPDATE,DELETE'),'browsers have no direct table access');
select ok(not has_table_privilege('service_role','public.stamp_notes','SELECT,INSERT,UPDATE,DELETE'),'service role cannot read private notes');
select ok(not has_function_privilege(r,f,'EXECUTE'), r||' cannot execute '||f)
from unnest(array['anon','service_role']) r, unnest(array['public.read_stamp_note(uuid)',
 'public.save_stamp_note(uuid,text,uuid)','public.delete_stamp_note(uuid,uuid)','public.stamp_note_json(uuid)']) f;
select ok(not has_function_privilege('authenticated','public.stamp_note_json(uuid)','EXECUTE'),'the unchecked helper is not callable by readers');

select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000451","role":"authenticated"}',true);
set local role authenticated;
select is(public.read_stamp_note('20000000-0000-4000-8000-000000000451'),'{"code":"ok","note":null}'::jsonb,'a new stamp has no note');
select is(public.save_stamp_note('20000000-0000-4000-8000-000000000451',E'  First visit\r\n',null)->'note'->>'body','First visit','owner creates a note');
insert into seen select (public.read_stamp_note('20000000-0000-4000-8000-000000000451')->'note'->>'revision')::uuid;
select is(public.save_stamp_note('20000000-0000-4000-8000-000000000451','First visit',(select revision from seen))->'note'->>'revision',
 (select revision::text from seen),'unchanged save preserves revision');
select is(public.save_stamp_note('20000000-0000-4000-8000-000000000451',E' A\r\nB ',(select revision from seen))->'note'->>'body',
 E'A\nB','direct RPC normalizes newlines and trims');
update seen set revision=(public.read_stamp_note('20000000-0000-4000-8000-000000000451')->'note'->>'revision')::uuid;
select is(public.save_stamp_note('20000000-0000-4000-8000-000000000451','First visit',(select revision from seen))->>'code','ok','restore original text');
update seen set revision=(public.read_stamp_note('20000000-0000-4000-8000-000000000451')->'note'->>'revision')::uuid;
select is(public.save_stamp_note('20000000-0000-4000-8000-000000000451','Other tab',null)->>'code','conflict','a second create does not overwrite');
select is(public.save_stamp_note('20000000-0000-4000-8000-000000000451','First visit',null)->>'code','ok','a retried create is already saved');
select is(public.save_stamp_note('20000000-0000-4000-8000-000000000451','Edited',(select revision from seen))->'note'->>'body','Edited','owner edits a note');
select is(public.save_stamp_note('20000000-0000-4000-8000-000000000451','Stale',(select revision from seen))->>'code','conflict','a stale edit does not overwrite');
select is(public.delete_stamp_note('20000000-0000-4000-8000-000000000451',(select revision from seen))->>'code','conflict','a stale delete keeps the newer note');
select is(public.read_stamp_note('20000000-0000-4000-8000-000000000451')->'note'->>'body','Edited','the newer note survived both');

select lives_ok($$select public.save_stamp_note('20000000-0000-4000-8000-000000000451',repeat('墨',2000),
 (public.read_stamp_note('20000000-0000-4000-8000-000000000451')->'note'->>'revision')::uuid)$$,'2000 characters are counted as characters, not bytes');
select throws_ok($$select public.save_stamp_note('20000000-0000-4000-8000-000000000451',repeat('a',2001),
 (public.read_stamp_note('20000000-0000-4000-8000-000000000451')->'note'->>'revision')::uuid)$$,'23514',null,'2001 characters are refused');
select throws_ok($$select public.save_stamp_note('20000000-0000-4000-8000-000000000451',E' \n ',
 (public.read_stamp_note('20000000-0000-4000-8000-000000000451')->'note'->>'revision')::uuid)$$,'23514',null,'a blank note is refused');

select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000452","role":"authenticated"}',true);
select is(public.read_stamp_note('20000000-0000-4000-8000-000000000451'),'{"code":"not_found"}'::jsonb,'another reader cannot see the note');
select is(public.save_stamp_note('20000000-0000-4000-8000-000000000451','Mine now',null)->>'code','not_found','another reader cannot write it');
select is(public.delete_stamp_note('20000000-0000-4000-8000-000000000451',gen_random_uuid())->>'code','not_found','another reader cannot delete it');
select throws_ok($$select * from public.stamp_notes$$,'42501',null,'direct table reads are refused');
select throws_ok($$delete from public.stamp_notes$$,'42501',null,'direct table writes are refused');
-- Even if a later migration granted the table by mistake, RLS still denies every row.
reset role;
grant select,insert,update,delete on public.stamp_notes to authenticated;
set local role authenticated;
select is((select count(*) from public.stamp_notes),0::bigint,'RLS hides every note from direct reads');
select is_empty($$update public.stamp_notes set body='Taken' returning 1$$,'RLS denies direct updates');
select is_empty($$delete from public.stamp_notes returning 1$$,'RLS denies direct deletes');
select throws_ok($$insert into public.stamp_notes(collection_id,body) values('20000000-0000-4000-8000-000000000451','Taken')$$,'42501',null,'RLS denies direct inserts');
reset role;
revoke all on public.stamp_notes from authenticated;
set local role authenticated;
select is(public.read_stamp_note(gen_random_uuid())->>'code','not_found','an unknown collection gives the same answer');
select set_config('request.jwt.claims','{"role":"authenticated"}',true);
select throws_ok($$select public.read_stamp_note('20000000-0000-4000-8000-000000000451')$$,'42501','Authentication required','a missing subject is refused');

select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000451","role":"authenticated"}',true);
select is(public.delete_stamp_note('20000000-0000-4000-8000-000000000451',
 (public.read_stamp_note('20000000-0000-4000-8000-000000000451')->'note'->>'revision')::uuid)->>'code','ok','owner deletes the note');
select is(public.delete_stamp_note('20000000-0000-4000-8000-000000000451',gen_random_uuid())->>'code','ok','a repeated delete is harmless');
select is(public.save_stamp_note('20000000-0000-4000-8000-000000000451','Ghost',(select revision from seen))->>'code','conflict','an edit cannot silently revive a deleted note');
select is(jsonb_array_length(public.list_stamp_collections()),1,'deleting a note keeps the stamp');
select is(public.save_stamp_note('20000000-0000-4000-8000-000000000451','Last',null)->>'code','ok','a note can be written again');
reset role;
delete from auth.users where id='10000000-0000-4000-8000-000000000451';
select is((select count(*) from public.stamp_notes),0::bigint,'deleting the account deletes its notes');
select * from finish();
rollback;
