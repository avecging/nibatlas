begin;

-- A reader's own words about a visit. Kept apart from stamp_collections because
-- an impression is immutable and a note is not. Ownership is the collection's:
-- it is never copied here, so the two cannot disagree. Deleting the account
-- deletes its collections, which deletes these.
create table public.stamp_notes (
  collection_id uuid primary key
    references public.stamp_collections(id) on delete cascade,
  body text not null check (
    char_length(body) between 1 and 2000 and body ~ '[^[:space:]]'
  ),
  -- Replaced on every write, never reused, so an edit made from an old copy is
  -- detected even when the note was deleted and written again in between.
  revision uuid not null default gen_random_uuid(),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp()
);

-- No policies and no grants: the three owner-checked functions are the only way in.
alter table public.stamp_notes enable row level security;
alter table public.stamp_notes force row level security;
revoke all on table public.stamp_notes from public, anon, authenticated, service_role;

create function public.stamp_note_json(p_collection_id uuid)
returns jsonb language sql stable security definer
set search_path = '' as $$
  select jsonb_build_object('body',n.body,'revision',n.revision,'updatedAt',n.updated_at)
  from public.stamp_notes n where n.collection_id=p_collection_id;
$$;

create function public.owns_stamp_collection(p_collection_id uuid)
returns boolean language plpgsql stable security definer
set search_path = '' as $$
begin
  if auth.uid() is null or auth.role() is distinct from 'authenticated' then
    raise insufficient_privilege using message = 'Authentication required';
  end if;
  return exists (
    select 1 from public.stamp_collections c
    where c.id=p_collection_id and c.user_id=auth.uid()
  );
end;
$$;

-- Another reader's collection and one that does not exist are the same answer.
create function public.read_stamp_note(p_collection_id uuid)
returns jsonb language plpgsql stable security definer
set search_path = '' as $$
begin
  if not public.owns_stamp_collection(p_collection_id) then
    return jsonb_build_object('code','not_found');
  end if;
  return jsonb_build_object('code','ok','note',public.stamp_note_json(p_collection_id));
end;
$$;

-- p_revision is the revision the reader was editing, or null for a new note.
create function public.save_stamp_note(p_collection_id uuid, p_body text, p_revision uuid)
returns jsonb language plpgsql volatile security definer
set search_path = '' as $$
declare
  current_note jsonb;
begin
  if not public.owns_stamp_collection(p_collection_id) then
    return jsonb_build_object('code','not_found');
  end if;

  -- Match normalizeNote() even for direct RPC calls (ECMAScript trim set).
  p_body := btrim(replace(replace(p_body, E'\r\n', E'\n'), E'\r', E'\n'),
    U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF');

  if p_revision is null then
    insert into public.stamp_notes(collection_id,body) values (p_collection_id,p_body)
    on conflict (collection_id) do nothing;
  else
    update public.stamp_notes
    set body=p_body, revision=gen_random_uuid(), updated_at=statement_timestamp()
    where collection_id=p_collection_id and revision=p_revision and body is distinct from p_body;
  end if;

  if found then
    return jsonb_build_object('code','ok','note',public.stamp_note_json(p_collection_id));
  end if;

  current_note := public.stamp_note_json(p_collection_id);
  -- A retry whose first response was lost has already been saved.
  return jsonb_build_object(
    'code',case when current_note->>'body'=p_body then 'ok' else 'conflict' end,
    'note',current_note);
end;
$$;

create function public.delete_stamp_note(p_collection_id uuid, p_revision uuid)
returns jsonb language plpgsql volatile security definer
set search_path = '' as $$
declare
  current_note jsonb;
begin
  if not public.owns_stamp_collection(p_collection_id) then
    return jsonb_build_object('code','not_found');
  end if;

  delete from public.stamp_notes
  where collection_id=p_collection_id and revision=p_revision;

  current_note := public.stamp_note_json(p_collection_id);
  return jsonb_build_object(
    'code',case when current_note is null then 'ok' else 'conflict' end,
    'note',current_note);
end;
$$;

revoke all on function public.stamp_note_json(uuid) from public, anon, authenticated, service_role;
revoke all on function public.owns_stamp_collection(uuid) from public, anon, authenticated, service_role;
revoke all on function public.read_stamp_note(uuid) from public, anon, service_role;
revoke all on function public.save_stamp_note(uuid,text,uuid) from public, anon, service_role;
revoke all on function public.delete_stamp_note(uuid,uuid) from public, anon, service_role;
grant execute on function public.read_stamp_note(uuid) to authenticated;
grant execute on function public.save_stamp_note(uuid,text,uuid) to authenticated;
grant execute on function public.delete_stamp_note(uuid,uuid) to authenticated;

commit;
