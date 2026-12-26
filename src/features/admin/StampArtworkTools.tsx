'use client';
/* eslint-disable @next/next/no-img-element -- private stamp previews use authenticated byte routes. */
import { preparePngUpload } from '@/src/domain/png-upload';
import { editionAdminPath } from './edition-contract';
import { imageContentType } from './image-content-type';
import { readAdminResponse } from './read-response';
import { decodeAdminStamps, stampAdminPath, type AdminStampVersion } from './stamp-contract';
import { UploadField } from './UploadField';
import { usePrivateUpload } from './use-private-upload';
import styles from './ShopStampAdmin.module.css';

const messages:Record<string,string>={
  stamp_limit:'This shop has reached the limit of 50 retained stamp versions.',
  upload_expired:'This upload expired. Save again to start a fresh upload.',
  upload_conflict:'This upload cannot be resumed. Save again to start a fresh upload.',
  invalid_upload:'Use a 1200 × 800 transparent PNG up to 5 MiB with supported RGB/RGBA export settings.',
  invalid_request:'Check the stamp fields and try again.',
  invalid_stamp_target:'This stamp draft changed or no longer accepts that file. Reload stamps.',
  revision_conflict:'This stamp changed in another session. Reload before saving or activating.',
  stamp_conflict:'This stamp already has different artwork attached.',
  forbidden:'Only an admin can activate or release stamp artwork.',
  releases_off:'Releasing editions is switched off on this server. Nothing changed.',
  duplicate_artwork:'Another edition of this stamp already uses this exact artwork.',
  draft_exists:'This shop already has a draft edition. Finish or discard it first.',
  outline_failed:'No outline could be made from this artwork. Check that it is not empty, or simplify its outer edge.',
  authentication_required:'Sign in again to continue.',
  service_unavailable:'Stamp administration is unavailable. Try again.',
};
export class Failure extends Error { constructor(readonly code:string){super(messages[code]??'The stamp operation failed. Reload before retrying.');} }
export async function call(path:string,signal:AbortSignal,options:RequestInit={}) {
  const r=await fetch(path,{...options,signal,cache:'no-store',credentials:'same-origin'});
  const value=await readAdminResponse(r, !!options.method && options.method !== 'GET');
  if(!r.ok) throw new Failure(value.error?.code??'service_unavailable');
  return value;
}
export const post=(value:unknown):RequestInit=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});

export function ArtworkPicker({shopId,version,disabled,run,attached}:{shopId:string;version:AdminStampVersion;disabled:boolean;run:(w:(s:AbortSignal)=>Promise<void>)=>Promise<void>;attached:(r:AdminStampVersion[])=>void}) {
  const upload=usePrivateUpload({disabled,run,request:call,
    manifest:{shopId,artworkVersionId:version.id,purpose:'artwork_png'},
    prepare:async file=>{
      if(file.size<1||file.size>5*1024*1024)throw new Failure('invalid_upload');
      const bytes=await file.arrayBuffer();
      if(imageContentType(new Uint8Array(bytes))!=='image/png')throw new Failure('invalid_upload');
      try { return {bytes:Uint8Array.from(preparePngUpload(new Uint8Array(bytes))).buffer,contentType:'image/png'}; }
      catch { throw new Failure('invalid_upload'); }
    },
    attach:async(uploadId,signal)=>{
      const value=await call(stampAdminPath(shopId),signal,post({action:'attach',versionId:version.id,uploadId}));
      // Best effort: the edition screen offers it again if it is missing.
      await call(editionAdminPath(shopId),signal,post({action:'outline',versionId:version.id})).catch(()=>{});
      attached(decodeAdminStamps(value.entries));
    },
  });
  return <UploadField label="Stamp PNG" accept="image/png,.png" filename={upload.filename}
    disabled={disabled||upload.busy} status={upload.status} error={upload.error}
    onSelect={upload.select} onClear={upload.clear} onRetry={upload.retry} retryLabel="Save PNG privately"
    help="Choose a 1200 × 800 transparent PNG, up to 5 MiB. Choosing a PNG saves it privately without changing its pixels. Review the saved preview before activation.">
    {upload.preview && <img className={styles.selectedArtwork} src={upload.preview} alt={`Selected stamp artwork for ${version.creatorName??'creator'}`}/>}
  </UploadField>;
}

export function StampPreview({shopId,entry}:{shopId:string;entry:AdminStampVersion}) {
  const src=`${stampAdminPath(shopId)}/${entry.id}`;
  return <div className={styles.preview} aria-label="Stamp size previews">
    <div><span>List</span><img className={styles.list} src={src} alt="List-size stamp preview"/></div>
    <div><span>Passport</span><img className={styles.passport} src={src} alt="Passport-size stamp preview"/></div>
    <div><span>Detail</span><img className={styles.detail} src={src} alt="Detail-size stamp preview"/></div>
  </div>;
}
