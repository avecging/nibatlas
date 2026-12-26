'use client';
import { initialShopSeal, randomiseShopSeal, SHOP_SEAL_SHAPES, SHOP_SEAL_SHAPE_LABELS, type ShopSealShape } from '@/src/domain/shop-seal';
import { validCreatorCredit } from '@/src/domain/creator-credit';
import { StampArt } from '@/src/components/stamps/StampArt';
import { countryLabel, isCountryCode } from '@/src/domain/geo';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { decodeAdminStamps, stampAdminPath, STAMP_INKS, type AdminStampVersion } from './stamp-contract';
import { EditionManager } from './EditionManager';
import { ArtworkPicker, call, post, StampPreview } from './StampArtworkTools';
import styles from './ShopStampAdmin.module.css';

export function ShopStampAdmin({shopId,shopName,archived,published=false,localityName='',countryCode='',onPrepared}:{
  shopId:string;shopName:string;archived:boolean;published?:boolean;localityName?:string;countryCode?:string;onPrepared?:()=>Promise<void>;
}) {
  const [entries,setEntries]=useState<AdminStampVersion[]>([]),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false);
  const [error,setError]=useState(''),[notice,setNotice]=useState(''),[confirm,setConfirm]=useState<AdminStampVersion|null>(null);
  const controller=useRef<AbortController|null>(null),lock=useRef(false);
  const feedback = useRef<HTMLDivElement>(null);
  useEffect(() => { if (error || notice) { feedback.current?.focus(); feedback.current?.scrollIntoView({block:'center'}); } }, [error, notice]);
  const path=stampAdminPath(shopId);
  useEffect(()=>{
    const c=new AbortController();controller.current=c;
    call(path,c.signal).then(v=>{setEntries(decodeAdminStamps(v.entries));setLoaded(true);}).catch(e=>{if(!c.signal.aborted)setError(e.message);});
    return()=>c.abort();
  },[path]);
  async function run(work:(signal:AbortSignal)=>Promise<void>) {
    if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');
    const signal=(controller.current ??= new AbortController()).signal;
    try{await work(signal);}catch(e){if(!signal.aborted)setError(e instanceof Error?e.message:'Stamp operation failed.');}
    finally{lock.current=false;if(!signal.aborted)setBusy(false);}
  }
  return <><section className={styles.section} id="shop-stamp-artwork" tabIndex={-1} aria-label="Atlas Stamp artwork">
    <p className={styles.help}>Artwork for <strong>{shopName}</strong>. New shops receive a generated default without an image upload, so no artwork has to be commissioned or uploaded. The stamp stays private while the shop is a draft. Uploaded versions are saved privately, previewed intact, and become collectable only after an admin activates them &mdash; saving ordinary shop details never activates artwork.</p>
    <div ref={feedback} tabIndex={-1}>{error&&<p role="alert">{error}</p>}
    <p role="status" aria-live="polite">{notice||(busy?'Saving…':'')}</p></div>
    <button type="button" disabled={busy} onClick={()=>void run(async signal=>{
      setEntries(decodeAdminStamps((await call(path,signal)).entries));setLoaded(true);setConfirm(null);setNotice('Stamp versions reloaded.');
    })}>Reload stamps</button>
    {loaded && entries.length===0 && !archived ? <div>
      <p>No artwork versions are listed. Prepare a generated default for a shop that has no stamp yet. Existing stamp identities are preserved.</p>
      <button type="button" disabled={busy} onClick={()=>void run(async signal=>{
        const rows=decodeAdminStamps((await call(path,signal,post({action:'ensure_default'}))).entries);
        setEntries(rows);
        setNotice(rows.length ? 'Stamp versions refreshed. Existing artwork was preserved.' : 'An existing stamp identity needs review; no artwork was replaced.');
        await onPrepared?.();
      })}>Prepare generated default</button>
    </div>:null}
    <CreateStamp key={shopId} shopId={shopId} shopName={shopName} countryCode={countryCode} entries={entries} disabled={busy||archived||!loaded} run={run} path={path} saved={(rows,generated)=>{setEntries(rows);setNotice(generated?'Default seal saved privately. Review it below, then activate when ready.':'Draft stamp version created. Add its PNG below.');}} />
    <div className={styles.versions}>
      {entries.map(entry=><article className={styles.version} key={entry.id}>
        <header><strong>Design v{entry.designVersion}</strong><span>{entry.active?'active':entry.status}</span></header>
        <p>{entry.kind==='generated_template'?'Generated default':entry.origin.replaceAll('_',' ')}</p>
        {entry.creatorName?<p>created by: {entry.creatorUrl&&validCreatorCredit(entry.creatorName,entry.creatorUrl)?<a href={entry.creatorUrl} target="_blank" rel="noreferrer">{entry.creatorName}</a>:entry.creatorName}</p>:null}
        {entry.kind==='generated_template'&&entry.templateData?<div className={styles.generatedPreview}>
          <StampArt title={shopName} stamp={{id:entry.stampId,tier:'shop',motif:entry.templateData.motif,
            ink:entry.ink,designVersion:entry.designVersion,paletteVersion:1,
            ...(entry.templateData.shape ? {generatedShopSeal:entry.templateData.shape} : {}),
            localityLabel:localityName,countryLabel:isCountryCode(countryCode)?countryLabel(countryCode):''}} />
          <p className={styles.help}>Generated default · no upload or creator credit needed. Name and place labels use the saved shop details; collected impressions retain their original labels.</p>
        </div>:null}
        {entry.kind==='uploaded'&&entry.hasArtwork?<StampPreview shopId={shopId} entry={entry}/>:null}
        {entry.kind==='uploaded'&&entry.status==='draft'&&!entry.hasArtwork?
          <ArtworkPicker shopId={shopId} version={entry} disabled={busy||archived} run={run} attached={rows=>{setEntries(rows);setNotice('Stamp PNG attached privately. Review all three sizes before activation.');}}/>:null}
        {entry.status==='draft'&&(entry.kind==='generated_template'||(entry.kind==='uploaded'&&entry.hasArtwork))?<button type="button" disabled={busy||archived}
          onClick={()=>setConfirm(entry)}>Activate this design (admin)</button>:null}
      </article>)}
    </div>
    {confirm?<div className={styles.confirmation} role="alertdialog" aria-label="Confirm stamp activation">
      <p>Activate design v{confirm.designVersion}? New collectors will receive this version. Existing collected impressions stay on their original version.</p>
      <button autoFocus disabled={busy} onClick={()=>void run(async signal=>{
        const value=await call(path,signal,post({action:'activate',versionId:confirm.id,revision:confirm.revision}));
        setEntries(decodeAdminStamps(value.entries));setConfirm(null);setNotice('Stamp design activated. Historical versions and impressions were preserved.');
        await onPrepared?.();
      })}>Confirm activation</button>
      <button disabled={busy} onClick={()=>setConfirm(null)}>Cancel</button>
    </div>:null}
  </section>
    {published && entries.some(entry=>entry.active) ? <EditionManager currentVersionId={entries.find(entry=>entry.active)!.id} shopId={shopId} shopName={shopName}
      disabled={busy||archived} released={async()=>{
        setEntries(decodeAdminStamps((await call(path,controller.current!.signal)).entries));
        await onPrepared?.();
      }}/> : null}
  </>;
}

function CreateStamp({disabled,run,path,saved,shopId,shopName,countryCode,entries}:{
  disabled:boolean; run:(w:(s:AbortSignal)=>Promise<void>)=>Promise<void>; path:string;
  saved:(r:AdminStampVersion[],generated:boolean)=>void; shopId:string; shopName:string; countryCode:string; entries:AdminStampVersion[];
}) {
  const [kind,setKind]=useState('default');
  const [design,setDesign]=useState(()=>initialShopSeal(shopId));
  const [changed,setChanged]=useState(false);
  const [randomised,setRandomised]=useState(false);
  const active=entries.find(entry=>entry.active);
  // Until the editor makes a choice, start from the actual saved default.
  const choice=changed ? design : active?.templateData?.shape ? {shape:active.templateData.shape,ink:active.ink} : design;
  function update(next:typeof design) {setDesign(next);setChanged(true);setRandomised(false);}
  return <details className={styles.create} open><summary>{active ? 'Fix the current artwork' : 'Create stamp version'}</summary>
    {active ? <p className={styles.help}>A cleaner export, corrected credit or new ink stays inside the current edition. People who already have this stamp are not offered it again.</p> : null}
    <form onSubmit={(e:FormEvent<HTMLFormElement>)=>{
      e.preventDefault();const formElement=e.currentTarget;const form=new FormData(formElement);
      void run(async signal=>{
        const generated=kind==='default';
        const payload=generated ? {action:'create_generated',shape:choice.shape,ink:choice.ink,
          baseVersionId:active?.id??null,baseRevision:active?.revision??null} :
          {action:'create',origin:form.get('origin'),creatorName:form.get('creatorName'),creatorUrl:String(form.get('creatorUrl')||'')||undefined,ink:form.get('ink')};
        const value=await call(path,signal,post(payload));
        saved(decodeAdminStamps(value.entries),generated);
        if(!generated)formElement.reset();
      });
    }}><fieldset disabled={disabled}><legend>New artwork</legend>
      <label>Stamp design<select value={kind} onChange={e=>setKind(e.target.value)}><option value="default">Default seal</option><option value="uploaded">Uploaded artwork</option></select></label>
      {kind==='default' ? <>
        <label>Shape<select value={choice.shape} onChange={e=>update({...choice,shape:e.target.value as ShopSealShape})}>
          {SHOP_SEAL_SHAPES.map(shape=><option key={shape} value={shape}>{SHOP_SEAL_SHAPE_LABELS[shape]}</option>)}
        </select></label>
        <label>Ink<select value={choice.ink} onChange={e=>update({...choice,ink:e.target.value as typeof choice.ink})}>
          {STAMP_INKS.map(ink=><option key={ink} value={ink}>{ink}</option>)}
        </select></label>
        <button type="button" onClick={()=>{update(randomiseShopSeal(choice));setRandomised(true);}}>Randomise shape and ink</button>
        <p aria-live="polite">{randomised ? `${SHOP_SEAL_SHAPE_LABELS[choice.shape]} · ${choice.ink}. You can still choose another ink.` : ''}</p>
        <div className={styles.generatedPreview}><StampArt title={shopName} stamp={{id:shopId,tier:'shop',motif:'nib',
          generatedShopSeal:choice.shape,ink:choice.ink,designVersion:1,paletteVersion:1,localityLabel:'',
          countryLabel:isCountryCode(countryCode)?countryLabel(countryCode):''}}/></div>
        <p className={styles.help}>Randomise as often as you like, or choose the shape and ink yourself. Save a private version, then activate it for future collectors. Existing collected stamps keep their original design.</p>
        <button>Save default seal privately</button>
      </> : <>
        <label>Origin<select name="origin" defaultValue="founder_created"><option value="founder_created">Founder-created</option><option value="ai_assisted">AI-assisted</option><option value="commissioned">Commissioned</option></select></label>
        <label>Creator name (optional)<input name="creatorName" maxLength={300}/></label>
        <label>Creator link (optional)<input name="creatorUrl" type="url" maxLength={2000} placeholder="https://…"/></label>
        <label>Ink<select name="ink" defaultValue="teal">{STAMP_INKS.map(ink=><option key={ink} value={ink}>{ink}</option>)}</select></label>
        <p className={styles.help}>Choose the origin and optional credit that accurately describe this artwork. A creator link requires a name.</p>
        <button>Create private draft</button>
      </>}
    </fieldset></form>
  </details>;
}
