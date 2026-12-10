import releaseBuild from './release-build-context.mjs'
import { getStore } from './scoped-store.mjs'
const HOUSEHOLD_ID=process.env.BREVITY_HOUSEHOLD_ID||'lslj-family',STORE_NAME='brevity-household',CONNECTION_KEY=`${HOUSEHOLD_ID}/integrations/onedrive`,REDIRECT_URI='https://brevityoflife.netlify.app/.netlify/functions/onedrive-oauth-callback'
export const SERMON_TARGETS={word:'https://1drv.ms/f/c/0675525c56f14fef/IgBAFpOkyOC1TImi4vwdATDAAeeDqDWqd5NdChS4zVEGsyY',pdf:'https://1drv.ms/f/c/0675525c56f14fef/IgARcbb-ZETMTa8oWW81C-AYAbQ-ripTssZ9kc9xmP0aEAM',devotions:'https://1drv.ms/f/c/0675525c56f14fef/IgDXneTEyqhkQbijIB2DSCHgAacxlIATQBYvRb5QeOuZXE0',images:'https://1drv.ms/f/c/0675525c56f14fef/IgAKn3pyfEBaRpkNW37-kbX3ARPmGXAi5ywV3dcn20pQ2qw',slides:'https://1drv.ms/f/c/0675525c56f14fef/IgAKn3pyfEBaRpkNW37-kbX3ARPmGXAi5ywV3dcn20pQ2qw'}
const store=()=>getStore({name:STORE_NAME,consistency:'strong',siteID:process.env.NETLIFY_SITE_ID,token:process.env.NETLIFY_TOKEN}),shareId=url=>`u!${Buffer.from(url).toString('base64url')}`,safeFileName=name=>String(name||'Brevity document').replace(/["*:<>?\\/|]/g,'-').replace(/[. ]+$/g,'').replace(/\s+/g,' ').slice(0,180)
async function tokenRequest(params){const clientId=process.env.MICROSOFT_CLIENT_ID||'',clientSecret=process.env.MICROSOFT_CLIENT_SECRET||'';if(!clientId||!clientSecret)throw new Error('OneDrive publishing is not configured.');const response=await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,redirect_uri:REDIRECT_URI,...params})}),payload=await response.json().catch(()=>({}));if(!response.ok)throw new Error(payload.error_description||'Microsoft authorization failed.');return payload}
async function access(){if(releaseBuild.preview)throw new Error('OneDrive publishing is disabled in isolated deploy previews.');const dataStore=store(),connection=await dataStore.get(CONNECTION_KEY,{type:'json'}).catch(()=>null);if(!connection?.refreshToken)throw new Error('No existing authorized OneDrive connection is available. Connection changes are disabled in this release, so Brevity retained the sermon artifacts locally.');const tokens=await tokenRequest({grant_type:'refresh_token',refresh_token:connection.refreshToken,scope:'offline_access Files.ReadWrite User.Read'});if(tokens.refresh_token&&tokens.refresh_token!==connection.refreshToken)await dataStore.setJSON(CONNECTION_KEY,{...connection,refreshToken:tokens.refresh_token,refreshedAt:new Date().toISOString()});return{token:tokens.access_token,account:connection.account||'Microsoft account'}}
async function resolveFolder(token,url){const response=await fetch(`https://graph.microsoft.com/v1.0/shares/${shareId(url)}/driveItem?$select=id,name,webUrl,parentReference`,{headers:{authorization:`Bearer ${token}`,Prefer:'redeemSharingLinkIfNecessary'}}),payload=await response.json().catch(()=>({}));if(!response.ok)throw new Error(payload.error?.message||`Microsoft could not resolve the target folder (${response.status}).`);const driveId=payload.parentReference?.driveId;if(!driveId||!payload.id)throw new Error('Microsoft returned an incomplete OneDrive folder reference.');return{id:payload.id,driveId,name:payload.name,webUrl:payload.webUrl||url}}
async function upload({token,folder,bytes,name}){const fileName=safeFileName(name),target=`https://graph.microsoft.com/v1.0/drives/${encodeURIComponent(folder.driveId)}/items/${encodeURIComponent(folder.id)}:/${encodeURIComponent(fileName)}:/content`,response=await fetch(target,{method:'PUT',headers:{authorization:`Bearer ${token}`,'content-type':'application/octet-stream'},body:Buffer.from(bytes)}),payload=await response.json().catch(()=>({}));if(!response.ok)throw new Error(payload.error?.message||`OneDrive upload returned ${response.status}.`);return{id:payload.id,name:payload.name,webUrl:payload.webUrl,folderName:folder.name,folderWebUrl:folder.webUrl}}
export async function publishSermonTargetDocuments({docx,pdf,baseName,pdfOnly=false}){const{token,account}=await access(),[pdfFolder,wordFolder]=await Promise.all([resolveFolder(token,SERMON_TARGETS.pdf),pdfOnly?Promise.resolve(null):resolveFolder(token,SERMON_TARGETS.word)]),[pdfFile,wordFile]=await Promise.all([upload({token,folder:pdfFolder,bytes:pdf,name:`${baseName}.pdf`}),pdfOnly?Promise.resolve(null):upload({token,folder:wordFolder,bytes:docx,name:`${baseName}.docx`})]);return{state:'published',account,publishedAt:new Date().toISOString(),files:{pdf:pdfFile,docx:wordFile},folders:{pdf:pdfFolder,word:wordFolder}}}
export async function publishDevotionTarget({pdf,baseName}){const{token,account}=await access(),folder=await resolveFolder(token,SERMON_TARGETS.devotions),file=await upload({token,folder,bytes:pdf,name:`${baseName} - Seven-Day Devotions.pdf`});return{state:'published',account,publishedAt:new Date().toISOString(),file,folder}}
export async function publishVisualTargets({assets=[],baseName}){const{token,account}=await access(),folder=await resolveFolder(token,SERMON_TARGETS.images),files=[];for(const asset of assets)files.push(await upload({token,folder,bytes:asset.buffer,name:`${baseName} - ${String(asset.index).padStart(2,'0')} - ${asset.title}.png`}));return{state:'published',account,publishedAt:new Date().toISOString(),files,folder}}
export async function publishSlideTarget({pptx,fileName}){const{token,account}=await access(),folder=await resolveFolder(token,SERMON_TARGETS.slides),file=await upload({token,folder,bytes:pptx,name:fileName});return{state:'published',account,publishedAt:new Date().toISOString(),file,folder}}

const guideFolder='LSLJ Desktop/Church Triumphant/Sermon Materials/Editable Sermon Notes'
export async function readTeachingGuide(serviceDate){
  const {token}=await access()
  const graph='https://graph.microsoft.com/v1.0',headers={authorization:'Bearer '+token}
  let next=graph+'/me/drive/root:/'+guideFolder.split('/').map(encodeURIComponent).join('/')+':/children?$select=id,name,size,file,parentReference&$top=200'
  const matches=[],[year,month,day]=serviceDate.split('-')
  while(next){
    if(new URL(next).origin!=='https://graph.microsoft.com')throw Error('Invalid OneDrive page.')
    const response=await fetch(next,{headers})
    if(!response.ok)throw Error('OneDrive teaching-guide folder returned '+response.status+'.')
    const page=await response.json()
    matches.push(...page.value.filter(item=>item.file&&item.name.startsWith(month+'.'+day+'.'+year)&&/sermon[ _-]+teaching[ _-]+guide\.docx$/i.test(item.name)))
    next=page['@odata.nextLink']
  }
  if(!matches.length)return null
  if(matches.length!==1)throw Error('Multiple teaching guides match '+serviceDate+'.')
  const file=matches[0]
  if(!file.size||file.size>4500000)throw Error('Invalid teaching guide file size.')
  const response=await fetch(graph+'/drives/'+encodeURIComponent(file.parentReference.driveId)+'/items/'+encodeURIComponent(file.id)+'/content',{headers})
  if(!response.ok)throw Error('OneDrive document download returned '+response.status+'.')
  const bytes=Buffer.from(await response.arrayBuffer())
  if(bytes.length!==file.size||bytes.readUInt32LE(0)!==0x04034b50)throw Error('Incomplete Word document from OneDrive.')
  return {name:file.name,bytes}
}
