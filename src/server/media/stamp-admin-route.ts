import { getCloudflareContext } from '@opennextjs/cloudflare';
import { createClient } from '@supabase/supabase-js';
import { createAdminGateway } from '@/src/server/admin/route-context';
import { AdminForbiddenError, adminFailure, authorizeAdmin } from '@/src/server/admin/http';
import { readSupabasePublicConfig } from '@/src/server/supabase/config';
import { MediaOperationError } from './http';
import { handleEditionAdmin, type EditionAction } from './edition-admin-http';
import { handleStampAdmin, type StampAdminAction } from './stamp-admin-http';
import { privateR2Store, type MediaBucket } from './r2';

/** One signed-in editor, the private store, and the two service-only stamp functions. */
async function stampAdminContext() {
  const gateway=await createAdminGateway();
  const actor=await gateway.getIdentity();
  if(!actor) return adminFailure('authentication_required');
  const access=await authorizeAdmin(gateway,'editor');
  if(access instanceof Response) return access;
  const config=readSupabasePublicConfig(),secret=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const {env}=await getCloudflareContext({async:true});
  const binding=env as unknown as {MEDIA_BUCKET?:MediaBucket;MEDIA_ENV?:string};
  if(!config||!secret||!binding.MEDIA_BUCKET||!binding.MEDIA_ENV) throw Error();
  const db=createClient(config.url,secret,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const call=async(name:string,shop:string,action:string,payload:Record<string,unknown>={})=>{
    const {data,error}=await db.rpc(name,{
      p_actor:actor,p_environment:binding.MEDIA_ENV,p_shop:shop,p_action:action,p_payload:payload,
    });
    if(error?.code==='42501') throw new AdminForbiddenError();
    if(error) throw new MediaOperationError(error.code);
    return data as unknown;
  };
  return {gateway:{...gateway,store:privateR2Store(binding.MEDIA_BUCKET,binding.MEDIA_ENV)},call};
}
const failure=(error:unknown)=>adminFailure(error instanceof AdminForbiddenError ? 'forbidden' : 'service_unavailable');

export async function stampAdminRoute(request:Request,shopId:string,versionId:string|null=null) {
  try {
    const context=await stampAdminContext();
    if(context instanceof Response) return context;
    return await handleStampAdmin(request,shopId,versionId,{...context.gateway,
      operation:(action:StampAdminAction,shop,payload)=>context.call('stamp_artwork_draft_operation',shop,action,payload)});
  } catch(error) { return failure(error); }
}

export async function editionAdminRoute(request:Request,shopId:string) {
  try {
    const context=await stampAdminContext();
    if(context instanceof Response) return context;
    return await handleEditionAdmin(request,shopId,{...context.gateway,
      releaseEnabled:process.env.STAMP_EDITION_RELEASES?.trim()==='enabled',
      operation:(action:EditionAction,shop,payload)=>context.call('stamp_edition_operation',shop,action,payload)});
  } catch(error) { return failure(error); }
}
