-- Issue #70, phase 3. One stamps row is one collectible edition.
--
-- The existing unique (user_id, stamp_id) already means "once per edition", so
-- no impression, artwork version or issuance rule changes. Existing stamps
-- become edition 1. Nothing here releases anything: that needs an admin and a
-- server setting that is off by default.
begin;

do $$ begin
  if exists(select 1 from public.stamps where stamp_type='atlas' group by shop_id having count(*)>1) then
    raise exception 'A shop already has several stamps; review it before adding editions';
  end if;
end $$;

-- The default fills existing rows without updating them, then goes away so a
-- later edition can never be mistaken for the first.
alter table public.stamps
  add column edition_number integer default 1 check(edition_number>0),
  add column edition_label text check(edition_label=btrim(edition_label) and char_length(edition_label) between 1 and 40);
alter table public.stamps alter column edition_number drop default;
-- A discarded draft gives its number back.
alter table public.stamps add constraint stamps_edition_numbered
  check(edition_number is not null or status='retired');
create unique index stamps_shop_edition_idx on public.stamps(shop_id,edition_number) where stamp_type='atlas';
comment on column public.stamps.edition_number is 'Admin only. Never sent to readers: a gap would show them a stamp they missed.';

-- When each edition could be collected. More than one row means it was brought back.
create table public.stamp_edition_releases(
  id uuid primary key default gen_random_uuid(),
  stamp_id uuid not null references public.stamps(id) on delete restrict,
  released_at timestamptz not null default statement_timestamp(),
  retired_at timestamptz check(retired_at>=released_at)
);
create unique index stamp_edition_releases_open_idx on public.stamp_edition_releases(stamp_id) where retired_at is null;
create index stamp_edition_releases_stamp_idx on public.stamp_edition_releases(stamp_id,released_at);

-- A filled shape made by the server, shown to returning collectors. It is a
-- 300 x 200 path of whole numbers and can carry nothing else.
create table public.stamp_outlines(
  artwork_version_id uuid primary key references public.stamp_artwork_versions(id) on delete cascade,
  path text not null check(char_length(path) between 8 and 8000 and path ~ '^(M[0-9]{1,3} [0-9]{1,3}(L[0-9]{1,3} [0-9]{1,3}){2,}Z)+$'),
  created_at timestamptz not null default statement_timestamp()
);
alter table public.stamp_edition_releases enable row level security;
alter table public.stamp_edition_releases force row level security;
alter table public.stamp_outlines enable row level security;
alter table public.stamp_outlines force row level security;
revoke all on public.stamp_edition_releases,public.stamp_outlines from public,anon,authenticated,service_role;

insert into public.stamp_edition_releases(stamp_id,released_at,retired_at)
select st.id,x.first,case when st.status='retired' then greatest(st.updated_at,x.first) end
from public.stamps st cross join lateral (select coalesce(min(av.approved_at),st.created_at) first
  from public.stamp_artwork_versions av where av.stamp_id=st.id and av.approval_status='approved') x
where st.current_design_version is not null and st.status in ('active','retired');

create function public.number_stamp_edition() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' then
    if new.edition_number is null then
      select coalesce(max(edition_number),0)+1 into new.edition_number
      from public.stamps where shop_id=new.shop_id and stamp_type=new.stamp_type;
    end if;
  elsif (new.edition_number,new.edition_label,new.shop_id) is distinct from (old.edition_number,old.edition_label,old.shop_id)
    and exists(select 1 from public.stamp_edition_releases r where r.stamp_id=old.id) then
    raise exception 'A released edition keeps its number and name' using errcode='55000';
  end if;
  return new;
end; $$;
create trigger stamps_number_edition before insert or update on public.stamps
  for each row execute function public.number_stamp_edition();

-- Every path that changes what is current records it, including the first default.
create function public.record_stamp_edition_release() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and old.status='active' and new.status<>'active' then
    update public.stamp_edition_releases set retired_at=greatest(statement_timestamp(),released_at)
      where stamp_id=new.id and retired_at is null;
  elsif new.status='active' and (tg_op='INSERT' or old.status<>'active') then
    insert into public.stamp_edition_releases(stamp_id) values(new.id);
  end if;
  return null;
end; $$;
create trigger stamps_record_edition_release after insert or update of status on public.stamps
  for each row execute function public.record_stamp_edition_release();
revoke all on function public.number_stamp_edition(),public.record_stamp_edition_release() from public,anon,authenticated;

create function public.stamp_edition_operation(
  p_actor uuid,p_environment text,p_shop uuid,p_action text,p_payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.shops; cur public.stamps; st public.stamps; a public.stamp_artwork_versions;
  actor_role text; old_actor text; result jsonb;
begin
  -- Same lock order as every other stamp and shop writer: role, shop, stamps.
  select role into actor_role from public.profiles where id=p_actor and role in ('editor','admin') for share;
  if not found then raise exception 'Admin access denied' using errcode='42501'; end if;
  if p_environment is null or p_environment not in ('staging','production') or p_shop is null
    or p_action is null or p_action not in ('list','create','discard','outline_source','outline','release') then
    raise exception 'Invalid edition request' using errcode='22023'; end if;
  select * into s from public.shops where id=p_shop for update;
  if not found or s.publication_status='archived'
    or (p_environment='production' and s.source_quality='demo') then
    raise exception 'Invalid stamp target' using errcode='22023'; end if;
  select * into cur from public.stamps where shop_id=p_shop and stamp_type='atlas' and status='active' for update;
  old_actor:=current_setting('nibatlas.media_actor',true);
  perform set_config('nibatlas.media_actor',p_actor::text,true);

  if p_action='create' then
    perform public.check_edit_object(p_payload,
      '{"label":"text","origin":"text","creatorName":"text","creatorUrl":"text","ink":"text"}',array['origin','ink']);
    if p_payload->>'origin' not in ('founder_created','ai_assisted','commissioned')
      or char_length(btrim(p_payload->>'label'))>40
      or char_length(p_payload->>'creatorName')>300
      or (p_payload->>'creatorUrl' is not null and
        (nullif(btrim(p_payload->>'creatorName'),'') is null
         or char_length(p_payload->>'creatorUrl')>2000 or p_payload->>'creatorUrl' !~* '^https?://')) then
      raise exception 'Invalid stamp metadata' using errcode='22023'; end if;
    -- An unpublished shop has nothing to succeed yet: change its artwork instead.
    if cur.id is null or s.publication_status<>'published' then
      raise exception 'Invalid stamp target' using errcode='22023'; end if;
    if exists(select 1 from public.stamps where shop_id=p_shop and stamp_type='atlas' and status='draft') then
      raise exception 'Finish or discard the draft edition first' using errcode='23505'; end if;
    if (select count(*) from public.stamp_artwork_versions av join public.stamps x on x.id=av.stamp_id
      where x.shop_id=p_shop and x.stamp_type='atlas')>=50 then
      raise exception 'Stamp version limit reached' using errcode='54000'; end if;
    insert into public.stamps(shop_id,name,edition_label)
      values(p_shop,btrim(left(s.name||' Atlas Stamp',120)),nullif(btrim(p_payload->>'label'),'')) returning * into st;
    insert into public.stamp_artwork_versions(stamp_id,design_version,artwork_kind,artwork_origin,
      creator_name,creator_url,ink,palette_version)
    values(st.id,1,'uploaded',p_payload->>'origin',nullif(btrim(p_payload->>'creatorName'),''),
      nullif(btrim(p_payload->>'creatorUrl'),''),(p_payload->>'ink')::public.stamp_ink,1);

  elsif p_action='discard' then
    perform public.check_edit_object(p_payload,'{"stampId":"uuid"}',array['stampId']);
    update public.stamps x set status='retired',edition_number=null
      where x.id=(p_payload->>'stampId')::uuid and x.shop_id=p_shop and x.stamp_type='atlas' and x.status='draft'
        and cur.id is not null
        and not exists(select 1 from public.stamp_edition_releases r where r.stamp_id=x.id);
    if not found then raise exception 'Invalid stamp target' using errcode='22023'; end if;

  elsif p_action in ('outline_source','outline') then
    perform public.check_edit_object(p_payload,'{"versionId":"uuid","path":"text"}',
      case when p_action='outline' then array['versionId','path'] else array['versionId'] end);
    select av.* into a from public.stamp_artwork_versions av join public.stamps x on x.id=av.stamp_id
      where av.id=(p_payload->>'versionId')::uuid and x.shop_id=p_shop and av.artwork_kind='uploaded'
        and exists(select 1 from public.media_uploads u where u.id=av.upload_id
          and u.environment=p_environment and u.status='validated');
    if not found then raise exception 'Stamp artwork not found' using errcode='P0002'; end if;
    if p_action='outline_source' then
      perform set_config('nibatlas.media_actor',coalesce(old_actor,''),true);
      return jsonb_build_object('storageKey',a.transparent_png_key);
    end if;
    -- Attached artwork never changes, so neither does its outline.
    insert into public.stamp_outlines(artwork_version_id,path) values(a.id,p_payload->>'path')
      on conflict(artwork_version_id) do nothing;

  elsif p_action='release' then
    if actor_role<>'admin' then raise exception 'Admin access denied' using errcode='42501'; end if;
    perform public.check_edit_object(p_payload,'{"stampId":"uuid","revision":"text","currentStampId":"uuid"}',
      array['stampId','revision','currentStampId']);
    if s.publication_status<>'published' then raise exception 'Invalid stamp target' using errcode='22023'; end if;
    select * into st from public.stamps where id=(p_payload->>'stampId')::uuid and shop_id=p_shop
      and stamp_type='atlas' and edition_number is not null for update;
    if not found then raise exception 'Invalid stamp target' using errcode='22023'; end if;
    -- What the admin saw must still be true of both editions.
    if cur.id is distinct from (p_payload->>'currentStampId')::uuid or st.status='active'
      or public.stamp_edition_revision(st.id) is distinct from p_payload->>'revision' then
      raise exception 'Editions changed; reload' using errcode='PT409'; end if;
    -- A past edition returns exactly as it was; a draft uses its attached artwork.
    select av.* into a from public.stamp_artwork_versions av where av.stamp_id=st.id
      and case when st.status='draft' then av.approval_status='draft' else av.design_version=st.current_design_version end
      order by av.design_version desc limit 1 for update;
    if not found or a.artwork_kind='commissioned' then
      raise exception 'Invalid stamp target' using errcode='22023'; end if;
    if a.artwork_kind='uploaded' then
      if not exists(select 1 from public.media_uploads u where u.id=a.upload_id and u.environment=p_environment
          and u.status='validated' and u.artwork_version_id=a.id)
        or not exists(select 1 from public.stamp_outlines o where o.artwork_version_id=a.id) then
        raise exception 'Artwork or outline missing' using errcode='22023'; end if;
      if exists(select 1 from public.stamp_artwork_versions av join public.stamps x on x.id=av.stamp_id
          where x.shop_id=p_shop and x.id<>st.id and x.edition_number is not null
            and av.approval_status='approved' and av.transparent_png_sha256=a.transparent_png_sha256) then
        raise exception 'Another edition already has this artwork' using errcode='23505'; end if;
    end if;
    if a.approval_status='draft' then
      update public.stamp_artwork_versions set approval_status='approved',approved_at=statement_timestamp() where id=a.id;
    end if;
    -- The old edition goes first: a shop may only ever have one that is active.
    update public.stamps set status='retired' where id=cur.id;
    update public.stamps set status='active',current_design_version=a.design_version where id=st.id;

  elsif p_payload<>'{}'::jsonb then
    raise exception 'Invalid edition request' using errcode='22023';
  end if;
  perform set_config('nibatlas.media_actor',coalesce(old_actor,''),true);

  select coalesce(jsonb_agg(jsonb_build_object(
      'stampId',e.id,'number',e.edition_number,'label',e.edition_label,
      'state',case e.status when 'active' then 'current' when 'draft' then 'draft' else 'past' end,
      -- Never a number: at a quiet shop, a count of one would describe one visit.
      'collected',exists(select 1 from public.stamp_collections c where c.stamp_id=e.id),
      'periods',(select coalesce(jsonb_agg(jsonb_build_object('from',r.released_at,'to',r.retired_at) order by r.released_at desc),'[]')
        from public.stamp_edition_releases r where r.stamp_id=e.id),
      'revision',public.stamp_edition_revision(e.id),
      'versions',(select coalesce(jsonb_agg(jsonb_build_object(
          'id',av.id,'stampId',e.id,'designVersion',av.design_version,'kind',av.artwork_kind,'origin',av.artwork_origin,
          'status',av.approval_status,'templateData',case when av.artwork_kind='generated_template' then av.template_data end,
          'ink',av.ink,'creatorName',av.creator_name,'creatorUrl',av.creator_url,'hasArtwork',av.upload_id is not null,
          'active',e.status='active' and e.current_design_version=av.design_version,
          'latest',av.design_version=coalesce(e.current_design_version,1),
          'outline',o.path,'revision',md5(to_jsonb(av)::text)) order by av.design_version desc),'[]')
        from public.stamp_artwork_versions av left join public.stamp_outlines o on o.artwork_version_id=av.id
        where av.stamp_id=e.id))
    order by (e.status='active') desc,(e.status='draft') desc,e.edition_number desc),'[]'::jsonb) into result
  from public.stamps e where e.shop_id=p_shop and e.stamp_type='atlas' and e.edition_number is not null
    and (e.status<>'draft' or cur.id is not null);
  return result;
end; $$;

create function public.stamp_edition_revision(p_stamp uuid) returns text
language sql stable security definer set search_path='' as $$
  select md5(jsonb_build_array(to_jsonb(st),(select jsonb_agg(jsonb_build_array(to_jsonb(av),o.path) order by av.design_version)
    from public.stamp_artwork_versions av left join public.stamp_outlines o on o.artwork_version_id=av.id
    where av.stamp_id=st.id))::text) from public.stamps st where st.id=p_stamp;
$$;
revoke all on function public.stamp_edition_operation(uuid,text,uuid,text,jsonb),public.stamp_edition_revision(uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.stamp_edition_operation(uuid,text,uuid,text,jsonb) to service_role;

-- The ordinary artwork tools now mean "fix the current edition". Unchanged for
-- every shop with one edition; the three additions are marked by their comments.
CREATE OR REPLACE FUNCTION public.stamp_artwork_draft_operation(p_actor uuid, p_environment text, p_shop uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.shops; st public.stamps; a public.stamp_artwork_versions;
  u public.media_uploads; base_art public.stamp_artwork_versions; v integer; old_actor text; result jsonb; actor_role text; generated_evidence text;
begin
  select role into actor_role from public.profiles where id=p_actor and role in ('editor','admin') for share;
  if not found then raise exception 'Admin access denied' using errcode='42501'; end if;
  if p_environment is null or p_environment not in ('staging','production') or p_shop is null
    or p_action is null or p_action not in ('list','create','attach','activate','preview','ensure_default','create_generated') then
    raise exception 'Invalid stamp request' using errcode='22023'; end if;
  select * into s from public.shops where id=p_shop for update;
  if not found or s.publication_status='archived'
    or (p_environment='production' and s.source_quality='demo') then
    raise exception 'Invalid stamp target' using errcode='22023'; end if;

  if p_action='ensure_default' then
    if p_payload is distinct from '{}'::jsonb then
      raise exception 'Invalid stamp request' using errcode='22023'; end if;
    perform public.ensure_shop_generated_default(p_actor,p_shop);
  elsif p_action='create_generated' then
    perform public.check_edit_object(p_payload,
      '{"shape":"text","ink":"text","baseVersionId":"uuid","baseRevision":"text"}',array['shape','ink']);
    if not (p_payload ?& array['baseVersionId','baseRevision'])
      or p_payload->>'shape' not in ('shield','oval','rectangle')
      or p_payload->>'ink' not in ('vermilion','navy','teal','indigo','plum','moss','ochre','brick')
      or ((p_payload->>'baseVersionId' is null)<>(p_payload->>'baseRevision' is null))
      or (p_payload->>'baseRevision' is not null and p_payload->>'baseRevision' !~ '^[a-f0-9]{32}$') then
      raise exception 'Invalid stamp metadata' using errcode='22023'; end if;
    select av.* into base_art from public.stamps x join public.stamp_artwork_versions av
      on av.stamp_id=x.id and av.design_version=x.current_design_version
      where x.shop_id=p_shop and x.stamp_type='atlas' and x.status='active' for update of av;
    if base_art.id is distinct from (p_payload->>'baseVersionId')::uuid
      or (base_art.id is not null and md5(to_jsonb(base_art)::text) is distinct from p_payload->>'baseRevision') then
      raise exception 'Stamp artwork changed; reload' using errcode='PT409'; end if;
    select * into st from public.stamps where shop_id=p_shop and stamp_type='atlas'
      order by (status='active') desc,created_at,id limit 1 for update;
    if st.edition_number>1 then
      raise exception 'Later editions need uploaded artwork' using errcode='22023'; end if;
    -- Reuse only an exact retry against the same validated active artwork.
    generated_evidence:='admin-generated-default:shop-seal-v1:base:'||
      coalesce(base_art.id::text||':'||md5(to_jsonb(base_art)::text),'none');
    select * into a from public.stamp_artwork_versions av where av.stamp_id=st.id
      and av.approval_status='draft' and av.artwork_kind='generated_template'
      and av.template_data=jsonb_build_object('tier','shop','motif','nib','template','shop-seal-v1','shape',p_payload->>'shape')
      and av.ink::text=p_payload->>'ink' and av.approval_evidence_ref=generated_evidence
      order by av.design_version desc limit 1;
    if a.id is null then
      if (select count(*) from public.stamp_artwork_versions av join public.stamps x on x.id=av.stamp_id
        where x.shop_id=p_shop and x.stamp_type='atlas')>=50 then
        raise exception 'Stamp version limit reached' using errcode='54000'; end if;
      old_actor:=current_setting('nibatlas.media_actor',true);
      perform set_config('nibatlas.media_actor',p_actor::text,true);
      if st.id is null then
        insert into public.stamps(shop_id,name) values(p_shop,btrim(left(s.name||' Atlas Stamp',120))) returning * into st;
      end if;
      select coalesce(max(design_version),0)+1 into v from public.stamp_artwork_versions where stamp_id=st.id;
      insert into public.stamp_artwork_versions(stamp_id,design_version,artwork_kind,template_data,ink,palette_version,approval_evidence_ref)
        values(st.id,v,'generated_template',
          jsonb_build_object('tier','shop','motif','nib','template','shop-seal-v1','shape',p_payload->>'shape'),
          (p_payload->>'ink')::public.stamp_ink,1,generated_evidence);
      perform set_config('nibatlas.media_actor',coalesce(old_actor,''),true);
    end if;
  elsif p_action='create' then
    if (select count(*) from public.stamp_artwork_versions av join public.stamps x on x.id=av.stamp_id
      where x.shop_id=p_shop and x.stamp_type='atlas')>=50 then
      raise exception 'Stamp version limit reached' using errcode='54000'; end if;
    perform public.check_edit_object(p_payload,
      '{"origin":"text","creatorName":"text","creatorUrl":"text","ink":"text"}',
      array['origin','ink']);
    if p_payload->>'origin' not in ('founder_created','ai_assisted','commissioned')
      or char_length(p_payload->>'creatorName')>300
      or (p_payload->>'creatorUrl' is not null and
        (nullif(btrim(p_payload->>'creatorName'),'') is null
         or nullif(btrim(p_payload->>'creatorUrl'),'') is null
         or char_length(p_payload->>'creatorUrl')>2000
         or p_payload->>'creatorUrl' !~* '^https?://')) then
      raise exception 'Invalid stamp metadata' using errcode='22023'; end if;
    select * into st from public.stamps where shop_id=p_shop and stamp_type='atlas'
      order by (status='active') desc,created_at,id limit 1 for update;
    old_actor:=current_setting('nibatlas.media_actor',true);
    perform set_config('nibatlas.media_actor',p_actor::text,true);
    if st.id is null then
      insert into public.stamps(shop_id,name) values(p_shop,left(s.name||' Atlas Stamp',120))
        returning * into st;
    end if;
    select coalesce(max(design_version),0)+1 into v from public.stamp_artwork_versions
      where stamp_id=st.id;
    insert into public.stamp_artwork_versions(stamp_id,design_version,artwork_kind,artwork_origin,
      creator_name,creator_url,ink,palette_version)
    values(st.id,v,'uploaded',p_payload->>'origin',nullif(btrim(p_payload->>'creatorName'),''),
      nullif(btrim(p_payload->>'creatorUrl'),''),(p_payload->>'ink')::public.stamp_ink,1)
      returning * into a;
    perform set_config('nibatlas.media_actor',coalesce(old_actor,''),true);
  elsif p_action='attach' then
    perform public.check_edit_object(p_payload,'{"versionId":"uuid","uploadId":"uuid"}',
      array['versionId','uploadId']);
    select av.* into a from public.stamp_artwork_versions av join public.stamps x on x.id=av.stamp_id
      where av.id=(p_payload->>'versionId')::uuid and x.shop_id=p_shop
        and av.artwork_kind='uploaded' and av.approval_status='draft' for update of av;
    if not found then raise exception 'Invalid stamp target' using errcode='22023'; end if;
    select * into u from public.media_uploads where id=(p_payload->>'uploadId')::uuid
      and created_by=p_actor and environment=p_environment and shop_id=p_shop
      and artwork_version_id=a.id and purpose='artwork_png' and status='validated'
      and content_type='image/png' and width=1200 and height=800 for share;
    if not found then raise exception 'Invalid stamp target' using errcode='22023'; end if;
    if a.upload_id is not null and a.upload_id<>u.id then
      raise exception 'Artwork already attached' using errcode='23505'; end if;
    if a.upload_id is null then
      old_actor:=current_setting('nibatlas.media_actor',true);
      perform set_config('nibatlas.media_actor',p_actor::text,true);
      update public.stamp_artwork_versions set upload_id=u.id,transparent_png_key=u.storage_key,
        transparent_png_sha256=u.sha256 where id=a.id returning * into a;
      perform set_config('nibatlas.media_actor',coalesce(old_actor,''),true);
    end if;
  elsif p_action='activate' then
    if actor_role<>'admin' then raise exception 'Admin access denied' using errcode='42501'; end if;
    perform public.check_edit_object(p_payload,'{"versionId":"uuid","revision":"text"}',
      array['versionId','revision']);
    if p_payload->>'revision' !~ '^[a-f0-9]{32}$' then
      raise exception 'Invalid stamp request' using errcode='22023'; end if;
    select av.* into a from public.stamp_artwork_versions av join public.stamps x on x.id=av.stamp_id
      where av.id=(p_payload->>'versionId')::uuid and x.shop_id=p_shop
        and av.artwork_kind in ('uploaded','generated_template') and av.approval_status='draft' for update of av;
    if not found or (a.artwork_kind='uploaded' and (a.upload_id is null or a.transparent_png_key is null
      or a.transparent_png_sha256 is null)) then
      raise exception 'Invalid stamp target' using errcode='22023'; end if;
    if md5(to_jsonb(a)::text)<>p_payload->>'revision' then
      raise exception 'Stamp artwork changed; reload' using errcode='PT409'; end if;
    if a.artwork_kind='uploaded' and not exists(select 1 from public.media_uploads receipt where receipt.id=a.upload_id
      and receipt.environment=p_environment and receipt.status='validated' and receipt.artwork_version_id=a.id) then
      raise exception 'Invalid stamp target' using errcode='22023'; end if;
    select * into st from public.stamps where id=a.stamp_id for update;
    -- This fixes the current edition. Changing which edition is current is a
    -- separate, deliberate release (stamp_edition_operation).
    if st.status<>'active' and exists(select 1 from public.stamps x
      where x.shop_id=p_shop and x.stamp_type='atlas' and x.status='active') then
      raise exception 'Invalid stamp target' using errcode='22023'; end if;
    old_actor:=current_setting('nibatlas.media_actor',true);
    perform set_config('nibatlas.media_actor',p_actor::text,true);
    update public.stamp_artwork_versions set approval_status='approved',
      approved_at=statement_timestamp() where id=a.id returning * into a;
    update public.stamps set current_design_version=a.design_version,status='active'
      where id=st.id returning * into st;
    perform set_config('nibatlas.media_actor',coalesce(old_actor,''),true);
  elsif p_action='preview' then
    perform public.check_edit_object(p_payload,'{"versionId":"uuid"}',array['versionId']);
    select av.* into a from public.stamp_artwork_versions av join public.stamps x on x.id=av.stamp_id
      where av.id=(p_payload->>'versionId')::uuid and x.shop_id=p_shop and av.upload_id is not null
        and exists(select 1 from public.media_uploads receipt where receipt.id=av.upload_id
          and receipt.environment=p_environment and receipt.status='validated');
    if not found then raise exception 'Stamp artwork not found' using errcode='P0002'; end if;
    return jsonb_build_object('storageKey',a.transparent_png_key);
  elsif p_payload<>'{}'::jsonb then
    raise exception 'Invalid stamp request' using errcode='22023';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id',av.id,'stampId',st2.id,'designVersion',av.design_version,
      'kind',av.artwork_kind,'origin',av.artwork_origin,'status',av.approval_status,
      'templateData',case when av.artwork_kind='generated_template' then av.template_data else null end,
      'ink',av.ink,'creatorName',av.creator_name,'creatorUrl',av.creator_url,
      'hasArtwork',av.upload_id is not null,
      'active',st2.status='active' and st2.current_design_version=av.design_version,
      'revision',md5(to_jsonb(av)::text))
    order by av.design_version desc),'[]'::jsonb) into result
  from public.stamps st2 join public.stamp_artwork_versions av on av.stamp_id=st2.id
  where st2.shop_id=p_shop and st2.stamp_type='atlas'
    -- Review and publication read this list, so another edition is never offered.
    and (st2.status='active' or not exists(select 1 from public.stamps x
      where x.shop_id=p_shop and x.stamp_type='atlas' and x.status='active'));
  return result;
end; $function$;

-- Two changes: a check-in is tied to one stamp from its first step, with a clear
-- refusal when that stamp is replaced, and the optional edition name inside a new impression's frozen snapshot.
CREATE OR REPLACE FUNCTION public.stamp_verification_action(p_action text, p_user_id uuid, p_shop_id uuid, p_request_id uuid, p_nonce_hash text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare
  n stamp_private.verification_nonces%rowtype;
  s public.shops%rowtype;
  a public.stamps%rowtype;
  art public.stamp_artwork_versions%rowtype;
  loc public.localities%rowtype;
  c public.stamp_collections%rowtype;
  t timestamptz;
  radius integer;
  binding text;
  result text;
  flags text[] := '{}';
  position jsonb;
  lat double precision;
  lon double precision;
  accuracy double precision;
  distance double precision;
  point extensions.geography;
  iv bytea; ciphertext bytea; mac bytea;
  stamp_snapshot jsonb;
begin
  if p_user_id is null or p_shop_id is null or p_request_id is null
    or p_nonce_hash is null or p_nonce_hash !~ '^[a-f0-9]{64}$'
    or p_payload is null or jsonb_typeof(p_payload) <> 'object'
    or p_action is null or p_action not in ('nonce','context_verify','context_collect','verify','collect')
    or not exists(select 1 from auth.users where id=p_user_id) then
    return jsonb_build_object('code','invalid_request');
  end if;
  -- Serializes all issuance for this owner, including different nonces/shops.
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 5102));
  t := clock_timestamp();
  if p_action <> 'nonce' then
    select * into n from stamp_private.verification_nonces
      where request_id=p_request_id and nonce_hash=p_nonce_hash
        and user_id=p_user_id and shop_id=p_shop_id for update;
    if not found then return jsonb_build_object('code','invalid_nonce'); end if;
    if n.expires_at <= t then return jsonb_build_object('code','expired_nonce'); end if;
    if n.state in ('consumed','failed') or
      (p_action in ('context_verify','verify') and n.state <> 'issued') then
      return jsonb_build_object('code','reused_nonce');
    end if;
    if p_action in ('context_collect','collect') and n.state <> 'verified' then
      return jsonb_build_object('code','invalid_nonce');
    end if;
  end if;

  -- Hold the canonical rows stable through snapshot insertion. Publication,
  -- retirement, redesign or policy changes between stages invalidate the proof.
  select * into s from public.shops where id=p_shop_id for share;
  if not found or s.publication_status <> 'published'
    or s.operational_status in ('temporarily_closed','permanently_closed')
    or s.locality_id is null then
    return jsonb_build_object('code','shop_unavailable');
  end if;
  select * into a from public.stamps where shop_id=s.id and status='active' and stamp_type='atlas' for share;
  if not found or (a.availability_start is not null and a.availability_start > t)
    or (a.availability_end is not null and a.availability_end <= t) then
    return jsonb_build_object('code','shop_unavailable');
  end if;
  select * into art from public.stamp_artwork_versions
    where stamp_id=a.id and design_version=a.current_design_version and approval_status='approved' for share;
  if not found then return jsonb_build_object('code','shop_unavailable'); end if;
  select * into loc from public.localities where id=s.locality_id for share;
  if not found then return jsonb_build_object('code','shop_unavailable'); end if;
  select radius_m into radius from stamp_private.shop_verification_policy where shop_id=s.id for share;
  if found then flags := array_append(flags,'policy_override'); end if;
  radius := coalesce(radius,45);
  binding := encode(extensions.digest(concat_ws('|',s.id,s.location::text,s.timezone,
    s.updated_at,loc.updated_at,a.id,a.current_design_version,a.updated_at,radius),'sha256'),'hex');

  select * into c from public.stamp_collections where user_id=p_user_id and stamp_id=a.id;
  if found then
    if p_action <> 'nonce' then
      update stamp_private.verification_nonces set state='consumed', encryption_key=null where request_id=n.request_id;
    end if;
    return jsonb_build_object('code','duplicate','collection',stamp_private.collection_response(c));
  end if;
  if p_action='nonce' then
    insert into stamp_private.verification_nonces(request_id,nonce_hash,user_id,shop_id,expires_at,encryption_key,stamp_id,design_version)
    values(p_request_id,p_nonce_hash,p_user_id,p_shop_id,t+interval '90 seconds',extensions.gen_random_bytes(64),a.id,a.current_design_version);
    return jsonb_build_object('code','nonce_issued');
  end if;
  if p_action='context_verify' then
    return jsonb_build_object('code','context','key',encode(n.encryption_key,'hex'));
  end if;
  if p_action='context_collect' then
    return jsonb_build_object('code','context','countryCode',s.country_code);
  end if;

  -- Finding a position can take a while. Null only for a check already under way
  -- when this was installed; collection still compares those with verification.
  if p_action='verify' and n.stamp_id is not null
    and (n.stamp_id,n.design_version) is distinct from (a.id,a.current_design_version) then
    update stamp_private.verification_nonces set state='failed',encryption_key=null where request_id=n.request_id;
    return jsonb_build_object('code','stamp_changed');
  end if;

  if p_action='verify' then
    -- Server times bound acquisition; a client clock cannot prolong this window.
    if t - n.created_at > interval '30 seconds' then
      result := 'stale_position';
    elsif p_payload->>'permission' = 'denied' then
      result := 'permission_denied';
    else
      -- Encrypt-then-MAC with independent 256-bit keys. No encrypted envelope
      -- or reversible position hash is retained. Malformed data fails closed.
      begin
        iv := decode(p_payload->>'iv','hex');
        ciphertext := decode(p_payload->>'ciphertext','hex');
        mac := decode(p_payload->>'mac','hex');
        if octet_length(iv) <> 16 or octet_length(ciphertext) not between 16 and 1024
          or mac is null or mac <> extensions.hmac(iv || ciphertext,substring(n.encryption_key from 33 for 32),'sha256') then
          result := 'invalid_request';
        else
          position := convert_from(extensions.decrypt_iv(ciphertext,substring(n.encryption_key from 1 for 32),iv,'aes-cbc/pad:pkcs'),'UTF8')::jsonb;
          lat := (position->>'latitude')::double precision;
          lon := (position->>'longitude')::double precision;
          accuracy := (position->>'accuracy')::double precision;
          if lat is null or lon is null or accuracy is null
            or not (lat between -90 and 90) or not (lon between -180 and 180)
            or not (accuracy between 0 and 1000000) then result := 'invalid_request';
          elsif accuracy > least(radius,45) then result := 'poor_accuracy';
          else
            point := extensions.st_setsrid(extensions.st_makepoint(lon,lat),4326)::extensions.geography;
            distance := extensions.st_distance(s.location::extensions.geography,point);
            -- One micrometre absorbs geography projection/JSON floating-point roundoff
            -- at the inclusive boundary; it is not accuracy-based widening.
            if extensions.st_dwithin(s.location::extensions.geography,point,radius + 0.000001) then
              result := 'confirmation_required';
            else result := 'outside_radius'; end if;
          end if;
        end if;
      exception when others then
        result := 'invalid_request';
      end;
    end if;
    if (select count(*) from public.verification_attempts attempts where attempts.user_id=p_user_id
      and attempts.attempted_at > t-interval '10 minutes' and attempts.result in ('outside_radius','poor_accuracy')) >= 2 then
      flags := array_append(flags,'repeated_failure');
    end if;
    update stamp_private.verification_nonces set
      state=case when result='confirmation_required' then 'verified' else 'failed' end,
      encryption_key=null,
      verified_at=case when result='confirmation_required' then t end,
      expires_at=case when result='confirmation_required' then t+interval '60 seconds' else expires_at end,
      stamp_id=a.id, design_version=a.current_design_version, catalogue_binding=binding,
      distance_m=case when distance is not null then ceil(distance/25)*25 end,
      accuracy_m=case when accuracy between 0 and 1000000 then ceil(accuracy/10)*10 end,
      radius_m=radius, anomaly_flags=flags where request_id=n.request_id;
    insert into public.verification_attempts(user_id,shop_id,request_id,result,distance_bucket_m,accuracy_bucket_m,radius_m,anomaly_flags)
      select p_user_id,p_shop_id,p_request_id,result,distance_m,accuracy_m,radius,flags
        from stamp_private.verification_nonces where request_id=n.request_id;
    return jsonb_build_object('code',result);
  end if;

  if p_payload->'confirmedAtShop' is distinct from 'true'::jsonb then
    return jsonb_build_object('code','invalid_request');
  end if;
  if n.catalogue_binding is distinct from binding or n.stamp_id is distinct from a.id
    or n.design_version is distinct from a.current_design_version then
    update stamp_private.verification_nonces set state='failed',encryption_key=null where request_id=n.request_id;
    return jsonb_build_object('code',case when n.stamp_id is distinct from a.id
      or n.design_version is distinct from a.current_design_version then 'stamp_changed' else 'shop_unavailable' end);
  end if;
  if length(btrim(coalesce(p_payload->>'countryLabel',''))) not between 1 and 120 then
    return jsonb_build_object('code','invalid_request');
  end if;
  if exists(select 1 from public.stamp_collections where user_id=p_user_id and collected_at>t-interval '1 minute') then
    flags := array_append(flags,'rapid_collection');
  end if;
  stamp_snapshot := jsonb_build_object('id',a.id,'name',a.name,'designVersion',art.design_version,
    'artworkKind',art.artwork_kind,'ink',art.ink,'paletteVersion',art.palette_version,
    'canvasWidth',art.canvas_width,'canvasHeight',art.canvas_height)
    || jsonb_strip_nulls(jsonb_build_object('editionLabel',a.edition_label));
  if art.artwork_kind='generated_template' then
    stamp_snapshot := stamp_snapshot || jsonb_build_object('templateData',art.template_data);
  elsif art.artwork_kind='commissioned' then
    stamp_snapshot := stamp_snapshot || jsonb_build_object('illustratorCredit',art.illustrator_credit,
      'illustratorCreditUrl',art.illustrator_credit_url,'makerMarkConfirmed',art.maker_mark_confirmed,
      'cleanSvgKey',art.clean_svg_key,'cleanSvgSha256',art.clean_svg_sha256,
      'outlinedSvgKey',art.outlined_svg_key,'outlinedSvgSha256',art.outlined_svg_sha256,
      'transparentPngKey',art.transparent_png_key,'transparentPngSha256',art.transparent_png_sha256);
  else
    stamp_snapshot := stamp_snapshot || jsonb_build_object('artworkOrigin',art.artwork_origin,
      'creatorName',art.creator_name,'creatorUrl',art.creator_url,
      'transparentPngSha256',art.transparent_png_sha256);
  end if;
  insert into public.stamp_collections(user_id,stamp_id,shop_id,stamp_design_version,collected_at,
    shop_timezone,verification_method,verification_version,shop_name_snapshot,place_snapshot,stamp_snapshot)
  values(p_user_id,a.id,s.id,art.design_version,t,s.timezone,'geofence',1,s.name,
    jsonb_build_object('countryCode',s.country_code,'countryLabel',p_payload->>'countryLabel',
      'localityId',loc.id,'localityName',loc.name,'localitySlug',loc.slug,
      'localityNameLocal',loc.name_local,'localityNameLocalLanguageTag',loc.name_local_language_tag,
      'localityType',loc.locality_type,'parentLocalityId',loc.parent_locality_id,
      'adminAreaCode',s.admin_area_code,'adminAreaName',s.admin_area_name),stamp_snapshot)
  on conflict(user_id,stamp_id) do nothing returning * into c;
  result := 'success';
  if not found then
    select * into c from public.stamp_collections where user_id=p_user_id and stamp_id=a.id;
    result := 'duplicate';
  end if;
  update stamp_private.verification_nonces set state='consumed',encryption_key=null where request_id=n.request_id;
  insert into public.verification_attempts(user_id,shop_id,request_id,result,anomaly_flags)
    values(p_user_id,p_shop_id,p_request_id,result,flags);
  return jsonb_build_object('code',result,'collection',stamp_private.collection_response(c));
end;
$function$;

-- Only a shop that has had a second edition says anything about its stamp, and
-- then only an outline and credit. The reader's own browser compares the ID with
-- their private stamps, so the server never learns who is due a new one.
create or replace function public.shop_detail(p_slug text)
returns jsonb language sql stable security definer set search_path='' as $$
 select (d-'generatedStamp')||jsonb_build_object('relatedShops',coalesce((
  select jsonb_agg(jsonb_build_object('id',s.id,'slug',s.slug,'name',s.name,'countryCode',s.country_code,
   'localityName',coalesce(l.name,s.city_display,s.country_code),'kind',r.kind) order by s.name,s.id)
  from public.shop_relationships r join public.shops s on s.id=r.related_shop_id
  left join public.localities l on l.id=s.locality_id
  where r.shop_id=(d->>'id')::uuid and r.show_public and s.publication_status='published'
 ),'[]'::jsonb))||coalesce((
  select jsonb_build_object('currentStamp',jsonb_strip_nulls(jsonb_build_object('id',st.id,'label',st.edition_label,
   'creatorName',av.creator_name,'creatorUrl',av.creator_url,'outline',o.path,'shape',av.template_data->>'shape')))
  from public.stamps st
  join public.stamp_artwork_versions av on av.stamp_id=st.id and av.design_version=st.current_design_version
  left join public.stamp_outlines o on o.artwork_version_id=av.id
  where st.shop_id=(d->>'id')::uuid and st.stamp_type='atlas' and st.status='active'
   and d->>'operationalStatus' not in ('temporarily_closed','permanently_closed')
   and exists(select 1 from public.stamps e join public.stamp_edition_releases r on r.stamp_id=e.id
    where e.shop_id=st.shop_id and e.id<>st.id)
 ),'{}'::jsonb) from (select public.shop_detail_before_related(p_slug) d) q where d is not null;
$$;

commit;
