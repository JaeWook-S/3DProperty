import {failEntry} from '../../../src/entry-state.js';
import {myHomeUrl} from '../../../src/walkthrough/my-home.js';
import {viewerBaseForPage} from '../../../src/property/service-endpoints.js';
// Existing map/selection links stay on this service. A new visit opens the shared home design.
const params=new URLSearchParams(location.search);
const target=document.documentElement.dataset.entryTarget;
if(target==='registration'){
  const viewer=viewerBaseForPage(location.href,import.meta.env.VITE_VIEWER_BASE_URL);
  location.replace(myHomeUrl(viewer,{furniture:true}).href);
}else if(target==='map-service'){
  import('./main.js').catch(failEntry);
}else{
  const home=viewerBaseForPage(location.href,import.meta.env.VITE_VIEWER_BASE_URL);
  home.searchParams.set('studio','1');
  for(const key of ['home','tours','concept','palette'])if(params.has(key))home.searchParams.set(key,params.get(key));
  location.replace(home.href);
}
