import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VerifiedCollection } from './VerifiedCollection';
import { CollectionProvider, useCollection } from '@/src/features/collection/collection-store';
import { CatalogueProvider } from '@/src/features/catalogue/CatalogueProvider';
import { ReviewerModeProvider } from '@/src/features/reviewer/ReviewerModeProvider';
import { prototypeShopDetails } from '@/src/fixtures/prototype-catalogue';
import { ISSUED_STAMP, STAMP_OWNER } from '@/src/test/stamp';
import type { ShopDetail } from '@/src/domain/shop-detail';
import type { AccountSession } from '@/src/features/account/account-session';
import type { StampFailureCode } from '@/src/api/v1/stamp-verification';

const account=vi.hoisted(()=>({session:{status:'signed-in',userId:'10000000-0000-4000-8000-000000000051',displayName:null,identityLabel:'fixture@example.test'} as AccountSession,refresh:vi.fn()}));
const captureProductEvent=vi.hoisted(()=>vi.fn());
vi.mock('@/src/features/analytics/posthog',()=>({captureProductEvent}));
const requestSignIn=vi.hoisted(()=>vi.fn());
vi.mock('@/src/features/account/AccountSessionProvider',()=>({useAccountSession:()=>account}));
vi.mock('@/src/features/auth/SignInProvider',()=>({useSignInPrompt:()=>({requestSignIn})}));
let shop:ShopDetail={...prototypeShopDetails[0]!,id:ISSUED_STAMP.shopId,slug:ISSUED_STAMP.shopSlug,name:'Current Demo Name'};
let rows: unknown[];
let sealRows: unknown[];
let sealFailure:boolean;
let calls:{action:string;body:Record<string,unknown>}[];
let verifyFailure:StampFailureCode|null;
let nonceFailure:StampFailureCode|null;
let collectFailure:StampFailureCode|null;
let nonceCount:number;
let readFailure:boolean;
function Probe({showAction=true}:{showAction?:boolean}){const store=useCollection();return <><output data-testid="count">{store.passport.stampCount}</output><output data-testid="visited">{String(store.isVisited(shop.id))}</output><output data-testid="seals">{store.seals.length}</output><output data-testid="seal-countries">{store.countryProgress.filter(p=>p.earned).length}</output><output data-testid="new-seals">{store.geographicSeals?.filter(r=>r.award?.unseen).length??0}</output><button onClick={()=>store.acknowledgeSeals?.(store.geographicSeals?.flatMap(r=>r.award?[r.award.awardId]:[])??[])}>Acknowledge seals</button>{showAction ? <VerifiedCollection shop={shop}/>:null}</>;}
function App({showAction=true}:{showAction?:boolean}){return <ReviewerModeProvider><CatalogueProvider mode="api"><CollectionProvider><Probe showAction={showAction}/></CollectionProvider></CatalogueProvider></ReviewerModeProvider>;}
beforeEach(()=>{
  window.localStorage.clear();window.history.replaceState({},'','/shops/m3-api-demo-shop');
  rows=[];sealRows=[];sealFailure=false;calls=[];nonceCount=0;verifyFailure=null;nonceFailure=null;collectFailure=null;readFailure=false;
  account.session={status:'signed-in',userId:STAMP_OWNER,identityLabel:'fixture@example.test',displayName:null};
  requestSignIn.mockClear();captureProductEvent.mockClear();
  vi.spyOn(document,'visibilityState','get').mockReturnValue('visible');
  Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition:vi.fn((success:PositionCallback)=>success({coords:{latitude:1,longitude:2,accuracy:100}} as GeolocationPosition))}});
  vi.stubGlobal('fetch',vi.fn(async(input:string,init?:RequestInit)=>{
    if(input==='/api/v1/seals') {
      const body=JSON.parse(String(init?.body)) as {ack:string[];after:string|null};
      sealRows=sealRows.map(value=>{const row=value as {id:string;award:{id:string;unseen:boolean}};return body.ack.includes(row.award.id)?{...row,award:{...row.award,unseen:false}}:row;});
      const page=sealRows.filter(r=>!body.after||(r as {id:string}).id>body.after).slice(0,51);
      return sealFailure?Response.json({}, {status:503}):Response.json({ownerId:STAMP_OWNER,rows:page.slice(0,50),nextCursor:page.length>50?(page[49] as {id:string}).id:null});
    }
    if(input.startsWith('/api/v1/collections')) return readFailure ? Response.json({}, {status:503}) : Response.json({ownerId:STAMP_OWNER,collections:rows,nextCursor:null});
    const action=input.split('/').at(-1)!;
    const body=JSON.parse(String(init?.body)) as Record<string,unknown>;
    calls.push({action,body});
    if(action==='nonce') {nonceCount++;if(nonceFailure) return Response.json({ok:false,error:{code:nonceFailure}});return Response.json(rows.length ? {ok:true,status:'duplicate',collection:rows[0]} : {ok:true,status:'nonce_issued',requestId:STAMP_OWNER,nonce:String(nonceCount).padStart(64,'0')});}
    if(action==='verify') return Response.json(verifyFailure ? {ok:false,error:{code:verifyFailure}} : {ok:true,status:'confirmation_required'});
    if(collectFailure) return Response.json({ok:false,error:{code:collectFailure}});
    rows=[ISSUED_STAMP];return Response.json({ok:true,status:'success',collection:ISSUED_STAMP});
  }));
});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
async function open(){const view=render(<App/>);fireEvent.click(await screen.findByRole('button',{name:'Collect Stamp'}));await screen.findByRole('button',{name:'Check my location'});return view;}
async function verify(){fireEvent.click(screen.getByRole('button',{name:'Check my location'}));await screen.findByRole('button',{name:'I am at this shop'});}
function deferIssuance(){
  const original=fetch;
  const responses:((response:Response)=>void)[]=[];
  vi.stubGlobal('fetch',vi.fn((input:string,init?:RequestInit)=>input.endsWith('/collect')
    ? new Promise<Response>(resolve=>responses.push(resolve)) : original(input,init)));
  return responses;
}

describe('verified collection journey',()=>{
  it('does not request location before consent or issue before confirmation; updates shared state once',async()=>{
    await open();expect(navigator.geolocation.getCurrentPosition).not.toHaveBeenCalled();
    await verify();expect(calls.map(c=>c.action)).toEqual(['nonce','verify']);expect(screen.getByTestId('count')).toHaveTextContent('0');
    fireEvent.click(screen.getByRole('button',{name:'I am at this shop'}));
    const ceremony=await screen.findByTestId('stamp-ceremony');
    expect(ceremony).toHaveTextContent('Historical Demo Shop');expect(ceremony).toHaveTextContent('2026-09-12');
    expect(ceremony).not.toHaveTextContent('preview impression');
    await waitFor(()=>expect(screen.getByTestId('count')).toHaveTextContent('1'));
    expect(screen.getByTestId('visited')).toHaveTextContent('true');expect(screen.getByTestId('seals')).toHaveTextContent('0');
    expect(calls[2]?.body).toEqual({shopId:shop.id,requestId:STAMP_OWNER,nonce:'1'.padStart(64,'0'),confirmedAtShop:true});
    expect(JSON.stringify(window.localStorage)).not.toContain('Historical Demo Shop');
    expect(JSON.stringify(window.localStorage)).not.toContain('latitude');
  });
  it('opens a duplicate without another geolocation check or press',async()=>{
    rows=[ISSUED_STAMP];render(<App/>);
    fireEvent.click(await screen.findByRole('button',{name:'View Atlas Stamp'}));
    expect(await screen.findByRole('dialog',{name:'Historical Demo Shop'})).toBeInTheDocument();expect(document.querySelector('[data-phase]')).toHaveAttribute('data-phase','settled');
    expect(navigator.geolocation.getCurrentPosition).not.toHaveBeenCalled();
    expect(calls).toHaveLength(0);
  });
  it('permits one immediate poor-accuracy retry with a new nonce',async()=>{
    verifyFailure='poor_accuracy';await open();fireEvent.click(screen.getByRole('button',{name:'Check my location'}));
    fireEvent.click(await screen.findByRole('button',{name:'Try again'}));
    await screen.findByText(/A second reading was still unclear/);
    expect(screen.queryByRole('button',{name:'Try again'})).not.toBeInTheDocument();
    expect(nonceCount).toBe(2);expect(calls.filter(c=>c.action==='collect')).toHaveLength(0);
    expect(calls[1]?.body['nonce']).not.toBe(calls[3]?.body['nonce']);
  });
  it('offers only retry and cancel outside the area, with fresh verification before confirmation',async()=>{
    verifyFailure='outside_radius';await open();fireEvent.click(screen.getByRole('button',{name:'Check my location'}));
    await screen.findByRole('alert');
    const dialog=within(screen.getByRole('dialog'));
    expect(dialog.getAllByRole('button').map(button=>button.textContent)).toEqual(['Try again','Cancel']);
    expect(dialog.queryAllByRole('link')).toHaveLength(0);
    verifyFailure=null;
    fireEvent.click(dialog.getByRole('button',{name:'Try again'}));
    await screen.findByRole('button',{name:'I am at this shop'});
    expect(navigator.geolocation.getCurrentPosition).toHaveBeenCalledTimes(2);
    expect(calls.map(c=>c.action)).toEqual(['nonce','verify','nonce','verify']);
    expect(calls[1]?.body['nonce']).not.toBe(calls[3]?.body['nonce']);
    fireEvent.click(screen.getByRole('button',{name:'Cancel'}));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(captureProductEvent).toHaveBeenCalledWith('check_in_failed','too_far_away');
    expect(calls.some(c=>c.action==='collect')).toBe(false);
  });
  it.each(['service_unavailable','reused_nonce'] as const)('keeps Passport recovery after an issuance request returns %s',async(code)=>{
    collectFailure=code;await open();await verify();fireEvent.click(screen.getByRole('button',{name:'I am at this shop'}));
    expect(await screen.findByRole('link',{name:'Check Passport'})).toHaveAttribute('href','/passport');
    expect(screen.getByRole('link',{name:'Get help with collection'})).toBeInTheDocument();
  });
  it.each(['permission_denied','outside_radius','stale_position','expired_nonce','reused_nonce','throttled','shop_unavailable','service_unavailable','invalid_request'] as const)('shows %s without issuing',async(code)=>{
    verifyFailure=code;await open();fireEvent.click(screen.getByRole('button',{name:'Check my location'}));
    expect(await screen.findByRole('alert')).not.toHaveTextContent(/150|100|radius|metres|threshold/i);
    expect(calls.some(c=>c.action==='collect')).toBe(false);
    expect(screen.queryByRole('link',{name:'Check Passport'})).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).not.toHaveTextContent(/Passport/);
  });
  it('discards the parallel location request after a nonce failure without Passport recovery',async()=>{
    nonceFailure='service_unavailable';await open();fireEvent.click(screen.getByRole('button',{name:'Check my location'}));
    expect(await screen.findByRole('alert')).not.toHaveTextContent(/Passport/);
    expect(screen.queryByRole('link',{name:'Check Passport'})).not.toBeInTheDocument();
    expect(navigator.geolocation.getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(calls.map(c=>c.action)).toEqual(['nonce']);
  });
  it('retains uncertain issuance recovery across cancel and a later failed check',async()=>{
    collectFailure='service_unavailable';await open();await verify();
    fireEvent.click(screen.getByRole('button',{name:'I am at this shop'}));
    await screen.findByRole('link',{name:'Check Passport'});
    fireEvent.click(screen.getByRole('button',{name:'Cancel'}));
    fireEvent.click(screen.getByRole('button',{name:'Collect Stamp'}));
    nonceFailure='service_unavailable';
    fireEvent.click(screen.getByRole('button',{name:'Check my location'}));
    expect(await screen.findByRole('link',{name:'Check Passport'})).toBeInTheDocument();
    expect(calls.map(c=>c.action)).toEqual(['nonce','verify','collect','nonce']);
  });
  it('refreshes Passport when a lost response committed after the first empty reconciliation',async()=>{
    collectFailure='service_unavailable';await open();await verify();
    const original=fetch;
    let reads=0;
    vi.stubGlobal('fetch',vi.fn(async(input:string,init?:RequestInit)=>{
      const response=await original(input,init);
      if (input.startsWith('/api/v1/collections')) reads++;
      return response;
    }));
    fireEvent.click(screen.getByRole('button',{name:'I am at this shop'}));
    const recovery=await screen.findByRole('link',{name:'Check Passport'});
    await waitFor(()=>expect(reads).toBe(1));
    expect(screen.getByTestId('count')).toHaveTextContent('0');
    rows=[ISSUED_STAMP];
    // Routing is covered by integration; keep this unit test's provider mounted.
    recovery.addEventListener('click',event=>event.preventDefault(),{once:true});
    fireEvent.click(recovery);
    await waitFor(()=>expect(screen.getByTestId('count')).toHaveTextContent('1'));
    expect(screen.queryByTestId('stamp-ceremony')).not.toBeInTheDocument();
  });
  it.each(['throttled','expired_nonce'] as const)('keeps an explicit issuance refusal (%s) at the shop',async(code)=>{
    collectFailure=code;await open();await verify();
    fireEvent.click(screen.getByRole('button',{name:'I am at this shop'}));
    expect(await screen.findByRole('alert')).not.toHaveTextContent(/Passport/);
    expect(screen.queryByRole('link',{name:'Check Passport'})).not.toBeInTheDocument();
  });
  it.each(['Cancel','Escape'] as const)('reconciles an already committed stamp when %s closes the dialog',async(control)=>{
    await open();await verify();
    const original=fetch;
    let finish!:(response:Response)=>void;
    vi.stubGlobal('fetch',vi.fn((input:string,init?:RequestInit)=>{
      if (!input.endsWith('/collect')) return original(input,init);
      rows=[ISSUED_STAMP];
      return new Promise<Response>(resolve=>{finish=resolve;});
    }));
    fireEvent.click(screen.getByRole('button',{name:'I am at this shop'}));
    await within(screen.getByRole('dialog')).findByRole('status');
    expect(screen.getByTestId('count')).toHaveTextContent('0');
    if (control === 'Cancel') fireEvent.click(screen.getByRole('button',{name:'Cancel'}));
    else fireEvent.keyDown(document,{key:'Escape'});
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(()=>expect(screen.getByTestId('count')).toHaveTextContent('1'));
    expect(screen.getByRole('button',{name:'View Atlas Stamp'})).toBeInTheDocument();
    await act(async()=>finish(Response.json({ok:true,status:'success',collection:ISSUED_STAMP})));
    expect(screen.queryByTestId('stamp-ceremony')).not.toBeInTheDocument();
  });
  it.each(['Cancel','Escape','navigate','sign out','lost response'] as const)('handles issuance committed after cancellation and %s',async(control)=>{
    const view=await open();await verify();
    const original=fetch;
    let finish!:(response:Response)=>void;
    let issuanceSignal:AbortSignal|null|undefined;
    let reads=0;
    vi.stubGlobal('fetch',vi.fn((input:string,init?:RequestInit)=>{
      if (input.startsWith('/api/v1/collections')) reads++;
      if (!input.endsWith('/collect')) return original(input,init);
      issuanceSignal=init?.signal;
      return new Promise<Response>(resolve=>{finish=resolve;});
    }));
    fireEvent.click(screen.getByRole('button',{name:'I am at this shop'}));
    await within(screen.getByRole('dialog')).findByRole('status');
    if (control === 'Escape') fireEvent.keyDown(document,{key:'Escape'});
    else fireEvent.click(screen.getByRole('button',{name:'Cancel'}));
    await waitFor(()=>expect(reads).toBe(1));
    expect(screen.getByTestId('count')).toHaveTextContent('0');
    expect(issuanceSignal?.aborted).toBe(false);
    if (control === 'navigate') view.rerender(<App showAction={false}/>);
    if (control === 'sign out') {account.session={status:'signed-out'};view.rerender(<App/>);}
    await act(async()=>{
      rows=[ISSUED_STAMP];
      finish(control === 'lost response' ? Response.json({}, {status:503})
        : Response.json({ok:true,status:'success',collection:ISSUED_STAMP}));
    });
    await waitFor(()=>expect(screen.getByTestId('count')).toHaveTextContent(control === 'sign out' ? '0':'1'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stamp-ceremony')).not.toBeInTheDocument();
  });
  it.each(['throttled','expired_nonce','invalid_request'] as const)('clears a detached %s refusal before a later failed location check',async(code)=>{
    await open();await verify();const responses=deferIssuance();
    fireEvent.click(screen.getByRole('button',{name:'I am at this shop'}));
    fireEvent.click(screen.getByRole('button',{name:'Cancel'}));
    await act(async()=>responses[0]!(Response.json({ok:false,error:{code}})));
    fireEvent.click(screen.getByRole('button',{name:'Collect Stamp'}));
    nonceFailure='service_unavailable';
    fireEvent.click(screen.getByRole('button',{name:'Check my location'}));
    expect(await screen.findByRole('alert')).not.toHaveTextContent(/Passport/);
    expect(screen.queryByRole('link',{name:'Check Passport'})).not.toBeInTheDocument();
  });
  it('does not let an older detached refusal clear a newer uncertain issuance',async()=>{
    await open();await verify();const responses=deferIssuance();
    fireEvent.click(screen.getByRole('button',{name:'I am at this shop'}));
    fireEvent.click(screen.getByRole('button',{name:'Cancel'}));
    fireEvent.click(screen.getByRole('button',{name:'Collect Stamp'}));await verify();
    fireEvent.click(screen.getByRole('button',{name:'I am at this shop'}));
    await act(async()=>responses[0]!(Response.json({ok:false,error:{code:'expired_nonce'}})));
    await act(async()=>responses[1]!(Response.json({ok:false,error:{code:'service_unavailable'}})));
    expect(await screen.findByRole('link',{name:'Check Passport'})).toBeInTheDocument();
  });
  it('settles detached refusals arriving in reverse order',async()=>{
    await open();const responses=deferIssuance();
    for(let attempt=0;attempt<2;attempt++){
      await verify();fireEvent.click(screen.getByRole('button',{name:'I am at this shop'}));
      fireEvent.click(screen.getByRole('button',{name:'Cancel'}));
      if (attempt === 0) fireEvent.click(screen.getByRole('button',{name:'Collect Stamp'}));
    }
    await act(async()=>responses[1]!(Response.json({ok:false,error:{code:'throttled'}})));
    await act(async()=>responses[0]!(Response.json({ok:false,error:{code:'expired_nonce'}})));
    fireEvent.click(screen.getByRole('button',{name:'Collect Stamp'}));nonceFailure='service_unavailable';
    fireEvent.click(screen.getByRole('button',{name:'Check my location'}));
    expect(await screen.findByRole('alert')).not.toHaveTextContent(/Passport/);
    expect(screen.queryByRole('link',{name:'Check Passport'})).not.toBeInTheDocument();
  });
  it('offers reconciliation when an issuance response is interrupted by backgrounding',async()=>{
    await open();await verify();
    const original=fetch;
    vi.stubGlobal('fetch',vi.fn((input:string,init?:RequestInit)=>input.endsWith('/collect')
      ? new Promise<Response>((_resolve,reject)=>init?.signal?.addEventListener('abort',()=>reject(new Error('aborted'))))
      : original(input,init)));
    fireEvent.click(screen.getByRole('button',{name:'I am at this shop'}));
    await within(screen.getByRole('dialog')).findByRole('status');
    act(()=>{vi.spyOn(document,'visibilityState','get').mockReturnValue('hidden');document.dispatchEvent(new Event('visibilitychange'));});
    expect(await screen.findByRole('link',{name:'Check Passport'})).toBeInTheDocument();
    expect(screen.queryByTestId('stamp-ceremony')).not.toBeInTheDocument();
  });
  it.each(['navigation','sign-out','backgrounding'] as const)('settles a late issuance after direct %s without pressing Cancel',async(interruption)=>{
    const view=await open();await verify();const responses=deferIssuance();
    fireEvent.click(screen.getByRole('button',{name:'I am at this shop'}));
    if (interruption === 'navigation') view.rerender(<App showAction={false}/>);
    else if (interruption === 'sign-out') {account.session={status:'signed-out'};view.rerender(<App/>);}
    else act(()=>{vi.spyOn(document,'visibilityState','get').mockReturnValue('hidden');document.dispatchEvent(new Event('visibilitychange'));});
    expect(screen.getByTestId('count')).toHaveTextContent('0');
    await act(async()=>{
      rows=[ISSUED_STAMP];
      responses[0]!(Response.json({ok:true,status:'success',collection:ISSUED_STAMP}));
    });
    expect(captureProductEvent).toHaveBeenCalledWith('check_in_succeeded');
    expect(captureProductEvent.mock.calls.filter(call=>call[0]==='check_in_succeeded')).toHaveLength(1);
    await waitFor(()=>expect(screen.getByTestId('count')).toHaveTextContent(interruption === 'sign-out' ? '0':'1'));
    expect(screen.queryByTestId('stamp-ceremony')).not.toBeInTheDocument();
  });
  it.each([STAMP_OWNER,'20000000-0000-4000-8000-000000000051'])('refreshes replacement account %s after a late original-account commit',async(nextOwner)=>{
    const view=await open();await verify();const responses=deferIssuance();
    fireEvent.click(screen.getByRole('button',{name:'I am at this shop'}));
    account.session={status:'signed-out'};view.rerender(<App/>);
    const original=fetch;
    let reads=0;
    vi.stubGlobal('fetch',vi.fn((input:string,init?:RequestInit)=>{
      if (!input.startsWith('/api/v1/collections')) return original(input,init);
      reads++;
      return Promise.resolve(Response.json({ownerId:nextOwner,collections:nextOwner === STAMP_OWNER ? rows:[],nextCursor:null}));
    }));
    account.session={status:'signed-in',userId:nextOwner,identityLabel:'fixture@example.test',displayName:null};
    view.rerender(<App/>);
    await waitFor(()=>expect(reads).toBe(1));
    expect(screen.getByTestId('count')).toHaveTextContent('0');
    const invalidation=vi.fn();window.addEventListener('nib-atlas.collections-changed',invalidation,{once:true});
    await act(async()=>{
      rows=[ISSUED_STAMP];
      responses[0]!(Response.json({ok:true,status:'success',collection:ISSUED_STAMP}));
    });
    await waitFor(()=>expect(reads).toBeGreaterThan(1));
    await waitFor(()=>expect(screen.getByTestId('count')).toHaveTextContent(nextOwner === STAMP_OWNER ? '1':'0'));
    expect(invalidation).toHaveBeenCalledOnce();
    expect(invalidation.mock.calls[0]![0]).not.toHaveProperty('detail');
    expect(screen.queryByTestId('stamp-ceremony')).not.toBeInTheDocument();
  });
  it('sends denial without coordinates',async()=>{
    Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition:(_success:PositionCallback,error:PositionErrorCallback)=>error({code:1} as GeolocationPositionError)}});
    verifyFailure='permission_denied';await open();fireEvent.click(screen.getByRole('button',{name:'Check my location'}));
    await screen.findByRole('alert');expect(calls[1]?.body).toMatchObject({permission:'denied'});expect(calls[1]?.body).not.toHaveProperty('position');
  });
  it('invalidates verification on hide before explicit confirmation',async()=>{
    await open();await verify();
    act(()=>{vi.spyOn(document,'visibilityState','get').mockReturnValue('hidden');document.dispatchEvent(new Event('visibilitychange'));});
    await screen.findByRole('alert');expect(screen.queryByRole('button',{name:'I am at this shop'})).not.toBeInTheDocument();
    expect(captureProductEvent).toHaveBeenCalledWith('check_in_failed','unknown');
    expect(calls.some(c=>c.action==='collect')).toBe(false);
    expect(screen.queryByRole('link',{name:'Check Passport'})).not.toBeInTheDocument();
  });
  it('clears private impressions and active dialogs on sign-out',async()=>{
    rows=[ISSUED_STAMP];const view=render(<App/>);
    fireEvent.click(await screen.findByRole('button',{name:'View Atlas Stamp'}));await screen.findByTestId('stamp-ceremony');
    account.session={status:'signed-out'};view.rerender(<App/>);
    await waitFor(()=>expect(screen.queryByTestId('stamp-ceremony')).not.toBeInTheDocument());
    expect(screen.getByTestId('count')).toHaveTextContent('0');expect(screen.getByTestId('visited')).toHaveTextContent('false');
  });
  it('returns sign-in to preflight without requesting location',async()=>{
    account.session={status:'signed-out'};render(<App/>);
    fireEvent.click(await screen.findByRole('button',{name:'Collect Stamp'}));
    expect(requestSignIn).toHaveBeenCalledWith(expect.objectContaining({intent:{type:'collect-shop',shopSlug:shop.slug},returnTo:expect.stringContaining('collect=1')}));
    expect(navigator.geolocation.getCurrentPosition).not.toHaveBeenCalled();
  });
  it('keeps an issued impression when a reconciliation read fails',async()=>{
    await open();await verify();readFailure=true;
    fireEvent.click(screen.getByRole('button',{name:'I am at this shop'}));await screen.findByTestId('stamp-ceremony');
    await waitFor(()=>expect(screen.getByTestId('count')).toHaveTextContent('1'));
    fireEvent.click(within(screen.getByTestId('stamp-ceremony')).getByRole('button',{name:'Close stamp'}));
    expect(screen.getByRole('button',{name:'View Atlas Stamp'})).toBeInTheDocument();
  });
});

function geographicAward(scope:'country'|'locality',published=true) {
 const id=scope==='country'?'e1000000-0000-4000-8000-000000000001':'e1000000-0000-4000-8000-000000000002';
 const snapshot={scope,countryCode:'JP',countryLabel:'Japan',localityId:scope==='locality'?id:null,localitySlug:scope==='locality'?'tokyo':null,localityName:scope==='locality'?'Tokyo':null,ink:'teal',eligibleShopIds:[],eligibleShops:[],template:'cartouche-v1'};
 return {id,published,current:published?snapshot:null,progress:published?{count:5,collectedIds:[]}:null,
 award:{id,sealId:id,version:1,snapshot,earnedOn:'2026-09-12',shopId:shop.id,unseen:true}};
}
it('keeps unpublished earned country seals available to Book and isolates sign-out',async()=>{
 rows=[ISSUED_STAMP];sealRows=[geographicAward('country',false)];const view=render(<App/>);
 await waitFor(()=>expect(screen.getByTestId('seals')).toHaveTextContent('1'));
 expect(screen.getByTestId('seal-countries')).toHaveTextContent('1');
 account.session={status:'signed-out'};view.rerender(<App/>);
 await waitFor(()=>expect(screen.getByTestId('seals')).toHaveTextContent('0'));
});
it('seal service failure does not erase or block loaded shop impressions',async()=>{
 rows=[ISSUED_STAMP];sealFailure=true;render(<App/>);
 await waitFor(()=>expect(screen.getByTestId('count')).toHaveTextContent('1'));
 expect(await screen.findByRole('button',{name:'View Atlas Stamp'})).toBeVisible();
});
it('shows newly earned locality and country seals after the shop in one ceremony',async()=>{
 await open();sealRows=[geographicAward('country'),geographicAward('locality')];await verify();
 fireEvent.click(screen.getByRole('button',{name:'I am at this shop'}));
 expect(await screen.findByText('Country seal earned')).toBeVisible();
 expect(await screen.findByText('Locality seal earned')).toBeVisible();
 expect(screen.getAllByRole('dialog')).toHaveLength(1);
 expect(screen.getAllByRole('link',{name:'Open in Passport'})).toHaveLength(1);
});

it('acknowledges every displayed past-visit seal across bounded receipt batches',async()=>{
 sealRows=Array.from({length:53},(_,i)=>{const row=geographicAward('locality');const id=`e1000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`;return {...row,id,award:{...row.award,id,sealId:id}};});
 render(<App/>);
 await waitFor(()=>expect(screen.getByTestId('new-seals')).toHaveTextContent('53'));
 fireEvent.click(screen.getByRole('button',{name:'Acknowledge seals'}));
 await waitFor(()=>expect(screen.getByTestId('new-seals')).toHaveTextContent('0'));
 expect(screen.getByTestId('seals')).toHaveTextContent('53');
});

it('starts geolocation synchronously from the tap while the nonce is still pending',async()=>{
  const original=fetch;
  let release:(response:Response)=>void=()=>{};
  vi.stubGlobal('fetch',vi.fn((input:string,init?:RequestInit)=>input.endsWith('/nonce')
    ? new Promise<Response>(resolve=>{release=resolve;}) : original(input,init)));
  await open();
  fireEvent.click(screen.getByRole('button',{name:'Check my location'}));
  expect(navigator.geolocation.getCurrentPosition).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('button',{name:'I am at this shop'})).not.toBeInTheDocument();
  await act(async()=>release(Response.json({ok:true,status:'nonce_issued',requestId:STAMP_OWNER,nonce:'a'.repeat(64)})));
  await screen.findByRole('button',{name:'I am at this shop'});
  expect(calls.map(c=>c.action)).toEqual(['verify']);
});
it('discards a quick fix that grows stale while the nonce is delayed',async()=>{
  const original=fetch;
  let release:(response:Response)=>void=()=>{};
  vi.stubGlobal('fetch',vi.fn((input:string,init?:RequestInit)=>input.endsWith('/nonce')
    ? new Promise<Response>(resolve=>{release=resolve;}) : original(input,init)));
  const clock=vi.spyOn(performance,'now').mockReturnValue(1);
  await open();fireEvent.click(screen.getByRole('button',{name:'Check my location'}));
  await act(async()=>{});clock.mockReturnValue(12002);
  await act(async()=>release(Response.json({ok:true,status:'nonce_issued',requestId:STAMP_OWNER,nonce:'a'.repeat(64)})));
  expect(await screen.findByRole('alert')).toHaveTextContent('interrupted or took too long');
  expect(calls).toHaveLength(0);
});
it('bounds a stalled server check without offering Passport recovery or submitting a late fix',async()=>{
  const original=fetch;
  let release:(response:Response)=>void=()=>{};
  vi.stubGlobal('fetch',vi.fn((input:string,init?:RequestInit)=>input.endsWith('/nonce')
    ? new Promise<Response>(resolve=>{release=resolve;}) : original(input,init)));
  await open();vi.useFakeTimers();
  try {
    fireEvent.click(screen.getByRole('button',{name:'Check my location'}));
    await act(async()=>{await vi.advanceTimersByTimeAsync(20000);});
    expect(screen.getByRole('alert')).toHaveTextContent('unavailable');
    expect(screen.queryByRole('link',{name:'Check Passport'})).not.toBeInTheDocument();
    await act(async()=>release(Response.json({ok:true,status:'nonce_issued',requestId:STAMP_OWNER,nonce:'a'.repeat(64)})));
    expect(calls).toHaveLength(0);
  } finally {vi.useRealTimers();}
});
it('reports the phone timeout at 12 seconds even when the nonce is stalled',async()=>{
  const original=fetch;
  vi.stubGlobal('fetch',vi.fn((input:string,init?:RequestInit)=>input.endsWith('/nonce')
    ? new Promise<Response>(()=>{}) : original(input,init)));
  Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition:vi.fn()}});
  await open();vi.useFakeTimers();
  try {
    fireEvent.click(screen.getByRole('button',{name:'Check my location'}));
    expect(within(screen.getByRole('dialog')).getByRole('status')).toHaveTextContent('up to 12 seconds');
    await act(async()=>{await vi.advanceTimersByTimeAsync(12000);});
    expect(screen.getByRole('alert')).toHaveTextContent('could not find a location in time');
    expect(calls).toHaveLength(0);
  } finally {vi.useRealTimers();}
});

describe('a new stamp at a shop already collected',()=>{
  const plain=shop;
  const NEW='00000000-0000-4000-8000-000000000602';
  const issued={...ISSUED_STAMP,id:'20000000-0000-4000-8000-000000000002',stampId:NEW,collectedAt:'2026-12-20T03:00:00Z',
    stamp:{...ISSUED_STAMP.stamp,id:NEW,ink:'plum',editionLabel:'Festive'}};
  beforeEach(()=>{
    shop={...plain,currentStamp:{id:NEW,label:'Festive',creatorName:'Synthetic Artist',outline:'M10 10L290 10L290 190Z'}};
    rows=[ISSUED_STAMP];
    const original=fetch;
    vi.stubGlobal('fetch',vi.fn(async(input:string,init?:RequestInit)=>{
      if(input.endsWith('/nonce')) return Response.json({ok:true,status:'nonce_issued',requestId:STAMP_OWNER,nonce:'a'.repeat(64)});
      if(input.endsWith('/collect')&&!collectFailure) {rows=[ISSUED_STAMP,issued];return Response.json({ok:true,status:'success',collection:issued});}
      if(input.endsWith('/note')) return Response.json({ok:true,note:null});
      return original(input,init);
    }));
  });
  afterEach(()=>{shop=plain;});
  const offer=async()=>{render(<App/>);fireEvent.click(await screen.findByRole('button',{name:'New stamp available'}));return screen.findByTestId('new-stamp');};
  const steps=async()=>{
    const sheet=await offer();
    fireEvent.click(within(sheet).getByRole('button',{name:'Collect Stamp'}));
    fireEvent.click(within(sheet).getByRole('button',{name:'Check my location'}));
    fireEvent.click(await within(sheet).findByRole('button',{name:'I am at this shop'}));
  };

  it('shows an outline and credit, counts only what the reader has or can have, and asks for no location yet',async()=>{
    const sheet=await offer();
    expect(within(sheet).getByRole('img',{name:/^Outline of the new stamp/})).toBeInTheDocument();
    expect(sheet).toHaveTextContent('Festive');expect(sheet).toHaveTextContent('Created by Synthetic Artist');
    expect(within(sheet).getByText('1 of 2')).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole('button',{name:'Older stamp'}));
    expect(within(sheet).getByRole('heading',{name:'Historical Demo Shop'})).toBeInTheDocument();
    expect(within(sheet).queryByRole('button',{name:'Collect Stamp'})).not.toBeInTheDocument();
    expect(within(sheet).getByRole('link',{name:'Open in Passport'})).toHaveAttribute('href',`/passport/jp/tokyo?stamp=${ISSUED_STAMP.id}`);
    expect(navigator.geolocation.getCurrentPosition).not.toHaveBeenCalled();
  });
  it('collects it through the same check and keeps the earlier stamp',async()=>{
    await steps();
    const ceremony=await screen.findByTestId('stamp-ceremony');
    expect(ceremony).toHaveTextContent('Your earlier stamp is still there too.');expect(ceremony).toHaveTextContent('Festive');
    expect(within(ceremony).getByText('1 of 2')).toBeInTheDocument();
    await waitFor(()=>expect(screen.getByTestId('count')).toHaveTextContent('2'));
    fireEvent.click(within(ceremony).getByRole('button',{name:'Close stamp'}));
    expect(screen.getByRole('button',{name:'View Atlas Stamps'})).toBeInTheDocument();
  });
  it('says so when the stamp changes mid-check, and stops showing the old outline',async()=>{
    collectFailure='stamp_changed';
    await steps();
    expect(await screen.findByRole('alert')).toHaveTextContent('has just changed. Nothing was collected');
    expect(screen.queryByTestId('new-stamp')).not.toBeInTheDocument();
    expect(screen.getByRole('button',{name:'Try again'})).toBeInTheDocument();
    expect(screen.getByTestId('count')).toHaveTextContent('1');
  });
  it('stops offering a stamp that turns out not to be current',async()=>{
    const original=fetch;
    vi.stubGlobal('fetch',vi.fn(async(input:string,init?:RequestInit)=>input.endsWith('/nonce') ? Response.json({ok:true,status:'duplicate',collection:ISSUED_STAMP}) : original(input,init)));
    const sheet=await offer();
    fireEvent.click(within(sheet).getByRole('button',{name:'Collect Stamp'}));
    await waitFor(()=>expect(within(sheet).getByText(/Use your location once/).parentElement).toHaveFocus());
    fireEvent.click(within(sheet).getByRole('button',{name:'Check my location'}));
    fireEvent.click(within(await screen.findByTestId('stamp-ceremony')).getByRole('button',{name:'Close stamp'}));
    expect(screen.getByRole('button',{name:'View Atlas Stamp'})).toBeInTheDocument();
  });
  it('says nothing new to someone who has it, or who has none',async()=>{
    rows=[ISSUED_STAMP,issued];
    const view=render(<App/>);expect(await screen.findByRole('button',{name:'View Atlas Stamps'})).toBeInTheDocument();view.unmount();
    rows=[];render(<App/>);
    expect(await screen.findByRole('button',{name:'Collect Stamp'})).toBeInTheDocument();
    expect(screen.queryByText(/new stamp/i)).not.toBeInTheDocument();
  });
});
