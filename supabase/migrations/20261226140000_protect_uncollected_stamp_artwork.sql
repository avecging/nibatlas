-- Issue #70, phase 2. A stamp's artwork is seen by collecting it.
--
-- Two public reads gave it away first: shop_detail carried a default seal's full
-- design, and the artwork file of the current uploaded design needed no account.
-- Only these two functions change. No table, row, impression, issuance rule or
-- stored file does. Older app builds already treat the missing field as absent
-- and a refused file as not found, so this can be applied before or after the app.
begin;

create or replace function public.shop_detail(p_slug text)
returns jsonb language sql stable security definer set search_path='' as $$
 select (d-'generatedStamp')||jsonb_build_object('relatedShops',coalesce((
  select jsonb_agg(jsonb_build_object('id',s.id,'slug',s.slug,'name',s.name,'countryCode',s.country_code,
   'localityName',coalesce(l.name,s.city_display,s.country_code),'kind',r.kind) order by s.name,s.id)
  from public.shop_relationships r join public.shops s on s.id=r.related_shop_id
  left join public.localities l on l.id=s.locality_id
  where r.shop_id=(d->>'id')::uuid and r.show_public and s.publication_status='published'
 ),'[]'::jsonb)) from (select public.shop_detail_before_related(p_slug) d) q where d is not null;
$$;

-- The exact version on one of the reader's own impressions, and nothing else.
-- Publication and activation no longer matter here: they decide what can be
-- collected, not who may look. Editors preview through stamp_artwork_draft_operation.
create or replace function public.stamp_artwork_file_operation(
  p_actor uuid,p_environment text,p_stamp uuid,p_version integer)
returns jsonb language plpgsql security definer set search_path='' stable as $$
declare a public.stamp_artwork_versions;
begin
  if p_environment not in ('staging','production') or p_stamp is null
    or p_version is null or p_version<1 then
    raise exception 'Invalid stamp request' using errcode='22023'; end if;
  select av.* into a from public.stamp_artwork_versions av
  where av.stamp_id=p_stamp and av.design_version=p_version
    and av.approval_status='approved'
    and av.artwork_kind='uploaded'
    and exists(select 1 from public.stamp_collections c
      where c.user_id=p_actor and c.stamp_id=p_stamp and c.stamp_design_version=p_version);
  -- One answer for unknown, draft, uncollected and another reader's artwork.
  if not found or a.transparent_png_key is null then
    raise exception 'Stamp artwork not found' using errcode='P0002'; end if;
  if not exists(select 1 from public.media_uploads u
    where u.id=a.upload_id and u.environment=p_environment and u.status='validated') then
    raise exception 'Stamp artwork not found' using errcode='P0002'; end if;
  return jsonb_build_object('storageKey',a.transparent_png_key);
end; $$;
revoke all on function public.stamp_artwork_file_operation(uuid,text,uuid,integer)
  from public,anon,authenticated;
grant execute on function public.stamp_artwork_file_operation(uuid,text,uuid,integer)
  to service_role;

commit;
