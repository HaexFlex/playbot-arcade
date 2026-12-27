// UI-v22 integration entry. Mounts after all existing phase modules have initialized.
import inventory from './ui_v22_inventory_data.js';
import {mountWorkspaces} from './ui_v22_workspaces.js';

function start(){
 const studio=window.__studio;
 if(!studio||window.__uiV22)return;
 window.__uiV22=mountWorkspaces({inventory,studio:studio.ui,tradeController:studio.phase24?.ui});
 studio.viewport?.resize?.();
}
if(window.__studio)start();
else window.addEventListener('inselkronik:ready',start,{once:true});
