// =====================================================================
//  BURHAN NEXUS - CENTRAL SITE CONFIGURATION
//  All website text, products, downloads and FAQs now live in
//  site/content.json. Edit them from the Admin Panel (/admin/) or by
//  editing content.json directly. Netlify rebuilds after every push.
// =====================================================================
import { readFileSync } from 'node:fs';

const data = JSON.parse(readFileSync(new URL('./content.json', import.meta.url), 'utf8'));
export default data;
