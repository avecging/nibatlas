begin;
select no_plan();
-- Collectible editions (#70, phase 3). Shop, people and artwork are synthetic.
insert into auth.users(id) select ('70460000-0000-4000-8000-0000000000'||n)::uuid from unnest(array['01','02','03','04','05','06']) n;
select public.assign_profile_role('70460000-0000-4000-8000-000000000001','admin');
select public.assign_profile_role('70460000-0000-4000-8000-000000000002','editor');
create function pg_temp.ed(actor int,action text,payload jsonb default '{}') returns jsonb language sql as $$
 select public.stamp_edition_operation(('70460000-0000-4000-8000-00000000000'||actor)::uuid,'staging','00000000-0000-4000-8000-000000000301',action,payload) $$;
create function pg_temp.edition(n int) returns jsonb language sql as $$
 select e from jsonb_array_elements(pg_temp.ed(1,'list')) e where (e->>'number')::int=n $$;
create function pg_temp.release(n int,actor int default 1) returns jsonb language sql as $$
 select pg_temp.ed(actor,'release',jsonb_build_object('stampId',pg_temp.edition(n)->'stampId','revision',pg_temp.edition(n)->'revision',
  'currentStampId',(select id from public.stamps where shop_id='00000000-0000-4000-8000-000000000301' and status='active'))) $$;
create function pg_temp.upload(version uuid,hash text) returns void language plpgsql as $$
declare up uuid:=gen_random_uuid(); begin
 insert into public.media_uploads(id,created_by,environment,shop_id,artwork_version_id,purpose,storage_key,sha256,byte_size,content_type,status,width,height,validated_at,expires_at,source_ref,rights_basis)
 values(up,'70460000-0000-4000-8000-000000000002','staging','00000000-0000-4000-8000-000000000301',version,'artwork_png','staging/media/'||up||'/v1/'||repeat(hash,64)||'.png',repeat(hash,64),100,'image/png','validated',1200,800,now(),now()+interval '1 day',null,null);
 perform public.stamp_artwork_draft_operation('70460000-0000-4000-8000-000000000002','staging','00000000-0000-4000-8000-000000000301','attach',jsonb_build_object('versionId',version,'uploadId',up)); end $$;
create function pg_temp.fix(person uuid,request uuid) returns jsonb language plpgsql as $$
declare k bytea; iv bytea:=extensions.gen_random_bytes(16); ct bytea; p extensions.geometry; begin
 select encryption_key into k from stamp_private.verification_nonces where request_id=request;
 select location into p from public.shops where id='00000000-0000-4000-8000-000000000301';
 ct:=extensions.encrypt_iv(convert_to(jsonb_build_object('latitude',extensions.st_y(p),'longitude',extensions.st_x(p),'accuracy',10)::text,'UTF8'),substring(k from 1 for 32),iv,'aes-cbc/pad:pkcs');
 return jsonb_build_object('iv',encode(iv,'hex'),'ciphertext',encode(ct,'hex'),'mac',encode(extensions.hmac(iv||ct,substring(k from 33 for 32),'sha256'),'hex')); end $$;
create function pg_temp.step(who int,request uuid,action text) returns text language plpgsql as $$
declare person uuid:=('70460000-0000-4000-8000-00000000000'||who)::uuid; payload jsonb:='{}'; begin
 if action='verify' then payload:=pg_temp.fix(person,request);
 elsif action='collect' then payload:='{"confirmedAtShop":true,"countryLabel":"Singapore"}'; end if;
 return public.stamp_verification_action(action,person,'00000000-0000-4000-8000-000000000301',request,encode(extensions.digest(request::text,'sha256'),'hex'),payload)->>'code'; end $$;
create function pg_temp.visit(who int) returns text language plpgsql as $$
declare r uuid:=gen_random_uuid(); c text; begin
 c:=pg_temp.step(who,r,'nonce'); if c<>'nonce_issued' then return c; end if;
 c:=pg_temp.step(who,r,'verify'); if c<>'confirmation_required' then return c; end if;
 return pg_temp.step(who,r,'collect'); end $$;

-- One edition: nothing new anywhere.
select is(pg_temp.edition(1)->>'state','current','the existing stamp is edition 1');
select is(jsonb_array_length(pg_temp.edition(1)->'periods'),1,'with one open period');
select ok(not public.shop_detail((select slug from public.shops where id='00000000-0000-4000-8000-000000000301')) ? 'currentStamp','a shop with one edition says nothing about its stamp');
select is(pg_temp.visit(3),'success','a reader collects A');
create temp table kept as select id,to_jsonb(c) v from public.stamp_collections c where user_id='70460000-0000-4000-8000-000000000003';
select ok(not (select v->'stamp_snapshot' ? 'editionLabel' from kept),'an unnamed edition adds nothing to the snapshot');

-- Drafting B.
select throws_ok($$select pg_temp.ed(3,'list')$$,'42501',null,'readers cannot use edition tools');
select lives_ok($$select pg_temp.ed(2,'create','{"label":"  Festive ","origin":"commissioned","creatorName":"Synthetic Artist","creatorUrl":"https://example.test/a","ink":"plum"}')$$,'an editor starts a draft edition');
select is(pg_temp.edition(2)->>'label','Festive','its name is trimmed');
select throws_ok($$select pg_temp.ed(2,'create','{"origin":"commissioned","ink":"plum"}')$$,'23505',null,'one draft at a time');
select is((select count(*) from jsonb_array_elements(public.stamp_artwork_draft_operation('70460000-0000-4000-8000-000000000001','staging','00000000-0000-4000-8000-000000000301','list')) v where v->>'stampId'<>'00000000-0000-4000-8000-000000000601'),0::bigint,'review and publication are never offered the draft edition');
select throws_ok($$select pg_temp.release(2)$$,'22023',null,'no release without artwork');
select pg_temp.upload((pg_temp.edition(2)#>>'{versions,0,id}')::uuid,'2');
select throws_ok($$select pg_temp.release(2)$$,'22023',null,'no release without an outline');
select throws_ok($$select pg_temp.ed(2,'outline',jsonb_build_object('versionId',pg_temp.edition(2)#>>'{versions,0,id}','path','M0 0L9 9L0 9Z"/><script>'))$$,'23514',null,'an outline is only a path');
select lives_ok($$select pg_temp.ed(2,'outline',jsonb_build_object('versionId',pg_temp.edition(2)#>>'{versions,0,id}','path','M10 10L290 10L290 190Z'))$$,'the outline is saved');
select throws_ok($$select public.stamp_artwork_draft_operation('70460000-0000-4000-8000-000000000001','staging','00000000-0000-4000-8000-000000000301','activate',jsonb_build_object('versionId',pg_temp.edition(2)#>'{versions,0,id}','revision',pg_temp.edition(2)#>'{versions,0,revision}'))$$,'22023',null,'ordinary activation cannot release an edition');
select throws_ok($$select pg_temp.release(2,2)$$,'42501',null,'an editor cannot release');
select throws_ok($$select pg_temp.ed(1,'release',jsonb_build_object('stampId',pg_temp.edition(2)->'stampId','revision',repeat('0',32),'currentStampId','00000000-0000-4000-8000-000000000601'))$$,'PT409',null,'a stale page cannot release');
select throws_ok($$select pg_temp.ed(1,'release',jsonb_build_object('stampId',pg_temp.edition(2)->'stampId','revision',pg_temp.edition(2)->'revision','currentStampId',pg_temp.edition(2)->'stampId'))$$,'PT409',null,'nor against the wrong current edition');
select ok(not public.shop_detail((select slug from public.shops where id='00000000-0000-4000-8000-000000000301')) ? 'currentStamp','a draft edition is not public');

-- A private, unused fix must not claim the picture for good.
select public.stamp_artwork_draft_operation('70460000-0000-4000-8000-000000000002','staging','00000000-0000-4000-8000-000000000301','create','{"origin":"commissioned","ink":"plum"}');
select pg_temp.upload((pg_temp.edition(1)#>>'{versions,0,id}')::uuid,'2');

-- Check-ins are under way when B is released.
select is(pg_temp.step(5,'70460000-0000-4000-8000-0000000000b1','nonce'),'nonce_issued','another newcomer is still finding their location');
select is(pg_temp.step(4,'70460000-0000-4000-8000-0000000000a1','nonce'),'nonce_issued','a newcomer starts checking in');
select is(pg_temp.step(4,'70460000-0000-4000-8000-0000000000a1','verify'),'confirmation_required','and is at the shop');
select lives_ok($$select pg_temp.release(2)$$,'an admin releases B');
set constraints all immediate; set constraints all deferred;
select is(pg_temp.step(4,'70460000-0000-4000-8000-0000000000a1','collect'),'stamp_changed','the newcomer is told, not given a surprise');
select is(pg_temp.step(5,'70460000-0000-4000-8000-0000000000b1','verify'),'stamp_changed','and so is the one who had not finished');
select is((select count(*) from public.stamp_collections where user_id='70460000-0000-4000-8000-000000000005'),0::bigint,'neither is given B unasked');
select is(pg_temp.edition(1)->>'state','past','A is retired');
select is(pg_temp.edition(1)->>'collected','true','and shows that it was collected');
select ok(pg_temp.ed(1,'list')::text !~ '"count"','never how many times');
select is(public.shop_detail((select slug from public.shops where id='00000000-0000-4000-8000-000000000301'))->'currentStamp',
 jsonb_build_object('id',pg_temp.edition(2)->'stampId','label','Festive','creatorName','Synthetic Artist','creatorUrl','https://example.test/a','outline','M10 10L290 10L290 190Z'),
 'the public sees only an outline, a name and credit');
select throws_ok($$select public.stamp_artwork_file_operation('70460000-0000-4000-8000-000000000003','staging',(pg_temp.edition(2)->>'stampId')::uuid,1)$$,'P0002',null,'owning A does not open the artwork of B');

-- Collecting B keeps A.
select is(pg_temp.visit(3),'success','the first reader collects B on a new visit');
select is(pg_temp.visit(3),'duplicate','but not twice');
select is((select count(*) from public.stamp_collections where user_id='70460000-0000-4000-8000-000000000003'),2::bigint,'and holds both');
select is((select to_jsonb(c) from public.stamp_collections c join kept using(id)),(select v from kept),'A is byte-for-byte what it was');
select is((select stamp_snapshot->>'editionLabel' from public.stamp_collections where user_id='70460000-0000-4000-8000-000000000003' and stamp_id<>'00000000-0000-4000-8000-000000000601'),'Festive','B keeps its name');
select ok(not exists(select 1 from public.stamp_collections where stamp_snapshot::text ~* 'edition_?number'),'no reader is ever sent an edition number');
select is((select count(distinct shop_id) from public.stamp_collections where user_id='70460000-0000-4000-8000-000000000003'),1::bigint,'two stamps, one shop');
select ok(public.stamp_artwork_file_operation('70460000-0000-4000-8000-000000000003','staging',(pg_temp.edition(2)->>'stampId')::uuid,1) ? 'storageKey','an owner of B can open it');
select is(pg_temp.visit(4),'success','the newcomer collects B');
select is(pg_temp.visit(4),'duplicate','once');

-- Fixing B is not a new edition.
select lives_ok($$select public.stamp_artwork_draft_operation('70460000-0000-4000-8000-000000000002','staging','00000000-0000-4000-8000-000000000301','create','{"origin":"commissioned","creatorName":"Synthetic Artist","ink":"plum"}')$$,'an editor fixes the current artwork');
select is((select count(*) from public.stamps where shop_id='00000000-0000-4000-8000-000000000301'),2::bigint,'inside the same edition');
select throws_ok($$select public.stamp_artwork_draft_operation('70460000-0000-4000-8000-000000000002','staging','00000000-0000-4000-8000-000000000301','create_generated',
 (select jsonb_build_object('shape','oval','ink','teal','baseVersionId',v->'id','baseRevision',v->'revision') from jsonb_array_elements(pg_temp.edition(2)->'versions') v where (v->>'active')::boolean))$$,'22023',null,'later editions never fall back to a default seal');
select pg_temp.upload((pg_temp.edition(2)#>>'{versions,0,id}')::uuid,'3');
select public.stamp_artwork_draft_operation('70460000-0000-4000-8000-000000000001','staging','00000000-0000-4000-8000-000000000301','activate',jsonb_build_object('versionId',pg_temp.edition(2)#>'{versions,0,id}','revision',pg_temp.edition(2)#>'{versions,0,revision}'));
select is(pg_temp.visit(3),'duplicate','a fix is never a new collection');
select ok(not (public.shop_detail((select slug from public.shops where id='00000000-0000-4000-8000-000000000301'))->'currentStamp') ? 'outline','a fix has no outline until one is made');

-- Bringing A back.
select lives_ok($$select pg_temp.release(1)$$,'an admin brings A back');
select is(jsonb_array_length(pg_temp.edition(1)->'periods'),2,'and its second period is recorded');
select is(pg_temp.visit(3),'duplicate','an owner of A cannot collect it twice');
select is(pg_temp.visit(4),'success','someone without A now can');
select is((select to_jsonb(c) from public.stamp_collections c join kept using(id)),(select v from kept),'the first impression is still untouched');
select throws_ok($$update public.stamps set edition_label='Renamed' where id='00000000-0000-4000-8000-000000000601'$$,'55000',null,'a released edition keeps its name');
select throws_ok($$update public.stamps set edition_number=9 where id='00000000-0000-4000-8000-000000000601'$$,'55000',null,'and number');

-- Same picture again, and discarding.
select pg_temp.ed(2,'create','{"origin":"founder_created","ink":"teal"}');
select is(pg_temp.edition(3)->>'state','draft','the next edition is 3');
select pg_temp.upload((pg_temp.edition(3)#>>'{versions,0,id}')::uuid,'2');
select pg_temp.ed(2,'outline',jsonb_build_object('versionId',pg_temp.edition(3)#>>'{versions,0,id}','path','M0 0L9 0L9 9Z'));
select throws_ok($$select pg_temp.release(3)$$,'23505',null,'the same artwork cannot be sold as a new edition');
select throws_ok($$select pg_temp.ed(2,'discard',jsonb_build_object('stampId',pg_temp.edition(2)->'stampId'))$$,'22023',null,'a released edition cannot be discarded');
select lives_ok($$select pg_temp.ed(2,'discard',jsonb_build_object('stampId',pg_temp.edition(3)->'stampId'))$$,'a draft can');
select is(pg_temp.edition(3),null,'it leaves the list');
select pg_temp.ed(2,'create','{"origin":"founder_created","ink":"teal"}');
select is(pg_temp.edition(3)->>'state','draft','and gives its number back');

-- Closed shops, access and seals.
update public.shops set operational_status='temporarily_closed' where id='00000000-0000-4000-8000-000000000301';
select ok(not public.shop_detail((select slug from public.shops where id='00000000-0000-4000-8000-000000000301')) ? 'currentStamp','a closed shop offers no new stamp');
select ok(not has_function_privilege('authenticated','public.stamp_edition_operation(uuid,text,uuid,text,jsonb)','execute')
 and not has_function_privilege('anon','public.stamp_edition_operation(uuid,text,uuid,text,jsonb)','execute'),'edition tools are service-only');
select ok(not has_table_privilege(r,t,'select'),r||' cannot read '||t) from unnest(array['anon','authenticated','service_role']) r,
 unnest(array['public.stamp_edition_releases','public.stamp_outlines']) t;
select * from finish();
rollback;
