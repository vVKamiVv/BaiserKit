// docx-preview imports "jszip" as a module, but the package only ships a classic script.
import { umd } from './lib.js';
export default await umd('/lib/jszip/dist/jszip.min.js', 'JSZip');
