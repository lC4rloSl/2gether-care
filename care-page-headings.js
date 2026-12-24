// Shared responsive headings for recording nutrition and medications.
const icon=name=>`<svg class="line-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><use href="icons.svg#${name}"></use></svg>`;
export function carePageHeading(kind,{canRecord=false,canManageMedications=false}={}){
 const nutrition=kind==='nutrition',title=nutrition?'Nutrition':'Medications',subtitle=nutrition?'Keep track of tube feeds, supplements, and food by mouth.':'Keep the schedule clear and log each administration.',logKind=nutrition?'nutrition':'choose-medication',logLabel=nutrition?'Log nutrition':'Log medication given',menuKind=nutrition?'nutrition-template':'medication',menuLabel=nutrition?'Add nutrition template':'Add medication',showMenu=canRecord&&(nutrition||canManageMedications);
 return `<div class="page-heading care-page-heading"><div class="care-page-title"><div class="eyebrow">MARIA'S CARE JOURNAL</div><h1>${title}</h1><p>${subtitle}</p></div><div class="care-page-actions">${canRecord?`<div class="toolbar care-page-primary"><button type="button" class="button button-dark small" data-add="${logKind}">${icon('plus')} ${logLabel}</button><button type="button" class="button button-outline small" data-add="refusal">Record refusal</button></div>`:''}${showMenu?`<details class="medication-page-more care-page-more"><summary aria-label="More ${nutrition?'nutrition':'medication'} options" title="More ${nutrition?'nutrition':'medication'} options">${icon('more')}</summary><div class="medication-page-menu"><button type="button" data-add="${menuKind}">${icon('plus')} ${menuLabel}</button></div></details>`:''}</div></div>`;
}
let menuHandlersInstalled=false;
export function bindCarePageMenus(){
 if(menuHandlersInstalled)return;menuHandlersInstalled=true;
 document.addEventListener('click',event=>{document.querySelectorAll('.care-page-more[open]').forEach(menu=>{if(!menu.contains(event.target)||event.target.closest('[data-add]'))menu.open=false})});
 document.addEventListener('keydown',event=>{if(event.key!=='Escape')return;document.querySelectorAll('.care-page-more[open]').forEach(menu=>{menu.open=false;menu.querySelector('summary')?.focus()})});
}
