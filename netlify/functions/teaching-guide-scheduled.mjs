import '../lib/native-runtime.mjs'
import {importDueGuide} from '../lib/teaching-guide-import.mjs'

// Check the Eastern service deadline and retry late files every fifteen minutes.
export const config={schedule:'*/15 * * * *'}
export default async function handler(){
  const result=await importDueGuide()
  console.info('Teaching guide import',result.state,result.serviceDate||result.document.sermonDate)
}
