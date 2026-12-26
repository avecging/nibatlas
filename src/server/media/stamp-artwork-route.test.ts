// @vitest-environment node
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
vi.mock('@opennextjs/cloudflare',()=>({getCloudflareContext:vi.fn()}));
vi.mock('@/src/server/supabase/server-client',()=>({createSupabaseServerClient:vi.fn()}));
vi.mock('@/src/server/supabase/config',()=>({readSupabasePublicConfig:vi.fn()}));
vi.mock('@supabase/supabase-js',()=>({createClient:vi.fn()}));
import {getCloudflareContext} from '@opennextjs/cloudflare';
import {createClient} from '@supabase/supabase-js';
import {createSupabaseServerClient} from '@/src/server/supabase/server-client';
import {readSupabasePublicConfig} from '@/src/server/supabase/config';
import {stampArtworkRoute} from './stamp-artwork-route';

const OWNER='10000000-0000-4000-8000-000000000001', STAMP='00000000-0000-4000-8000-000000000601';
const KEY=`staging/media/${STAMP}/v1/${'a'.repeat(64)}.png`, BYTES=new Uint8Array([137,80,78,71]);
const rpc=vi.fn(), get=vi.fn(), getClaims=vi.fn();
const notFound={data:null,error:{code:'P0002'}}, found={data:{storageKey:KEY},error:null};
const read=()=>stampArtworkRoute(new Request('https://nibatlas.test/artwork'),STAMP,'2');

beforeEach(()=>{
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','test-only');
  rpc.mockReset().mockResolvedValue(found);
  getClaims.mockReset().mockResolvedValue({data:{claims:{sub:OWNER}},error:null});
  get.mockReset().mockImplementation(async()=>({size:BYTES.length,httpMetadata:{contentType:'image/png'},body:new Blob([BYTES]).stream()}));
  vi.mocked(createSupabaseServerClient).mockResolvedValue({auth:{getClaims}} as never);
  vi.mocked(readSupabasePublicConfig).mockReturnValue({url:'https://example.test',publishableKey:'public'} as never);
  vi.mocked(getCloudflareContext).mockResolvedValue({env:{MEDIA_BUCKET:{get},MEDIA_ENV:'staging'}} as never);
  vi.mocked(createClient).mockReturnValue({rpc} as never);
});
afterEach(()=>vi.unstubAllEnvs());

it('gives an owner their exact version, privately, checking again after the read',async()=>{
  const response=await read();
  expect(response.status).toBe(200);
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(BYTES);
  expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  expect(response.headers.get('Vary')).toBe('Cookie');
  expect(rpc).toHaveBeenCalledTimes(2);
  expect(rpc).toHaveBeenCalledWith('stamp_artwork_file_operation',{p_actor:OWNER,p_environment:'staging',p_stamp:STAMP,p_version:2});
});
it('answers a signed-out reader like unknown artwork, without looking it up',async()=>{
  getClaims.mockResolvedValue({data:null,error:null});
  const signedOut=await read();
  expect(rpc).not.toHaveBeenCalled();expect(get).not.toHaveBeenCalled();
  getClaims.mockResolvedValue({data:{claims:{sub:OWNER}},error:null});rpc.mockResolvedValue(notFound);
  const unowned=await read();
  expect([signedOut.status,unowned.status]).toEqual([404,404]);
  expect(await signedOut.text()).toBe(await unowned.text());
  expect(get).not.toHaveBeenCalled();
});
it('does not tell an owner their artwork is missing when the session cannot be read',async()=>{
  getClaims.mockResolvedValue({data:null,error:new Error('offline')});
  expect((await read()).status).toBe(503);expect(rpc).not.toHaveBeenCalled();
});
it.each([['missing',null],['not a PNG',{size:4,httpMetadata:{contentType:'text/html'},body:new Blob([BYTES]).stream()}]])('fails closed when the stored file is %s',async(_,stored)=>{
  get.mockResolvedValue(stored);
  expect((await read()).status).toBe(503);
});
it('withholds the bytes when ownership ends during the read',async()=>{
  rpc.mockResolvedValueOnce(found).mockResolvedValueOnce(notFound);
  expect((await read()).status).toBe(404);
});
it.each([['not-a-stamp','2'],[STAMP,'0'],[STAMP,'x']])('rejects %s version %s',async(stamp,version)=>{
  expect((await stampArtworkRoute(new Request('https://nibatlas.test/artwork'),stamp,version)).status).toBe(400);
  expect(rpc).not.toHaveBeenCalled();
});
