import {mount} from './ui.mjs';
import {createLocalBackend} from './backend.mjs';
try{mount(createLocalBackend());}catch{document.getElementById('status').textContent='स्थानिक Emulator उपलब्ध नाही. चाचणी बंद.';}
